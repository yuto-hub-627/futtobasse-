import { colors } from './lobby.js';
import Phaser from 'phaser';
import { Net } from './net.js';

import { settings, configure, labels } from './input.js';
import frames from './characters/frames.json';

import { W as worldWidth, H as worldHeight } from './stage.js';

const W = worldWidth / 1.5, H = worldHeight / 1.5;

export class TitleScene extends Phaser.Scene {
  constructor() { super('title'); }

  preload() {
    this.load.image('island', 'assets/island.png');
    this.load.image('platform', 'assets/platform.png');
    this.load.image('cloud', 'assets/cloud.png');
    for (const c of Object.keys(colors)) this.load.spritesheet('snow-' + c, `assets/snow-${c}.png`, { frameWidth: 40, frameHeight: 40 });
  }

  create() {
    // 480x270 の世界を4倍で描く（ドット絵はくっきり・文字はなめらか）
    const cam = this.cameras.main;
    const fit = () => cam.setZoom(Math.min(this.scale.width / W, this.scale.height / H)).centerOn(W / 2, H / 2);
    fit();
    this.scale.on('resize', fit);
    this.events.once('shutdown', () => this.scale.off('resize', fit));
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x3d6fc4, 0x3d6fc4, 0x9cc8f0, 0x9cc8f0, 1);
    sky.fillRect(-W, 0, W * 3, H);
    sky.fillStyle(0x3d6fc4).fillRect(-W, -H, W * 3, H);
    sky.fillStyle(0x9cc8f0).fillRect(-W, H, W * 3, H);
    this.clouds = [[60, 50, 0.08], [300, 30, 0.05], [420, 90, 0.1]].map(([x, y, v]) =>
      Object.assign(this.add.image(x, y, 'cloud').setAlpha(0.8), { speed: v }));
    this.add.image(W / 2, 200, 'island').setScale(2 / 3, 1).setOrigin(0.5, 0);
    const red = this.add.sprite(W / 2 - 50, 182, 'snow-red', frames.side1);
    const blue = this.add.sprite(W / 2 + 50, 182, 'snow-blue', frames.side0).setFlipX(true);
    this.tweens.add({ targets: [red, blue], y: '-=3', yoyo: true, repeat: -1, duration: 500 });

    const title = this.add.text(W / 2, 54, 'フットバセ', {
      fontFamily: 'DotGothic16', resolution: 4, fontSize: '44px', fontStyle: 'bold', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 5,
    }).setOrigin(0.5);
    this.tweens.add({ targets: title, scale: 1.04, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.inOut' });
    this.add.text(W / 2, 92, 'ゆきだるま ふっとばし たいせん', { fontFamily: 'DotGothic16', resolution: 4, fontSize: '11px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 2 }).setOrigin(0.5);

    // メニュー
    this.items = ['1台のパソコンで', '複数台のパソコンで', 'キー設定'];
    this.cursor = 0;
    this.menuTexts = this.items.map((t, i) => this.add.text(W / 2, 116 + i * 19, t, { fontFamily: 'DotGothic16', resolution: 4, fontSize: '12px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 2 }).setOrigin(0.5)
      .setInteractive({useHandCursor:true}).on('pointerdown', () => {
        if (this.mode !== 'menu' && this.mode !== 'online') return;
        this.cursor = i;
        this.choose();
      }));
    this.msg = this.add.text(W / 2, 128, '', { fontFamily: 'DotGothic16', resolution: 4, fontSize: '13px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 2, align: 'center' }).setOrigin(0.5).setVisible(false);
    this.mode = 'menu';
    this.code = '';
    this.footer = this.add.text(W / 2, 255, '', {
      fontFamily: 'DotGothic16', resolution: 4, fontSize: '9px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 2,
    }).setOrigin(0.5);

    this.drawMenu();
    this.panel = this.add.container(W / 2,H / 2).setDepth(5).setVisible(false);
    this.panel.add(this.add.rectangle(0,0,348,244,0x172947,0.98));
    this.rows = [];
    const line = (x,y,size) => {
      const t = this.add.text(x,y,'',{fontFamily: 'DotGothic16', resolution:4,fontSize:size+'px',color:'#ffffff'}).setOrigin(0.5);
      this.panel.add(t);
      return t;
    };
    line(0,-103,15).setText('キー設定');
    for (const [i,x] of [-81,81].entries()) {
      line(x,-82,12).setText((i+1)+'P').setColor(i ? '#91caff' : '#ff9999');
      this.rows.push(labels.slice(0,9).map((_,j) => line(x,-64+j*16,11)));
    }
    line(0,76,9).setText('ON だと上強は出しにくい').setColor('#c6dcff');
    this.restore = line(0,90,11);
    this.help = line(0,105,10);
    this.input.keyboard.on('keydown', (e) => this.onKey(e));
  }

  drawMenu() {
    const online = this.mode === 'online';
    const items = online ? ['部屋を作る','部屋に入る'] : this.items;
    this.menuTexts.forEach((t, i) => t.setVisible((online || this.mode === 'menu') && i < items.length)
      .setText((i === this.cursor ? '▶ ' : '　') + (items[i] || '')).setColor(i === this.cursor ? '#ffe680' : '#ffffff'));
    this.msg.setVisible(!online && this.mode !== 'menu');
    this.footer.setText(online ? 'オンライン（2人）　上下で選択　Enter で決定　Esc でもどる' : '上下で選択　Enter で決定　／　操作は「キー設定」で確認');
  }

  showMsg(text) { this.msg.setText(text); this.drawMenu(); }

  drawSettings() {
    this.panel.setVisible(true);
    this.rows.forEach((rows,i) => rows.forEach((text,j) => {
      const selected = i === this.player && j === this.row;
      const key = settings[i][j];
      const value = j === 8 ? (key ? 'ON' : 'OFF') : key.replace(/^Key|^Digit/,'');
      text.setText(labels[j] + '　' + (selected && this.listening ? '…' : value))
        .setColor(selected ? '#ffe680' : '#ffffff');
    }));
    this.restore.setText(labels[9]).setColor(this.row === 9 ? '#ffe680' : '#ffffff');
    this.help.setText(this.listening ? '割り当てるキーを押す　Esc で取消' : '矢印で選択　Enter で変更　Esc でもどる');
  }

  onKey(e) {
    if (e.repeat) return;
    if (this.mode === 'settings') {
      e.preventDefault();
      if (e.key === 'Escape' && !this.listening) {
        this.panel.setVisible(false);
        this.mode = 'menu';
        return this.drawMenu();
      }
      if (this.listening) {
        if (e.key !== 'Escape' && e.code) configure(this.player,this.row,e.code);
        this.listening = false;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') this.player ^= 1;
      else if (e.key === 'ArrowUp') this.row = (this.row+9)%10;
      else if (e.key === 'ArrowDown') this.row = (this.row+1)%10;
      else if (e.key === 'Enter') {
        if (this.row < 8) this.listening = true;
        else configure(this.player,this.row);
      }
      return this.drawSettings();
    }
    const k = e.key;
    if (this.mode === 'menu' || this.mode === 'online') {
      const count = this.mode === 'online' ? 2 : this.items.length;
      if (k === 'Escape' && this.mode === 'online') {
        this.mode = 'menu';
        this.cursor = 0;
        return this.drawMenu();
      }
      if (k === 'ArrowUp' || k === 'w' || k === 'W') this.cursor = (this.cursor + count - 1) % count;
      if (k === 'ArrowDown' || k === 's' || k === 'S') this.cursor = (this.cursor + 1) % count;
      if (k === 'Enter' || k === ' ') return this.choose();
      return this.drawMenu();
    }
    if (k === 'Escape') { this.net?.close(); this.net = null; this.mode = 'menu'; return this.drawMenu(); }
    if (this.mode === 'join') {
      if (/^[0-9]$/.test(k) && this.code.length < 4) this.code += k;
      if (k === 'Backspace') this.code = this.code.slice(0, -1);
      if (k === 'Enter' && this.code.length === 4) return this.connect('guest', this.code);
      this.showMsg(`部屋コードを入れてください\n\n[ ${this.code.padEnd(4, '_')} ]\n\nEnter で入る　Esc でもどる`);
    }
  }

  choose() {
    if (this.mode === 'menu') {
      if (this.cursor === 0) return this.scene.start('lobby');
      if (this.cursor === 1) {
        this.mode = 'online';
        this.cursor = 0;
        return this.drawMenu();
      }
      this.mode = 'settings';
      this.row = this.player = 0;
      this.listening = false;
      return this.drawSettings();
    }
    if (this.cursor === 0) return this.connect('host', String(Math.floor(1000 + Math.random() * 9000)));
    this.mode = 'join'; this.code = '';
    this.showMsg('部屋コードを入れてください\n\n[ ____ ]\n\nEnter で入る　Esc でもどる');
  }

  connect(role, code) {
    this.mode = 'wait';
    this.showMsg(role === 'host' ? `部屋コード　${code}\n\n相手にこの番号を伝えてください\n相手を待っています…\n\nEsc でやめる` : `部屋 ${code} に入っています…`);
    const net = this.net = new Net(role, code);
    net.on('start', () => { this.net = null; this.scene.start('battle', { mode: role, net }); })
      .on('error', (m) => { net.close(); this.net = null; this.mode = 'err'; this.showMsg(`${m.msg}\n\nEsc でもどる`); })
      .on('close', () => { if (this.mode === 'wait') { this.mode = 'err'; this.showMsg('つながりませんでした\n\nEsc でもどる'); } });
  }

  update() {
    for (const c of this.clouds) { c.x += c.speed; if (c.x > W + 30) c.x = -30; }
  }
}
