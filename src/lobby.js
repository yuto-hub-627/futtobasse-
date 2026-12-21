import { levels } from './cpu.js'
import { W, groundY, islandWidth, platforms } from './stage.js'

export const colors = {
  red: '#e23c3c', blue: '#3c78e6', yellow: '#ffd32b', green: '#2cc566',
  orange: '#ff841b', cyan: '#26d5ef', purple: '#9656e6', pink: '#ff68b4',
}

export function newSlots() {
  return Object.keys(colors).map((skin,i) => ({ skin, type:i ? 'empty' : 'human', level:1 }))
}

export function roster(slots, pads) {
  let humans = 0
  return slots.filter(s => s.type !== 'empty').map(s => {
    if (s.type === 'cpu') return {...s, name:'CPU'}
    const index = humans++
    const device = index < 2 ? 'キーボード ' + (index+1) : 'パッド ' + (index-1)
    return {...s, name:(index+1)+'P', device, keyboard:index < 2 ? index : undefined,
      pad:pads[index-2], missing:index >= 2 + pads.length}
  })
}

export const canStart = players => players.length >= 2 && !players.some(p => p.missing)

export function spawn(i) {
  const x = W/2
  if (i < 2) return [x + (i ? 1 : -1)*islandWidth/5, groundY-32]
  if (i < 5) return [platforms[i-2][0], platforms[i-2][1]-32]
  return [x + [0,-190,190][i-5], groundY-32]
}

export function winnerOf(fighters) {
  const rank = (a,b) => b.stocks-a.stocks || a.percent-b.percent
  const [first,second] = fighters.filter(f => f.stocks > 0).sort(rank)
  return second && !rank(first,second) ? null : first ?? null
}

export function playBots(fighters, random = Math.random) {
  for (const me of fighters) {
    if (!me.cpu || !me.stocks) continue
    // 半秒ごとに近い相手を選び直す。同じ距離なら狙いを散らす。
    if (!me.target?.stocks || --me.focus <= 0) {
      me.focus = 30
      me.target = null
      let best = Infinity
      for (const f of fighters) {
        if (f === me || !f.stocks) continue
        const score = Math.hypot(me.cx-f.cx,me.cy-f.cy) + random()*36
        if (score < best) { best = score; me.target = f }
      }
    }
    if (me.target) me.cpu.play(me,me.target)
  }
}

export class Lobby {
  constructor(onStart, onChange) {
    this.slots = newSlots()
    this.cursor = 2
    this.pads = []
    this.hint = -1
    this.onStart = onStart
    this.onChange = onChange
  }

  start() {
    const players = roster(this.slots,this.pads)
    if (canStart(players)) this.onStart(players)
  }

  strength(i) {
    const slot = this.slots[i]
    if (slot?.type !== 'cpu') return
    this.cursor = i+2
    slot.level = (slot.level+1)%levels.length
    this.onChange()
  }

  activate(id) {
    if (id === 10) return this.start()
    this.cursor = id
    const i = id < 2 ? this.slots.findIndex(s=>s.type==='empty') : id-2
    if (i < 0) return
    const slot = this.slots[i]
    const next = id === 1 ? 'cpu' : {empty:'human',human:'cpu',cpu:'empty'}[slot.type]
    const full = this.slots.filter(s=>s.type==='human').length >= 2+this.pads.length
    if (next === 'human' && full) {
      if (id >= 2 && this.hint === i) slot.type = 'cpu'
      else this.hint = i
    } else slot.type = next
    if (slot.type !== 'empty' || next === 'empty') this.hint = -1
    slot.level = 1
    this.onChange()
  }
}
