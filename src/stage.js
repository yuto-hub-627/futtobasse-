export const W = 720, H = 405;
export const islandWidth = W * 2 / 3;
export const groundY = Math.round(H * 32 / 45);
export const leftEdge = (W - islandWidth) / 2 + 2;
export const rightEdge = W - leftEdge;

// 1回のジャンプで次の台に届く高さにする
const step = 56;
export const platforms = [
  [W / 2 - islandWidth / 4, groundY - step],
  [W / 2 + islandWidth / 4, groundY - step],
  [W / 2, groundY - 2 * step],
];
