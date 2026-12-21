"""ドット絵をコードで描いて PNG に書き出す（AI が描いた絵の元データ）
使い方: python3 tools/make_sprites.py  → public/assets/ に出力
"""
from PIL import Image, ImageDraw, ImageFont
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

def snowman(main, dark, bob=0, squash=0, back=(0,0), front=(0,0), lean=0, hurt=False, tail=0, hands=None, dip=0):
    """右向き。back/front はグローブの位置（体の中心からのずれ）"""
    img=Image.new('RGBA',(FW+2*PAD,FH+2*PAD),CLEAR); p=img.load()
    bx, by = 16+lean+PAD, 29+bob+PAD
    if not hands: ell(p, bx-9+back[0], by-4+back[1], 3, 3, dark)  # 奥のグローブ
    ell(p, bx+1, by+squash, 9+squash, 8-squash, SHADE); ell(p, bx, by-1+squash, 8+squash, 7-squash, WHITE)
    hx, hy = bx+lean, by-13+squash
    if dip: hy += dip
    elif hands and squash >= 3: hy += squash-2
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
    if not hands: ell(p, bx+10+front[0], by-2+front[1], 3, 3, main)  # 手前のグローブ
    if not hands: p[int(bx+9+front[0]), int(by-3+front[1])]=WHITE
    if hands:
        # 攻撃中は奥の手も体の前に出す。手の座標は40角の左上基準。
        for i in range(6):
            y = int(hy-4+tail*i/5)
            x = int(hx-7-i) if not dip else int(hx-7-min(i,3))
            p[x,y],p[x,y+1] = main,dark
        for (x,y),color in zip(hands,(dark,main)):
            ell(p,x+PAD,y+PAD,3.5,3.5,BLACK)
            ell(p,x+PAD,y+PAD,3,3,color)
            p[x+PAD-1,y+PAD-2]=WHITE
    outline(img); return img.crop((PAD,PAD,PAD+FW,PAD+FH))

FRAMES = [  # 名前, 引数
 ('idle0', {}), ('idle1', {'bob':1,'squash':0}),
 ('walk0', {'front':(1,-1),'back':(-1,1),'tail':0}), ('walk1', {'bob':-1,'tail':1}),
 ('walk2', {'front':(-1,1),'back':(1,-1),'tail':0}), ('walk3', {'bob':-1,'tail':1}),
 ('jump', {'bob':-1,'squash':-1,'front':(-1,-6),'back':(1,-6),'tail':1}),
 ('fall', {'front':(0,-8),'back':(0,-8),'tail':1}),
 ('jab', {'front':(7,-2),'lean':1}),
 ('windup', {'front':(-6,0),'lean':-2}),
 ('upper', {'front':(-2,-16),'bob':-1}),
 ('spike', {'front':(-2,8),'back':(-3,7)}),
 ('hurt', {'hurt':True,'front':(-6,-8),'back':(4,-9),'lean':-1}),
 ('squat',dict(squash=4,front=(-2,4),back=(1,4))),
 ('sweep',dict(squash=3,lean=1,front=(8,6),back=(-4,8))),
 ('guard',dict(squash=2,front=(-3,-7),back=(2,-6))),
 ('grab',dict(lean=2,front=(7,-6),back=(24,5))),
 ('throw',dict(lean=2,front=(7,-12),back=(1,5),tail=1)),
 ('ledge',dict(front=(1,-13),back=(17,-14),bob=1)),
 ('helpless',dict(front=(-2,6),back=(2,8),lean=-1,tail=1)),
 ('dizzy',dict(hurt=True,squash=2,front=(1,5),back=(1,6),lean=2)),
 ('raise',dict(front=(-3,-20),back=(1,-18),squash=-1)),
 ('ball',{}), ('wave',{}),
]

# 傾き、つぶれ、上下移動、奥の手、手前の手、ハチマキの先の高低差
MOTIONS = {
    'one': ('弱① ジャブ', [
        (-1,1,0, 8,23, 21,24, 2), (1,0,0, 10,24, 30,21,-2),
        (2,1,0, 12,23, 32,23,-3), (0,1,0, 9,22, 25,24, 1)]),
    'two': ('弱② クロス', [
        (-1,2,0, 6,25, 25,21, 3), (2,-1,0, 32,20, 16,25,-3),
        (3,1,0, 34,18, 14,27,-2), (1,1,0, 21,22, 24,26, 2)]),
    'side': ('前 ストレート', [
        (-2,3,0, 22,22, 5,28, 4), (3,0,0, 11,26, 34,20,-4),
        (4,2,0, 9,29, 35,23,-3), (2,2,0, 10,25, 27,26, 2)]),
    'back': ('後ろ 肘打ち', [
        (2,2,0, 17,22, 28,23, 3), (-1,0,0, 6,22, 23,25,-2),
        (-2,1,0, 5,19, 20,26,-4), (-1,2,0, 9,25, 24,23, 2)]),
    'up': ('上 突き上げ', [
        (1,4,0, 8,31, 26,31,-3), (0,-2,-4, 8,6, 26,6, 5),
        (0,-1,-5, 6,10, 28,10, 4), (0,2,0, 7,22, 27,22,-2)]),
    'low': ('下 地面叩き', [
        (0,-1,0, 6,13, 28,13, 4), (0,4,0, 5,34, 31,34,-5),
        (1,4,0, 5,35, 33,35,-3), (0,3,0, 8,29, 27,29, 1)]),
    'neutralAir': ('空N 回転', [
        (1,2,-3, 6,19, 29,19, 3), (2,2,-8, 12,20, 28,20,-2),
        (2,2,-6, 10,25, 30,17,-4), (1,1,-2, 7,24, 28,23, 3)]),
    'frontAir': ('空前 振り下ろし', [
        (-1,-1,-1, 8,24, 19,5, 4), (3,1,-2, 11,20, 32,24,-4),
        (4,3,-2, 12,16, 28,34,-5), (2,2,-1, 9,22, 24,30, 1)]),
    'backAir': ('空後 両手押し', [
        (2,2,-2, 17,18, 20,26, 4), (-1,0,-2, 5,16, 5,24,-3),
        (-1,-1,-1, 5,13, 6,26, 4), (0,1,-2, 10,19, 14,26, 3)]),
    'upAir': ('空上 頭突き', [
        (2,4,0, 9,20, 28,20,-3), (0,-2,-5, 8,30, 26,30, 6),
        (-1,-1,-4, 6,26, 26,27, 5), (0,1,-2, 7,21, 28,22,-2)]),
    'downAir': ('空下 両手叩き', [
        (0,-1,-1, 15,5, 21,5, 3), (0,-1,-2, 14,35, 20,35,-5),
        (0,3,-1, 14,35, 20,35,-3), (1,2,-2, 10,30, 25,30, 2)]),
}
for key, (_, poses) in MOTIONS.items():
    for i, (lean,squash,bob,x,y,u,v,tail) in enumerate(poses):
        FRAMES.append((key+str(i),dict(lean=lean,squash=squash,bob=bob,
                                       hands=((x,y),(u,v)),tail=tail)))

FRAMES.extend([
    ('halfCrouch', dict(squash=2, dip=4, hands=((10,26),(26,24)), tail=5)),
    ('crouch', dict(squash=4, dip=8, hands=((13,32),(26,30)), tail=8)),
])

def preview(strip):
    grid = Image.new('RGBA',(560,40+84*(len(MOTIONS)+1)),BLACK)
    draw = ImageDraw.Draw(grid)
    font_path = 'C:/Windows/Fonts/YuGothB.ttc'
    japanese = os.path.exists(font_path)
    font = ImageFont.truetype(font_path,16) if japanese else ImageFont.load_default()
    titles = ['構え','ヒット','振り抜き','戻り'] if japanese else ['Ready','Hit','Follow','Return']
    for i,label in enumerate(titles):
        draw.text((195+i*100,10),label,font=font,fill=SHADE)
    index = dict((name,i) for i,(name,_) in enumerate(FRAMES))
    rows = [(key,label,[key+str(i) for i in range(4)]) for key,(label,_) in MOTIONS.items()]
    rows.append(('crouch','しゃがみ',['idle0','halfCrouch','crouch','halfCrouch']))
    for row,(key,label,poses) in enumerate(rows):
        y = 40+84*row
        draw.rectangle((0,y,559,y+81),fill=(49,58,83,255) if row%2 else (40,48,71,255))
        draw.text((14,y+29),label if japanese else key,font=font,fill=WHITE)
        for i in range(4):
            x = index[poses[i]]*FW
            tile = strip.crop((x,0,x+FW,FH)).resize((80,80),Image.Resampling.NEAREST)
            grid.alpha_composite(tile,(180+i*100,y))
    grid.save(os.path.join(OUT,'..','..','docs','frames.png'))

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
    if name == 'snow-red.png': preview(img)

# MOTIONS の順に4コマずつ。原点は当たり判定の中心（元絵の16,23）。
def effect_pixels(key, frame, edge):
    ink = {}
    ice = (144,229,255,255)
    def dot(x,y,color=WHITE):
        ink[round(x),round(y)] = color

    if key in ('charge','spark'):
        spark = key == 'spark'
        size = (7,10,12,14)[frame] if spark else (3,6,4,2)[frame]
        for i in range(8):
            angle = i*math.pi/4 + (0.2 if spark else 0)
            for r in range(frame*4 if spark else 0, size-(i%2)*2):
                dot(r*math.cos(angle),r*math.sin(angle),ice if i%2 else WHITE)
        if frame < 2:
            for x in range(-2,3):
                for y in range(-2,3):
                    if abs(x)+abs(y)<3: dot(x,y)
    elif key == 'low':
        for sign in (-1,1):
            end = 19+frame*4
            for x in range(end-12,end+1):
                height = max(1,8-abs(end-x-2)*2,5-abs(end-x-8)*2)
                for h in range(height):
                    dot(1+sign*x+h*sign//2,13-h,WHITE if h>=height-2 else ice)
    else:
        # 弧の向き、最大半径、半開き角、中心の高さ
        angle,radius,span,y0 = {
            'one':(0,28,17,-2), 'two':(0,32,18,-3), 'side':(0,38,21,-3),
            'back':(180,23,23,-1), 'up':(-90,36,30,0),
            'neutralAir':(0,21,180,0), 'frontAir':(15,34,25,0),
            'backAir':(180,26,36,-3), 'upAir':(-90,34,24,0),
            'downAir':(90,30,25,0),
        }[key]
        if key == 'frontAir': angle += (frame-2)*9
        radius *= (0.69,0.83,0.95,1)[frame]
        for i in range(-span*2,span*2+1):
            t = i/(span*2)
            if frame == 3 and abs(t) > 0.78: continue
            a = math.radians(angle+i/2)
            width = (2,4,3,1)[frame]
            if key == 'neutralAir':
                width *= 0.7+0.3*math.sin(4*a+frame)
                if frame == 3 and math.sin(4*a)<0: continue
            else:
                width *= 1-t*t
            bend = 0 if key == 'neutralAir' else 5*t*t
            for j in range(1+int(width*2)):
                r = radius-j/2-bend
                dot(r*math.cos(a),y0+r*math.sin(a),WHITE if j<3 else ice)
            if frame in (1,2) and abs(t)<0.55 and key != 'neutralAir':
                dot((radius-7)*math.cos(a),y0+(radius-7)*math.sin(a),ice)
    border = {(x+dx,y+dy):edge for x,y in ink for dx,dy in ((1,0),(-1,0),(0,1),(0,-1))}
    alpha = (255,255,220,115)[frame]
    return {(x+40,y+40):(*c[:3],alpha) for (x,y),c in (border | ink).items()}

EXTRA = {
    'yellow': ((255,211,43), (184,129,14)),
    'green': ((44,197,102), (17,119,68)),
    'orange': ((255,132,27), (181,70,10)),
    'cyan': ((38,213,239), (12,132,176)),
    'purple': ((150,86,230), (85,41,156)),
    'pink': ((255,104,180), (186,39,116)),
}

def effects():
    grid = Image.new('RGBA',(800,80*len(MOTIONS)),BLACK)
    draw = ImageDraw.Draw(grid)
    font_path = 'C:/Windows/Fonts/YuGothB.ttc'
    japanese = os.path.exists(font_path)
    font = ImageFont.truetype(font_path,16) if japanese else ImageFont.load_default()
    for team,(skin,edge) in enumerate([('red',(223,47,70)),('blue',(30,102,230))] + [(k,v[0]) for k,v in EXTRA.items()]):
        strip = Image.open(os.path.join(OUT,'snow-'+skin+'.png'))
        sheet = Image.new('RGBA',(320,1040),CLEAR)
        for row,key in enumerate([*MOTIONS,'charge','spark']):
            for i in range(4):
                tile = Image.new('RGBA',(80,80),CLEAR)
                for pos,color in effect_pixels(key,i,edge).items():
                    tile.putpixel(pos,color)
                sheet.alpha_composite(tile,(i*80,row*80))
                if team >= 2 or key not in MOTIONS: continue
                x,y = 160+team*320+i*80,row*80
                if not team and not i:
                    draw.rectangle((0,y,799,y+78),fill=(49,58,83) if row%2 else (40,48,71))
                    draw.text((10,y+28),MOTIONS[key][0] if japanese else key,font=font,fill=WHITE)
                j = next(n for n,(pose,_) in enumerate(FRAMES) if pose==key+'1')*40
                grid.alpha_composite(strip.crop((j,0,j+40,40)),(x+24,y+17))
                grid.alpha_composite(tile,(x,y))
        sheet.save(os.path.join(OUT,'fx-'+skin+'.png'))
    grid.save(os.path.join(OUT,'..','..','docs','effects.png'))

def stage():
    W,H=480,72; img=Image.new('RGBA',(W,H),CLEAR); p=img.load(); rnd=random.Random(3)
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
    for skin,(main,dark) in EXTRA.items():
        sheet((*main,255),(*dark,255),'snow-'+skin+'.png')
    sheet((226,60,60,255),(160,30,40,255),'snow-red.png')
    sheet((60,120,230,255),(30,70,160,255),'snow-blue.png')
    with open(os.path.join(OUT,'..','..','src','characters','frames.json'),'w',encoding='utf8') as f:
        json.dump({pose:i for i,(pose,_) in enumerate(FRAMES)},f,indent=2)
        f.write('\n')
    stage()
    effects()
    print('frames:', [n for n,_ in FRAMES])
