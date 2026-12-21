import test from 'node:test'
import assert from 'node:assert/strict'
import { W, groundY, leftEdge, rightEdge, platforms } from '../src/stage.js'
import { Fighter } from '../src/Fighter.js'
import { Pad, actions, defaults } from '../src/input.js'
import frames from '../src/characters/frames.json' with { type: 'json' }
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

function match() {
  const scene = {...combat, physics:{add:{sprite},pause(){}}, shots:[], fx(){},
    drawCombat(shots,shields,boxes,flashes){ this.visuals={shots,shields,boxes,flashes} }}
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
  assert.equal(a.attack.name,'jab')
  assert.equal(a.pad.down.attack,false)
  a.update()
  assert.equal(a.pad.press.attack,false)
})

test('ジャンプの予備動作と上技、小ジャンプ',()=>{
  for(const [button,move] of [['attack','jab'],['special','rise'],['','']]){
    const {a}=match()
    frame(a,'jump')
    advance(a,2)
    assert.equal(a.body.velocity.y,0)
    frame(a,button)
    if(move) assert.equal(a.attack.name,move)
    else assert.equal(a.body.velocity.y,-a.stats.short)
  }
})

test('左右どちら向きでも地上5技・空中5技。上下優先で技の後も向きを保つ',()=>{
  for(const facing of [1,-1]) for(const ground of [true,false]){
    const front=facing===1?'right':'left', back=facing===1?'left':'right'
    for(const [key,g,air] of [['','jab','neutralAir'],[front,'side','frontAir'],
      [back,'back','backAir'],[back+' up','up','upAir'],[front+' down','low','downAir']]){
      const {a}=match()
      a.facing=facing
      a.body.blocked.down=ground
      frame(a,key+' attack')
      assert.equal(a.attack.name,ground?g:air)
      assert.equal(a.facing,facing)
      advance(a,40,'attack')
      assert.equal(a.attack,null)
      assert.equal(a.facing,facing)
    }
  }
})

test('押した瞬間の方向を保存。後から方向を変えても技は変わらない',()=>{
  const {a}=match()
  a.pad.receive(33,33)
  a.pad.receive(4,4)
  a.update()
  assert.equal(a.attack.name,'back')
  a.reset()
  frame(a,'attack')
  frame(a,'left')
  assert.equal(a.attack.name,'jab')
})

test('上ジャンプは両者とも初期OFF、横の単押しは13フレーム後から走る',()=>{
  assert.deepEqual(defaults().map(row=>row[8]),[false,false])
  const {a}=match()
  frame(a,'right','right')
  advance(a,12,'right')
  assert.equal(a.body.velocity.x,a.stats.walk)
  frame(a,'','right')
  assert.equal(a.body.velocity.x,a.stats.run)
  frame(a,'attack','right')
  assert.equal(a.attack.name,'side')
})

test('弱は2回押しでワンツー。3段目なし',()=>{
  const {a}=match()
  frame(a,'attack')
  frame(a,'attack')
  advance(a,5)
  assert.equal(a.attack.name,'jab2')
  frame(a,'attack')
  advance(a,15)
  assert.equal(a.attack,null)
})

test('後ろ技と両側技の吹っ飛び方向、持続中の重複ヒット防止',()=>{
  for(const ground of [true,false]) for(const side of [-1,1]){
    for(const key of ['left',ground?'down':'']){
      const {a,b,scene}=match()
      a.body.blocked.down=ground
      b.body.center.x=a.cx+15*side
      frame(a,key+' attack')
      advance(a,a.attack.data.startup)
      scene.collisions()
      scene.collisions()
      const hit=key!=='left'||side<0
      assert.equal(b.percent,hit?a.attack.data.damage:0)
      if(hit) assert.equal(Math.sign(b.body.velocity.x),side)
    }
  }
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
  a.body.reset(leftEdge - 7, groundY - 2)
  frame(a)
  assert.equal(a.ledge,leftEdge)
  frame(a,'down')
  a.body.reset(leftEdge - 7, groundY - 2)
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
  for(let i=0;i<3;i++) a.takeHit(a.stats.moves.side,1)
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

test('振り向きから4フレーム以内は元の向きで後ろ技を出す',()=>{
  for(const delay of [1,3,4,5]) for(const facing of [1,-1]){
    const {a}=match()
    a.facing=facing
    const key=facing===1?'left':'right'
    frame(a,key,key)
    advance(a,delay-1,key)
    frame(a,'attack',key)
    assert.equal(a.attack.name,delay<=4?'back':'side')
    assert.equal(a.facing,delay<=4?facing:-facing)
  }
})

test('台で下を押したあと、攻撃・必殺・ジャンプで台降りを取り消す',()=>{
  for(const [button,move] of [['attack','low'],['special','slam'],['jump',null]]){
    const {a}=match()
    a.body.bottom=platforms[0][1]-4
    frame(a,'down','down')
    advance(a,1,'down')
    frame(a,button,'down')
    if(move) assert.equal(a.attack.name,move)
    else assert.ok(a.squat>0)
    assert.equal(a.dropWait,0)
    assert.equal(a.drop,0)
  }
})

test('台は下を押し続けても一度だけ降りる。空中ジャンプ・横必殺・空中回避は着地で戻る',()=>{
  const {a}=match()
  a.body.bottom=platforms[0][1] - 4
  frame(a,'down','down')
  advance(a,2,'down')
  assert.equal(a.drop,0)
  frame(a,'','down')
  assert.ok(a.drop>0)
  advance(a,15,'down')
  assert.equal(a.drop,0)
  a.body.blocked.down=false
  frame(a,'jump')
  assert.equal(a.body.velocity.y,-a.stats.airJump)
  assert.equal(a.stats.jump,360)
  assert.ok(Math.abs((a.stats.airJump / 320) ** 2 - 0.7) < 0.05)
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
  assert.equal(a.attack.name,'jab')
  a.reset()
  a.pad.tapJump=false
  frame(a,'up','up')
  assert.equal(a.squat,0)
  advance(a,9,'up')
  frame(a,'attack','up')
  assert.equal(a.attack.name,'up')
})

test('各技のヒット絵は攻撃判定のある間だけ表示する',()=>{
  for(const name of ['jab','jab2','side','back','up','low','neutralAir','frontAir','backAir','upAir','downAir']){
    const {a,b,scene}=match()
    b.body.center.x=400
    a.body.blocked.down=!name.endsWith('Air')
    a.start(name)
    const {pose,startup,active,recovery}=a.attack.data
    for(let i=0;i<startup+active+recovery;i++){
      a.updateEye()
      scene.collisions()
      const lag=i-startup-active
      const phase=i<startup?0:lag<0?1:lag<recovery/2?2:3
      assert.equal(a.sprite.frame,frames[pose+phase],name)
      assert.equal(scene.boxes.length,phase===1?2:0,name)
      frame(a)
    }
    assert.equal(a.attack,null)
  }
})

test('3台とも下入力で降りられ、島はすり抜けない',()=>{
  assert.equal(platforms.length,3)
  for (const [x,y] of platforms) {
    const {a}=match()
    a.body.bottom=y-4
    a.body.center.x=x
    frame(a,'down','down')
    advance(a,3)
    assert.ok(a.drop>0)
  }
  const {a}=match()
  a.body.bottom=groundY
  frame(a,'down','down')
  advance(a,3)
  assert.equal(a.drop,0)
})

test('右崖から島に上がり、復帰時は中央に戻る',()=>{
  const {a}=match()
  a.body.blocked.down=false
  a.body.reset(rightEdge+7,groundY)
  frame(a)
  assert.equal(a.ledge,rightEdge)
  frame(a,'jump')
  assert.ok(a.cx<rightEdge && a.cy<groundY)
  a.respawn()
  assert.equal(a.cx,W/2)
})

test('全技の時間と両向きの衝撃波。手が届かない位置でも一度だけ当たる',()=>{
  const timings = {
    jab:[3,3,8],jab2:[3,3,8],side:[12,4,22],back:[5,3,12],up:[8,5,18],low:[9,4,18],
    neutralAir:[4,8,10],frontAir:[10,4,16],backAir:[8,4,14],upAir:[6,5,12],downAir:[14,5,20]
  }
  for(const [name,timing] of Object.entries(timings)) for(const dir of [-1,1]){
    const {a,b,scene}=match()
    a.facing=dir
    a.body.blocked.down=!name.endsWith('Air')
    a.start(name)
    const m=a.attack.data
    assert.deepEqual([m.startup,m.active,m.recovery],timing,name)
    const vertical=['up','upAir','downAir'].includes(name)
    const axis=vertical?1:0
    const sign=m.reverse || name.startsWith('up') ? -1 : 1
    const edge=box=>sign*box[axis]+box[axis+2]/2
    assert.ok(edge(m.reach)>edge(m.box),name)
    const distance=sign*(edge(m.box)+1+(vertical?14:8))
    b.body.center.x=a.cx+dir*(vertical?0:distance)
    b.body.center.y=a.cy+(vertical?distance:m.reach[1])
    advance(a,m.startup-1)
    scene.collisions()
    assert.equal(scene.visuals.flashes[0][3],46)
    for(let i=0;i<m.active;i++){
      frame(a)
      scene.collisions()
      assert.equal(scene.visuals.flashes[0][3],4*m.wave+Math.round(3*i/(m.active-1)))
      if(!i) assert.equal(scene.visuals.flashes[1][3],48)
      assert.equal(b.percent,m.damage,name)
    }
    a.body.velocity.x=100
    for(let i=0;i<m.recovery;i++){
      frame(a,'jump right')
      assert.equal(a.body.velocity.x,0)
      assert.equal(a.body.velocity.y,0)
      assert.equal(a.squat,0)
    }
    frame(a)
    assert.equal(a.attack,null)
  }
})

test('空中攻撃は着地で判定が消え、6フレーム後に動ける',()=>{
  const {a,scene}=match()
  a.body.blocked.down=false
  a.start('frontAir')
  advance(a,10)
  a.body.blocked.down=true
  for(let i=0;i<6;i++){
    frame(a,'right jump')
    scene.collisions()
    assert.equal(scene.boxes.length,0)
    assert.equal(a.body.velocity.x,0)
    assert.equal(a.squat,0)
  }
  frame(a,'right')
  assert.equal(a.attack,null)
  assert.ok(a.body.velocity.x>0)
})

test('しゃがみは中間のコマを通り、足元を変えずに高い攻撃を避ける',()=>{
  const {a,b,scene}=match()
  scene.boxes=[]
  scene.sparks=[]
  scene.strike=()=>{}
  const hit = y => scene.checkBox(a,{},b.cx,y,1,false,[0,0,4,4])
  const feet=b.cy+b.body.height/2
  frame(b,'down','down')
  assert.equal(b.sprite.frame,frames.halfCrouch)
  frame(b,'','down')
  assert.equal(b.sprite.frame,frames.crouch)
  assert.equal(b.hurtHeight,17)
  assert.equal(b.hurtY+b.hurtHeight/2,feet)
  assert.equal(hit(feet-24),false)
  assert.equal(hit(feet-2),true)
  frame(b)
  assert.equal(b.sprite.frame,frames.halfCrouch)
  frame(b)
  assert.equal(b.hurtHeight,28)
  assert.equal(hit(feet-24),true)
})
