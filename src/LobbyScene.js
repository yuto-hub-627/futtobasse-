import Phaser from 'phaser'
import { levels } from './cpu.js'
import { colors, Lobby, roster, canStart } from './lobby.js'

export class LobbyScene extends Phaser.Scene {
  constructor() { super('lobby') }

  create() {
    const fit = () => this.cameras.main.setZoom(Math.min(this.scale.width/960,this.scale.height/540)).centerOn(480,270)
    fit()
    this.scale.on('resize',fit)
    this.events.once('shutdown',()=>this.scale.off('resize',fit))
    this.lobby = new Lobby(players=>this.scene.start('battle',{mode:'local',players}),()=>this.draw())
    this.add.graphics().fillGradientStyle(0x183668,0x183668,0x447dc1,0x447dc1).fillRect(-960,0,2880,540)
    const text = (x,y,value,size,color='#ffffff') => this.add.text(x,y,value,{
      fontFamily:'DotGothic16',resolution:3,fontSize:size+'px',color,
    }).setOrigin(0.5)
    const button = (x,y,w,h,fill,click) => this.add.rectangle(x,y,w,h,fill)
      .setInteractive({useHandCursor:true}).on('pointerdown',click)
    text(480,33,'参加メンバー',30)
    this.count = text(858,34,'',22)
    this.buttons = ['＋ プレイヤーを増やす','＋ CPU を増やす'].map((label,i)=>{
      const x = 263+i*434
      const b = button(x,95,414,62,0x10264b,()=>this.lobby.activate(i))
      text(x,95,label,27)
      return b
    })
    this.cards = this.lobby.slots.map((s,i)=>{
      const x = 154+i%4*217, y = 218+Math.floor(i/4)*158
      this.buttons.push(button(x,y,197,142,0,()=>this.lobby.activate(i+2)))
      const stripe = this.add.rectangle(x,y-65,197,10,Number(colors[s.skin].replace('#','0x')))
      const sprite = this.add.image(x,y-1,'snow-'+s.skin,0).setScale(1.75)
      const name = text(x,y-44,'',23)
      const plus = text(x,y-12,'＋',38,'#c2cddd')
      const level = button(x,y+46,162,34,0x315782,()=>this.lobby.strength(i))
      const info = text(x,y+46,'',18)
      return {stripe,sprite,name,plus,level,info}
    })
    this.startButton = button(782,494,286,60,0,()=>this.lobby.start())
    this.buttons.push(this.startButton)
    this.startText = text(782,494,'ゲームスタート',29)
    text(318,484,'矢印で選択　Enter で切替　D で CPU の強さ',18)
    text(318,511,'S でスタート　／　Esc でタイトルへ',17)
    this.input.keyboard.on('keydown',e=>this.key(e))
    this.draw()
  }

  update() {
    const connected = this.input.gamepad?.getAll().filter(p=>p.connected).map(p=>p.index) ?? []
    const pads = this.lobby.pads.filter(i=>connected.includes(i))
    for (const i of connected) if (!pads.includes(i)) pads.push(i)
    if (pads.join() !== this.lobby.pads.join()) {
      this.lobby.pads = pads
      this.lobby.hint = -1
      this.draw()
    }
  }

  key(e) {
    if (e.repeat) return
    const k = e.key
    if (k === 'Escape') return this.scene.start('title')
    if (e.code === 'KeyS') return this.lobby.start()
    if (e.code === 'KeyD') return this.lobby.strength(this.lobby.cursor-2)
    if (k === 'Enter') return this.lobby.activate(this.lobby.cursor)
    const i = this.lobby.cursor
    if (k === 'ArrowDown') this.lobby.cursor = i < 2 ? 2+i*2 : i < 6 ? i+4 : 10
    if (k === 'ArrowUp') this.lobby.cursor = i === 10 ? 9 : i >= 6 ? i-4 : i < 4 ? 0 : 1
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      const delta = k === 'ArrowLeft' ? -1 : 1
      this.lobby.cursor = Phaser.Math.Clamp(i+delta,0,10)
    }
    this.draw()
  }

  draw() {
    const players = roster(this.lobby.slots,this.lobby.pads)
    this.count.setText(players.length+' / 8 人')
    this.cards.forEach((c,i)=>{
      const p = players.find(p=>p.skin===this.lobby.slots[i].skin)
      const cpu = p?.type === 'cpu'
      const hint = p?.missing || (!p && this.lobby.hint === i)
      this.buttons[i+2].setFillStyle(p ? 0x112847 : 0x53657d)
      c.stripe.setVisible(!!p)
      c.sprite.setVisible(!!p)
      c.name.setText(p?.name ?? '')
      c.plus.setVisible(!p).setText(hint ? '次で CPU' : '＋').setFontSize(hint ? 21 : 38)
      c.level.setVisible(cpu)
      c.info.setText(hint ? 'パッドをつないでね' : cpu ? '＜ '+levels[p.level].name+' ＞' : p?.device ?? 'あき')
        .setColor(hint ? '#ffe680' : '#ffffff')
    })
    const ready = canStart(players)
    this.startButton.setFillStyle(ready ? 0xffda63 : 0x53657d)
    this.startButton.input.enabled = ready
    this.startText.setColor(ready ? '#10264b' : '#bdc8d6')
    this.buttons.forEach((b,i)=>b.setStrokeStyle(i===this.lobby.cursor ? 5 : 2,i===this.lobby.cursor ? 0xffe680 : 0x87a8cc))
  }
}
