// 時間は60分の1秒、速度は毎秒の移動量。判定は中心からの横・縦・幅・高さ。
function move(pose, startup, active, recovery, damage, base, growth, angle, box, extra = {}) {
  return { pose, startup, active, recovery, damage, base, growth, angle, box, ...extra }
}

export const snowman = {
  weight:100, walk:72, run:150, air:130, jump:360, short:240,
  airJump:265, jumps:1, squat:3, fastFall:460,
  shield:36, regen:0.09, dizzy:120, ledgeGrace:30, hold:100, pummelDelay:18,
  dodge: { roll:[16,12,145], spot:[13,12,0], air:[17,16,110] },
  moves: {
    jab: move('one',3,3,8,2,35,0.1,15,[14,-2,10,9],{wave:0, reach:[23,-2,12,14], glow:[5,1], next:'jab2'}),
    jab2: move('two',3,3,8,4,135,1.5,30,[16,-3,11,10],{wave:1, reach:[26,-3,14,16], glow:[-10,2]}),
    side: move('side',12,4,22,12,145,3.6,35,[18,-3,11,10],{wave:2, reach:[29,-3,20,24], glow:[-11,5], speed:65}),
    back: move('back',5,3,12,6,120,2,30,[-10,-1,10,10],{wave:3, reach:[-16,-1,16,16], glow:[1,-1], reverse:true}),
    up: move('up',8,5,18,14,210,4.3,88,[1,-17,24,12],{wave:4, reach:[1,-26,32,22], glow:[10,8]}),
    low: move('low',9,4,18,7,140,2,24,[2,11,34,9],{wave:5, reach:[1,10,62,10], glow:[12,-10], both:true}),
    neutralAir: move('neutralAir',4,8,10,6,125,2,46,[4,-3,24,24],{wave:6, reach:[0,0,44,44], glow:[13,-4], landing:6, both:true}),
    frontAir: move('frontAir',10,4,16,9,155,2.8,35,[16,1,12,14],{wave:7, reach:[25,6,20,24], glow:[3,-18], landing:6}),
    backAir: move('backAir',8,4,14,12,165,3.4,35,[-11,-3,10,16],{wave:8, reach:[-18,-3,18,28], glow:[1,-5], landing:6, reverse:true}),
    upAir: move('upAir',6,5,12,8,185,2.9,85,[1,-15,18,16],{wave:9, reach:[1,-25,26,20], glow:[12,-3], landing:6}),
    downAir: move('downAir',14,5,20,10,190,3,-90,[1,12,15,10],{wave:10, reach:[1,22,24,18], glow:[5,-18], landing:6}),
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
