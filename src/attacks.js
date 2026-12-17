// 技のデータ。数字を変えるだけで調整できる
// startup/active/recovery はフレーム数（60fps）。hitbox はキャラの中心から見た位置（向きで左右反転）
// knockback = base + 受けた側の％ × growth。angle は度（0=前、90=真上、-90=真下）
export const ATTACKS = {
  jab:    { startup: 3,  active: 3, recovery: 8,  damage: 3,  base: 90,  growth: 2.0, angle: 30,  hitbox: { x: 13, y: -2,  w: 14, h: 10 } },
  smash:  { startup: 12, active: 4, recovery: 20, damage: 12, base: 160, growth: 6.5, angle: 35,  hitbox: { x: 15, y: -2,  w: 18, h: 12 } },
  upper:  { startup: 6,  active: 4, recovery: 14, damage: 8,  base: 140, growth: 5.0, angle: 85,  hitbox: { x: 2,  y: -18, w: 18, h: 14 } },
  air:    { startup: 5,  active: 5, recovery: 10, damage: 7,  base: 120, growth: 4.0, angle: 40,  hitbox: { x: 11, y: 0,   w: 16, h: 16 } },
  spike:  { startup: 9,  active: 4, recovery: 16, damage: 10, base: 110, growth: 4.5, angle: -80, hitbox: { x: 0,  y: 16,  w: 16, h: 12 } },
};

// 吹っ飛びの強さ（px/秒）
export function knockbackPower(attack, percent) {
  return attack.base + percent * attack.growth;
}
