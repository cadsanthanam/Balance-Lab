"""Independent SciPy ZOH and pole placement; no TS implementation imports."""
from itertools import product
import math
import numpy as np
from scipy.signal import cont2discrete, place_poles
from scipy.linalg import expm
from reference_physics import Plant

PERIODS=(5000,10000,25000,50000)
BASE=np.array([-1.2,-5.1+1j*math.sqrt(9.99),-5.1-1j*math.sqrt(9.99)])

def zoh(p, tick):
    if tick not in PERIODS: raise ValueError('unsupported period')
    A,B=p.linear()
    Ad,Bd,_,_,_=cont2discrete((A,B,np.eye(2),np.zeros((2,1))),tick/1e6)
    return Ad,Bd

def augmented(p,tick):
    A,B=zoh(p,tick)
    return np.block([[A,np.zeros((2,1))],[np.array([[-tick/1e6,0,1]])]]),np.vstack((B,[[0.]]))

def design(p,tick,scale=1.):
    A,B=augmented(p,tick)
    K=place_poles(A,B,np.exp(BASE*scale*tick/1e6)).gain_matrix.ravel()
    return np.array([K[0],-K[2],K[1]])

def continuous(p): return np.array([p.G+48.24*p.I,43.2*p.I,11.4*p.I-p.b])

def spectra(p,tick,g):
    kp,ki,kd=g
    A,B=zoh(p,tick)
    if ki==0:
        F=A-B@np.array([[kp,kd]])
        coeff=[1,(p.b+kd)/p.I,(kp-p.G)/p.I]
    else:
        A,B=augmented(p,tick); F=A-B@np.array([[kp,kd,-ki]])
        coeff=[1,(p.b+kd)/p.I,(kp-p.G)/p.I,ki/p.I]
    return np.roots(coeff),np.linalg.eigvals(F)

def bounded(g): return bool(np.all(np.isfinite(g)) and np.all(g>=0) and np.all(g<=np.array([80,120,20])))

def minimax(tick):
    rows=[]
    for m,h,s in product((.2,.4,.6,.8),(.45,.6),(.75,1.,1.25,1.5)):
        g=design(Plant(m,h),tick,s)
        if not np.all(np.isfinite(g)): raise ArithmeticError('nonfinite design')
        rho=max(float(max(abs(spectra(Plant(a,b),tick,g)[1]))) for a,b in product((0,.2,.4,.6,.8),(.3,.45,.6))) if bounded(g) else None
        rows.append(dict(m=m,h=h,scale=s,gains=g.tolist(),rho=rho,eligible=rho is not None and rho<=math.exp(-.5*tick/1e6)))
    eligible=[r for r in rows if r['eligible']]
    if not eligible: raise ArithmeticError('no eligible candidate')
    return min(eligible,key=lambda r:(round(r['rho']*1e12),r['m'],r['h'],r['scale'])),rows

def pid(x,integral,g,cap,tick,mode):
    if not bounded(np.asarray(g)) or not 2<=cap<=20 or tick not in PERIODS or mode not in ('NONE','CONDITIONAL','BACK_CALCULATION'):
        raise ValueError('invalid control input')
    theta,w=x; kp,ki,kd=g; e=-theta
    p=kp*e; i=integral if ki else 0.; d=-kd*w; raw=p+i+d; applied=min(cap,max(-cap,raw)); q=ki*e
    if not ki: branch='INTEGRAL_DISABLED'; delta=0.
    elif mode=='NONE': branch='NONE_INTEGRATE'; delta=tick/1e6*q
    elif mode=='BACK_CALCULATION': branch=mode; delta=tick/1e6*(q+(applied-raw)/.1)
    else:
        allow=abs(raw)<=cap or raw>cap and q<0 or raw< -cap and q>0
        branch='CONDITIONAL_INTEGRATE' if allow else 'CONDITIONAL_HOLD'; delta=tick/1e6*q if allow else 0.
    return dict(raw=float(raw),applied=float(applied),integral=float(i),next=float(i+delta),branch=branch,clipped=bool(abs(raw)>cap),atLimit=bool(abs(applied)==cap))

# BL05 §9.3 / BL07 §12.1: independent target paths for the 5-ms dataset.
LABEL_T=.005
def identity():return [[1. if i==j else 0. for j in range(3)] for i in range(3)]
def ascending_sum(values):
    s=0.
    for x in values:s+=x
    return s
def norm(a):return max(ascending_sum(abs(x) for x in r) for r in a)
def matrix_product(a,b):
    return [[ascending_sum(a[i][k]*b[k][j] for k in range(3)) for j in range(3)] for i in range(3)]
def candidate_expm(a):
    n=norm(a)
    if not math.isfinite(n):raise ArithmeticError("nonfinite norm")
    if n==0:return identity()
    s=max(0,math.ceil(math.log2(n/.5)))
    if s>32:raise ArithmeticError("scaling limit")
    q=[[x/(2**s) for x in r] for r in a];term=identity();total=identity();small=0
    for j in range(1,81):
        term=[[x/j for x in r] for r in matrix_product(term,q)]
        total=[[total[i][k]+term[i][k] for k in range(3)] for i in range(3)]
        if not all(math.isfinite(x) for r in term+total for x in r):raise ArithmeticError("nonfinite exponential")
        small=small+1 if norm(term)<=2**-54*max(1,norm(total)) else 0
        if small==2:break
    if small!=2:raise ArithmeticError("exponential convergence")
    for _ in range(s):total=matrix_product(total,total)
    if not all(math.isfinite(x) for r in total for x in r) or total[2]!=[0.,0.,1.]:raise ArithmeticError("invalid exponential")
    return total
def coeff(a):
    x,b,c=a[0];d,e,f=a[1];g,h,i=a[2]
    return [-(x+e+i),(x*e-b*d)+(x*i-c*g)+(e*i-f*h),-(x*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g))]
def solve(a,rhs):
    m=[r[:] for r in a];b=rhs[:]
    for i in range(3):
        scale=max(map(abs,m[i]))
        if not math.isfinite(scale) or scale==0:raise ArithmeticError("invalid row scale")
        m[i]=[v/scale for v in m[i]];b[i]/=scale
    for k in range(3):
        p=max(range(k,3),key=lambda j:abs(m[j][k]))
        if abs(m[p][k])<=1e-14:raise ArithmeticError("rank loss")
        m[k],m[p]=m[p],m[k];b[k],b[p]=b[p],b[k]
        for i in range(k+1,3):
            f=m[i][k]/m[k][k]
            for j in range(k,3):m[i][j]-=f*m[k][j]
            b[i]-=f*b[k]
    x=[0.]*3
    for i in range(2,-1,-1):
        v=b[i]
        for j in range(i+1,3):v-=m[i][j]*x[j]
        x[i]=v/m[i][i]
    res=max(abs(ascending_sum(v*x[j] for j,v in enumerate(r))-rhs[i]) for i,r in enumerate(a))
    if not all(math.isfinite(v) for v in x+[res]) or res>1e-10*max(1,*map(abs,rhs)):raise ArithmeticError("solve residual")
    return x,res
def target_matrix(mp,h):
    I=(1*.6*.6)/3+(mp*h)*h;G=9.81*((1*.6)/2+mp*h)
    return [[0.,LABEL_T,0.],[(G/I)*LABEL_T,(-.08/I)*LABEL_T,(1/I)*LABEL_T],[0.,0.,0.]]
def candidate_label(mp,h):
    E=candidate_expm(target_matrix(mp,h))
    H=[[(E[0][0]-1)/LABEL_T,E[0][1]/LABEL_T,0.],[E[1][0]/LABEL_T,(E[1][1]-1)/LABEL_T,0.],[-1.,0.,0.]]
    V=[E[0][2]/LABEL_T,E[1][2]/LABEL_T,0.];base=coeff(H)
    columns=[]
    for j in range(3):
        c=coeff([[H[i][k]-(V[i] if k==j else 0.) for k in range(3)] for i in range(3)])
        columns.append([c[i]-base[i] for i in range(3)])
    a=-5.1;b=math.sqrt(9.99);w=math.expm1(-1.2*LABEL_T)/LABEL_T
    u=(math.expm1(LABEL_T*a)*math.cos(LABEL_T*b)-2*math.sin(LABEL_T*b/2)**2)/LABEL_T
    v=math.exp(LABEL_T*a)*math.sin(LABEL_T*b)/LABEL_T;mag=u*u+v*v
    target=[-(w+2*u),mag+2*w*u,-w*mag]
    k,res=solve([[columns[j][i] for j in range(3)] for i in range(3)],[target[i]-base[i] for i in range(3)])
    return [k[0],-k[2],k[1]],res
def independent_label(mp,h):
    # Separate matrix construction and SciPy exponential/placement.
    I=.12+(mp*h)*h;G=9.81*(.3+mp*h)
    E=expm(LABEL_T*np.array([[0.,1.,0.],[G/I,-.08/I,1/I],[0.,0.,0.]],dtype=np.float64))
    A=np.array([[E[0,0],E[0,1],0.],[E[1,0],E[1,1],0.],[-LABEL_T,0.,1.]])
    B=np.array([[E[0,2]],[E[1,2]],[0.]])
    desired=np.exp(LABEL_T*np.array([-1.2,-5.1+1j*math.sqrt(9.99),-5.1-1j*math.sqrt(9.99)]))
    K=place_poles(A,B,desired).gain_matrix[0]
    return [float(K[0]),float(-K[2]),float(K[1])],A,B,desired
