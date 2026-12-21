import { W, groundY, leftEdge, rightEdge } from './stage.js'
import { snowman } from './characters/snowman.js'
import frames from './characters/frames.json' with { type: 'json' }

export class Fighter {
  constructor(scene, x, y, skin, pad, name, stats = snowman) {
    Object.assign(this, { scene, skin, pad, name, stats, stocks:3, facing:1 })
    this.sprite = scene.physics.add.sprite(x,y,'snow-' + skin,0)
    this.body = this.sprite.body
    this.body.setSize(16,28).setMaxVelocity(1400,1400)
    this.reset()
    this.updateEye()
  }

  reset() {
    this.release()
    this.body.setAllowGravity(true).setVelocity(0,0)
    this.attack = this.dodge = null
    this.guard = this.helpless = this.crouch = false
    this.crouchDepth = 0
    this.running = 0
    this.turnUntil = this.dropWait = 0
    this.ledge = this.lastLedge = this.squat = this.drop = 0
    this.percent = this.hitstun = this.invincible = this.dizzy = 0
    this.shield = this.stats.shield
    this.land()
  }

  land() {
    this.airJumps = this.stats.jumps
    this.usedRush = this.usedDodge = this.helpless = false
    this.lastLedge = 0
  }

  respawn() {
    this.reset()
    this.body.reset(W / 2,-10)
    this.invincible = 120
    this.sprite.clearTint()
  }

  get cx() { return this.body.center.x }
  get cy() { return this.body.center.y }
  // 床との接触は維持し、やられ判定だけ足元から縮める。
  get hurtHeight() { return this.body.height - 11 * this.crouchDepth / 2 }
  get hurtY() { return this.cy + (this.body.height - this.hurtHeight) / 2 }
  get onGround() { return this.body.blocked.down || this.body.touching.down }
  get immune() { return this.invincible > 0 || this.dodge?.safe > 0 }
  get barrier() { return this.guard ? 9 + 11 * this.shield / this.stats.shield : 0 }

  update() {
    this.pad.step()
    if (this.frozen) return
    if (this.invincible) this.invincible--
    if (this.drop) this.drop--
    if (!this.guard) this.shield = Math.min(this.stats.shield,this.shield + this.stats.regen)
    this.control()
    this.updateEye()
  }

  control() {
    const k = this.pad, p = k.press, x = k.x, b = this.body, s = this.stats
    const ground = this.onGround
    // 通常操作が続いたときだけ台降りの予約を引き継ぐ。
    const dropWait = ground && b.bottom < groundY - 1 ? this.dropWait : 0
    this.dropWait = 0
    if (!ground) this.turnUntil = 0
    this.guard = this.crouch = false
    if (this.heldBy) return
    if (this.ledge) return this.hang()
    if (ground) this.land()
    if (this.hitstun) {
      this.hitstun--
      return b.setVelocityX(b.velocity.x * 0.985)
    }
    if (this.dizzy) {
      this.dizzy--
      return b.setVelocityX(0)
    }
    if (this.holding) return this.hold()
    if (this.dodge) {
      const d = this.dodge
      if (d.safe) d.safe--
      if (!d.safe) b.setVelocityX(0)
      if (--d.left <= 0) this.dodge = null
      return
    }
    if (!ground && b.velocity.y >= 0 && !this.attack?.data.fall && !this.attack?.data.landing) {
      if (p.down) b.setVelocityY(s.fastFall)
    }
    if (!ground && b.velocity.y >= 0 && !this.attack) {
      const edge = this.cx < W / 2 ? leftEdge : rightEdge
      if (edge !== this.lastLedge && Math.abs(this.cx-edge) <= 13 &&
          this.cy >= groundY - 12 && this.cy <= groundY + 17 && !k.active('down')) {
        this.lastLedge = this.ledge = edge
        this.facing = edge === leftEdge ? 1 : -1
        b.reset(edge - this.facing * 14, groundY + 5)
        b.setAllowGravity(false)
        this.invincible = s.ledgeGrace
        return
      }
    }
    if (this.attack) {
      this.stepAttack()
      if (this.attack) return
    }
    if (this.helpless) return b.setVelocityX(x*s.air)
    if (ground && p.jump && !this.squat) this.squat = s.squat + 1
    if (this.squat) {
      b.setVelocityX(0)
      if (p.special || p.attack) {
        this.squat = 0
        return this.start(p.special ? 'rise' : this.normal())
      }
      if (!--this.squat) b.setVelocity(x*s.air,k.down.jump ? -s.jump : -s.short)
      return
    }
    if (ground && k.active('guard')) {
      b.setVelocityX(0)
      if (p.attack) return this.start('grab')
      if (p.left || p.right || p.down) return this.evade(p.down ? 'spot' : 'roll',x)
      this.guard = true
      return
    }
    if (!ground && p.guard && !this.usedDodge) {
      this.usedDodge = true
      return this.evade('air',x)
    }
    const up = k.active('up'), low = k.active('down') || dropWait > 0
    const side = x < 0 ? 'left' : 'right'
    // 連続入力なら即座に走り、単押しは歩きから走りに移る
    if (!ground || !x) this.running = 0
    else if (p[side]) this.running = k.double[side] ? x : 0
    const run = x && (this.running === x || k.age(side) >= 13)
    if (x && (p.special || (ground && !p.attack))) {
      if (ground && x !== this.facing) this.turnUntil = k.tick + 4
      this.facing = x
    }
    if (p.special) {
      if (up) return this.start('rise')
      if (low) return this.start(ground ? 'slam' : 'dive')
      if (!x) return this.start('snow')
      if (ground || !this.usedRush) {
        if (!ground) this.usedRush = true
        return this.start('rush')
      }
    }
    if (p.attack) return this.start(dropWait ? 'low' : this.normal())
    if (ground && p.down && b.bottom < groundY - 1) {
      this.dropWait = 3
    } else if (dropWait > 1) {
      this.dropWait = dropWait - 1
    } else if (dropWait) {
      this.drop = 12
      b.setVelocityY(100)
    }
    this.crouch = ground && low
    // 吹っ飛びの硬直が解けた瞬間に横の勢いが消えないようにする
    const airSpeed = x ? x*s.air : b.velocity.x * 0.95
    b.setVelocityX(ground ? (low ? 0 : x*(run ? s.run : s.walk)) : airSpeed)
    if (!ground && p.jump && this.airJumps > 0) {
      this.airJumps--
      b.setVelocityY(-s.airJump)
    }
  }

  normal() {
    const dir = this.pad.attackDirection
    const x = (dir >> 1 & 1) - (dir & 1)
    const ground = this.onGround
    if (dir & 4) return ground ? 'up' : 'upAir'
    if (dir & 8) return ground ? 'low' : 'downAir'
    // 少し先に振り向いていても、横攻撃は元の向きで後ろに出す。
    if (ground && this.pad.tick <= this.turnUntil && (!x || x === this.facing)) {
      this.facing = -this.facing
      return 'back'
    }
    if (!x) return ground ? 'jab' : 'neutralAir'
    if (x === this.facing) return ground ? 'side' : 'frontAir'
    return ground ? 'back' : 'backAir'
  }

  hang() {
    const k = this.pad, edge = this.ledge
    if (k.press.jump || k.press.up) {
      this.body.reset(edge + this.facing*18, groundY - 18)
      this.helpless = false
    } else if (!k.press.down && k.x !== -this.facing) return
    this.ledge = 0
    this.body.setAllowGravity(true)
  }

  evade(type,x) {
    const [safe,lag,speed] = this.stats.dodge[type]
    this.dodge = { safe, left:safe+lag, type }
    this.body.setVelocityX(speed*x)
  }

  start(name) {
    const data = this.stats.moves[name]
    this.attack = { name, data, frame:0, hit:false }
    if (data.lift) {
      this.body.setVelocity(this.pad.x*this.stats.air,-data.lift)
      this.helpless = true
    } else if (data.fall) this.body.setVelocity(0,data.fall)
    else if (data.speed) this.body.setVelocityX(this.facing*data.speed)
    else if (this.onGround) this.body.setVelocityX(0)
  }

  stepAttack() {
    const a = this.attack, m = a.data, k = this.pad
    if (m.landing && this.onGround && !a.landed) {
      a.landed = true
      a.frame = m.startup + m.active
      this.body.setVelocityX(0)
      return
    }
    if (m.fall) {
      if (this.onGround) {
        this.start('slam')
        this.attack.frame = this.attack.data.startup
        this.scene.shoot(this,'wave')
      }
      return
    }
    if (m.next && k.press.attack) a.chain = true
    a.frame++
    if (a.frame === m.startup && m.shot) this.scene.shoot(this,m.shot)
    if (a.frame >= m.startup + m.active) {
      if (m.speed || m.reach) this.body.setVelocityX(0)
      if (a.chain) return this.start(m.next)
      if (a.frame >= m.startup + m.active + (a.landed ? m.landing : m.recovery)) this.attack = null
    }
  }

  grab(target) {
    this.attack = target.attack = null
    target.guard = false
    target.squat = 0
    target.heldBy = this
    this.holding = target
    this.remaining = this.stats.hold
    this.pummel = 0
    target.body.setAllowGravity(false).setVelocity(0,0)
    target.body.reset(this.sprite.x + this.facing*14,this.sprite.y)
  }

  release() {
    if (this.heldBy) return this.heldBy.release()
    if (!this.holding) return
    this.holding.heldBy = null
    this.holding.body.setAllowGravity(true)
    this.holding = null
  }

  hold() {
    const k = this.pad, p = k.press, target = this.holding
    if (--this.remaining <= 0) return this.release()
    if (this.pummel) this.pummel--
    if (p.up || p.down || p.left || p.right) {
      const name = p.up ? 'toss' : p.down ? 'bounce' : k.x === this.facing ? 'forward' : 'backward'
      this.release()
      this.start(name)
      this.scene.strike(this,target,this.attack.data,this.facing,false)
    } else if (p.attack && !this.pummel) {
      this.pummel = this.stats.pummelDelay
      target.percent = Math.min(999,target.percent + this.stats.moves.pummel.damage)
    }
  }

  takeHit(m,dir) {
    if (this.guard) {
      this.shield = Math.max(0,this.shield-m.damage)
      if (!this.shield) { this.guard = false; this.dizzy = this.stats.dizzy }
      return 0
    }
    this.release()
    this.body.setAllowGravity(true)
    this.ledge = this.squat = this.dizzy = 0
    this.attack = this.dodge = null
    this.percent = Math.min(999,this.percent+m.damage)
    const power = (m.base + this.percent*m.growth)*100/this.stats.weight
    const rad = m.angle*Math.PI/180
    this.body.setVelocity(Math.cos(rad)*power*dir,-Math.sin(rad)*power)
    this.hitstun = Math.max(4,Math.floor(power/23))
    return power
  }

  updateEye() {
    const a = this.attack, t = this.pad.tick
    let pose = t%60 < 30 ? 'idle0' : 'idle1'
    if (this.hitstun || this.heldBy) pose = 'hurt'
    else if (this.ledge) pose = 'ledge'
    else if (this.dizzy) pose = 'dizzy'
    else if (this.holding) pose = this.pummel ? 'jab' : 'grab'
    else if (this.guard) pose = 'guard'
    else if (this.dodge || this.squat) pose = 'squat'
    else if (a) {
      const {startup,active,recovery,pose:key,fall} = a.data
      const lag = a.frame - startup - active
      if (frames[key+'0'] !== undefined) {
        const phase = a.frame < startup ? 0 : lag < 0 ? 1 : lag < (a.landed ? a.data.landing : recovery)/2 ? 2 : 3
        pose = key + phase
      } else pose = a.frame < startup && !fall ? 'windup' : key
    }
    else if (this.helpless) pose = 'helpless'
    else if (!this.onGround) pose = this.body.velocity.y < 0 ? 'jump' : 'fall'
    else if (Math.abs(this.body.velocity.x)>10) pose = 'walk'+(Math.floor(t/6)%4)
    if (pose.startsWith('idle') || pose.startsWith('walk')) {
      this.crouchDepth = this.crouch ? Math.min(2,this.crouchDepth+1) : Math.max(0,this.crouchDepth-1)
      if (this.crouchDepth) pose = this.crouchDepth === 2 ? 'crouch' : 'halfCrouch'
    } else this.crouchDepth = 0
    const roll = a?.name === 'neutralAir' ? (a.frame-a.data.startup)/a.data.active : 0
    const spin = a?.data.spin || this.dodge?.type === 'roll'
    this.sprite.setFrame(frames[pose]).setFlipX(this.facing < 0)
      .setAngle(roll > 0 && roll < 1 ? roll*360*this.facing : spin ? t*30*this.facing : this.dizzy ? Math.sin(t/5)*14 : 0)
      .setAlpha(this.immune && t%8 < 4 ? 0.45 : 1)
    if (this.hitstun%4 >= 2) this.sprite.setTintFill(0xffffff)
    else this.sprite.clearTint()
    this.body.setOffset(this.facing < 0 ? 16 : 8,9)
  }
}
