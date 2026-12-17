import Phaser from 'phaser';
import { ATTACKS, knockbackPower } from './attacks.js';

export const MOVE = {
  runSpeed: 150,
  airSpeed: 130,
  jumpPower: 360,
  airJumps: 1,
};

export class Fighter {
  constructor(scene, x, y, color, keys, name) {
    this.scene = scene;
    this.name = name;
    this.color = color;
    this.spawn = { x, y };
    this.keys = keys;
    this.sprite = scene.add.rectangle(x, y, 14, 22, color);
    scene.physics.add.existing(this.sprite);
    this.body = this.sprite.body;
    this.body.setMaxVelocity(1400, 1400);
    this.airJumpsLeft = MOVE.airJumps;
    this.facing = 1;
    this.percent = 0;
    this.attack = null;   // { data, frame, hitTargets:Set }
    this.hitstun = 0;     // 吹っ飛び中の操作できないフレーム
    this.hitboxGfx = scene.add.rectangle(0, 0, 1, 1, 0xffffff, 0.6).setVisible(false);
    this.eye = scene.add.rectangle(x, y, 3, 3, 0x111111);
  }

  get onGround() { return this.body.blocked.down || this.body.touching.down; }

  chooseAttack() {
    const k = this.keys;
    if (!this.onGround) return k.down.isDown ? 'spike' : 'air';
    if (k.up.isDown) return 'upper';
    if (k.left.isDown || k.right.isDown) return 'smash';
    return 'jab';
  }

  update() {
    const k = this.keys;
    const onGround = this.onGround;
    if (onGround) this.airJumpsLeft = MOVE.airJumps;

    if (this.hitstun > 0) {
      this.hitstun--;
      this.body.setVelocityX(this.body.velocity.x * 0.985); // 空気でゆっくり減速
      this.sprite.setFillStyle(this.hitstun % 4 < 2 ? 0xffffff : this.color);
      this.updateEye();
      return;
    }
    this.sprite.setFillStyle(this.color);

    // 攻撃中は動けない（空中は少しだけ動ける）
    if (this.attack) {
      this.stepAttack();
      if (onGround) this.body.setVelocityX(this.body.velocity.x * 0.8);
      this.updateEye();
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(k.attack)) {
      const name = this.chooseAttack();
      if (k.left.isDown) this.facing = -1;
      if (k.right.isDown) this.facing = 1;
      this.attack = { name, data: ATTACKS[name], frame: 0, hitTargets: new Set() };
      this.updateEye();
      return;
    }

    const speed = onGround ? MOVE.runSpeed : MOVE.airSpeed;
    if (k.left.isDown) { this.body.setVelocityX(-speed); this.facing = -1; }
    else if (k.right.isDown) { this.body.setVelocityX(speed); this.facing = 1; }
    else this.body.setVelocityX(onGround ? 0 : this.body.velocity.x * 0.95);

    if (Phaser.Input.Keyboard.JustDown(k.up)) {
      if (onGround) this.body.setVelocityY(-MOVE.jumpPower);
      else if (this.airJumpsLeft > 0) { this.airJumpsLeft--; this.body.setVelocityY(-MOVE.jumpPower * 0.9); }
    }
    if (k.down.isDown && !onGround && this.body.velocity.y > 0) this.body.setVelocityY(Math.max(this.body.velocity.y, 450));
    this.updateEye();
  }

  updateEye() {
    this.eye.setPosition(this.sprite.x + this.facing * 3, this.sprite.y - 5);
  }

  // 今出ている当たり判定（無ければ null）
  activeHitbox() {
    if (!this.attack) return null;
    const a = this.attack.data, f = this.attack.frame;
    if (f < a.startup || f >= a.startup + a.active) return null;
    const hb = a.hitbox;
    return new Phaser.Geom.Rectangle(this.sprite.x + hb.x * this.facing - hb.w / 2, this.sprite.y + hb.y - hb.h / 2, hb.w, hb.h);
  }

  stepAttack() {
    const a = this.attack.data;
    this.attack.frame++;
    const box = this.activeHitbox();
    if (box) this.hitboxGfx.setPosition(box.centerX, box.centerY).setSize(box.width, box.height).setVisible(true);
    else this.hitboxGfx.setVisible(false);
    if (this.attack.frame >= a.startup + a.active + a.recovery) { this.attack = null; this.hitboxGfx.setVisible(false); }
  }

  // 攻撃を受けた
  takeHit(attacker, attack) {
    this.percent = Math.min(999, this.percent + attack.damage);
    const power = knockbackPower(attack, this.percent);
    const rad = Phaser.Math.DegToRad(attack.angle);
    this.body.setVelocity(Math.cos(rad) * power * attacker.facing, -Math.sin(rad) * power);
    this.hitstun = Math.floor(power / 25);
    this.attack = null;
    this.hitboxGfx.setVisible(false);
    if (this.body.velocity.x !== 0) this.facing = -Math.sign(this.body.velocity.x);
    return power;
  }

  respawn() {
    this.sprite.setPosition(this.spawn.x, this.spawn.y - 60);
    this.body.setVelocity(0, 0);
    this.percent = 0;
    this.hitstun = 0;
    this.attack = null;
    this.hitboxGfx.setVisible(false);
  }
}
