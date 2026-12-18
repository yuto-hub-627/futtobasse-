import Phaser from 'phaser';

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
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x3d6fc4, 0x3d6fc4, 0x9cc8f0, 0x9cc8f0, 1);
    sky.fillRect(0, 0, W, H);
    this.clouds = [[60, 50, 0.08], [300, 30, 0.05], [420, 90, 0.1]].map(([x, y, v]) =>
      Object.assign(this.add.image(x, y, 'cloud').setAlpha(0.8), { speed: v }));
    this.add.image(W / 2, 200, 'island').setOrigin(0.5, 0);
    const red = this.add.sprite(W / 2 - 50, 182, 'snow-red', 10);
    const blue = this.add.sprite(W / 2 + 50, 182, 'snow-blue', 9).setFlipX(true);
    this.tweens.add({ targets: [red, blue], y: '-=3', yoyo: true, repeat: -1, duration: 500 });

    const title = this.add.text(W / 2, 70, 'フットバセ', {
      fontSize: '44px', fontStyle: 'bold', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 8,
    }).setOrigin(0.5);
    this.tweens.add({ targets: title, scale: 1.04, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.inOut' });
    this.add.text(W / 2, 108, 'ゆきだるま ふっとばし たいせん', { fontSize: '11px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 3 }).setOrigin(0.5);

    const start = this.add.text(W / 2, 135, 'Enter / Space で スタート', { fontSize: '14px', color: '#ffe680', stroke: '#1e1e2e', strokeThickness: 4 }).setOrigin(0.5);
    this.tweens.add({ targets: start, alpha: 0.3, yoyo: true, repeat: -1, duration: 600 });
    this.add.text(W / 2, 255, '1P: WASD 移動・ジャンプ ／ Space 攻撃      2P: 矢印 ／ Enter 攻撃', {
      fontSize: '9px', color: '#ffffff', stroke: '#1e1e2e', strokeThickness: 3,
    }).setOrigin(0.5);

    this.input.keyboard.once('keydown-ENTER', () => this.scene.start('battle'));
    this.input.keyboard.once('keydown-SPACE', () => this.scene.start('battle'));
  }

  update() {
    for (const c of this.clouds) { c.x += c.speed; if (c.x > W + 30) c.x = -30; }
  }
}
