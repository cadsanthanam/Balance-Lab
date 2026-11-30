"""Independent BL04 metric oracle: exact rational polynomials, symbolic real roots.

Synthetic fixtures are NOT admitted physical traces. DOP853 trajectory analysis is
a separate oracle, using SciPy's dense interpolants, not candidate RK4 coefficients.
No TypeScript imports, Gauss-4 or candidate root enclosures. Python/SymPy precision
is fixed; unresolvable algebraic comparisons fail rather than merge nearby roots.
"""
from __future__ import annotations
import argparse
from dataclasses import dataclass
from pathlib import Path
import hashlib
import json
import math
import platform
from typing import Iterable
import sympy as sp
from reference_physics import Plant

Q = sp.Symbol("q")
ALPHA = math.pi / 180
BETA = 5 * math.pi / 180
DWELL = sp.Rational(1, 2)
DIGITS = 80
IDS = ("peak_angle", "final_angle", "final_rate", "iae", "ise", "itae",
       "rms_angle", "rms_rate", "band_time_fraction", "peak_raw_torque",
       "peak_applied_torque", "torque_squared_integral", "torque_rms",
       "clipped_duration", "clipped_fraction", "at_limit_duration",
       "actuator_work_signed", "actuator_work_absolute", "disturbance_work_signed",
       "damping_loss", "energy_balance_residual")
ZERO = frozenset(("iae", "ise", "itae", "torque_squared_integral",
                 "clipped_duration", "at_limit_duration", "actuator_work_signed",
                 "actuator_work_absolute", "disturbance_work_signed", "damping_loss",
                 "energy_balance_residual"))

def rat(x):
    """Exact rational corresponding to a finite represented binary64 value."""
    if not math.isfinite(float(x)):
        raise ValueError("nonfinite oracle input")
    return sp.Rational(float(x))

def poly(c):
    return sp.Poly.from_list(list(reversed([rat(x) for x in c])), Q, domain=sp.QQ)

def sign(x):
    if x == 0 or x.is_zero is True:
        return 0
    if x.is_positive is True:
        return 1
    if x.is_negative is True:
        return -1
    # Exact algebraic sign; never decide near equality using a residual tolerance.
    s = sp.sign(x)
    if s in (-1, 0, 1):
        return int(s)
    raise ArithmeticError("symbolic sign not resolved")

def ordered(values):
    from functools import cmp_to_key
    result = []
    for x in sorted(values, key=cmp_to_key(lambda a,b: sign(a-b))):
        if not result or sign(x-result[-1]):
            result.append(x)
    return result

def roots(p, lo, hi):
    if p.is_zero or p.degree() == 0:
        return []
    return [r for r in p.real_roots(radicals=False) if sign(r-lo)>0 and sign(hi-r)>0]

def integral(p, lo, hi):
    primitive = p.integrate()
    return (primitive.eval(hi)-primitive.eval(lo)).evalf(DIGITS)

def abs_integral(p, weight, lo, hi):
    cuts = ordered([lo, *roots(p, lo, hi), hi])
    terms = []
    for l,r in zip(cuts,cuts[1:]):
        s = sign(p.eval((l+r)/2))
        terms.append(s*integral(p*weight,l,r))
    return sum(terms,sp.S.Zero)

@dataclass(frozen=True)
class Piece:
    t0: float
    t1: float
    dt: float
    qend: float
    theta: tuple[float,...]
    omega: tuple[float,...]
    start: tuple[float,float]
    end: tuple[float,float]
    command: int
    disturbance: float
    def __post_init__(self):
        if not (0<=self.t0<self.t1<=8 and self.dt>0 and 0<self.qend<=1):
            raise ValueError("invalid piece domain")
        if not all(math.isfinite(x) for x in (*self.theta,*self.omega,*self.start,*self.end,self.disturbance)):
            raise ValueError("nonfinite piece")
    def coordinate(self,t):
        if t==self.t0:return sp.S.Zero
        if t==self.t1:return rat(self.qend)
        q=rat((t-self.t0)/self.dt)
        if not 0<=q<=rat(self.qend):raise ValueError("outside dense piece")
        return q
    def state(self,t):
        if t==self.t0:return self.start
        if t==self.t1:return self.end
        q=self.coordinate(t)
        return (float(poly(self.theta).eval(q)),float(poly(self.omega).eval(q)))

@dataclass(frozen=True)
class Command:
    t0: float
    t1: float
    raw: float
    applied: float
    clipped: bool
    at_limit: bool
    def __post_init__(self):
        if not (0<=self.t0<self.t1<=8 and math.isfinite(self.raw) and math.isfinite(self.applied)):
            raise ValueError("invalid command")

def hermite(x0,x1,f0,f1,dt):
    # Wire-level represented coefficients, with the same specified binary64 grouping.
    d=x1-x0;m0=dt*f0;m1=dt*f1
    return (x0,m0,(3*d-2*m0)-m1,(-2*d+m0)+m1)

def piece_from_segment(s):
    dt=s["trialDtS"];q=s["qEnd"]
    c=[hermite(s["x0"][i],s["x1Trial"][i],s["f0"][i],s["f1"][i],dt) for i in range(2)]
    end=tuple(s["x1Trial"]) if q==1 else tuple(((p[3]*q+p[2])*q+p[1])*q+p[0] for p in c)
    return Piece(s["t0S"],s["t1S"],dt,q,*c,tuple(s["x0"]),end,s["commandIndex"],s["dNm"])

def overlaps(pieces,a,b):
    cursor=a
    for p in pieces:
        l,r=max(a,p.t0),min(b,p.t1)
        if r<=l:continue
        if l!=cursor:raise ValueError("gap or overlap")
        lo,hi=p.coordinate(l),p.coordinate(r)
        if not lo<hi or abs(float(rat(p.dt)*(hi-lo))-(r-l))>1e-9:
            raise ValueError("inconsistent accepted overlap")
        yield p,l,r,lo,hi
        cursor=r
    if cursor!=b:raise ValueError("incomplete coverage")

def band_cells(p,l,r,lo,hi):
    theta,omega=poly(p.theta),poly(p.omega)
    inequalities=(theta-rat(ALPHA),-theta-rat(ALPHA),omega-rat(BETA),-omega-rat(BETA))
    cuts=ordered([lo,hi,*[x for f in inequalities for x in roots(f,lo,hi)]])
    def inside(q):return all(sign(f.eval(q))<=0 for f in inequalities)
    points=[inside(q) for q in cuts]
    # At endpoints compare closed polynomial band to represented stored state.
    for i,t in ((0,l),(-1,r)):
        if t in (p.t0,p.t1):
            x=p.state(t);actual=abs(x[0])<=ALPHA and abs(x[1])<=BETA
            if actual!=points[i]:raise ArithmeticError("stored endpoint band contradiction")
    cells=[inside((x+y)/2) for x,y in zip(cuts,cuts[1:])]
    for i,in_cell in enumerate(cells):
        if in_cell and not (points[i] and points[i+1]):raise ArithmeticError("closed band contradiction")
    return cuts,points,cells

def band_analysis(pieces,a,b):
    total=sp.S.Zero;suffix=None;prior=None
    for p,l,r,lo,hi in overlaps(pieces,a,b):
        cuts,points,cells=band_cells(p,l,r,lo,hi)
        if prior is not None and prior!=points[0]:raise ArithmeticError("shared endpoint contradiction")
        def absolute(i):
            if i==0:return rat(l)
            if i==len(cuts)-1:return rat(r)
            return rat(p.t0)+rat(p.dt)*cuts[i]
        if not points[0]:suffix=None
        elif suffix is None:suffix=rat(l)
        for i,inside in enumerate(cells):
            if inside:
                total+= (rat(p.dt)*(cuts[i+1]-cuts[i])).evalf(DIGITS)
                if suffix is None:suffix=absolute(i)
            else:suffix=absolute(i+1) if points[i+1] else None
        prior=points[-1]
    return total,suffix

def timing(pieces,a,b,kind):
    if kind not in ("INITIAL","POST"):raise ValueError("unknown timing kind")
    positive,negative=("SETTLED","NOT_SETTLED") if kind=="INITIAL" else ("RECOVERED","NOT_RECOVERED")
    try:
        _,suffix=band_analysis(pieces,a,b)
        if suffix is None or sign(rat(b)-suffix-DWELL)<0:
            return {"status":negative,"valueS":None}
        return {"status":positive,"valueS":float(suffix-rat(a))}
    except ArithmeticError:
        return {"status":"ANALYSIS_UNAVAILABLE","valueS":None}

def value(v):
    x=float(v)
    if not math.isfinite(x):raise ArithmeticError("nonfinite metric")
    return {"status":"VALID","value":0.0 if x==0 else x}

def unavailable(status="ANALYSIS_UNAVAILABLE"):
    return {"status":status,"value":None}

def metrics(plant,pieces,commands,a,b,state=None):
    if not 0<=a<=b<=8:raise ValueError("invalid window")
    if a==b:
        if state is None:raise ValueError("singleton state required")
        out={k:value(0) if k in ZERO else unavailable("UNAVAILABLE") for k in IDS}
        out.update(peak_angle=value(abs(state[0])),final_angle=value(state[0]),final_rate=value(state[1]))
        return out
    pieces=list(pieces);commands=list(commands)
    start=next(p.state(a) for p in pieces if p.t0<=a<=p.t1)
    end=next(p.state(b) for p in pieces if p.t0<=b<=p.t1)
    sums={k:[] for k in ("iae","ise","itae","omega","wa","abswa","wd")}
    peak=max(abs(start[0]),abs(end[0]));duration=b-a
    failures=set()
    for p,l,r,lo,hi in overlaps(pieces,a,b):
        c=commands[p.command]
        if c.t0>l or c.t1<r:raise ValueError("held command mismatch")
        x,y=poly(p.theta),poly(p.omega);dt=rat(p.dt);tau=rat(c.applied);d=rat(p.disturbance)
        one=poly((1.,));weight=sp.Poly(rat(p.t0)-rat(a)+dt*Q,Q,domain=sp.QQ)
        try:
            extrema=[lo,*roots(x.diff(),lo,hi),hi]
            peak=max(peak,abs(p.state(l)[0]),abs(p.state(r)[0]),*(abs(float(x.eval(q))) for q in extrema))
        except ArithmeticError:failures.add("peak_angle")
        for k,f in (("ise",x*x),("omega",y*y),("wa",tau*y),("wd",d*y)):
            sums[k].append(float(dt*integral(f,lo,hi)))
        for k,f,w in (("iae",x,one),("itae",x,weight),("abswa",tau*y,one)):
            try:sums[k].append(float(dt*abs_integral(f,w,lo,hi)))
            except ArithmeticError:failures.add(k)
    totals={k:math.fsum(v) for k,v in sums.items()}
    cursor=a;raw=applied=0.;sq=[];clip=[];limit=[]
    for c in commands:
        l,r=max(a,c.t0),min(b,c.t1)
        if r<=l:continue
        if l!=cursor:raise ValueError("command gap or overlap")
        cursor=r;dt=r-l;raw=max(raw,abs(c.raw));applied=max(applied,abs(c.applied))
        sq.append(dt*c.applied**2);clip.append(dt*int(c.clipped));limit.append(dt*int(c.at_limit))
    if cursor!=b:raise ValueError("incomplete command coverage")
    sq,clip,limit=map(math.fsum,(sq,clip,limit));loss=plant.b*totals["omega"]
    out={k:value(v) for k,v in dict(peak_angle=peak,final_angle=end[0],final_rate=end[1],
        iae=totals["iae"],ise=totals["ise"],itae=totals["itae"],
        rms_angle=math.sqrt(totals["ise"]/duration),rms_rate=math.sqrt(totals["omega"]/duration),
        peak_raw_torque=raw,peak_applied_torque=applied,torque_squared_integral=sq,torque_rms=math.sqrt(sq/duration),
        clipped_duration=clip,clipped_fraction=clip/duration,at_limit_duration=limit,
        actuator_work_signed=totals["wa"],actuator_work_absolute=totals["abswa"],disturbance_work_signed=totals["wd"],
        damping_loss=loss,energy_balance_residual=((plant.energy(end)-plant.energy(start))-totals["wa"])-totals["wd"]+loss).items()}
    try:
        band,_=band_analysis(pieces,a,b);out["band_time_fraction"]=value(band/duration)
    except ArithmeticError:out["band_time_fraction"]=unavailable()
    for k in failures:out["actuator_work_absolute" if k=="abswa" else k]=unavailable()
    return {k:out[k] for k in IDS}

def dop853_pieces(pieces, commands):
    """Adapter for reference_runtime.simulate's accepted dense SciPy pieces.
    Exact symbolic integration of represented degree-seven polynomials; expensive,
    intentionally separate from the synthetic cubic fixture campaign.
    """
    from numpy.polynomial import Polynomial
    result=[];cmd=0
    for left,right,sol,tau,dist in pieces:
        for d in sol.interpolants:
            a=max(left,d.t_old);b=min(right,d.t)
            if b<=a:continue
            if a!=d.t_old:raise ValueError("unexpected partial left DOP853 step")
            while cmd+1<len(commands) and commands[cmd].t1<=a:cmd+=1
            if commands[cmd].applied!=tau:raise ValueError("DOP853 held torque mismatch")
            q=Polynomial([0.,1.]);cs=[]
            for j in range(2):
                v=Polynomial([0.])
                for i,f in enumerate(reversed(d.F)):v=(v+f[j])*(q if i%2==0 else 1-q)
                cs.append(tuple((v+d.y_old[j]).coef))
            result.append(Piece(a,b,d.t-d.t_old,(b-d.t_old)/(d.t-d.t_old),*cs,tuple(sol(a)),tuple(sol(b)),cmd,dist))
    return result

def segment(t,dt,theta,omega,command=0,d=0.,qend=1.):
    """Construct fixture endpoints from small dyadic polynomial coefficients."""
    def at(c,q):return ((c[3]*q+c[2])*q+c[1])*q+c[0]
    return dict(t0S=t,t1S=t+dt*qend,trialDtS=dt,qEnd=qend,
                x0=[theta[0],omega[0]],x1Trial=[at(theta,1),at(omega,1)],
                f0=[theta[1]/dt,omega[1]/dt],
                f1=[(theta[1]+2*theta[2]+3*theta[3])/dt,(omega[1]+2*omega[2]+3*omega[3])/dt],
                commandIndex=command,dNm=d)

def fixture_cases():
    z=(0.,0.,0.,0.);a=ALPHA;b=BETA
    def cmd(t0,t1,raw=3.,applied=2.):
        return dict(t0=t0,t1=t1,raw=raw,applied=applied,clipped=abs(raw)>2,at_limit=abs(applied)==2)
    def case(name,ss,cc,lo,hi,kind="INITIAL",state=None,mp=0.,height=.6):
        return dict(name=name,segments=ss,commands=cc,start=lo,end=hi,kind=kind,state=state,mp=mp,height=height)
    yield case("singleton",[],[],0.,0.,state=[.125,-.25])
    yield case("linear-sign-change",[segment(0.,1.,(1/128,-1/64,0.,0.),(1/32,-1/16,0.,0.),d=.5)],[cmd(0.,1.)],0.,1.)
    yield case("partial-original-basis",[segment(0.,1.,(0.,1.,-1.,0.),(-.125,.5,-.5,0.),qend=.75,d=-.5)],[cmd(0.,.75,2.,2.)],.125,.75,mp=.55)
    yield case("three-zero-crossings",[segment(0.,1.,(-3/128,11/64,-3/8,1/4),(-3/64,11/32,-3/4,1/2),d=.25)],[cmd(0.,1.,-3.,-2.)],0.,1.)
    yield case("inclusive-band",[segment(0.,1.,(a,0.,0.,0.),(b,0.,0.,0.))],[cmd(0.,1.,0.,0.)],0.,1.)
    yield case("exact-dwell",[segment(0.,1.,(a+1/128,-1/64,0.,0.),z)],[cmd(0.,1.,0.,0.)],0.,1.)
    yield case("short-dwell",[segment(0.,1.,(a+1/128,-1/64,0.,0.),z)],[cmd(0.,1.,0.,0.)],0.,.999999)
    yield case("simultaneous-band-entry",[segment(0.,1.,(a+1/128,-1/64,0.,0.),(b+1/32,-1/16,0.,0.))],[cmd(0.,1.)],0.,1.)
    yield case("irrational-band-entry",[segment(0.,1.,(a+1/128,0.,-1/32,0.),z)],[cmd(0.,1.)],0.,1.)
    yield case("post-relative",[segment(2.75,1.,(a+1/128,-1/64,0.,0.),z)],[cmd(2.75,3.75)],2.75,3.75,"POST")
    yield case("late-exit",[segment(0.,.75,z,z),segment(.75,.25,(0.,1/16,0.,0.),z,1)],[cmd(0.,.75,0.,0.),cmd(.75,1.,2.,2.)],0.,1.)
    yield case("command-boundary",[segment(0.,.5,(.01,0.,0.,0.),(1/32,0.,0.,0.),d=1.),segment(.5,.5,(.01,0.,0.,0.),(1/32,0.,0.,0.),1,d=-1.)],[cmd(0.,.5,3.,2.),cmd(.5,1.,-1.,-1.)],.5,1.)
    yield case("outside-band",[segment(0.,1.,(.125,0.,0.,0.),z)],[cmd(0.,1.,0.,0.)],0.,1.)
    yield case("omega-not-angle-derivative",[segment(0.,1.,z,(.125,-.25,0.,0.),d=.5)],[cmd(0.,1.)],0.,1.)
    yield case("band-tangent",[segment(0.,1.,(a-1/64,1/16,-1/16,0.),z)],[cmd(0.,1.)],0.,1.)

def generate():
    out=[]
    for c in fixture_cases():
        p=[piece_from_segment(s) for s in c["segments"]];commands=[Command(**v) for v in c["commands"]]
        a,b=c["start"],c["end"]
        result=metrics(Plant(c["mp"],c["height"]),p,commands,a,b,c["state"])
        out.append({**c,"metrics":result,"timing":timing(p,a,b,c["kind"]) if b>a else None})
    path=Path(__file__)
    return dict(schema="BL.METRIC.ORACLE.CANDIDATE.1",python=platform.python_version(),sympy=sp.__version__,sourceSha256=hashlib.sha256(path.read_bytes()).hexdigest(),cases=out)

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--output",type=Path,required=True);args=parser.parse_args()
    data=generate();args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(data,allow_nan=False,separators=(",",":"))+"\n",encoding="utf-8")
