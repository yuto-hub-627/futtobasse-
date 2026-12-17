import Phaser from 'phaser';

// 1人ぶんのキャラ。今は四角だけ（①：移動とジャンプ）
export const MOVE = {
  runSpeed: 150,
  airSpeed: 130,
  jumpPower: 360,
  airJumps: 1, // 空中でもう1回ジャンプできる
};

export class Fighter {
  constructor(scene, x, y, color, keys) {
    this.scene = scene;
    this.spawn = { x, y };
    this.keys = keys;
    this.sprite = scene.add.rectangle(x, y, 14, 22, color);
    scene.physics.add.existing(this.sprite);
    this.body = this.sprite.body;
    this.body.setMaxVelocity(400, 700);
    this.airJumpsLeft = MOVE.airJumps;
    this.facing = 1;
  }

  update() {
    const k = this.keys;
    const onGround = this.body.blocked.down || this.body.touching.down;
    if (onGround) this.airJumpsLeft = MOVE.airJumps;

    const speed = onGround ? MOVE.runSpeed : MOVE.airSpeed;
    if (k.left.isDown) { this.body.setVelocityX(-speed); this.facing = -1; }
    else if (k.right.isDown) { this.body.setVelocityX(speed); this.facing = 1; }
    else this.body.setVelocityX(onGround ? 0 : this.body.velocity.x * 0.95);

    if (Phaser.Input.Keyboard.JustDown(k.up)) {
      if (onGround) this.body.setVelocityY(-MOVE.jumpPower);
      else if (this.airJumpsLeft > 0) { this.airJumpsLeft--; this.body.setVelocityY(-MOVE.jumpPower * 0.9); }
    }
    // 下で早く落ちる
    if (k.down.isDown && !onGround && this.body.velocity.y > 0) this.body.setVelocityY(Math.max(this.body.velocity.y, 450));
  }

  respawn() {
    this.sprite.setPosition(this.spawn.x, this.spawn.y - 60);
    this.body.setVelocity(0, 0);
  }
}
