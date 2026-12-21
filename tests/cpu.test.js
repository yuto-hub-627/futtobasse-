import test from 'node:test'
import assert from 'node:assert/strict'
import { Cpu, levels } from '../src/cpu.js'
import { W,H,groundY,leftEdge,rightEdge,platforms,islandWidth } from '../src/stage.js'
import { match } from './match.js'

import { Lobby, newSlots, roster, canStart, spawn, playBots, winnerOf } from '../src/lobby.js'
import { Fighter } from '../src/Fighter.js'
import { Pad, gamepadBits } from '../src/input.js'

// 60Hz。台画像は72×8、上面の判定幅は70。
const floors = [[leftEdge,rightEdge,groundY],...platforms.map(([x,y])=>[x-35,x+35,y-4])]
function physics(f) {
  const b = f.body, v = b.velocity
  const bottom = f.cy+14
  if (b.allowGravity) v.y += 900/60
  b.center.x += v.x/60
  b.center.y += v.y/60
  b.blocked.down = false
  for (const [lo,hi,y] of floors) {
    if (f.drop && y !== groundY) continue
    if (f.cx+8 > lo && f.cx-8 < hi && bottom <= y && f.cy+14 >= y && v.y >= 0) {
      b.center.y = y-14
      v.y = 0
      b.blocked.down = true
    }
  }
  b.bottom = f.cy+14
  Object.assign(f.sprite,f.body.center)
}

function battle(first,second,seed,full=false) {
  const {scene,a,b} = match()
  const bots = [new Cpu(first,seed),new Cpu(second,seed+1000)]
  const hits = [0,0], falls = [0,0], launched = [false,false]
  b.facing = -1
  for (const [i,f] of scene.fighters.entries()) {
    f.body.reset(W/2+(i ? 1 : -1)*islandWidth/5,groundY-32)
  }
  for (let tick=0;tick<180*60;tick++) {
    if (scene.hitlag) { scene.hitlag--; continue }
    scene.fighters.forEach(physics)
    const before = scene.fighters.map(f=>f.percent)
    bots[0].play(a,b)
    bots[1].play(b,a)
    a.update()
    b.update()
    scene.collisions()
    for (const [i,f] of scene.fighters.entries()) {
      assert.ok(Number.isFinite(f.cx+f.cy))
      // 被弾後に着地・崖つかみをせず落ちた場合は撃墜。
      if ((f.onGround && !f.hitstun) || f.ledge) launched[i] = false
      if (f.percent > before[i]) {
        hits[1-i]++
        launched[i] = true
      }
      if (f.cx < -80 || f.cx > W+80 || f.cy < -120 || f.cy > H+60) {
        if (!launched[i]) falls[i]++
        launched[i] = false
        f.stocks--
        if (!full && !f.stocks) return {hits,falls,winner:1-i}
        f.respawn()
      }
    }
  }
  const score = a.stocks-b.stocks || b.percent-a.percent
  return {hits,falls,winner:score > 0 ? 0 : score < 0 ? 1 : null}
}

levels.forEach(({name},i)=>test(name+'同士で3分間（残機無制限）',()=>{
  const {hits,falls} = battle(i,i,42,true)
  console.log(name,{hits,falls})
  assert.ok(hits.every(n=>n>0))
  assert.ok(falls[0]+falls[1] <= (i ? 1 : 3))
}))

test('つよいがよわいに5戦中4勝以上',()=>{
  let wins = 0
  for (let i=0;i<5;i++) {
    const strong = i%2
    const result = strong ? battle(0,2,i) : battle(2,0,i)
    console.log(i,strong,result)
    if (result.winner === strong) wins++
  }
  assert.ok(wins>=4)
})

test('左右の場外から空中ジャンプと上必殺技で島へ戻る',()=>{
  for (const side of [-1,1]) {
    const {a,b} = match()
    const cpu = new Cpu(2,42)
    a.body.reset((side < 0 ? leftEdge : rightEdge)+side*80,groundY)
    let jumped = false, rose = false
    for (let tick=0;tick<120;tick++) {
      physics(a)
      cpu.play(a,b)
      a.update()
      jumped ||= !a.airJumps
      rose ||= a.attack?.name === 'rise'
      if (a.onGround) break
    }
    assert.ok(jumped && rose && a.onGround)
  }
})

const positions = [
  ...platforms.map(([x,y],i)=>[['左台','右台','中央上段'][i],x,y-4]),
  ['地面左端',leftEdge+8,groundY], ['地面右端',rightEdge-8,groundY],
]
for (const [name,x,y] of positions) {
  levels.forEach(({name:level},i)=>test(level+'が'+name+'の静止した1Pに20秒以内に当てる',()=>{
    const {scene,a,b} = match()
    const cpu = new Cpu(i,42)
    a.body.reset(x,y-14)
    b.body.reset(W/2+islandWidth/5,groundY-32)
    b.facing = -1
    for (let tick=0;tick<20*60;tick++) {
      scene.fighters.forEach(physics)
      cpu.play(b,a)
      a.update()
      b.update()
      scene.collisions()
      if (a.percent > 0) return
    }
    assert.fail('20秒間ダメージなし')
  }))
}


test('0人・1人では開始不可、人2人とCPU3体なら開始できる',()=>{
  const slots = newSlots()
  assert.equal(canStart([]),false)
  assert.equal(canStart(roster(slots,[])),false)
  slots[1].type = 'human'
  for (const s of slots.slice(2,5)) s.type = 'cpu'
  const players = roster(slots,[])
  assert.deepEqual(players.map(p=>p.name),['1P','2P','CPU','CPU','CPU'])
  assert.deepEqual(players.slice(0,2).map(p=>p.keyboard),[0,1])
  assert.ok(canStart(players))
})

test('3人目からパッドを接続順に使用し、切断時は入力を解除',()=>{
  const slots = newSlots()
  for (const s of slots.slice(0,4)) s.type = 'human'
  assert.equal(canStart(roster(slots,[3])),false)
  assert.deepEqual(roster(slots,[3,0]).slice(2).map(p=>p.pad),[3,0])
  const pad = {connected:true,leftStick:{x:-1,y:0},down:true,A:true,B:true,X:true,R1:true}
  assert.equal(gamepadBits(pad),249)
  assert.equal(gamepadBits({...pad,connected:false}),0)
})

test('残機優先、同数なら低い％、完全同点は引き分け',()=>{
  const a = {stocks:1,percent:0}, b = {stocks:2,percent:90}, c = {stocks:2,percent:45}
  assert.equal(winnerOf([a,b,c]),c)
  assert.equal(winnerOf([a,b,c,{...c}]),null)
  assert.equal(winnerOf([a,{stocks:0,percent:0}]),a)
})

test('CPU8体で3分間の対戦を進めて勝者を決める',()=>{
  const {scene} = match()
  const slots = newSlots()
  for (const s of slots) s.type = 'cpu'
  scene.fighters = roster(slots,[]).map((p,i)=>{
    const f = new Fighter(scene,...spawn(i),p.skin,new Pad(),p.name)
    f.cpu = new Cpu(p.level,42+i)
    return f
  })
  let seed = 42
  const random = () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0)/2**32
  for (let tick=0;tick<180*60;tick++) {
    if (scene.hitlag) { scene.hitlag--; continue }
    const alive = scene.fighters.filter(f=>f.stocks)
    if (alive.length <= 1) break
    alive.forEach(physics)
    playBots(scene.fighters,random)
    for (const f of alive) {
      assert.ok(f.target.stocks && f.target !== f)
      f.update()
    }
    scene.collisions()
    for (const f of alive) {
      assert.ok(Number.isFinite(f.cx+f.cy))
      if (f.cx < -80 || f.cx > W+80 || f.cy < -120 || f.cy > H+60) {
        f.release()
        if (--f.stocks) f.respawn()
        else f.body.enable = false
      }
    }
  }
  assert.ok(winnerOf(scene.fighters))
})

test('ロビーの枠と強さを切り替え、CPUだけで開始できる',()=>{
  let started
  const lobby = new Lobby(players=>{ started = players },()=>{})
  lobby.activate(10)
  assert.equal(started,undefined)
  lobby.activate(2)
  assert.equal(lobby.slots[0].type,'cpu')
  lobby.activate(2)
  assert.equal(lobby.slots[0].type,'empty')
  lobby.activate(2)
  assert.equal(lobby.slots[0].type,'human')
  lobby.activate(0)
  lobby.activate(4)
  assert.equal(lobby.hint,2)
  lobby.activate(4)
  assert.equal(lobby.slots[2].type,'cpu')
  lobby.activate(2)
  lobby.activate(3)
  lobby.strength(0)
  for (let i=0;i<5;i++) lobby.activate(1)
  lobby.activate(10)
  assert.equal(started.length,8)
  assert.ok(started.every(p=>p.type==='cpu'))
  assert.deepEqual(started.map(p=>p.level),[2,1,1,1,1,1,1,1])
})

test('人2人とCPU3体を追加ボタンから試合に渡す',()=>{
  let started
  const lobby = new Lobby(players=>{ started = players },()=>{})
  for (const id of [0,1,1,1,10]) lobby.activate(id)
  assert.deepEqual(started.map(p=>p.name),['1P','2P','CPU','CPU','CPU'])
})
