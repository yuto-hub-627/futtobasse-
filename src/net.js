// 部屋サーバーとの通信
const SERVER = import.meta.env.VITE_ROOM_SERVER
  || (['localhost', '127.0.0.1'].includes(location.hostname) ? 'ws://localhost:8787' : 'wss://futtobase-room.yutoproduct.com');

export class Net {
  constructor(role, code) {
    this.role = role; // 'host' | 'guest'
    this.code = code;
    this.handlers = {};
    this.ws = new WebSocket(`${SERVER}/room/${code}?role=${role}`);
    this.ws.onmessage = (e) => { const m = JSON.parse(e.data); this.handlers[m.t]?.(m); };
    this.ws.onclose = () => this.handlers.close?.();
    this.ws.onerror = () => this.handlers.error?.({ msg: 'サーバーにつながりません' });
  }
  on(t, fn) { this.handlers[t] = fn; return this; }
  send(obj) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(obj)); }
  close() { this.handlers = {}; try { this.ws.close(); } catch {} }
}
