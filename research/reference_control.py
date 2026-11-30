"""Independent SciPy ZOH and pole placement; no TS implementation imports."""
from itertools import product
import math
import numpy as np
from scipy.signal import cont2discrete, place_poles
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
