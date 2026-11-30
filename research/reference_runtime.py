"""Segmented independent DOP853 oracle; polynomial extrema of each dense piece."""
import math
import numpy as np
from numpy.polynomial import Polynomial
from scipy.integrate import solve_ivp
from scipy.optimize import brentq
from reference_physics import Plant, disturbance
from reference_control import pid, PERIODS
P=math.pi/2

def piece_polynomial(interpolant):
    # SciPy DOP853 dense output alternating x/(1-x) product basis.
    q=Polynomial([0.,1.]); p=Polynomial([0.])
    for i,f in enumerate(reversed(interpolant.F)):
        p=(p+f[0])*(q if i%2==0 else 1-q)
    return p+interpolant.y_old[0]

def first_contact(sol):
    for piece in sol.sol.interpolants:
        if abs(piece.y_old[0])+sum(abs(piece.F[:,0]))<P-1e-9: continue
        poly=piece_polynomial(piece)
        bound=sum(abs(poly.coef[1:]))
        if abs(poly.coef[0])+bound<P-1e-9: continue
        critical=poly.deriv().roots()
        if any(abs(z.imag)>0 and abs(z.imag)<1e-8 and 0<z.real<1 for z in critical):
            raise ArithmeticError('uncertain reference extrema')
        cuts=sorted({0.,1.,*(float(z.real) for z in critical if z.imag==0 and 0<z.real<1)})
        roots=[]
        for sign in (-1,1):
            f=lambda q: float(poly(q)-sign*P)
            for a,b in zip(cuts,cuts[1:]):
                fa,fb=f(a),f(b)
                if fa==0: roots.append((a,sign))
                if fa*fb<0: roots.append((brentq(f,a,b,xtol=1e-14),sign))
                elif abs(fb)<1e-9 and b<1 and fb!=0: raise ArithmeticError('near-grazing reference ambiguity')
                if fb==0: roots.append((b,sign))
        if roots:
            q,sign=min(roots); return piece.t_old+q*(piece.t-piece.t_old),sign
    return None

def simulate(p,g,tick,theta,d,cap,mode='CONDITIONAL',max_step=.00025):
    if tick not in PERIODS or abs(theta)>25*math.pi/180 or not 0<max_step<=.00025: raise ValueError('invalid run')
    t=0; x=np.array([theta,0.]); integral=0.; commands=[]; grid=[[0.,*x.tolist()]]; pieces=[]; event=None
    while t<8_000_000:
        tx=pid(x,integral,g,cap,tick,mode); commands.append(dict(tUs=t,**tx)); end=min(t+tick,8_000_000)
        for stop in sorted({end,*[v for v in (2500000,2750000) if t<v<end]}):
            a=t/1e6; b=stop/1e6; held=disturbance(t,d)
            sol=solve_ivp(lambda time,y:p.rhs(time,y,tx['applied'],held),(a,b),x,method='DOP853',rtol=1e-12,atol=1e-13,max_step=max_step,dense_output=True)
            if not sol.success: raise ArithmeticError(sol.message)
            event=first_contact(sol); right=event[0] if event else b
            pieces.append((a,right,sol.sol,tx['applied'],held))
            for us in range((t//1000+1)*1000,stop+1,1000):
                q=us/1e6
                if q>right: break
                grid.append([q,*sol.sol(q).tolist()])
            x=sol.sol(right)
            if event:
                if grid[-1][0]!=right: grid.append([right,*x.tolist()])
                return dict(reason='TILT_LIMIT',time=right,sign=event[1],state=x.tolist(),grid=grid,commands=commands),pieces
            t=stop
        if t<8_000_000: integral=tx['next']
    return dict(reason='HORIZON_REACHED',time=8.,sign=None,state=x.tolist(),grid=grid,commands=commands),pieces
