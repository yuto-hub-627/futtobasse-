import Phaser from 'phaser';
import { Fighter } from './Fighter.js';

const W = 480, H = 270;
const BLAST = { left: -80, right: W + 80, top: -120, bottom: H + 60 }; // ここを越えたら場外

export class BattleScene extends Phaser.Scene {
  constructor() { super('battle'); }

  create() {
    this.solids = this.physics.add.staticGroup();
    this.solids.add(this.add.rectangle(W / 2, 200, 300, 16, 0x6b8f71));
    this.floats = this.physics.add.staticGroup();
    for (const x of [W / 2 - 80, W / 2 + 80]) {
      const p = this.add.rectangle(x, 140, 70, 6, 0xc9b27c);
      this.floats.add(p);
      p.body.checkCollision.down = false;
      p.body.checkCollision.left = false;
      p.body.checkCollision.right = false;
    }

    const kb = this.input.keyboard;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.fighters = [
      new Fighter(this, W / 2 - 60, 170, 0xe85d4a, kb.addKeys({ up: K.W, left: K.A, down: K.S, right: K.D, attack: K.SPACE }), '1P'),
      new Fighter(this, W / 2 + 60, 170, 0x4a8fe8, kb.addKeys({ up: K.UP, left: K.LEFT, down: K.DOWN, right: K.RIGHT, attack: K.ENTER }), '2P'),
    ];
    for (const f of this.fighters) {
      this.physics.add.collider(f.sprite, this.solids);
      this.physics.add.collider(f.sprite, this.floats, null, () => !f.keys.down.isDown && f.body.velocity.y >= 0);
    }

    this.add.text(4, 4, '1P: WASD＋Space   2P: 矢印＋Enter', { fontSize: '10px', color: '#ffffff' });
    this.percentTexts = this.fighters.map((f, i) =>
      this.add.text(W / 2 + (i === 0 ? -90 : 50), 236, '', { fontSize: '20px', color: '#ffffff', fontStyle: 'bold' }));
    this.hitlag = 0;
  }

  update() {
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
        if (Phaser.Geom.Intersects.RectangleToRectangle(box, d.sprite.getBounds())) {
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
      const { x, y } = f.sprite;
      if (x < BLAST.left || x > BLAST.right || y < BLAST.top || y > BLAST.bottom) f.respawn();
      const t = this.percentTexts[i];
      t.setText(`${f.name} ${Math.floor(f.percent)}%`);
      t.setColor(f.percent < 50 ? '#ffffff' : f.percent < 100 ? '#ffd27a' : '#ff6b5a');
    }
  }
}
