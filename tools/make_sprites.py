"""ドット絵をコードで描いて PNG に書き出す（AI が描いた絵の元データ）
使い方: python3 tools/make_sprites.py  → public/assets/ に出力
"""
from PIL import Image
import json, math, os, random

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
FW, FH = 40, 40  # 1コマの大きさ
WHITE=(244,248,255,255); SHADE=(190,206,230,255); DEEP=(150,170,205,255)
BLACK=(30,30,46,255); ORANGE=(255,140,50,255); CLEAR=(0,0,0,0)

PAD=10
def ell(p, cx, cy, rx, ry, col, w=FW+2*PAD, h=FH+2*PAD):
    for y in range(int(cy-ry-1), int(cy+ry+2)):
        for x in range(int(cx-rx-1), int(cx+rx+2)):
            if 0<=x<w and 0<=y<h and ((x+.5-cx)/rx)**2+((y+.5-cy)/ry)**2<=1: p[x,y]=col

def outline(img, col=BLACK):
    w,h=img.size; src=img.copy(); s=src.load(); d=img.load()
    for y in range(h):
        for x in range(w):
            if s[x,y][3]==0 and any(0<=x+dx<w and 0<=y+dy<h and s[x+dx,y+dy][3] for dx,dy in((1,0),(-1,0),(0,1),(0,-1))): d[x,y]=col

def snowman(main, dark, bob=0, squash=0, back=(0,0), front=(0,0), lean=0, hurt=False, tail=0):
    """右向き。back/front はグローブの位置（体の中心からのずれ）"""
    img=Image.new('RGBA',(FW+2*PAD,FH+2*PAD),CLEAR); p=img.load()
    bx, by = 16+lean+PAD, 29+bob+PAD
    ell(p, bx-9+back[0], by-4+back[1], 3, 3, dark)  # 奥のグローブ
    ell(p, bx+1, by+squash, 9+squash, 8-squash, SHADE); ell(p, bx, by-1+squash, 8+squash, 7-squash, WHITE)
    hx, hy = bx+lean, by-13+squash
    ell(p, hx+1, hy, 8, 7.5, SHADE); ell(p, hx+0.5, hy-0.5, 7.2, 6.8, WHITE)
    for x in range(int(hx-7), int(hx+9)): p[x,int(hy-5)]=main; p[x,int(hy-4)]=dark  # ハチマキ
    for i in range(4): p[int(hx-8-i//2), int(hy-4+i+tail*(i%2))]=main
    if hurt:
        for ex in (hx-2, hx+3):
            p[int(ex-1),int(hy-1)]=BLACK; p[int(ex+1),int(hy+1)]=BLACK; p[int(ex),int(hy)]=BLACK; p[int(ex+1),int(hy-1)]=BLACK; p[int(ex-1),int(hy+1)]=BLACK
    else:
        for ex in (hx-2, hx+3):
            p[int(ex),int(hy-1)]=BLACK; p[int(ex),int(hy)]=BLACK
        p[int(hx-3),int(hy-2)]=BLACK; p[int(hx+4),int(hy-2)]=BLACK
    for i in range(3): p[int(hx+5+i), int(hy+2)]=ORANGE
    ell(p, bx+10+front[0], by-2+front[1], 3, 3, main)  # 手前のグローブ
    p[int(bx+9+front[0]), int(by-3+front[1])]=WHITE
    outline(img); return img.crop((PAD,PAD,PAD+FW,PAD+FH))

FRAMES = [  # 名前, 引数
 ('idle0', {}), ('idle1', {'bob':1,'squash':0}),
 ('walk0', {'front':(1,-1),'back':(-1,1),'tail':0}), ('walk1', {'bob':-1,'tail':1}),
 ('walk2', {'front':(-1,1),'back':(1,-1),'tail':0}), ('walk3', {'bob':-1,'tail':1}),
 ('jump', {'bob':-1,'squash':-1,'front':(-1,-6),'back':(1,-6),'tail':1}),
 ('fall', {'front':(0,-8),'back':(0,-8),'tail':1}),
 ('jab', {'front':(7,-2),'lean':1}),
 ('smash0', {'front':(-6,0),'lean':-2}), ('smash1', {'front':(9,-2),'lean':2,'squash':1}),
 ('upper', {'front':(-2,-16),'bob':-1}),
 ('air', {'front':(7,2),'back':(-4,-4),'tail':1}),
 ('spike', {'front':(-2,8),'back':(-3,7)}),
 ('hurt', {'hurt':True,'front':(-6,-8),'back':(4,-9),'lean':-1}),
 ('crouch',dict(squash=4,front=(-2,4),back=(1,4))),
 ('low',dict(squash=4,lean=1,front=(8,6))),
 ('sweep',dict(squash=3,lean=1,front=(8,6),back=(-4,8))),
 ('back',dict(lean=-1,front=(-21,-5),back=(-2,-3))),
 ('guard',dict(squash=2,front=(-3,-7),back=(2,-6))),
 ('grab',dict(lean=2,front=(7,-6),back=(24,5))),
 ('throw',dict(lean=2,front=(7,-12),back=(1,5),tail=1)),
 ('ledge',dict(front=(1,-13),back=(17,-14),bob=1)),
 ('helpless',dict(front=(-2,6),back=(2,8),lean=-1,tail=1)),
 ('dizzy',dict(hurt=True,squash=2,front=(1,5),back=(1,6),lean=2)),
 ('head',dict(bob=-4,squash=-2,front=(0,4),back=(0,5))),
 ('raise',dict(front=(-3,-20),back=(1,-18),squash=-1)),
 ('spin',dict(squash=4,front=(-7,-1),back=(4,0),bob=-4)),
 ('dash',dict(lean=4,squash=2,front=(0,-3),back=(-5,3))),
 ('ball',{}), ('wave',{}),
]

def projectile(name, main):
    img=Image.new('RGBA',(FW,FH),CLEAR)
    p=img.load()
    if name=='ball':
        ell(p,20,20,4,4,SHADE)
        ell(p,19,19,3,3,WHITE)
    else:
        for x,r in ((14,3),(19,6),(24,4)):
            ell(p,x,25-r,3,r,SHADE)
            ell(p,x,24-r,2,r-1,WHITE)
            p[x,24]=main
    outline(img)
    return img

def sheet(main, dark, name):
    img=Image.new('RGBA',(FW*len(FRAMES),FH),CLEAR)
    for i,(pose,kw) in enumerate(FRAMES):
        frame = projectile(pose,main) if pose in ('ball','wave') else snowman(main,dark,**kw)
        img.alpha_composite(frame,(i*FW,0))
    img.save(os.path.join(OUT, name))

def stage():
    W,H=320,72; img=Image.new('RGBA',(W,H),CLEAR); p=img.load(); rnd=random.Random(3)
    GRASS=(112,186,88,255); GRASS2=(78,150,70,255); DIRT=(148,104,70,255); DIRT2=(118,80,56,255); ROCK=(96,92,110,255)
    for x in range(W):
        u=x/(W-1); depth=int(10+(H-14)*math.sin(math.pi*u)**0.8)
        for y in range(depth):
            c = GRASS if y<3 else GRASS2 if y<5 else DIRT if y<depth*0.6 else ROCK
            if c in (DIRT,ROCK) and rnd.random()<0.12: c = DIRT2 if c==DIRT else (78,74,92,255)
            p[x,y]=c
        if rnd.random()<0.25: p[x,0]=GRASS2
        if rnd.random()<0.05:
            for y in range(depth, min(H, depth+rnd.randint(2,6))): p[x,y]=(80,130,64,255)  # たれ下がる根
    outline(img); img.save(os.path.join(OUT,'island.png'))
    plat=Image.new('RGBA',(72,8),CLEAR); q=plat.load()
    for x in range(1,71):
        for y in range(0,6): q[x,y]=(214,190,130,255) if y<2 else (170,140,90,255)
        if x%9==0:
            for y in range(6): q[x,y]=(140,112,72,255)
    outline(plat); plat.save(os.path.join(OUT,'platform.png'))
    cloud=Image.new('RGBA',(48,20),CLEAR); c=cloud.load()
    for cx,cy,r in((14,12,8),(26,9,9),(36,13,7)): ell(c,cx,cy,r,r*0.8,(255,255,255,200),48,20)
    cloud.save(os.path.join(OUT,'cloud.png'))

if __name__=='__main__':
    os.makedirs(OUT, exist_ok=True)
    sheet((226,60,60,255),(160,30,40,255),'snow-red.png')
    sheet((60,120,230,255),(30,70,160,255),'snow-blue.png')
    with open(os.path.join(OUT,'..','..','src','characters','frames.json'),'w',encoding='utf8') as f:
        json.dump({pose:i for i,(pose,_) in enumerate(FRAMES)},f,indent=2)
        f.write('\n')
    stage()
    print('frames:', [n for n,_ in FRAMES])
