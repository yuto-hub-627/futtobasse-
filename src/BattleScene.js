import Phaser from 'phaser';
import { Fighter } from './Fighter.js';

const W = 480, H = 270;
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
    this.percentTexts = this.fighters.map((f, i) =>
      this.add.text(W / 2 + (i === 0 ? -90 : 50), 236, '', { fontSize: '20px', color: '#ffffff', fontStyle: 'bold', stroke: '#1e1e2e', strokeThickness: 4 }));
    this.hitlag = 0;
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

    // 当たり判定
    for (const a of this.fighters) {
      const box = a.activeHitbox();
      if (!box) continue;
      for (const d of this.fighters) {
        if (d === a || a.attack.hitTargets.has(d)) continue;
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
      if (x < BLAST.left || x > BLAST.right || y < BLAST.top || y > BLAST.bottom) f.respawn();
      const t = this.percentTexts[i];
      t.setText(`${f.name} ${Math.floor(f.percent)}%`);
      t.setColor(f.percent < 50 ? '#ffffff' : f.percent < 100 ? '#ffd27a' : '#ff6b5a');
    }
  }
}
