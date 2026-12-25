from logo import *;import struct,re
T='#0e0e0e'
def icon(n):
    small=n<=24
    return png(mark(n,gap=46 if n<=20 else 38 if small else 30 if n<=48 else 24,w=84 if n<=20 else 80 if small else 74.3,pad=.06 if n<=20 else .08 if small else .13,tile=T,rad=.2),n)
S=(16,20,24,32,40,48,64,128,256);D=[]
for n in S: b=io.BytesIO();icon(n).save(b,'PNG');D.append(b.getvalue())
o=struct.pack('<HHH',0,1,len(S));at=6+16*len(S)
for n,b in zip(S,D): o+=struct.pack('<BBBBHHII',n%256,n%256,0,0,1,32,len(b),at);at+=len(b)
open('icon.ico','wb').write(o+b''.join(D));icon(256).save('icon.png')
open('NEXUS HUB logo.svg','w').write(mark(1024));open('NEXUS HUB icon.svg','w').write(mark(1024,pad=.13,tile=T,rad=.2))
png(mark(1024,pad=.02),1024).save('NEXUS HUB logo.png')
# установщик
W,H=164,314;k=4;im=Image.new('RGBA',(W*k,H*k));d=ImageDraw.Draw(im)
for y in range(H*k):
    t=y/(H*k);d.line([(0,y),(W*k,y)],fill=(int(24-20*t),int(25-20*t),int(28-22*t),255))
m=png(mark(96*k),96*k);im.alpha_composite(m,((W-96)//2*k,80*k))
import glob;f=[x for x in glob.glob('/usr/share/fonts/**/*.ttf',recursive=True) if re.search(r'(Inter|DejaVuSans|LiberationSans)-?.*Bold\.ttf$',x)];f.sort(key=lambda x:('Inter' not in x,'Liberation' not in x));F=ImageFont.truetype(f[0],19*k)
w=d.textlength('NEXUS HUB',font=F);d.text(((W*k-w)/2,205*k),'NEXUS HUB',font=F,fill='#fff')
im.convert('RGB').resize((W,H),Image.LANCZOS).save('side.bmp')
# для программы: третье звено берёт цвет текста темы
P=parts(34,78);xs=[v for p in P for v in(p.bounds[0],p.bounds[2])];ys=[v for p in P for v in(p.bounds[1],p.bounds[3])];s=24/(max(xs)-min(xs))
print('<svg class="lg" aria-hidden="true" width="22" height="21" viewBox="0 0 24 %.2f">'%((max(ys)-min(ys))*s)+''.join(f'<path fill="{c}" d="{path(p,s,min(xs),min(ys),1.2)}"></path>' for p,c in zip(P,('#00e1ff','#00e1ff','currentColor')))+'</svg>',file=open('inline.txt','w'),end='')
