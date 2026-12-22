"""Measure and optimise the sand palette for colour-blind players.

Prints the current palette's worst pairwise CIEDE2000 difference under normal vision and
simulated protanopia, deuteranopia and tritanopia (Machado et al. 2009), then searches for
a calm 12-colour palette that maximises that worst case and orders it for early levels.

    python3 tools/palette.py
"""
import numpy as np, itertools, random
random.seed(1); np.random.seed(1)
# --- colour maths
def srgb_to_lin(c): c=np.asarray(c,float); return np.where(c<=0.04045, c/12.92, ((c+0.055)/1.055)**2.4)
def lin_to_srgb(c): c=np.clip(c,0,1); return np.where(c<=0.0031308, 12.92*c, 1.055*c**(1/2.4)-0.055)
M_XYZ=np.array([[0.4124564,0.3575761,0.1804375],[0.2126729,0.7151522,0.0721750],[0.0193339,0.1191920,0.9503041]])
WHITE=np.array([0.95047,1.0,1.08883])
def lin_to_lab(lin):
    xyz=lin@M_XYZ.T/WHITE
    f=np.where(xyz>216/24389, np.cbrt(xyz), (24389/27*xyz+16)/116)
    return np.stack([116*f[...,1]-16, 500*(f[...,0]-f[...,1]), 200*(f[...,1]-f[...,2])],-1)
CVD={ # Machado et al. 2009, severity 1.0, linear RGB
 'normal':np.eye(3),
 'protan':np.array([[0.152286,1.052583,-0.204868],[0.114503,0.786281,0.099216],[-0.003882,-0.048116,1.051998]]),
 'deutan':np.array([[0.367322,0.860646,-0.227968],[0.280085,0.672501,0.047413],[-0.011820,0.042940,0.968881]]),
 'tritan':np.array([[1.255528,-0.076749,-0.178779],[-0.078411,0.930809,0.147602],[0.004733,0.691367,0.303900]]),
}
def labs(rgb):  # rgb in 0..1 sRGB, shape (n,3) -> dict of lab arrays per vision type
    lin=srgb_to_lin(rgb)
    return {k:lin_to_lab(np.clip(lin@m.T,0,1)) for k,m in CVD.items()}
def de2000(a,b):
    L1,a1,b1=a[...,0],a[...,1],a[...,2]; L2,a2,b2=b[...,0],b[...,1],b[...,2]
    C1=np.hypot(a1,b1); C2=np.hypot(a2,b2); Cb=(C1+C2)/2
    G=0.5*(1-np.sqrt(Cb**7/(Cb**7+25**7)))
    a1p=(1+G)*a1; a2p=(1+G)*a2
    C1p=np.hypot(a1p,b1); C2p=np.hypot(a2p,b2)
    h1=np.degrees(np.arctan2(b1,a1p))%360; h2=np.degrees(np.arctan2(b2,a2p))%360
    dL=L2-L1; dC=C2p-C1p
    dh=h2-h1; dh=np.where(dh>180,dh-360,dh); dh=np.where(dh<-180,dh+360,dh); dh=np.where(C1p*C2p==0,0,dh)
    dH=2*np.sqrt(C1p*C2p)*np.sin(np.radians(dh/2))
    Lb=(L1+L2)/2; Cbp=(C1p+C2p)/2
    hs=h1+h2; hb=np.where(np.abs(h1-h2)>180,(hs+360)/2,hs/2); hb=np.where(C1p*C2p==0,hs,hb)
    T=1-0.17*np.cos(np.radians(hb-30))+0.24*np.cos(np.radians(2*hb))+0.32*np.cos(np.radians(3*hb+6))-0.20*np.cos(np.radians(4*hb-63))
    SL=1+0.015*(Lb-50)**2/np.sqrt(20+(Lb-50)**2); SC=1+0.045*Cbp; SH=1+0.015*Cbp*T
    RT=-2*np.sqrt(Cbp**7/(Cbp**7+25**7))*np.sin(np.radians(60*np.exp(-((hb-275)/25)**2)))
    return np.sqrt((dL/SL)**2+(dC/SC)**2+(dH/SH)**2+RT*(dC/SC)*(dH/SH))
def hex2rgb(h): return np.array([int(h[i:i+2],16)/255 for i in (1,3,5)])
def rgb2hex(r): return '#'+''.join('%02x'%int(round(x*255)) for x in np.clip(r,0,1))
# --- OKLCH -> sRGB for the candidate pool
def oklch_to_srgb(L,C,h):
    a=C*np.cos(np.radians(h)); b=C*np.sin(np.radians(h))
    l_=L+0.3963377774*a+0.2158037573*b; m_=L-0.1055613458*a-0.0638541728*b; s_=L-0.0894841775*a-1.2914855480*b
    l,m,s=l_**3,m_**3,s_**3
    lin=np.array([4.0767416621*l-3.3077115913*m+0.2309699292*s,-1.2684380046*l+2.6097574011*m-0.3413193965*s,-0.0041960863*l-0.7034186147*m+1.7076147010*s])
    if (lin<-1e-4).any() or (lin>1+1e-4).any(): return None
    return lin_to_srgb(lin)
BG=hex2rgb('#1a2635')
def worst_matrix(rgbs):
    """pairwise min over vision types of dE2000; plus each colour's worst contrast vs background"""
    L=labs(np.vstack([rgbs,BG]))
    n=len(rgbs); W=np.full((n,n),np.inf); bgd=np.full(n,np.inf)
    for k,lab in L.items():
        A=lab[:n]; D=de2000(A[:,None,:],A[None,:,:]); W=np.minimum(W,D)
        bgd=np.minimum(bgd,de2000(A,np.repeat(lab[n:],n,0)))
    np.fill_diagonal(W,np.inf); return W,bgd
def report(name,hexes):
    rgbs=np.array([hex2rgb(h) for h in hexes]); W,bgd=worst_matrix(rgbs)
    prefix=[round(float(W[:k,:k].min()),1) for k in range(3,len(hexes)+1)]
    i,j=np.unravel_index(np.argmin(W),W.shape)
    per={}
    for k,lab in labs(rgbs).items():
        D=de2000(lab[:,None,:],lab[None,:,:]); np.fill_diagonal(D,np.inf); per[k]=round(float(D.min()),1)
    print(f"{name}: worst pair dE={W.min():.1f} ({hexes[i]} vs {hexes[j]}); per vision {per}; min vs background {bgd.min():.1f}")
    print(f"   worst dE as colours are added (3..{len(hexes)}): {prefix}")
import re, pathlib
CURRENT=re.findall(r"'(#[0-9a-f]{6})'", pathlib.Path(__file__).resolve().parent.parent.joinpath('js/palette.js').read_text().split('const PALETTE = [')[1].split('];')[0])
report('current',CURRENT)
# --- candidate pool: calm (moderate chroma), in gamut, visible on the dark background
pool=[]
for L in np.arange(0.40,0.97,0.03):
    for C in np.arange(0.03,0.131,0.02):  # calm: chroma capped at 0.13
        for h in range(0,360,10):
            if L>0.85 and C>0.08: continue
            r=oklch_to_srgb(L,C,h)
            if r is not None: pool.append(r)
pool=np.array(pool)
W_all,bg_all=worst_matrix(pool)
ok=bg_all>=22   # clearly separated from the background for every vision type
pool=pool[ok]; W_all=W_all[np.ix_(ok,ok)]
print('pool size',len(pool))
N=12
def score(idx): return W_all[np.ix_(idx,idx)].min()
# greedy farthest-point from several starts, then swap-based local search
best=None
for start in random.sample(range(len(pool)),60):
    idx=[start]
    while len(idx)<N:
        d=W_all[:,idx].min(1); d[idx]=-1; idx.append(int(np.argmax(d)))
    s=score(idx); improved=True
    while improved:
        improved=False
        for pos in range(N):
            others=idx[:pos]+idx[pos+1:]
            d=W_all[:,others].min(1); d[others]=-1
            cand=int(np.argmax(d))
            if d[cand]>s+1e-9 and cand not in idx:
                trial=others[:]; trial.insert(pos,cand); ts=score(trial)
                if ts>s+1e-9: idx,s,improved=trial,ts,True
    if best is None or s>best[0]: best=(s,idx)
idx=best[1]
# order for early levels: start from the most separated pair, then farthest-point
sub=W_all[np.ix_(idx,idx)]
i,j=np.unravel_index(np.argmax(np.where(np.isinf(sub),-1,sub)),sub.shape)
order=[i,j]
while len(order)<N:
    rest=[k for k in range(N) if k not in order]
    order.append(max(rest,key=lambda k: sub[k,order].min()))
new=[rgb2hex(pool[idx[k]]) for k in order]
report('optimised',new)
print('NEW', new)
