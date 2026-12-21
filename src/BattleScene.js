import { Cpu } from './cpu.js';
import Phaser from 'phaser';
import { Fighter } from './Fighter.js';
import { colors, spawn, winnerOf, playBots } from './lobby.js';
import { Pad, gamepadBits } from './input.js';
import { combat } from './attacks.js';

import { W, H, groundY, leftEdge, rightEdge, platforms } from './stage.js';
const GAME_SECONDS = 180;
const BLAST = { left: -80, right: W + 80, top: -120, bottom: H + 60 }; // ここを越えたら場外

export class BattleScene extends Phaser.Scene {
  constructor() { super('battle'); }

  preload() {
    for (const c of Object.keys(colors)) this.load.spritesheet('fx-'+c, `assets/fx-${c}.png`, { frameWidth:80, frameHeight:80 });
    this.load.image('island', 'assets/island.png');
    this.load.image('platform', 'assets/platform.png');
    this.load.image('cloud', 'assets/cloud.png');
  }

  // data.mode: 'local'（1台）| 'host'（部屋を作った側・1P）| 'guest'（部屋に入った側・2P）
  create(data = {}) {
    this.mode = data.mode || 'local';
    this.net = data.net || null;
    this.data_ = data;
    this.outbox = []; // ホストからゲストへ送る演出
    // 空（上が濃い青→下が明るい）と流れる雲
    // 画面に世界全体が収まる倍率に合わせる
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
    this.clouds = [[60, 60, 0.06], [300, 105, 0.1], [540, 45, 0.04], [450, 165, 0.12]].map(([x, y, v]) =>
      Object.assign(this.add.image(x, y, 'cloud').setAlpha(0.8), { speed: v }));

    // 空に浮かぶ島（上の面に立てる）
    this.add.image(W / 2, groundY, 'island').setOrigin(0.5, 0);
    this.solids = this.physics.add.staticGroup();
    const ground = this.add.rectangle(W / 2, groundY + 8, rightEdge - leftEdge, 16).setVisible(false);
    this.solids.add(ground);
    this.floats = this.physics.add.staticGroup();
    for (const [x, y] of platforms) {
      const p = this.add.image(x, y, 'platform');
      this.floats.add(p);
      p.body.setSize(p.width - 2, 6).setOffset(1, 0);
      p.body.checkCollision.down = false;
      p.body.checkCollision.left = false;
      p.body.checkCollision.right = false;
    }

    Object.assign(this, combat);
    this.shots = [];
    this.projectiles = [];
    this.sparks = [];
    this.effects = this.add.graphics().setDepth(5);
    this.showHitbox = new URLSearchParams(location.search).get('hitbox') === '1';
    this.visuals = { shots:[], shields:[], boxes:[] };
    this.lastBits = this.snap = null;
    const players = data.players ?? [
      { skin:'red', keyboard:0, name:this.mode === 'host' ? 'あなた' : '1P' },
      { skin:'blue', name:this.mode === 'guest' ? 'あなた' : '2P' },
    ];
    this.fighters = players.map((p,i) => {
      const [x,y] = spawn(i);
      const f = new Fighter(this,x,y,p.skin,new Pad(this,p.keyboard),p.name);
      if (p.type === 'cpu') f.cpu = new Cpu(p.level);
      f.gamepad = p.pad;
      if (x > W/2) { f.facing = -1; f.updateEye(); }
      return f;
    });
    this.myKeys = this.fighters[0].pad;
    for (const f of this.fighters) {
      this.physics.add.collider(f.sprite, this.solids);
      this.physics.add.collider(f.sprite, this.floats, null, () => !f.drop && f.body.velocity.y >= 0);
    }

    const label = this.add.text(4, 4, this.mode === 'local' ? players.length + '人対戦' : `部屋 ${this.net.code}　1P のキー設定`, { fontFamily: 'DotGothic16', resolution: 4, fontSize: '10px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 2 });
    // 画面下の％とストック
    const names = [];
    this.percentTexts = [];
    this.stockIcons = [];
    this.fighters.forEach((f, i) => {
      const x = this.net ? W / 2 + (i === 0 ? -1 : 1) * W * 7 / 48 : W * (i + 0.5) / players.length;
      names[i] = this.add.text(x, H - 42, f.name, { fontFamily: 'DotGothic16', resolution: 4, fontSize: '10px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 2 }).setOrigin(0.5);
      if (!this.net) names[i].setColor(colors[f.skin]);
      this.percentTexts.push(this.add.text(x, H - 26, '', { fontFamily: 'DotGothic16', resolution: 4, fontSize: '20px', color: '#ffffff', fontStyle: 'bold', stroke: '#1e1e2e', strokeThickness: 2 }).setOrigin(0.5));
      this.stockIcons.push([0, 1, 2].map(n => this.add.image(x - 12 + n * 12, H - 8, 'snow-' + f.skin, 0).setScale(0.35).setCrop(4, 6, 32, 20)));
    });
    this.timerText = this.add.text(W / 2, Math.round(H / 20), '', { fontFamily: 'DotGothic16', resolution: 4, fontSize: '16px', fontStyle: 'bold', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 2 }).setOrigin(0.5);
    this.bigText = this.add.text(W / 2, H / 3, '', { fontFamily: 'DotGothic16', resolution: 4, fontSize: '40px', fontStyle: 'bold', color: '#ffe680', stroke: '#1e1e2e', strokeThickness: 5 }).setOrigin(0.5).setDepth(10);
    this.subText = this.add.text(W / 2, H / 3 + 40, '', { fontFamily: 'DotGothic16', resolution: 4, fontSize: '12px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 2 }).setOrigin(0.5).setDepth(10);
    this.subText.setBackgroundColor('rgba(15, 22, 42, 0.65)').setPadding(8, 3);
    // HUD は別カメラで描き、画面の揺れから切り離す。
    const hud = this.add.container(0, 0, [label, ...names, ...this.percentTexts,
      ...this.stockIcons.flat(), this.timerText, this.bigText, this.subText]);
    cam.ignore(hud);
    const ui = this.cameras.add();
    ui.ignore(this.children.list.filter(obj => obj !== hud));
    const ignoreEffect = obj => ui.ignore(obj);
    this.events.on('addedtoscene', ignoreEffect);
    const layout = () => {
      const { width, height } = this.scale;
      const zoom = Math.min(width / W, height / H);
      hud.setScale(zoom).setPosition((width - W * zoom) / 2, height - H * zoom);
      if (!this.net) names.forEach((name,i) => {
        const x = (width*(i+0.5)/names.length-hud.x)/zoom;
        name.x = this.percentTexts[i].x = x;
        this.stockIcons[i].forEach((icon,j) => icon.x = x+(j-1)*12);
      });
      label.setPosition(6 - hud.x / zoom, 6 - hud.y / zoom);
      this.timerText.y = 20 - hud.y / zoom;
      this.bigText.y = (height / 3 - hud.y) / zoom;
      this.subText.y = this.bigText.y + 40;
    };
    layout();
    this.scale.on('resize', layout);
    this.events.once('shutdown', () => {
      this.events.off('addedtoscene', ignoreEffect);
      this.scale.off('resize', layout);
    });
    this.hitlag = 0;
    this.timeLeft = GAME_SECONDS;
    this.physics.resume();
    if (this.mode === 'host' || this.mode === 'guest') this.setupNet();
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
      net.on('in', m => this.fighters[1].pad.receive(m.k, m.p, m.direction));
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
        const p = this.add.rectangle(e.x, e.y, 4, 4, i % 2 ? 0xffffff : parseInt(colors[e.skin].slice(1),16)).setDepth(8);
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
      f: this.fighters.map(f => [r(f.sprite.x), r(f.sprite.y), f.sprite.frame.name, f.sprite.flipX ? 1 : 0, r(f.sprite.alpha), f.sprite.isTinted ? 1 : 0, f.sprite.visible ? 1 : 0, Math.floor(f.percent), f.stocks, f.sprite.angle]),
      visuals: this.visuals,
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
    const pad = this.myKeys;
    const k = pad.bits(pad.held), p = pad.bits(pad.pending);
    if (k !== this.lastBits || p) {
      this.net.send({ t:'in', k, p, direction:pad.attackDirection });
      this.lastBits = k;
      pad.pending = 0;
    }
    const m = this.snap;
    if (!m) return;
    m.f.forEach(([x, y, frame, flip, alpha, tint, vis, pct, stocks, angle], i) => {
      const f = this.fighters[i], sp = f.sprite;
      const far = Math.abs(sp.x - x) + Math.abs(sp.y - y) > 60;
      sp.setPosition(far ? x : sp.x + (x - sp.x) * 0.6, far ? y : sp.y + (y - sp.y) * 0.6);
      sp.setAngle(angle).setFrame(frame).setFlipX(!!flip).setAlpha(alpha).setVisible(!!vis);
      if (tint) sp.setTintFill(0xffffff); else sp.clearTint();
      f.percent = pct; f.stocks = stocks;
    });
    this.drawCombat(m.visuals.shots,m.visuals.shields,m.visuals.boxes,m.visuals.flashes);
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
    f.release();
    f.stocks--;
    if (f.stocks <= 0) {
      f.sprite.setVisible(false); f.frozen = true; f.body.enable = false;
    } else f.respawn();
  }

  finish() {
    if (this.state === 'result') return;
    this.state = 'result';
    for (const f of this.fighters) f.frozen = true;
    const winner = winnerOf(this.fighters);
    this.bigText.setAlpha(1).setText(this.timeLeft <= 0 ? 'TIME UP' : 'GAME SET');
    this.time.delayedCall(1200, () => {
      const winColor = this.net ? (winner?.skin === 'red' ? '#ff8a7a' : '#8ab8ff') : colors[winner?.skin];
      this.bigText.setText(winner ? `${winner.name} の勝ち！` : '引き分け').setColor(winner ? winColor : '#ffe680');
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
    for (const f of this.fighters) {
      if (f.gamepad === undefined) continue;
      const bits = gamepadBits(this.input.gamepad?.getPad(f.gamepad));
      f.pad.receive(bits,bits & ~f.pad.held);
    }
    if (this.state === 'playing') playBots(this.fighters);
    for (const f of this.fighters) f.update();
    if (this.state === 'playing') {
      this.timeLeft -= this.game.loop.delta / 1000;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.finish(); }
    }

    if (this.state !== 'playing') { this.drawHud(); return; }
    this.collisions();
    for (const f of this.fighters) {
      const x = f.cx, y = f.cy;
      if (f.body.enable && (x < BLAST.left || x > BLAST.right || y < BLAST.top || y > BLAST.bottom)) this.ko(f);
    }
    if (this.fighters.filter(f => f.stocks > 0).length <= 1) this.finish();
    this.drawHud();
  }

  drawHud() {
    this.subText.setVisible(!!this.subText.text);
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
