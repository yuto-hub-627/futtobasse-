import Phaser from 'phaser';
import { Net } from './net.js';

const W = 480, H = 270;

export class TitleScene extends Phaser.Scene {
  constructor() { super('title'); }

  preload() {
    this.load.image('island', 'assets/island.png');
    this.load.image('platform', 'assets/platform.png');
    this.load.image('cloud', 'assets/cloud.png');
    for (const c of ['red', 'blue']) this.load.spritesheet('snow-' + c, `assets/snow-${c}.png`, { frameWidth: 40, frameHeight: 40 });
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
    this.add.image(W / 2, 200, 'island').setOrigin(0.5, 0);
    const red = this.add.sprite(W / 2 - 50, 182, 'snow-red', 10);
    const blue = this.add.sprite(W / 2 + 50, 182, 'snow-blue', 9).setFlipX(true);
    this.tweens.add({ targets: [red, blue], y: '-=3', yoyo: true, repeat: -1, duration: 500 });

    const title = this.add.text(W / 2, 70, 'フットバセ', {
      resolution: 4, fontSize: '44px', fontStyle: 'bold', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 8,
    }).setOrigin(0.5);
    this.tweens.add({ targets: title, scale: 1.04, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.inOut' });
    this.add.text(W / 2, 108, 'ゆきだるま ふっとばし たいせん', { resolution: 4, fontSize: '11px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 3 }).setOrigin(0.5);

    // メニュー
    this.items = ['1台で対戦', '部屋を作る（オンライン）', '部屋に入る（オンライン）'];
    this.cursor = 0;
    this.menuTexts = this.items.map((t, i) => this.add.text(W / 2, 128 + i * 16, t, { resolution: 4, fontSize: '12px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 4 }).setOrigin(0.5));
    this.msg = this.add.text(W / 2, 128, '', { resolution: 4, fontSize: '13px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 4, align: 'center' }).setOrigin(0.5).setVisible(false);
    this.mode = 'menu';
    this.code = '';
    this.drawMenu();
    this.add.text(W / 2, 255, '1P: WASD 移動・ジャンプ ／ Space 攻撃      2P: 矢印 ／ Enter 攻撃', {
      resolution: 4, fontSize: '9px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 3,
    }).setOrigin(0.5);

    this.input.keyboard.on('keydown', (e) => this.onKey(e));
  }

  drawMenu() {
    this.menuTexts.forEach((t, i) => t.setVisible(this.mode === 'menu').setText((i === this.cursor ? '▶ ' : '　') + this.items[i]).setColor(i === this.cursor ? '#ffe680' : '#ffffff'));
    this.msg.setVisible(this.mode !== 'menu');
  }

  showMsg(text) { this.msg.setText(text); this.drawMenu(); }

  onKey(e) {
    const k = e.key;
    if (this.mode === 'menu') {
      if (k === 'ArrowUp' || k === 'w' || k === 'W') this.cursor = (this.cursor + 2) % 3;
      if (k === 'ArrowDown' || k === 's' || k === 'S') this.cursor = (this.cursor + 1) % 3;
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
    if (this.cursor === 0) return this.scene.start('battle', { mode: 'local' });
    if (this.cursor === 1) return this.connect('host', String(Math.floor(1000 + Math.random() * 9000)));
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
