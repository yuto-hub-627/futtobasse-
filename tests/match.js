import assert from 'node:assert/strict'
import { Fighter } from '../src/Fighter.js'
import { Pad } from '../src/input.js'
import { combat } from '../src/attacks.js'
// 描画と物理エンジンだけを置き換え、入力から当たり判定まで同じ処理を通す。
function sprite(x,y) {
  const body = {
    center:{x,y}, velocity:{x:0,y:0}, blocked:{down:true}, touching:{}, enable:true,
    setSize(width,height) { Object.assign(this,{width,height}); return this },
    setMaxVelocity(){}, setOffset(){},
    setVelocityX(x){ this.velocity.x=x; return this },
    setVelocityY(y){ this.velocity.y=y; return this },
    setVelocity(x,y){ return this.setVelocityX(x).setVelocityY(y) },
    setAllowGravity(value){ this.allowGravity=value; return this },
    reset(x,y){ this.center={x,y}; this.setVelocity(0,0) },
  }
  const sp = {body,x,y,setFrame(n){ assert.ok(Number.isInteger(n)); this.frame=n; return this }}
  for (const method of ['setFlipX','setAngle','setAlpha','setTintFill','clearTint']) sp[method]=()=>sp
  return sp
}

export function match() {
  const scene = {...combat, physics:{add:{sprite},pause(){}}, shots:[], fx(){},
    drawCombat(shots,shields,boxes,flashes){ this.visuals={shots,shields,boxes,flashes} }}
  const a = new Fighter(scene,200,175,'red',new Pad(),'1P')
  const b = new Fighter(scene,215,175,'blue',new Pad(),'2P')
  scene.fighters=[a,b]
  return {a,b,scene}
}
