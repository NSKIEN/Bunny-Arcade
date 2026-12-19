// Serverless 2-Device Multiplayer over MQTT-over-WSS (works across any Wi-Fi, 4G/5G & NAT/CGNAT)

const TOPIC_PREFIX = 'ngoc-bunny-arcade/v2/room/';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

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
      this.send('sys:hello', { name: this.playerName, role: this.role });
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
          client.subscribe(topic, { qos: 0 }, (err) => {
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
          this._rawPublish('sys:room_full', { to: from });
          return;
        }
        this.peerId = from;
        this.status = 'connected';
        this.peerName = this.playerName === 'Anh' ? 'Em' : 'Anh';
        this._rawPublish('sys:join_ack', { to: from, name: this.playerName });
        this._rawPublish('sys:hello', { name: this.playerName, role: 'host' });
        this._emitState();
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
        this._rawPublish('sys:hello', { name: this.playerName, role: 'guest' });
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

      // Peer left or disconnected (LWT)
      if (type === 'sys:leave' && from === this.peerId) {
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

  _rawPublish(type, payload = {}) {
    if (this.client && this.client.connected && this.roomTopic) {
      try {
        this.client.publish(
          this.roomTopic,
          JSON.stringify({ from: this.clientId, type, payload }),
          { qos: 0 }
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
        this._rawPublish('sys:join_req', { name: this.playerName });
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

  send(type, payload = {}) {
    if (!this.isConnected()) return false;
    return this._rawPublish(type, payload);
  }

  disconnect(emit = true) {
    this._clearJoinTimers();
    this._joinResolve = null;
    this._joinReject = null;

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
