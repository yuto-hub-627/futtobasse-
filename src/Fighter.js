import Phaser from 'phaser';
import { ATTACKS, knockbackPower } from './attacks.js';

// スプライトシートのコマ番号（tools/make_sprites.py の FRAMES と同じ順）
export const FRAME = Object.fromEntries(['idle0','idle1','walk0','walk1','walk2','walk3','jump','fall','jab','smash0','smash1','upper','air','spike','hurt'].map((n, i) => [n, i]));

export const MOVE = {
  runSpeed: 150,
  airSpeed: 130,
  jumpPower: 360,
  airJumps: 1,
};

export class Fighter {
  constructor(scene, x, y, skin, keys, name) {
    this.scene = scene;
    this.name = name;
    this.skin = skin; // 'red' | 'blue'
    this.spawn = { x, y };
    this.keys = keys;
    this.sprite = scene.physics.add.sprite(x, y, 'snow-' + skin, 0);
    this.body = this.sprite.body;
    this.body.setSize(16, 28);
    this.body.setMaxVelocity(1400, 1400);
    this.airJumpsLeft = MOVE.airJumps;
    this.facing = 1;
    this.percent = 0;
    this.stocks = 3;
    this.invincible = 0;  // 復帰直後の無敵フレーム
    this.frozen = false;  // カウントダウン中・試合後は動けない
    this.attack = null;   // { data, frame, hitTargets:Set }
    this.hitstun = 0;     // 吹っ飛び中の操作できないフレーム
    this.hitboxGfx = scene.add.rectangle(0, 0, 1, 1, 0xffffff, 0.45).setVisible(false).setDepth(5);
    this.showHitbox = false; // true で当たり判定を白い四角で見せる
    this.updateEye();
  }

  // 体の中心（絵の中心とは少しずれる）
  get cx() { return this.body.center.x; }
  get cy() { return this.body.center.y; }

  get onGround() { return this.body.blocked.down || this.body.touching.down; }

  chooseAttack() {
    const k = this.keys;
    if (!this.onGround) return k.down.isDown ? 'spike' : 'air';
    if (k.up.isDown) return 'upper';
    if (k.left.isDown || k.right.isDown) return 'smash';
    return 'jab';
  }

  update() {
    if (this.invincible > 0) { this.invincible--; this.sprite.setAlpha(this.invincible % 8 < 4 ? 0.4 : 1); }
    else this.sprite.setAlpha(1);
    if (this.frozen) { if (this.onGround) this.body.setVelocityX(0); this.updateEye(); return; }
    const k = this.keys;
    const onGround = this.onGround;
    if (onGround) this.airJumpsLeft = MOVE.airJumps;

    if (this.hitstun > 0) {
      this.hitstun--;
      this.body.setVelocityX(this.body.velocity.x * 0.985); // 空気でゆっくり減速
      if (this.hitstun % 4 < 2) this.sprite.setTintFill(0xffffff); else this.sprite.clearTint();
      this.updateEye();
      return;
    }
    this.sprite.clearTint();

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

  // 向きとコマを決める（名前は前の版の名残）
  updateEye() {
    const flip = this.facing < 0;
    this.sprite.setFlipX(flip);
    this.body.setOffset(flip ? 16 : 8, 9);
    this.sprite.setFrame(this.pickFrame());
  }

  pickFrame() {
    const F = FRAME;
    if (this.hitstun > 0) return F.hurt;
    if (this.attack) {
      const a = this.attack;
      if (a.name === 'smash') return a.frame < a.data.startup ? F.smash0 : F.smash1;
      if (a.frame < a.data.startup) return F.idle0;
      return F[a.name];
    }
    if (!this.onGround) return this.body.velocity.y < 0 ? F.jump : F.fall;
    const t = this.scene.time.now;
    if (Math.abs(this.body.velocity.x) > 10) return F.walk0 + Math.floor(t / 110) % 4;
    return F.idle0 + Math.floor(t / 500) % 2;
  }

  // 今出ている当たり判定（無ければ null）
  activeHitbox() {
    if (!this.attack) return null;
    const a = this.attack.data, f = this.attack.frame;
    if (f < a.startup || f >= a.startup + a.active) return null;
    const hb = a.hitbox;
    return new Phaser.Geom.Rectangle(this.cx + hb.x * this.facing - hb.w / 2, this.cy + hb.y - hb.h / 2, hb.w, hb.h);
  }

  stepAttack() {
    const a = this.attack.data;
    this.attack.frame++;
    const box = this.activeHitbox();
    if (box && this.showHitbox) this.hitboxGfx.setPosition(box.centerX, box.centerY).setSize(box.width, box.height).setVisible(true);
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
    this.sprite.setPosition(this.scene.scale.width / 2, -10);
    this.invincible = 120;
    this.sprite.clearTint();
    this.body.setVelocity(0, 0);
    this.percent = 0;
    this.hitstun = 0;
    this.attack = null;
    this.hitboxGfx.setVisible(false);
  }
}
