# フットバセ (Futtobasse) - 開発ドキュメント

> 2026-12-17 から Phaser 3 + Vite で作り直し中。前の Canvas 版は `legacy/` とブランチ `milestone/v0-canvas-old`。
> 公開は Cloudflare Pages（サブドメインは本人に確認中）、オンライン対戦は Cloudflare の部屋サーバー（Durable Objects + WebSocket）の予定。
> **元ネタのゲームの名前・キャラ・ステージ・ロゴ・音・見た目は使わない**（画面やファイルに元ネタの名前を出さない）。
> 段階ごとに `milestone/…` ブランチを残し（タグはこの環境から push できないため）、頼み方とおもしろいバグを `docs/devlog.md` に残す（動画の素材）。

## 動かし方

`npm ci` → `npm run dev`（確認）／`npm run build`（出力 `dist`）

---

## 以下は前の Canvas 版のメモ（参考）


## プロジェクト概要

ふっとばし系の2人対戦Webゲーム。
WEBゲームとしてGitHub Pagesで公開予定。

## 技術スタック

- HTML5 Canvas
- Vanilla JavaScript (ES6+)
- CSS3
- GitHub Pages でホスティング

## ゲーム仕様

### 基本ルール
- 2人対戦（ローカル対戦）
- 3ストック制
- 制限時間3分
- ダメージ蓄積で吹っ飛びやすくなる
- 画面外に出るとストック消失

### キャラクター
- 1P: 赤色の二頭身雪だるまキャラ
- 2P: 青色の二頭身雪だるまキャラ

### 操作系

| アクション | 1P (WASD) | 2P (矢印キー) |
|-----------|-----------|--------------|
| 移動 | A/D | ←/→ |
| ジャンプ | W | ↑ |
| しゃがみ | S | ↓ |
| 攻撃 | Space | Enter |
| ガード | A+D同時 | ←+→同時 |

### 攻撃パターン

**地上**
- 短押し (< 800ms): 強パンチ（しゃがみに当たらない高さ）
- 長押し (≥ 800ms): 波動拳（飛び道具）
- 上 + 攻撃: アッパー
- 横 + 攻撃: スライド2段ジャブ
- 下 + 攻撃: つかみ攻撃（ガード貫通）

**空中**
- 攻撃: 振り下ろし拳

### ステージ
- 空中に浮いた島
- メインステージ + 台3つ

### ゲームフロー
1. 321カウントダウン
2. バトル開始（3分）
3. ストック0またはタイムアップで終了
4. 勝者表示 → リトライ

## 実装TODO

### Phase 1: 基盤 ✅
- [x] プロジェクト構成作成（index.html / game.js / style.css）
- [x] Canvasセットアップ
- [x] ゲームループ（requestAnimationFrame）
- [x] キャラクター描画（雪だるま形）
- [x] 物理演算（重力・ジャンプ・移動）
- [x] ステージ・台の描画と衝突判定

### Phase 2: 戦闘システム ✅
- [x] 攻撃アニメーション
- [x] ヒット判定
- [x] ダメージ蓄積とノックバック計算
- [x] ガードシステム
- [x] 全攻撃パターン実装

### Phase 3: ゲームシステム ✅
- [x] ストック管理
- [x] 場外判定・復帰
- [x] 321カウントダウン
- [x] タイマー（3分）
- [x] 勝敗判定・リトライ

### Phase 4: 演出・polish ⬜
- [ ] ヒットエフェクト（パーティクル）
- [ ] ダメージ表示UI（%表示）
- [ ] 波動拳エフェクト
- [ ] BGM・SE（Web Audio API）
- [ ] GitHub Pages デプロイ設定

## ファイル構成

```
SMASH BROS/
├── CLAUDE.md
├── index.html
├── style.css
├── game.js
└── README.md
```

## GitHub Pages デプロイ手順

1. GitHubリポジトリ作成
2. `git init && git add . && git commit -m "Initial commit"`
3. `git push origin main`
4. GitHub Settings > Pages > Source: main branch
