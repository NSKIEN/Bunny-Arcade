// Serverless 2-Device Multiplayer over WebRTC (PeerJS) — works over Internet & LAN

const PEER_PREFIX = 'ngoc-bunny-arcade-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode() {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

class NetworkManager {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.role = 'solo'; // 'solo' | 'host' | 'guest'
    this.status = 'solo'; // 'solo' | 'waiting' | 'connecting' | 'connected'
    this.roomCode = '';
    const saved = localStorage.getItem('ngoc_player_persona');
    this.playerName = saved === 'Anh' ? 'Anh' : 'Em';
    this.peerName = this.playerName === 'Anh' ? 'Em' : 'Anh';
    this.listeners = new Set();
    this.stateListeners = new Set();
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
    return this.status === 'connected' && this.conn && this.conn.open;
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

  _checkPeerJS() {
    if (typeof window.Peer === 'undefined') {
      throw new Error('Không tải được PeerJS (kiểm tra kết nối Internet nhé!)');
    }
  }

  createRoom() {
    return new Promise((resolve, reject) => {
      try {
        this._checkPeerJS();
      } catch (err) {
        return reject(err);
      }

      this.disconnect(false);
      const code = makeCode();
      this.roomCode = code;
      this.role = 'host';
      this.status = 'waiting';
      this._emitState();

      const peer = new window.Peer(PEER_PREFIX + code, {
        debug: 0,
      });
      this.peer = peer;

      let settled = false;

      peer.on('open', () => {
        if (!settled) {
          settled = true;
          this._emitState();
          resolve(code);
        }
      });

      peer.on('connection', (conn) => {
        // Only allow 1 partner (2 devices max)
        if (this.conn && this.conn.open) {
          conn.close();
          return;
        }
        this._attachConnection(conn);
      });

      peer.on('error', (err) => {
        console.warn('PeerJS host error:', err);
        if (!settled) {
          settled = true;
          this.disconnect(false);
          reject(new Error(err.type === 'unavailable-id'
            ? 'Mã phòng bị trùng, thử tạo lại nhé!'
            : 'Không thể tạo phòng lúc này. Thử lại sau nhé!'));
        }
      });
    });
  }

  joinRoom(rawCode) {
    return new Promise((resolve, reject) => {
      try {
        this._checkPeerJS();
      } catch (err) {
        return reject(err);
      }

      const code = (rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length !== 4) {
        return reject(new Error('Mã phòng cần đúng 4 ký tự!'));
      }

      this.disconnect(false);
      this.roomCode = code;
      this.role = 'guest';
      this.status = 'connecting';
      this._emitState();

      const peer = new window.Peer(undefined, { debug: 0 });
      this.peer = peer;

      let settled = false;
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.disconnect(false);
          reject(new Error(`Không tìm thấy phòng ${code}. Kiểm tra lại mã nhé!`));
        }
      }, 9000);

      peer.on('open', () => {
        const conn = peer.connect(PEER_PREFIX + code, { reliable: true });
        this._attachConnection(conn, () => {
          clearTimeout(timeout);
          if (!settled) {
            settled = true;
            resolve(code);
          }
        });
      });

      peer.on('error', (err) => {
        clearTimeout(timeout);
        console.warn('PeerJS guest error:', err);
        if (!settled) {
          settled = true;
          this.disconnect(false);
          reject(new Error(`Không vào được phòng ${code}. Hãy kiểm tra mã hoặc mạng!`));
        }
      });
    });
  }

  _attachConnection(conn, onOpenCb) {
    this.conn = conn;

    conn.on('open', () => {
      this.status = 'connected';
      this.send('sys:hello', { name: this.playerName, role: this.role });
      this._emitState();
      if (onOpenCb) onOpenCb();
    });

    conn.on('data', (data) => {
      if (!data || typeof data !== 'object') return;
      if (data.type === 'sys:hello') {
        const remoteName = data.payload?.name === 'Anh' ? 'Anh' : 'Em';
        if (this.role === 'guest') {
          // Guest automatically takes the complementary persona of Host (Host=Anh -> Guest=Em, Host=Em -> Guest=Anh)!
          this.peerName = remoteName;
          this.playerName = remoteName === 'Anh' ? 'Em' : 'Anh';
          localStorage.setItem('ngoc_player_persona', this.playerName);
        } else {
          // Host keeps its chosen persona and ensures Guest is complementary
          this.peerName = this.playerName === 'Anh' ? 'Em' : 'Anh';
        }
        this._emitState();
      }
      this._emitMsg(data);
    });

    conn.on('close', () => {
      this.conn = null;
      if (this.role === 'host' && this.peer && !this.peer.destroyed) {
        this.status = 'waiting';
      } else {
        this.role = 'solo';
        this.status = 'solo';
        this.roomCode = '';
      }
      this._emitState();
      this._emitMsg({ type: 'sys:peer_left', payload: {} });
    });

    conn.on('error', () => {
      this._emitState();
    });
  }

  send(type, payload = {}) {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send({ type, payload });
        return true;
      } catch (e) {
        console.warn('Send failed:', e);
      }
    }
    return false;
  }

  disconnect(emit = true) {
    if (this.conn) {
      try { this.conn.close(); } catch {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
    this.role = 'solo';
    this.status = 'solo';
    this.roomCode = '';
    this.peerName = this.playerName === 'Anh' ? 'Em' : 'Anh';
    if (emit) this._emitState();
  }
}

export const net = new NetworkManager();
