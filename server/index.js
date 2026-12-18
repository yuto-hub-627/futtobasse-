// オンライン対戦の部屋サーバー（Cloudflare Workers + Durable Objects）
// /room/<4桁の部屋コード> に WebSocket でつなぐ。最初の人がホスト（1P）、次の人がゲスト（2P）
// サーバーはメッセージを相手に渡すだけ。試合の計算はホストの PC がする
import { DurableObject } from 'cloudflare:workers';

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/room\/(\d{4})$/);
    if (!m) return new Response('futtobase room server', { status: 200 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const stub = env.ROOMS.get(env.ROOMS.idFromName(m[1]));
    return stub.fetch(req);
  },
};

export class Room extends DurableObject {
  async fetch(req) {
    const role = new URL(req.url).searchParams.get('role'); // host | guest
    if (role !== 'host' && role !== 'guest') return new Response('bad role', { status: 400 });
    const others = this.ctx.getWebSockets();
    if (role === 'host' && others.length > 0) return this.reject('この部屋はもう使われています');
    if (role === 'guest' && this.ctx.getWebSockets('host').length === 0) return this.reject('部屋が見つかりません');
    if (role === 'guest' && this.ctx.getWebSockets('guest').length > 0) return this.reject('部屋が満員です');
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [role]);
    if (role === 'guest') {
      for (const ws of this.ctx.getWebSockets()) ws.send(JSON.stringify({ t: 'start' }));
    }
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  reject(msg) {
    const pair = new WebSocketPair();
    pair[1].accept();
    pair[1].send(JSON.stringify({ t: 'error', msg }));
    pair[1].close(1000, 'rejected');
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws, data) {
    const [role] = this.ctx.getTags(ws);
    for (const other of this.ctx.getWebSockets(role === 'host' ? 'guest' : 'host')) other.send(data);
  }

  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    for (const other of this.ctx.getWebSockets()) if (other !== ws) { other.send(JSON.stringify({ t: 'left' })); }
  }
}
