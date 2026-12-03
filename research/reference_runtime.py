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


# Diagnostic-only independent Decimal Taylor integrator. Never substitutes an oracle.
from decimal import Decimal as D, localcontext
PI=D('3.141592653589793238462643383279502884197169399375105820974944592307816406286208998628034825342117067982148086513282306647093844609550582231725359408128')

def decimal_sincos(x):
    s=st=x;c=ct=D(1);xx=x*x
    for k in range(1,256):
        st=-st*xx/D(2*k*(2*k+1));ct=-ct*xx/D((2*k-1)*2*k)
        sn=s+st;cn=c+ct
        if sn==s and cn==c:return s,c
        s,c=sn,cn
    raise ArithmeticError('decimal trigonometric convergence limit')

def decimal_piece(x,u,d,step_us,order,I,G,b):
    h=D(step_us)/1000000
    s,c=decimal_sincos(x[0]);a=[x[0]];w=[x[1]];ss=[s];cc=[c]
    for n in range(order):
        k=h/D(n+1)
        a.append(k*w[n]);w.append(k*(G*ss[n]-b*w[n]+(u+d if n==0 else 0))/I)
        ss.append(k*sum((cc[j]*w[n-j] for j in range(n+1)),D(0)))
        cc.append(-k*sum((ss[j]*w[n-j] for j in range(n+1)),D(0)))
    def evaluate(q):
        out=[]
        for coeff in (a,w):
            v=coeff[-1]
            for z in reversed(coeff[:-1]):v=z+q*v
            out.append(v)
        return out
    bound=abs(a[0])+sum(map(abs,a[1:]),D(0))
    if bound>=PI/2:raise ArithmeticError('diagnostic Taylor polynomial threshold not excluded')
    return evaluate,bound,max(abs(a[-1]),abs(w[-1]))

def decimal_high_gain(sign,precision,step_us,order,perturbation='0',held=None,exact_model=False):
    if sign not in (-1,1) or precision not in (50,80,120) or step_us not in (5000,10000) or not 24<=order<=48:raise ValueError('invalid diagnostic profile')
    with localcontext() as ctx:
        ctx.prec=precision
        # Exact lifts of production binary64 inputs isolate arithmetic; exact SI values are a separate experiment.
        I=D('0.318') if exact_model else D.from_float((1*.6*.6)/3+(.55*.6)*.6)
        G=D('6.1803') if exact_model else D.from_float(9.81*(.3+.55*.6))
        b=D('.08') if exact_model else D.from_float(.08)
        theta=D(sign)*8*PI/180 if exact_model else D.from_float(sign*8*math.pi/180)
        x=[theta+D(perturbation),D(0)];integral=D(0);grid=[[0,*map(str,x)]];commands=[];bound=D(0);last=D(0)
        if held is not None and len(held)!=160:raise ValueError('invalid held command population')
        for t in range(0,8000000,50000):
            raw=-80*x[0]+integral-20*x[1];u=min(D(12),max(D(-12),raw));q=-120*x[0]
            allow=abs(raw)<=12 or raw>12 and q<0 or raw< -12 and q>0
            nxt=integral+(D('.05')*q if allow else 0)
            if held is not None:u=D(held[t//50000]);nxt=integral
            commands.append(dict(tUs=t,raw=str(raw),applied=str(u),integral=str(integral),next=str(nxt),branch='CONDITIONAL_INTEGRATE' if allow else 'CONDITIONAL_HOLD',clipped=abs(raw)>12))
            d=D(sign)*D('1.5') if 2500000<=t<2750000 else D(0)
            for j in range(t,t+50000,step_us):
                ev,bb,ll=decimal_piece(x,u,d,step_us,order,I,G,b);bound=max(bound,bb);last=max(last,ll)
                for k in range(1000,step_us+1,1000):grid.append([j+k,*map(str,ev(D(k)/step_us))])
                x=ev(D(1))
            integral=nxt
        return dict(sign=sign,precision=precision,stepUs=step_us,order=order,perturbation=perturbation,exactModel=exact_model,heldReplay=held is not None,grid=grid,commands=commands,polynomialAngleBound=str(bound),maxLastCoefficient=str(last),parameters=dict(I=str(I),G=str(G),b=str(b),theta0=grid[0][1]))

def decimal_difference(a,b):
    with localcontext() as ctx:
        ctx.prec=140
        if len(a['grid'])!=8001 or len(b['grid'])!=8001 or len(a['commands'])!=160 or len(b['commands'])!=160:raise ValueError('incomplete diagnostic population')
        e=[D(0)]*5;first=None;branches=0
        for i,(x,y) in enumerate(zip(a['grid'],b['grid'])):
            if x[0]!=y[0] or x[0]!=i*1000:raise ValueError('grid mismatch')
            d=[abs(D(x[j])-D(y[j])) for j in (1,2)];e[:2]=[max(e[j],d[j]) for j in range(2)]
            if first is None and (d[0]>D('.0001') or d[1]>D('.001')):first=x[0]
        for i,(x,y) in enumerate(zip(a['commands'],b['commands'])):
            if x['tUs']!=y['tUs'] or x['tUs']!=i*50000:raise ValueError('command mismatch')
            for j,k in enumerate(('raw','applied','integral'),2):e[j]=max(e[j],abs(D(x[k])-D(y[k])))
            branches+=int(x['branch']!=y['branch'] or x['clipped']!=y['clipped'])
        return dict(maxTheta=str(e[0]),maxOmega=str(e[1]),maxRaw=str(e[2]),maxApplied=str(e[3]),maxIntegral=str(e[4]),firstStateViolationUs=first,branchDifferences=branches)
