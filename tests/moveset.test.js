import test from 'node:test'
import assert from 'node:assert/strict'
import { Fighter } from '../src/Fighter.js'
import { Pad, actions, defaults } from '../src/input.js'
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
  const sp = {body,x,y,setFrame(n){ assert.ok(Number.isInteger(n)); return this }}
  for (const method of ['setFlipX','setAngle','setAlpha','setTintFill','clearTint']) sp[method]=()=>sp
  return sp
}

function match() {
  const scene = {...combat, physics:{add:{sprite},pause(){}}, shots:[], fx(){},
    drawCombat(shots,shields,boxes){ this.visuals={shots,shields,boxes} }}
  const a = new Fighter(scene,200,175,'red',new Pad(),'1P')
  const b = new Fighter(scene,215,175,'blue',new Pad(),'2P')
  scene.fighters=[a,b]
  return {a,b,scene}
}

const mask = names => names.split(' ').filter(Boolean).reduce((m,n)=>m | (1<<actions.indexOf(n)),0)
function frame(f,pressed='',held='') {
  f.pad.receive(mask(held),mask(pressed))
  f.update()
}
function advance(f,n,held='') { for(let i=0;i<n;i++) frame(f,'',held) }

test('通信の合間に離した入力と複数の押下を残す',()=>{
  const {a}=match()
  a.pad.receive(4,4)
  a.pad.receive(0,32)
  a.update()
  assert.equal(a.attack.name,'upSmash')
  assert.equal(a.pad.down.attack,false)
  a.update()
  assert.equal(a.pad.press.attack,false)
})

test('ジャンプの予備動作と上技、小ジャンプ',()=>{
  for(const [button,move] of [['attack','up'],['special','rise'],['','']]){
    const {a}=match()
    frame(a,'jump')
    advance(a,2)
    assert.equal(a.body.velocity.y,0)
    frame(a,button)
    if(move) assert.equal(a.attack.name,move)
    else assert.equal(a.body.velocity.y,-a.stats.short)
  }
})

test('方向と押してからの時間で地上技を選ぶ',()=>{
  for(const [key,move] of [['right','side'],['down','low'],['up','up']]){
    for(const delay of [0,3,4,6,12,13,20]){
      const {a}=match()
      if(delay){frame(a,key,key);advance(a,delay-1,key)}
      frame(a,delay?'attack':key+' attack',key)
      assert.equal(a.attack.name,delay<=3 ? move+'Smash' : delay>12 && key==='right' ? 'dash' : move)
    }
  }
})

test('攻撃が先でも3フレーム以内ならスマッシュ',()=>{
  for(const [key,move] of [['left','sideSmash'],['down','lowSmash'],['up','upSmash']]){
    for(const delay of [1,3,4]){
      const {a}=match()
      frame(a,'attack')
      advance(a,delay-1)
      frame(a,key)
      assert.equal(a.attack.name,delay<=3 ? move : 'jab')
      if(key==='left' && delay<=3) assert.equal(a.facing,-1)
    }
  }
})

test('上ジャンプは両者とも初期OFF、横の単押しは13フレーム後から走る',()=>{
  assert.deepEqual(defaults().map(row=>row[8]),[false,false])
  const {a}=match()
  frame(a,'right','right')
  advance(a,12,'right')
  assert.equal(a.body.velocity.x,a.stats.walk)
  frame(a,'','right')
  assert.equal(a.body.velocity.x,a.stats.run)
})

test('弱3段と最大ため',()=>{
  const {a,b,scene}=match()
  frame(a,'attack')
  frame(a,'attack')
  advance(a,5)
  assert.equal(a.attack.name,'jab2')
  frame(a,'attack')
  advance(a,4)
  assert.equal(a.attack.name,'jab3')
  a.reset()
  frame(a,'right attack','attack')
  advance(a,72,'attack')
  scene.collisions()
  assert.ok(Math.abs(b.percent-16.8)<0.001)
  scene.collisions()
  assert.ok(Math.abs(b.percent-16.8)<0.001)
})

test('空中5方向と急降下・崖の再つかまり防止',()=>{
  for(const [key,name] of [['','neutral'],['left','back'],['right','front'],['down','down'],['up','up']]){
    const {a}=match()
    a.body.blocked.down=false
    frame(a,key+' attack')
    assert.equal(a.attack.name,name+'Air')
  }
  const {a}=match()
  a.body.blocked.down=false
  a.body.velocity.y=-10
  frame(a,'down','down')
  a.body.velocity.y=1
  frame(a,'','down')
  assert.equal(a.body.velocity.y,1)
  frame(a,'down')
  assert.equal(a.body.velocity.y,a.stats.fastFall)
  a.body.reset(75,190)
  frame(a)
  assert.equal(a.ledge,82)
  frame(a,'down')
  a.body.reset(75,190)
  frame(a)
  assert.equal(a.ledge,0)
})

test('必殺技4方向・雪玉の上限・着地の衝撃波・しりもち',()=>{
  for(const [key,name] of [['','snow'],['up','rise'],['right','rush'],['down','slam']]){
    const {a}=match()
    frame(a,key+' special')
    assert.equal(a.attack.name,name)
  }
  const {a,b,scene}=match()
  scene.shoot(a,'ball')
  scene.shoot(b,'ball')
  assert.equal(scene.shots.length,1)
  a.body.blocked.down=false
  frame(a,'down special')
  frame(a)
  a.body.blocked.down=true
  frame(a)
  assert.equal(scene.shots.filter(s=>s.name==='wave').length,2)
  a.reset()
  a.body.blocked.down=false
  frame(a,'up special')
  advance(a,40)
  frame(a,'attack')
  assert.equal(a.attack,null)
})

test('ガード破壊、回避、ガードをつかんで殴り4方向に投げる',()=>{
  const {a}=match()
  frame(a,'guard')
  for(let i=0;i<3;i++) a.takeHit(a.stats.moves.sideSmash,1)
  assert.equal(a.dizzy,120)
  assert.equal(a.percent,0)
  for(const key of ['left','right','down','']){
    a.reset()
    a.body.blocked.down=!!key
    frame(a,key+' guard')
    assert.equal(a.immune,true)
    advance(a,a.dodge.safe)
    assert.ok(a.dodge && !a.immune)
  }
  for(const [key,name] of [['right','forward'],['left','backward'],['up','toss'],['down','bounce']]){
    const {a,b,scene}=match()
    frame(b,'guard')
    frame(a,'guard attack')
    advance(a,5)
    scene.collisions()
    assert.equal(a.holding,b)
    frame(a,'attack')
    assert.equal(b.percent,3)
    frame(a,key)
    assert.equal(a.attack.name,name)
    assert.equal(b.heldBy,null)
    assert.ok(b.percent>3)
  }
})

test('台は押した瞬間だけ降りる。空中ジャンプ・横必殺・空中回避は着地で戻る',()=>{
  const {a}=match()
  a.body.bottom=136
  frame(a,'down','down')
  assert.ok(a.drop>0)
  advance(a,15,'down')
  assert.equal(a.drop,0)
  a.body.blocked.down=false
  frame(a,'jump')
  assert.equal(a.body.velocity.y,-a.stats.airJump)
  a.body.velocity.y=10
  frame(a,'jump')
  assert.equal(a.body.velocity.y,10)
  frame(a,'right special')
  advance(a,40)
  frame(a,'right special')
  assert.equal(a.attack,null)
  frame(a,'guard')
  advance(a,35)
  frame(a,'guard')
  assert.equal(a.dodge,null)
  a.body.blocked.down=true
  frame(a)
  assert.equal(a.airJumps,1)
  assert.ok(!a.usedDodge && !a.usedRush)
})

test('上ジャンプの個別設定と1フレーム未満の押下',()=>{
  const {a}=match()
  a.pad.tapJump=true
  a.pad.receive(0,4)
  a.update()
  assert.equal(a.squat,3)
  frame(a,'attack')
  assert.equal(a.attack.name,'upSmash')
  a.reset()
  a.pad.tapJump=false
  frame(a,'up','up')
  assert.equal(a.squat,0)
  advance(a,9,'up')
  frame(a,'attack','up')
  assert.equal(a.attack.name,'up')
})
