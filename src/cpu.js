import { actions } from './input.js'
import { groundY, leftEdge, rightEdge, platforms, W } from './stage.js'

export const levels = [
  { name:'よわい', delay:25, miss:0.42, defend:0.03, chain:0.12, recover:16 },
  { name:'ふつう', delay:12, miss:0.18, defend:0.38, chain:0.55, recover:5 },
  { name:'つよい', delay:5, miss:0.04, defend:0.83, chain:0.95, recover:0 },
]
const { left,right,up,down,jump,attack,special,guard } =
  Object.fromEntries(actions.map((name,i) => [name,1 << i]))
const horizontal = x => x < 0 ? left : right
const [west,east,top] = platforms

export class Cpu {
  constructor(level, seed = Math.random()*2**32) {
    this.level = levels[level]
    this.seed = seed >>> 0
    this.history = []
    this.wait = this.block = 0
  }

  chance(p) {
    this.seed = (Math.imul(1664525,this.seed) + 1013904223) >>> 0
    return this.seed / 2**32 < p
  }

  play(me,other) {
    // 相手の画面上の状態だけを遅らせる。キー入力は参照しない。
    const a = other.attack
    this.history.push({ x:other.cx, y:other.cy, percent:other.percent, guard:other.guard,
      onTop:other.onGround && Math.abs(other.body.bottom-top[1]) < 8,
      threat:a && a.frame < a.data.startup + a.data.active ? a : null })
    const target = this.history.length > this.level.delay ? this.history.shift() : null
    const held = this.choose(me,target)
    me.pad.receive(held,held & ~me.pad.held)
  }

  choose(f,t) {
    // 地面から上段へは二段ジャンプでも届かない。着地まで同じ中継先を狙う。
    if (!t?.onTop || f.onGround || f.hitstun || f.ledge) this.stepX = null
    if (t?.onTop && f.onGround && f.body.bottom >= groundY-1) {
      this.stepX = (f.cx < W/2 ? west : east)[0]
    }
    const l = this.level
    const inward = horizontal(W/2-f.cx)
    const margin = Math.min(f.cx-leftEdge,rightEdge-f.cx)
    const vy = f.body.velocity.y
    if (f.ledge) return up | inward
    if (f.hitstun || f.heldBy || f.dizzy || f.dodge) return 0
    if (f.holding) return f.cx < W/2 ? left : right
    if (f.attack) {
      if (f.attack.data.next && f.attack.frame === 3 && this.chance(l.chain)) return attack
      return 0
    }
    if (f.squat) return jump
    // 復帰は反応待ちより優先。上昇中は次のジャンプを温存する。
    if (!f.onGround && (margin < 6 || f.cy > groundY)) {
      if (!f.helpless && vy >= 0 && f.cy >= groundY-55+l.recover) {
        if (f.airJumps) return inward | jump
        return inward | up | special
      }
      return inward
    }
    if (margin < 24) return inward
    if (!t || f.helpless || f.dropWait) return 0
    const dx = t.x-f.cx, dy = t.y-f.cy, d = Math.abs(dx)
    const toward = horizontal(dx)
    const facing = horizontal(f.facing) === toward
    if (this.block > 0) {
      this.block--
      return guard
    }
    if (this.wait > 0) {
      this.wait--
      return 0
    }
    if (t.threat && this.seen !== t.threat && d < 58 && Math.abs(dy)<40) {
      this.seen = t.threat
      if (this.chance(l.defend)) {
        if (!f.onGround || this.chance(0.3)) return guard | down
        this.block = 12
        return guard
      }
    }
    if (this.stepX != null) {
      const offset = this.stepX-f.cx
      const steer = Math.abs(offset) > 5 ? horizontal(offset) : 0
      return f.onGround && Math.abs(offset) < 55 ? jump | steer : steer
    }
    if (f.onGround && dy > 32 && f.body.bottom < groundY-1) return down
    // 横の台の内側から踏み切り、上段に向かって空中移動する。
    if (t.onTop && f.onGround && dy < -40) {
      const offset = top[0]-f.cx
      return horizontal(offset) | (Math.abs(offset) <= 92 ? jump : 0)
    }
    if (dy < -40 && d < 60 && (f.onGround || (vy >= 0 && f.airJumps))) return jump | toward
    if (d > 42 || Math.abs(dy)>40) {
      if (d > 85 && Math.abs(dy)<15 && facing && f.onGround && this.chance(0.015)) return special
      return d > 10 ? toward : 0
    }
    if (f.onGround && !facing) return toward
    if (this.chance(l.miss)) {
      this.wait = l.delay
      return this.chance(0.5) ? attack | up : horizontal(-dx)
    }
    if (dy < -14 && d < 24) return attack | up
    if (dy > 14 && d < 24) return attack | down
    if (!f.onGround) return attack | (d < 18 ? 0 : toward)
    if (d < 24 && (t.guard || this.chance(0.12))) return guard | attack
    if (t.percent >= 85 && d < 19) return up | attack
    if (d <= 32 && t.percent < 85 && this.chance(0.65)) return attack
    return attack | (d < 37 && this.chance(0.4) ? down : toward)
  }
}
