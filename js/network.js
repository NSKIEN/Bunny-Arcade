// Serverless 2-Device Multiplayer: MQTT-over-WSS (guaranteed across any Wi-Fi/4G/5G NAT)
// + Automatic silent WebRTC DataChannel upgrade for ultra-low-latency real-time gameplay!

const TOPIC_PREFIX = 'ngoc-bunny-arcade/v2/room/';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];
const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

function makeCode() {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function makeClientId() {
  return `ngoc_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

function isCriticalType(type) {
  return (
    type.startsWith('hub:') ||
    type.endsWith(':start') ||
    type.endsWith(':end') ||
    type.endsWith(':mode') ||
    type.endsWith(':cfg') ||
    type.endsWith(':matched') ||
    type.endsWith(':shuffle') ||
    type.endsWith(':request_start') ||
    type.endsWith(':req_start')
  );
}

class NetworkManager {
  constructor() {
    this.client = null;
    this.clientId = makeClientId();
    this.peerId = null;
    this.roomTopic = '';
    this.role = 'solo'; // 'solo' | 'host' | 'guest'
    this.status = 'solo'; // 'solo' | 'waiting' | 'connecting' | 'connected'
    this.roomCode = '';
    const saved = localStorage.getItem('ngoc_player_persona');
    this.playerName = saved === 'Anh' ? 'Anh' : 'Em';
    this.peerName = this.playerName === 'Anh' ? 'Em' : 'Anh';
    this.listeners = new Set();
    this.stateListeners = new Set();
    this._joinRetryTimer = null;
    this._joinTimeout = null;
    this._joinResolve = null;
    this._joinReject = null;

    // Optional direct WebRTC DataChannel for low-latency real-time updates
    this.pc = null;
    this.dc = null;
    this._pendingIce = [];

    window.addEventListener('beforeunload', () => {
      if (this.client && this.client.connected && this.roomTopic) {
        try {
          this.client.publish(
            this.roomTopic,
            JSON.stringify({ from: this.clientId, type: 'sys:leave', payload: {} }),
            { qos: 0 }
          );
        } catch {}
      }
    });
  }

  setPlayerName(name) {
    const clean = name === 'Anh' ? 'Anh' : 'Em';
    this.playerName = clean;
    this.peerName = clean === 'Anh' ? 'Em' : 'Anh';
    localStorage.setItem('ngoc_player_persona', clean);
    if (this.isConnected()) {
      this.sendReliable('sys:hello', { name: this.playerName, role: this.role });
    }
    this._emitState();
  }

  getMyBadge() {
    return this.playerName === 'Anh' ? '🧣 Anh' : '🎀 Em';
  }

  getPeerBadge() {
    return this.peerName === 'Anh' ? '🧣 Anh' : '🎀 Em';
  }

  isConnected() {
    return this.status === 'connected' && Boolean(this.client && this.client.connected && this.peerId);
  }

  isP2PActive() {
    return Boolean(this.dc && this.dc.readyState === 'open');
  }

  isHost() {
    return this.role === 'host';
  }

  onMessage(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onStateChange(fn) {
    this.stateListeners.add(fn);
    return () => this.stateListeners.delete(fn);
  }

  _emitState() {
    const snapshot = {
      role: this.role,
      status: this.status,
      roomCode: this.roomCode,
      playerName: this.playerName,
      peerName: this.peerName,
      connected: this.isConnected(),
      p2p: this.isP2PActive(),
    };
    this.stateListeners.forEach((fn) => fn(snapshot));
  }

  _emitMsg(msg) {
    this.listeners.forEach((fn) => fn(msg));
  }

  async _ensureMqtt() {
    const start = Date.now();
    while (typeof window.mqtt === 'undefined' || typeof window.mqtt.connect !== 'function') {
      if (Date.now() - start > 5000) {
        throw new Error('Không tải được thư viện kết nối mạng (kiểm tra kết nối Internet nhé!)');
      }
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  _closeP2P() {
    this._pendingIce = [];
    if (this.dc) {
      try { this.dc.close(); } catch {}
      this.dc = null;
    }
    if (this.pc) {
      try { this.pc.close(); } catch {}
      this.pc = null;
    }
  }

  _setupDataChannel(dc) {
    this.dc = dc;
    dc.onopen = () => {
      this._emitState();
    };
    dc.onclose = () => {
      if (this.dc === dc) this.dc = null;
      this._emitState();
    };
    dc.onerror = () => {
      if (this.dc === dc) this.dc = null;
    };
    dc.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg && typeof msg === 'object' && msg.type) {
          this._emitMsg({ type: msg.type, payload: msg.payload || {} });
        }
      } catch {}
    };
  }

  async _startP2PHost() {
    if (typeof window.RTCPeerConnection === 'undefined') return;
    this._closeP2P();
    try {
      const pc = new window.RTCPeerConnection(RTC_CONFIG);
      this.pc = pc;

      const dc = pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 });
      this._setupDataChannel(dc);

      pc.onicecandidate = (e) => {
        if (e.candidate && this.peerId) {
          this._rawPublish('sys:rtc_ice', { to: this.peerId, candidate: e.candidate }, 0);
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          if (this.pc === pc) this._closeP2P();
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this._rawPublish('sys:rtc_offer', { to: this.peerId, sdp: pc.localDescription }, 1);
    } catch {
      this._closeP2P();
    }
  }

  async _handleRtcOffer(from, sdp) {
    if (typeof window.RTCPeerConnection === 'undefined' || !sdp) return;
    this._closeP2P();
    try {
      const pc = new window.RTCPeerConnection(RTC_CONFIG);
      this.pc = pc;

      pc.ondatachannel = (ev) => {
        this._setupDataChannel(ev.channel);
      };
      pc.onicecandidate = (e) => {
        if (e.candidate) {
          this._rawPublish('sys:rtc_ice', { to: from, candidate: e.candidate }, 0);
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          if (this.pc === pc) this._closeP2P();
        }
      };

      await pc.setRemoteDescription(new window.RTCSessionDescription(sdp));
      for (const c of this._pendingIce) {
        try { await pc.addIceCandidate(new window.RTCIceCandidate(c)); } catch {}
      }
      this._pendingIce = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this._rawPublish('sys:rtc_answer', { to: from, sdp: pc.localDescription }, 1);
    } catch {
      this._closeP2P();
    }
  }

  async _handleRtcAnswer(sdp) {
    if (!this.pc || !sdp) return;
    try {
      await this.pc.setRemoteDescription(new window.RTCSessionDescription(sdp));
      for (const c of this._pendingIce) {
        try { await this.pc.addIceCandidate(new window.RTCIceCandidate(c)); } catch {}
      }
      this._pendingIce = [];
    } catch {
      this._closeP2P();
    }
  }

  async _handleRtcIce(candidate) {
    if (!candidate) return;
    if (!this.pc || !this.pc.remoteDescription) {
      this._pendingIce.push(candidate);
      return;
    }
    try {
      await this.pc.addIceCandidate(new window.RTCIceCandidate(candidate));
    } catch {}
  }

  _connectBroker(topic) {
    return new Promise((resolve, reject) => {
      let idx = 0;

      const tryNext = () => {
        if (idx >= BROKERS.length) {
          return reject(new Error('Không kết nối được máy chủ phòng chơi. Kiểm tra mạng và thử lại nhé!'));
        }
        const url = BROKERS[idx++];
        let settled = false;

        const client = window.mqtt.connect(url, {
          clientId: this.clientId,
          clean: true,
          keepalive: 15,
          connectTimeout: 5500,
          reconnectPeriod: 0,
          will: {
            topic,
            payload: JSON.stringify({ from: this.clientId, type: 'sys:leave', payload: {} }),
            qos: 0,
            retain: false,
          },
        });

        const failTimer = setTimeout(() => {
          if (!settled) {
            settled = true;
            try { client.end(true); } catch {}
            tryNext();
          }
        }, 6000);

        client.once('connect', () => {
          clearTimeout(failTimer);
          if (settled) return;
          client.subscribe(topic, { qos: 1 }, (err) => {
            if (settled) return;
            settled = true;
            if (err) {
              try { client.end(true); } catch {}
              tryNext();
            } else {
              resolve(client);
            }
          });
        });

        client.once('error', () => {
          clearTimeout(failTimer);
          if (!settled) {
            settled = true;
            try { client.end(true); } catch {}
            tryNext();
          }
        });
      };

      tryNext();
    });
  }

  _attachClientHandlers(client) {
    this.client = client;

    client.on('message', (_topic, rawPayload) => {
      let data;
      try {
        data = JSON.parse(rawPayload.toString());
      } catch {
        return;
      }
      if (!data || typeof data !== 'object' || data.from === this.clientId) return;

      const { from, type, payload = {} } = data;

      // Host handles incoming guest join request
      if (type === 'sys:join_req' && this.role === 'host') {
        if (this.peerId && this.peerId !== from) {
          this._rawPublish('sys:room_full', { to: from }, 1);
          return;
        }
        this.peerId = from;
        this.status = 'connected';
        this.peerName = this.playerName === 'Anh' ? 'Em' : 'Anh';
        this._rawPublish('sys:join_ack', { to: from, name: this.playerName }, 1);
        this._rawPublish('sys:hello', { name: this.playerName, role: 'host' }, 1);
        this._emitState();
        // Silently attempt direct WebRTC P2P upgrade in background
        this._startP2PHost();
        return;
      }

      // Guest handles host acceptance
      if (type === 'sys:join_ack' && this.role === 'guest' && payload.to === this.clientId) {
        this._clearJoinTimers();
        this.peerId = from;
        this.status = 'connected';
        const hostName = payload.name === 'Anh' ? 'Anh' : 'Em';
        this.peerName = hostName;
        this.playerName = hostName === 'Anh' ? 'Em' : 'Anh';
        localStorage.setItem('ngoc_player_persona', this.playerName);
        this._rawPublish('sys:hello', { name: this.playerName, role: 'guest' }, 1);
        this._emitState();
        if (this._joinResolve) {
          const res = this._joinResolve;
          this._joinResolve = null;
          this._joinReject = null;
          res(this.roomCode);
        }
        return;
      }

      // Guest rejected because room already has 2 players
      if (type === 'sys:room_full' && this.role === 'guest' && payload.to === this.clientId) {
        const rej = this._joinReject;
        this.disconnect(true);
        if (rej) rej(new Error('Phòng này đã đủ 2 người rồi!'));
        return;
      }

      // Background WebRTC P2P signaling
      if (type === 'sys:rtc_offer' && payload.to === this.clientId) {
        this._handleRtcOffer(from, payload.sdp);
        return;
      }
      if (type === 'sys:rtc_answer' && payload.to === this.clientId) {
        this._handleRtcAnswer(payload.sdp);
        return;
      }
      if (type === 'sys:rtc_ice' && payload.to === this.clientId) {
        this._handleRtcIce(payload.candidate);
        return;
      }

      // Peer left or disconnected (LWT)
      if (type === 'sys:leave' && from === this.peerId) {
        this._closeP2P();
        this.peerId = null;
        if (this.role === 'host') {
          this.status = 'waiting';
          this._emitState();
          this._emitMsg({ type: 'sys:peer_left', payload: {} });
        } else {
          this.disconnect(true);
          this._emitMsg({ type: 'sys:peer_left', payload: {} });
        }
        return;
      }

      // Only accept gameplay messages from our paired partner
      if (this.peerId && from !== this.peerId) return;

      if (type === 'sys:hello') {
        const remoteName = payload.name === 'Anh' ? 'Anh' : 'Em';
        if (this.role === 'guest') {
          this.peerName = remoteName;
          this.playerName = remoteName === 'Anh' ? 'Em' : 'Anh';
          localStorage.setItem('ngoc_player_persona', this.playerName);
        } else {
          this.peerName = this.playerName === 'Anh' ? 'Em' : 'Anh';
        }
        this._emitState();
      }

      this._emitMsg({ type, payload });
    });

    client.on('close', () => {
      if (this.client !== client) return;
      this._closeP2P();
      if (this.status === 'connected') {
        this.peerId = null;
        this.role = 'solo';
        this.status = 'solo';
        this.roomCode = '';
        this.client = null;
        this._emitState();
        this._emitMsg({ type: 'sys:peer_left', payload: {} });
      }
    });
  }

  _rawPublish(type, payload = {}, qos = 0) {
    if (this.client && this.client.connected && this.roomTopic) {
      try {
        this.client.publish(
          this.roomTopic,
          JSON.stringify({ from: this.clientId, type, payload }),
          { qos }
        );
        return true;
      } catch (e) {
        console.warn('Publish failed:', e);
      }
    }
    return false;
  }

  _clearJoinTimers() {
    if (this._joinRetryTimer) {
      clearInterval(this._joinRetryTimer);
      this._joinRetryTimer = null;
    }
    if (this._joinTimeout) {
      clearTimeout(this._joinTimeout);
      this._joinTimeout = null;
    }
  }

  async createRoom() {
    await this._ensureMqtt();
    this.disconnect(false);

    const code = makeCode();
    const topic = TOPIC_PREFIX + code;
    this.clientId = makeClientId();
    this.roomCode = code;
    this.roomTopic = topic;
    this.role = 'host';
    this.status = 'waiting';
    this.peerId = null;
    this._emitState();

    try {
      const client = await this._connectBroker(topic);
      this._attachClientHandlers(client);
      this._emitState();
      return code;
    } catch (err) {
      this.disconnect(true);
      throw err;
    }
  }

  async joinRoom(rawCode) {
    await this._ensureMqtt();

    const code = (rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 4) {
      throw new Error('Mã phòng cần đúng 4 ký tự!');
    }

    this.disconnect(false);

    const topic = TOPIC_PREFIX + code;
    this.clientId = makeClientId();
    this.roomCode = code;
    this.roomTopic = topic;
    this.role = 'guest';
    this.status = 'connecting';
    this.peerId = null;
    this._emitState();

    let client;
    try {
      client = await this._connectBroker(topic);
    } catch (err) {
      this.disconnect(true);
      throw err;
    }

    this._attachClientHandlers(client);

    return new Promise((resolve, reject) => {
      this._joinResolve = resolve;
      this._joinReject = reject;

      const sendReq = () => {
        this._rawPublish('sys:join_req', { name: this.playerName }, 0);
      };
      sendReq();
      this._joinRetryTimer = setInterval(sendReq, 1200);

      this._joinTimeout = setTimeout(() => {
        this._clearJoinTimers();
        const rej = this._joinReject;
        this._joinResolve = null;
        this._joinReject = null;
        this.disconnect(true);
        if (rej) {
          rej(new Error(`Không tìm thấy phòng ${code}. Hãy kiểm tra mã và đảm bảo máy tạo phòng vẫn đang mở nhé!`));
        }
      }, 10000);
    });
  }

  // Ultra-low-latency channel: uses direct WebRTC DataChannel if available, else MQTT QoS 0
  sendFast(type, payload = {}) {
    if (!this.isConnected()) return false;
    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify({ type, payload }));
        return true;
      } catch {}
    }
    return this._rawPublish(type, payload, 0);
  }

  // Guaranteed delivery channel: MQTT QoS 1 (never dropped on game start/end/events)
  sendReliable(type, payload = {}) {
    if (!this.isConnected()) return false;
    return this._rawPublish(type, payload, 1);
  }

  send(type, payload = {}) {
    if (!this.isConnected()) return false;
    return this._rawPublish(type, payload, isCriticalType(type) ? 1 : 0);
  }

  disconnect(emit = true) {
    this._clearJoinTimers();
    this._joinResolve = null;
    this._joinReject = null;
    this._closeP2P();

    if (this.client) {
      const old = this.client;
      const oldTopic = this.roomTopic;
      this.client = null;
      if (old.connected && oldTopic) {
        try {
          old.publish(
            oldTopic,
            JSON.stringify({ from: this.clientId, type: 'sys:leave', payload: {} }),
            { qos: 0 }
          );
        } catch {}
      }
      try { old.end(true); } catch {}
    }

    this.peerId = null;
    this.roomTopic = '';
    this.role = 'solo';
    this.status = 'solo';
    this.roomCode = '';
    this.peerName = this.playerName === 'Anh' ? 'Em' : 'Anh';
    if (emit) this._emitState();
  }
}

export const net = new NetworkManager();
