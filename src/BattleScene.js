import Phaser from 'phaser';
import { Fighter } from './Fighter.js';

const W = 480, H = 270;
const BLAST = { left: -80, right: W + 80, top: -120, bottom: H + 60 }; // ここを越えたら場外

export class BattleScene extends Phaser.Scene {
  constructor() { super('battle'); }

  create() {
    // 足場：真ん中の大きい台＋浮いている台2つ（下から乗れる）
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
      new Fighter(this, W / 2 - 60, 170, 0xe85d4a, kb.addKeys({ up: K.W, left: K.A, down: K.S, right: K.D })),
      new Fighter(this, W / 2 + 60, 170, 0x4a8fe8, kb.addKeys({ up: K.UP, left: K.LEFT, down: K.DOWN, right: K.RIGHT })),
    ];
    for (const f of this.fighters) {
      this.physics.add.collider(f.sprite, this.solids);
      this.physics.add.collider(f.sprite, this.floats, null, () => !f.keys.down.isDown); // 下で台をすり抜ける
    }

    this.add.text(4, 4, '1P: WASD   2P: 矢印', { fontSize: '10px', color: '#ffffff' });
  }

  update() {
    for (const f of this.fighters) {
      f.update();
      const { x, y } = f.sprite;
      if (x < BLAST.left || x > BLAST.right || y < BLAST.top || y > BLAST.bottom) f.respawn();
    }
  }
}
