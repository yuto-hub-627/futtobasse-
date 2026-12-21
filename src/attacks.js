import { colors } from './lobby.js'
import frames from './characters/frames.json' with { type: 'json' }

export const combat = {
  shoot(owner, name) {
    if (name === 'ball' && this.shots.some(s => s.name === name)) return
    const data = owner.stats.moves[name]
    for (const dir of name === 'ball' ? [owner.facing] : [-1,1]) {
      this.shots.push({owner,name,data,dir,x:owner.cx+dir*10,y:owner.cy+(name==='ball' ? -2 : 8),life:data.life})
    }
  },

  strike(owner,target,data,dir,blockable = true) {
    if (!blockable) target.guard = false
    const power = target.takeHit(data,data.reverse ? -dir : dir)
    this.hitlag = Math.min(12,3+Math.floor(data.damage/2))
    this.physics.pause()
    this.fx({t:'shake', d:80+data.damage*6, i:Math.min(0.02,power/40000)})
  },

  checkBox(owner, data, x, y, dir, spent, box = data.box) {
    const [dx,dy,w,h] = box
    x += dx*dir
    y += dy
    this.boxes.push([x,y,w,h])
    if (spent) return false
    const grab = data === owner.stats.moves.grab
    const target = this.fighters.find(f => f !== owner && f.body.enable && !f.immune &&
      !(grab && (f.ledge || f.heldBy)) &&
      Math.abs(f.cx-x) <= (f.body.width+w)/2 &&
      Math.abs(f.hurtY-y) <= (f.hurtHeight+h)/2)
    if (!target) return false
    if (grab) {
      target.release()
      owner.grab(target)
    } else this.strike(owner,target,data,data.both ? Math.sign(target.cx-owner.cx) || dir : dir)
    const contact = (a,b,size) => Math.min(b+size/2,Math.max(b-size/2,a))
    this.sparks.push([contact(x,target.cx,target.body.width),contact(y,target.hurtY,target.hurtHeight),owner.skin,0])
    return true
  },

  collisions() {
    this.boxes = []
    this.sparks = (this.sparks ?? []).filter(s => ++s[3] < 4)
    const flashes = []
    for (const f of this.fighters) {
      if (!f.body.enable) continue
      const a = f.attack, m = a?.data
      if (m?.reach) {
        const tick = a.frame - m.startup
        if (tick >= -3 && tick < 0) {
          const [x,y] = m.glow
          flashes.push([f.cx+x*f.facing,f.cy+y,f.skin,44+tick+3,f.facing])
        } else if (tick >= 0 && tick < m.active) {
          flashes.push([f.cx,f.cy,f.skin,m.wave*4+Math.round(3*tick/(m.active-1)),f.facing])
        }
      }
      if (!m?.box || a.frame < m.startup || a.frame >= m.startup+m.active) continue
      if (this.checkBox(f,m,f.cx,f.cy,f.facing,a.hit)) a.hit = true
      if (m.reach && this.checkBox(f,m,f.cx,f.cy,f.facing,a.hit,m.reach)) a.hit = true
    }
    this.shots = this.shots.filter(s => {
      s.x += s.dir*s.data.speed/60
      return --s.life > 0 && !this.checkBox(s.owner,s.data,s.x,s.y,s.dir,false)
    })
    for (const [x,y,skin,t] of this.sparks) flashes.push([x,y,skin,48+t,1])
    this.drawCombat(this.shots.map(s => [s.x,s.y,s.owner.skin,s.data.pose,s.dir]),
      this.fighters.map(f => [f.cx,f.cy,f.body.enable ? f.barrier : 0]),this.boxes,flashes)
  },

  drawCombat(shots, shields, boxes, flashes = []) {
    this.visuals = { shots, shields, boxes, flashes }
    const g = this.effects.clear()
    shields.forEach(([x,y,r],i) => {
      if (!r) return
      g.fillStyle(this.net ? (i ? 0x328fff : 0xff5050) : parseInt(colors[this.fighters[i].skin].slice(1),16),0.4).fillCircle(x,y,r)
      g.lineStyle(1,0xffffff,0.9).strokeCircle(x,y,r)
    })
    this.projectiles.forEach(sp => sp.setVisible(false))
    shots.forEach(([x,y,skin,pose,dir],i) => {
      const sp = this.projectiles[i] ??= this.add.image(x,y,'snow-'+skin).setDepth(2)
      sp.setTexture('snow-'+skin,frames[pose]).setPosition(x,y).setVisible(true).setFlipX(dir<0)
    })
    flashes.forEach(([x,y,skin,frame,dir],i) => {
      const sp = this.projectiles[shots.length+i] ??= this.add.image(x,y,'fx-'+skin).setDepth(2)
      sp.setTexture('fx-'+skin,frame).setPosition(x,y).setVisible(true).setFlipX(dir<0)
    })
    if (this.showHitbox) {
      for (const [x,y,w,h] of boxes) g.fillStyle(0xffffff,0.45).fillRect(x-w/2,y-h/2,w,h)
    }
  },
}
