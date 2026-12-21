export const actions = ['left','right','up','down','jump','attack','special','guard']
export const labels = ['左','右','上','下','ジャンプ','攻撃','必殺技','ガード','上でジャンプ','初期設定にもどす']
export function defaults() {
  return [
    ['KeyA','KeyD','KeyW','KeyS','KeyE','Space','KeyF','KeyQ',false],
    ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Slash','Enter','Period','Comma',false],
  ]
}
const storage = 'futtobasse.keys.v2'
export let settings = defaults()
try {
  const saved = JSON.parse(localStorage.getItem(storage))
  if (saved?.length === 2 && saved.every(row => Array.isArray(row) && row.length === 9 &&
    typeof row[8] === 'boolean' && actions.every((_,i) => typeof row[i] === 'string'))) settings = saved
} catch {}

export function configure(player, index, code) {
  const row = settings[player]
  if (index === 9) settings = defaults()
  else if (index === 8) row[8] = !row[8]
  else {
    // 同じキーは交換して、片方の操作ができなくなるのを防ぐ
    for (const other of settings) {
      const i = other.indexOf(code)
      if (i >= 0) other[i] = row[index]
    }
    row[index] = code
  }
  try { localStorage.setItem(storage, JSON.stringify(settings)) } catch {}
}

export class Pad {
  constructor(scene, player) {
    this.held = this.pending = this.tick = 0
    this.last = {}
    this.double = {}
    this.down = {}
    this.press = {}
    if (player === undefined) return
    const row = settings[player]
    const key = e => {
      const i = row.indexOf(e.code)
      if (i < 0) return
      e.preventDefault()
      if (e.type === 'keyup') this.held &= ~(1 << i)
      else if (!e.repeat) this.receive(this.held | (1 << i), 1 << i)
    }
    const clear = () => { this.held = this.pending = 0 }
    const events = { keydown:key, keyup:key, blur:clear }
    for (const [name, fn] of Object.entries(events)) window.addEventListener(name, fn)
    scene.events.once('shutdown', () => {
      for (const [name, fn] of Object.entries(events)) window.removeEventListener(name, fn)
    })
    this.tapJump = row[8]
  }

  receive(held, pressed, direction = (held | pressed) & 15) {
    // 同じフレーム内で方向キーが変わっても、攻撃時の上下左右を使う。
    if (pressed & 32) this.attackDirection = direction
    this.held = held
    this.pending |= pressed
  }

  // 上ジャンプの設定も入力側で反映し、相手側の設定に依存しない
  bits(mask) { return this.tapJump && (mask & 4) ? mask | 16 : mask }

  step() {
    this.tick++
    const held = this.bits(this.held), pressed = this.bits(this.pending)
    this.pending = 0
    actions.forEach((name,i) => {
      this.press[name] = !!(pressed & (1 << i))
      this.down[name] = !!(held & (1 << i))
      if (this.press[name]) {
        this.double[name] = this.age(name) <= 10
        this.last[name] = this.tick
      }
    })
  }

  active(name) { return this.down[name] || this.press[name] }
  age(name) { return this.tick - (this.last[name] ?? -Infinity) }
  get x() { return Number(this.active('right')) - Number(this.active('left')) }
}

export function gamepadBits(pad) {
  if (!pad?.connected) return 0
  const {x,y} = pad.leftStick
  return (pad.left || x < -0.4 ? 1 : 0) | (pad.right || x > 0.4 ? 2 : 0) |
    (pad.up || y < -0.4 ? 4 : 0) | (pad.down || y > 0.4 ? 8 : 0) |
    (pad.A ? 16 : 0) | (pad.B ? 32 : 0) | (pad.X ? 64 : 0) |
    (pad.L1 || pad.R1 ? 128 : 0)
}
