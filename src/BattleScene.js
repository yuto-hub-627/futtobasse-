import Phaser from 'phaser';
import { Fighter } from './Fighter.js';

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

  create() {
    // 空（上が濃い青→下が明るい）と流れる雲
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x3d6fc4, 0x3d6fc4, 0x9cc8f0, 0x9cc8f0, 1);
    sky.fillRect(0, 0, W, H);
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
    this.fighters = [
      new Fighter(this, W / 2 - 60, 160, 'red', kb.addKeys({ up: K.W, left: K.A, down: K.S, right: K.D, attack: K.SPACE }), '1P'),
      new Fighter(this, W / 2 + 60, 160, 'blue', kb.addKeys({ up: K.UP, left: K.LEFT, down: K.DOWN, right: K.RIGHT, attack: K.ENTER }), '2P'),
    ];
    this.fighters[1].facing = -1; this.fighters[1].updateEye();
    for (const f of this.fighters) {
      this.physics.add.collider(f.sprite, this.solids);
      this.physics.add.collider(f.sprite, this.floats, null, () => !f.keys.down.isDown && f.body.velocity.y >= 0);
    }

    this.add.text(4, 4, '1P: WASD＋Space   2P: 矢印＋Enter', { fontSize: '10px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 3 });
    // 画面下の％とストック
    this.percentTexts = [];
    this.stockIcons = [];
    this.fighters.forEach((f, i) => {
      const x = W / 2 + (i === 0 ? -70 : 70);
      this.add.text(x, 228, f.name, { fontSize: '10px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 3 }).setOrigin(0.5);
      this.percentTexts.push(this.add.text(x, 244, '', { fontSize: '20px', color: '#ffffff', fontStyle: 'bold', stroke: '#1e1e2e', strokeThickness: 4 }).setOrigin(0.5));
      this.stockIcons.push([0, 1, 2].map(n => this.add.image(x - 12 + n * 12, 262, 'snow-' + f.skin, 0).setScale(0.35).setCrop(4, 6, 32, 20)));
    });
    this.timerText = this.add.text(W / 2, 14, '', { fontSize: '16px', fontStyle: 'bold', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 4 }).setOrigin(0.5);
    this.bigText = this.add.text(W / 2, 90, '', { fontSize: '40px', fontStyle: 'bold', color: '#ffe680', stroke: '#1e1e2e', strokeThickness: 8 }).setOrigin(0.5).setDepth(10);
    this.subText = this.add.text(W / 2, 130, '', { fontSize: '12px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 4 }).setOrigin(0.5).setDepth(10);
    this.hitlag = 0;
    this.timeLeft = GAME_SECONDS;
    this.startCountdown();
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
    const x = Phaser.Math.Clamp(f.cx, 8, W - 8), y = Phaser.Math.Clamp(f.cy, 8, H - 8);
    for (let i = 0; i < 14; i++) {
      const p = this.add.rectangle(x, y, 4, 4, i % 2 ? 0xffffff : (f.skin === 'red' ? 0xe23c3c : 0x3c78e6)).setDepth(8);
      const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 50;
      this.tweens.add({ targets: p, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, duration: 500, onComplete: () => p.destroy() });
    }
    this.cameras.main.shake(250, 0.015);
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
      this.input.keyboard.once('keydown-ENTER', () => this.scene.restart());
      this.input.keyboard.once('keydown-ESC', () => this.scene.start('title'));
    });
  }

  update() {
    for (const c of this.clouds) { c.x += c.speed; if (c.x > W + 30) c.x = -30; }
    // ヒットストップ（当たった瞬間に少し止まる）
    if (this.hitlag > 0) {
      this.hitlag--;
      if (this.hitlag === 0) this.physics.resume();
      return;
    }
    for (const f of this.fighters) f.update();
    if (this.state === 'playing') {
      this.timeLeft -= this.game.loop.delta / 1000;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.finish(); }
    }
    const t = Math.ceil(this.timeLeft);
    this.timerText.setText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`).setColor(t <= 10 ? '#ff6b5a' : '#ffffff');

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
          this.cameras.main.shake(80 + atk.damage * 6, Math.min(0.02, power / 40000));
        }
      }
    }

    for (const [i, f] of this.fighters.entries()) {
      const x = f.cx, y = f.cy;
      if (f.body.enable && (x < BLAST.left || x > BLAST.right || y < BLAST.top || y > BLAST.bottom)) this.ko(f);
      const t = this.percentTexts[i];
      t.setText(`${Math.floor(f.percent)}%`);
      this.stockIcons[i].forEach((icon, n) => icon.setVisible(n < f.stocks));
      t.setColor(f.percent < 50 ? '#ffffff' : f.percent < 100 ? '#ffd27a' : '#ff6b5a');
    }
  }
}
