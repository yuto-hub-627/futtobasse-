// 時間は60分の1秒、速度は毎秒の移動量。判定は中心からの横・縦・幅・高さ。
function move(pose, startup, active, recovery, damage, base, growth, angle, box, extra = {}) {
  return { pose, startup, active, recovery, damage, base, growth, angle, box, ...extra }
}

export const snowman = {
  weight:100, walk:72, run:150, runAfter:16, air:130, jump:360, short:240,
  airJump:320, jumps:1, squat:3, fastFall:460, flick:8, charge:60, bonus:0.4,
  shield:36, regen:0.09, dizzy:120, ledgeGrace:30, hold:100, pummelDelay:18,
  dodge: { roll:[16,12,145], spot:[13,12,0], air:[17,16,110] },
  moves: {
    jab: move('jab',3,3,7,2,35,0.1,15,[13,-2,15,10],{next:'jab2'}),
    jab2: move('jab',2,3,7,2,40,0.1,20,[15,-1,16,11],{next:'jab3'}),
    jab3: move('upper',4,5,12,5,155,1.6,65,[12,-8,19,24]),
    side: move('smash1',5,4,13,8,125,2.5,32,[17,-1,23,12]),
    up: move('head',5,6,11,7,225,1.7,85,[2,-13,21,21]),
    low: move('low',4,4,11,6,135,2,16,[14,9,20,9]),
    dash: move('dash',4,9,17,9,165,2.4,45,[10,0,21,24],{speed:177}),
    sideSmash: move('smash1',12,4,22,12,130,3.6,35,[16,-2,22,14],{charge:true}),
    upSmash: move('raise',10,6,21,14,210,4,88,[1,-14,28,25],{charge:true}),
    lowSmash: move('sweep',9,5,20,13,155,3.4,22,[0,7,51,14],{charge:true,both:true}),
    neutralAir: move('spin',3,10,10,6,125,2,46,[0,0,32,30],{spin:true,both:true}),
    frontAir: move('air',6,6,13,9,155,2.8,35,[13,2,18,23]),
    backAir: move('back',5,5,16,12,165,3.4,35,[-14,-2,20,15],{reverse:true}),
    upAir: move('head',4,5,12,8,185,2.9,85,[0,-14,22,19]),
    downAir: move('spike',9,5,16,10,190,3,-90,[0,16,18,14]),
    snow: move('throw',7,1,16,0,0,0,0,null,{shot:'ball'}),
    ball: move('ball',0,1,0,5,100,1.6,28,[0,0,9,9],{speed:175,life:100}),
    rush: move('jab',4,13,20,10,170,2.6,32,[14,0,20,17],{speed:285}),
    rise: move('upper',2,21,14,11,230,2.8,82,[2,-9,26,29],{lift:425,spin:true}),
    slam: move('sweep',8,1,21,0,0,0,0,null,{shot:'wave'}),
    dive: move('spike',1,1,0,0,0,0,0,null,{fall:530}),
    wave: move('wave',0,1,0,9,195,2.1,62,[0,0,16,12],{speed:163,life:22}),
    grab: move('grab',5,4,18,0,0,0,0,[11,0,13,20]),
    pummel: move('jab',0,1,8,3,0,0,0,null),
    forward: move('throw',0,1,14,8,200,2.6,35,null),
    backward: move('throw',0,1,14,9,190,2.8,42,null,{reverse:true}),
    toss: move('raise',0,1,14,7,230,2.6,90,null),
    bounce: move('sweep',0,1,8,6,175,0.5,73,null),
  },
}
