import Phaser from 'phaser';
import { Fighter } from './Fighter.js';
import { KEYS, RemoteKey, EitherKey } from './net.js';

const W = 480, H = 270;
const GAME_SECONDS = 180;
const BLAST = { left: -80, right: W + 80, top: -120, bottom: H + 60 }; // ここを越えたら場外

export class BattleScene extends Phaser.Scene {
  constructor() { super('battle'); }

  preload() {
    this.load.image('island', 'assets/island.png');
    this.load.image('platform', 'assets/platform.png');
    this.load.image('cloud', 'assets/cloud.png');
    for (const c of ['red', 'blue']) this.load.spritesheet('snow-' + c, `assets/snow-${c}.png`, { frameWidth: 40, frameHeight: 40 });
  }

  // data.mode: 'local'（1台）| 'host'（部屋を作った側・1P）| 'guest'（部屋に入った側・2P）
  create(data = {}) {
    this.mode = data.mode || 'local';
    this.net = data.net || null;
    this.data_ = data;
    this.outbox = []; // ホストからゲストへ送る演出
    // 空（上が濃い青→下が明るい）と流れる雲
    // 480x270 の世界を4倍で描く（ドット絵はくっきり・文字はなめらか）
    const cam = this.cameras.main;
    const fit = () => cam.setZoom(Math.min(this.scale.width / W, this.scale.height / H)).centerOn(W / 2, H / 2);
    fit();
    this.scale.on('resize', fit);
    this.events.once('shutdown', () => this.scale.off('resize', fit));
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x3d6fc4, 0x3d6fc4, 0x9cc8f0, 0x9cc8f0, 1);
    sky.fillRect(-W, 0, W * 3, H);
    sky.fillStyle(0x3d6fc4).fillRect(-W, -H, W * 3, H);
    sky.fillStyle(0x9cc8f0).fillRect(-W, H, W * 3, H);
    this.clouds = [[40, 40, 0.06], [200, 70, 0.1], [360, 30, 0.04], [300, 110, 0.12]].map(([x, y, v]) =>
      Object.assign(this.add.image(x, y, 'cloud').setAlpha(0.8), { speed: v }));

    // 空に浮かぶ島（上の面に立てる）
    this.add.image(W / 2, 192, 'island').setOrigin(0.5, 0);
    this.solids = this.physics.add.staticGroup();
    const ground = this.add.rectangle(W / 2, 192 + 8, 316, 16).setVisible(false);
    this.solids.add(ground);
    this.floats = this.physics.add.staticGroup();
    for (const x of [W / 2 - 80, W / 2 + 80]) {
      const p = this.add.image(x, 140, 'platform');
      this.floats.add(p);
      p.body.setSize(70, 6).setOffset(1, 0);
      p.body.checkCollision.down = false;
      p.body.checkCollision.left = false;
      p.body.checkCollision.right = false;
    }

    const kb = this.input.keyboard;
    const K = Phaser.Input.Keyboard.KeyCodes;
    const wasd = kb.addKeys({ up: K.W, left: K.A, down: K.S, right: K.D, attack: K.SPACE });
    const arrows = kb.addKeys({ up: K.UP, left: K.LEFT, down: K.DOWN, right: K.RIGHT, attack: K.ENTER });
    const remote = () => Object.fromEntries(KEYS.map(k => [k, new RemoteKey()]));
    let keys1 = wasd, keys2 = arrows;
    if (this.mode !== 'local') {
      // オンラインはどちらのキーでも自分のキャラを動かせる
      this.myKeys = Object.fromEntries(KEYS.map(k => [k, new EitherKey(wasd[k], arrows[k])]));
      keys1 = this.mode === 'host' ? this.myKeys : remote();
      keys2 = remote();
    }
    this.fighters = [
      new Fighter(this, W / 2 - 60, 160, 'red', keys1, this.mode === 'host' ? 'あなた' : '1P'),
      new Fighter(this, W / 2 + 60, 160, 'blue', keys2, this.mode === 'guest' ? 'あなた' : '2P'),
    ];
    this.fighters[1].facing = -1; this.fighters[1].updateEye();
    for (const f of this.fighters) {
      this.physics.add.collider(f.sprite, this.solids);
      this.physics.add.collider(f.sprite, this.floats, null, () => !f.keys.down.isDown && f.body.velocity.y >= 0);
    }

    this.add.text(4, 4, this.mode === 'local' ? '1P: WASD＋Space   2P: 矢印＋Enter' : `部屋 ${this.net.code}　WASD/矢印＋Space/Enter`, { resolution: 4, fontSize: '10px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 3 });
    // 画面下の％とストック
    this.percentTexts = [];
    this.stockIcons = [];
    this.fighters.forEach((f, i) => {
      const x = W / 2 + (i === 0 ? -70 : 70);
      this.add.text(x, 228, f.name, { resolution: 4, fontSize: '10px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 3 }).setOrigin(0.5);
      this.percentTexts.push(this.add.text(x, 244, '', { resolution: 4, fontSize: '20px', color: '#ffffff', fontStyle: 'bold', stroke: '#1e1e2e', strokeThickness: 4 }).setOrigin(0.5));
      this.stockIcons.push([0, 1, 2].map(n => this.add.image(x - 12 + n * 12, 262, 'snow-' + f.skin, 0).setScale(0.35).setCrop(4, 6, 32, 20)));
    });
    this.timerText = this.add.text(W / 2, 14, '', { resolution: 4, fontSize: '16px', fontStyle: 'bold', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 4 }).setOrigin(0.5);
    this.bigText = this.add.text(W / 2, 90, '', { resolution: 4, fontSize: '40px', fontStyle: 'bold', color: '#ffe680', stroke: '#1e1e2e', strokeThickness: 8 }).setOrigin(0.5).setDepth(10);
    this.subText = this.add.text(W / 2, 130, '', { resolution: 4, fontSize: '12px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 4 }).setOrigin(0.5).setDepth(10);
    this.hitlag = 0;
    this.timeLeft = GAME_SECONDS;
    this.lastSent = '';
    if (this.mode !== 'local') this.setupNet();
    if (this.mode === 'guest') {
      for (const f of this.fighters) { f.frozen = true; f.body.enable = false; }
      this.state = 'countdown';
    } else this.startCountdown();
  }

  setupNet() {
    const net = this.net;
    const leave = (msg) => {
      if (this.state === 'gone') return;
      this.state = 'gone';
      this.bigText.setAlpha(1).setScale(1).setText(msg).setColor('#ffffff').setFontSize(24);
      this.subText.setText('Enter / Esc でタイトルへ');
      for (const f of this.fighters) f.frozen = true;
      const back = () => { net.close(); this.scene.start('title'); };
      this.input.keyboard.once('keydown-ENTER', back);
      this.input.keyboard.once('keydown-ESC', back);
    };
    net.on('left', () => leave('相手が抜けました')).on('close', () => leave('通信が切れました'));
    if (this.mode === 'host') {
      net.on('in', (m) => KEYS.forEach((k, i) => this.fighters[1].keys[k].set(!!(m.k & (1 << i)))));
    } else {
      net.on('s', (m) => { this.snap = m; for (const e of m.ev) this.playFx(e); });
      net.on('restart', () => this.scene.restart(this.data_));
    }
  }

  // 画面の揺れ・撃墜の光（ホストはゲストにも送る）
  fx(e) {
    this.playFx(e);
    if (this.mode === 'host') this.outbox.push(e);
  }

  playFx(e) {
    if (e.t === 'shake') this.cameras.main.shake(e.d, e.i);
    if (e.t === 'ko') {
      for (let i = 0; i < 14; i++) {
        const p = this.add.rectangle(e.x, e.y, 4, 4, i % 2 ? 0xffffff : (e.skin === 'red' ? 0xe23c3c : 0x3c78e6)).setDepth(8);
        const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 50;
        this.tweens.add({ targets: p, x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, alpha: 0, duration: 500, onComplete: () => p.destroy() });
      }
      this.cameras.main.shake(250, 0.015);
    }
  }

  // ホスト：今の様子をまとめてゲストへ
  sendSnapshot() {
    const r = (v) => Math.round(v * 10) / 10;
    this.net.send({
      t: 's',
      f: this.fighters.map(f => [r(f.sprite.x), r(f.sprite.y), f.sprite.frame.name, f.sprite.flipX ? 1 : 0, r(f.sprite.alpha), f.sprite.isTinted ? 1 : 0, f.sprite.visible ? 1 : 0, Math.floor(f.percent), f.stocks]),
      time: this.timeLeft,
      big: [this.bigText.text, this.bigText.alpha, this.bigText.style.color],
      sub: this.subText.text,
      st: this.state,
      ev: this.outbox,
    });
    this.outbox = [];
  }

  // ゲスト：届いた様子を画面に反映し、自分のキーを送る
  guestUpdate() {
    const bits = KEYS.reduce((b, k, i) => b | (this.myKeys[k].isDown ? 1 << i : 0), 0);
    if (bits !== this.lastBits) { this.net.send({ t: 'in', k: bits }); this.lastBits = bits; }
    const m = this.snap;
    if (!m) return;
    m.f.forEach(([x, y, frame, flip, alpha, tint, vis, pct, stocks], i) => {
      const f = this.fighters[i], sp = f.sprite;
      const far = Math.abs(sp.x - x) + Math.abs(sp.y - y) > 60;
      sp.setPosition(far ? x : sp.x + (x - sp.x) * 0.6, far ? y : sp.y + (y - sp.y) * 0.6);
      sp.setFrame(frame).setFlipX(!!flip).setAlpha(alpha).setVisible(!!vis);
      if (tint) sp.setTintFill(0xffffff); else sp.clearTint();
      f.percent = pct; f.stocks = stocks;
    });
    this.timeLeft = m.time;
    this.bigText.setText(m.big[0]).setAlpha(m.big[1]).setColor(m.big[2]);
    this.subText.setText(m.st === 'result' && m.sub ? 'ホストが Enter でもう一度　／　Esc でタイトル' : m.sub);
    if (m.st === 'result' && this.state !== 'result') {
      this.state = 'result';
      this.input.keyboard.once('keydown-ESC', () => { this.net.close(); this.scene.start('title'); });
    }
  }

  startCountdown() {
    this.state = 'countdown';
    for (const f of this.fighters) f.frozen = true;
    const steps = ['3', '2', '1', 'GO!'];
    steps.forEach((t, i) => this.time.delayedCall(i * 700, () => {
      this.bigText.setText(t).setScale(1.6).setAlpha(1);
      this.tweens.add({ targets: this.bigText, scale: 1, duration: 250, ease: 'Back.out' });
      if (t === 'GO!') {
        this.state = 'playing';
        for (const f of this.fighters) f.frozen = false;
        this.tweens.add({ targets: this.bigText, alpha: 0, delay: 500, duration: 300 });
      }
    }));
  }

  ko(f) {
    // 飛んでいった場所で光る
    this.fx({ t: 'ko', x: Phaser.Math.Clamp(f.cx, 8, W - 8), y: Phaser.Math.Clamp(f.cy, 8, H - 8), skin: f.skin });
    f.stocks--;
    if (f.stocks <= 0) {
      f.sprite.setVisible(false); f.frozen = true; f.body.enable = false;
      this.finish();
    } else f.respawn();
  }

  finish() {
    if (this.state === 'result') return;
    this.state = 'result';
    for (const f of this.fighters) f.frozen = true;
    const [a, b] = this.fighters;
    let winner = null;
    if (a.stocks !== b.stocks) winner = a.stocks > b.stocks ? a : b;
    else if (a.percent !== b.percent) winner = a.percent < b.percent ? a : b;
    this.bigText.setAlpha(1).setText(this.timeLeft <= 0 ? 'TIME UP' : 'GAME SET');
    this.time.delayedCall(1200, () => {
      this.bigText.setText(winner ? `${winner.name} の勝ち！` : '引き分け').setColor(winner ? (winner.skin === 'red' ? '#ff8a7a' : '#8ab8ff') : '#ffe680');
      this.subText.setText('Enter でもう一度　／　Esc でタイトル');
      if (this.state !== 'result') return;
      this.input.keyboard.once('keydown-ENTER', () => { if (this.state !== 'result') return; this.net?.send({ t: 'restart' }); this.scene.restart(this.data_); });
      this.input.keyboard.once('keydown-ESC', () => { if (this.state !== 'result') return; this.net?.close(); this.scene.start('title'); });
    });
  }

  update() {
    for (const c of this.clouds) { c.x += c.speed; if (c.x > W + 30) c.x = -30; }
    if (this.mode === 'guest') { this.guestUpdate(); this.drawHud(); return; }
    if (this.mode === 'host' && (this.sendTick = (this.sendTick || 0) + 1) % 2 === 0) this.sendSnapshot();
    // ヒットストップ（当たった瞬間に少し止まる）
    if (this.hitlag > 0) {
      this.hitlag--;
      if (this.hitlag === 0) this.physics.resume();
      this.drawHud();
      return;
    }
    for (const f of this.fighters) f.update();
    if (this.state === 'playing') {
      this.timeLeft -= this.game.loop.delta / 1000;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.finish(); }
    }

    // 当たり判定
    for (const a of this.fighters) {
      const box = a.activeHitbox();
      if (!box) continue;
      for (const d of this.fighters) {
        if (d === a || a.attack.hitTargets.has(d) || d.invincible > 0 || !d.body.enable) continue;
        if (Phaser.Geom.Intersects.RectangleToRectangle(box, new Phaser.Geom.Rectangle(d.body.x, d.body.y, d.body.width, d.body.height))) {
          a.attack.hitTargets.add(d);
          const atk = a.attack.data;
          const power = d.takeHit(a, atk);
          this.hitlag = Math.min(12, 3 + Math.floor(atk.damage / 2));
          this.physics.pause();
          this.fx({ t: 'shake', d: 80 + atk.damage * 6, i: Math.min(0.02, power / 40000) });
        }
      }
    }

    for (const [i, f] of this.fighters.entries()) {
      const x = f.cx, y = f.cy;
      if (f.body.enable && (x < BLAST.left || x > BLAST.right || y < BLAST.top || y > BLAST.bottom)) this.ko(f);
    }
    this.drawHud();
  }

  drawHud() {
    const sec = Math.ceil(this.timeLeft);
    this.timerText.setText(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`).setColor(sec <= 10 ? '#ff6b5a' : '#ffffff');
    for (const [i, f] of this.fighters.entries()) {
      const t = this.percentTexts[i];
      t.setText(`${Math.floor(f.percent)}%`);
      this.stockIcons[i].forEach((icon, n) => icon.setVisible(n < f.stocks));
      t.setColor(f.percent < 50 ? '#ffffff' : f.percent < 100 ? '#ffd27a' : '#ff6b5a');
    }
  }
}
