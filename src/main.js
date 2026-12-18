import Phaser from 'phaser';
import { TitleScene } from './TitleScene.js';
import { BattleScene } from './BattleScene.js';

// 低い解像度で描いて拡大する（ドット絵向け）
window.game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 480,
  height: 270,
  pixelArt: true,
  backgroundColor: '#2b3a55',
  physics: { default: 'arcade', arcade: { gravity: { y: 900 }, debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [TitleScene, BattleScene],
});
