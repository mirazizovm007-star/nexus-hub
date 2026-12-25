import math,io,sys
from shapely.geometry import LineString,Point
from shapely.affinity import translate
import cairosvg
from PIL import Image,ImageDraw,ImageFont
O=(509.5,562)
def parts(gap=24,w=74.3,r=122.2,L=(197.3,187.4,187.4),q=48):
    d=lambda a:(math.cos(math.radians(a)),-math.sin(math.radians(a)))
    res=[]
    ax=[90,210,330]
    def info(k):
        a=ax[k];l=L[k]
        u=d(a); n=d(a+90)   # n: левая сторона
        c2=(O[0]+u[0]*l,O[1]+u[1]*l)
        ring=LineString([O,c2]).buffer(r+w/2,quad_segs=q).difference(LineString([O,c2]).buffer(r-w/2,quad_segs=q))
        p=lambda t:(O[0]+n[0]*r+u[0]*t,O[1]+n[1]*r+u[1]*t)
        return ring,LineString([p(-40),p(900)]).buffer(w/2+gap,cap_style=2),Point(p(l/2))
    I=[info(a) for a in range(3)]
    for i in range(3):
        g=I[i][0]
        for j in range(3):
            if j!=i:g=g.difference(I[j][1])
        gs=list(g.geoms) if g.geom_type!='Polygon' else [g]
        res.append(max(gs,key=lambda x:x.contains(I[i][2])*1e9+x.area))
    return res
def path(g,s=1,dx=0,dy=0,tol=.25):
    g=g.simplify(tol);c=[((x-dx)*s,(y-dy)*s) for x,y in list(g.exterior.coords)[:-1]]
    return 'M'+'L'.join(f'{x:.2f} {y:.2f}' for x,y in c)+'z'
def mark(size,fill=(.0),gap=24,w=74.3,cy='#00e1ff',wh='#ffffff',pad=0,tile=None,rad=.22):
    P=parts(gap,w);xs=[v for p in P for v in (p.bounds[0],p.bounds[2])];ys=[v for p in P for v in (p.bounds[1],p.bounds[3])]
    W=max(xs)-min(xs);H=max(ys)-min(ys);B=max(W,H)/(1-2*pad);dx=(max(xs)+min(xs))/2-B/2;dy=(max(ys)+min(ys))/2-B/2
    body='' if not tile else f'<rect width="{B}" height="{B}" rx="{B*rad}" fill="{tile}"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {B} {B}" width="{size}" height="{size}">{body}'+''.join(f'<path fill="{c}" d="{path(p,1,dx,dy)}"/>' for p,c in zip(P,(cy,cy,wh)))+'</svg>'
def png(svg,size): return Image.open(io.BytesIO(cairosvg.svg2png(svg.encode(),output_width=size,output_height=size))).convert('RGBA')
