import { LobbyScene } from './LobbyScene.js';
import Phaser from 'phaser';
import { TitleScene } from './TitleScene.js';
import { BattleScene } from './BattleScene.js';

document.fonts.load('16px DotGothic16', 'フットバセ').then(() => {
  window.game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 1920,
    height: 1080,
    pixelArt: true,
    fps: { target: 60, limit: 60 },
    backgroundColor: '#2b3a55',
    physics: { default: 'arcade', arcade: { gravity: { y: 900 }, debug: false } },
    scale: { mode: Phaser.Scale.EXPAND, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { gamepad: true },
    scene: [TitleScene, LobbyScene, BattleScene],
  });
});
