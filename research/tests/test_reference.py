import math
import numpy as np
import pytest
from scipy.integrate import solve_ivp, quad
from reference_physics import Plant,disturbance
from reference_control import design,continuous,spectra,minimax,pid,PERIODS,BASE
from reference_runtime import simulate
from generate_reference import cases,compare_refinement

@pytest.mark.parametrize('tick',PERIODS)
@pytest.mark.parametrize('m,h',[(i/20,j/100) for i in range(17) for j in range(30,61,5)]+[(m,h) for m in (.1,.3,.5,.7) for h in (.375,.525)])
def test_design(tick,m,h):
    p=Plant(m,h);g=design(p,tick);r=spectra(p,tick,g)[1];expected=np.exp(BASE*tick/1e6)
    assert max(min(abs(z-expected)) for z in r)<1e-8
    assert max(abs(spectra(p,tick,[0,0,0])[1]))>1

def test_nominal():
    assert continuous(Plant(0,.6))==pytest.approx([8.7318,5.184,1.288])
    assert design(Plant(0,.6),5000)==pytest.approx([8.603784883,5.046661546,1.273265248],abs=1e-7)

@pytest.mark.parametrize('tick',PERIODS)
def test_minimax(tick):
    winner,rows=minimax(tick);assert len(rows)==32 and winner['eligible']
    for m in (.1,.3,.5,.7):
        for h in (.375,.525):assert max(abs(spectra(Plant(m,h),tick,winner['gains'])[1]))<1-1e-7

def test_pid_and_pulse():
    assert pid([1,0],0,[80,120,20],2,5000,'CONDITIONAL')['branch']=='CONDITIONAL_HOLD'
    assert pid([-1,0],0,[80,120,20],2,5000,'BACK_CALCULATION')['clipped']
    assert [disturbance(t,-2) for t in (2499999,2500000,2749999,2750000)]==[0,-2,-2,0]

def test_energy():
    p=Plant(.55,.6);x=[.1,0];u=.3;d=-.1
    r=solve_ivp(lambda t,y:p.rhs(t,y,u,d),(0,.2),x,method='DOP853',rtol=1e-12,atol=1e-13,max_step=.00025,dense_output=True)
    integral=quad(lambda t:(u+d)*r.sol(t)[1]-p.b*r.sol(t)[1]**2,0,.2,epsabs=1e-11)[0]
    assert abs(p.energy(r.y[:,-1])-p.energy(x)-integral)<1e-9

def test_signed_event():
    p=Plant(.8,.6);a,_=simulate(p,[0,0,0],50000,25*math.pi/180,5,2);b,_=simulate(p,[0,0,0],50000,-25*math.pi/180,-5,2)
    assert a['reason']==b['reason']=='TILT_LIMIT';assert a['sign']==-b['sign']==1
    assert a['time']==pytest.approx(b['time'],abs=1e-10);assert a['state']==pytest.approx([-x for x in b['state']],abs=1e-9)

def test_campaign_count():
    rows=cases(True)
    assert len(rows)==len(set(rows))==172
    for tick in (5000,10000,25000,50000):
        shard=[r for r in rows if r[1]==tick]
        assert len(shard)==43
        assert sum(r[3]=='CONDITIONAL' and r[2] in ('nominal','minimax','scheduled') for r in shard)==27
        assert sum(r[3] in ('NONE','BACK_CALCULATION') for r in shard)==12
        assert sum(r[2] in ('manual-zero','manual-high') for r in shard)==4


def refinement_fixture():
    # Constructed comparison-only data, not an independent physical reference.
    from copy import deepcopy
    a={"reason":"HORIZON_REACHED","time":8.,"sign":None,"state":[0.,0.],
       "grid":[[us/1e6,0.,0.] for us in range(0,8000001,1000)],
       "commands":[dict(tUs=us,raw=0.,applied=0.,integral=0.,next=0.,branch="CONDITIONAL_INTEGRATE",clipped=False,atLimit=False) for us in range(0,8000000,50000)]}
    return a,deepcopy(a)

@pytest.mark.parametrize("defect",["missing-grid","duplicate-grid","missing-command","duplicate-command","state-error","raw-error","integral-error","branch-error","terminal-error"])
def test_reference_convergence_refuses_incomplete_or_disagreeing_horizon(defect):
    a,b=refinement_fixture()
    if defect=="missing-grid":del b["grid"][4000]
    elif defect=="duplicate-grid":b["grid"].insert(4000,b["grid"][4000][:])
    elif defect=="missing-command":del b["commands"][80]
    elif defect=="duplicate-command":b["commands"].insert(80,b["commands"][80].copy())
    elif defect=="state-error":b["grid"][4000][1]=.001
    elif defect=="raw-error":b["commands"][80].update(raw=.03,applied=.03)
    elif defect=="integral-error":b["commands"][80]["integral"]=.003
    elif defect=="branch-error":b["commands"][95]["branch"]="CONDITIONAL_HOLD"
    else:b["sign"]=1
    r=compare_refinement(a,b,50000,12.)
    assert not r["converged"] and r["issues"]
    if defect=="state-error":assert r["firstStateDisagreement"]["timeS"]==4.
    if defect=="raw-error":assert r["firstCommandDisagreement"]["timeUs"]==4000000
    if defect=="branch-error":assert r["firstBranchDisagreement"]["timeUs"]==4750000

def test_reference_convergence_accepts_exact_complete_population():
    a,b=refinement_fixture();r=compare_refinement(a,b,50000,12.)
    assert r["converged"] and r["checked"]==8001 and r["commandsChecked"]==160
    assert r["issues"]==[] and r["firstCommandDisagreement"] is None

def test_reference_convergence_records_near_cap_branch_disagreement():
    a,b=refinement_fixture()
    a["commands"][0].update(raw=12.001,applied=12.,clipped=True,atLimit=True,branch="CONDITIONAL_HOLD")
    b["commands"][0].update(raw=12.,applied=12.,clipped=False,atLimit=True)
    r=compare_refinement(a,b,50000,12.)
    assert r["converged"] and r["firstBranchDisagreement"]["withinFineCapTolerance"] is True


def test_decimal_diagnostic_piece():
    from decimal import Decimal as D,localcontext
    from reference_runtime import decimal_piece
    with localcontext() as ctx:
        ctx.prec=50
        ev,bound,last=decimal_piece([D(0),D(0)],D(0),D(0),5000,24,D('.318'),D('6.1803'),D('.08'))
        assert ev(D(1))==[D(0),D(0)] and bound==last==0
        ev,bound,last=decimal_piece([D('.1'),D('.2')],D('.3'),D('-.1'),5000,32,D('.318'),D('6.1803'),D('.08'))
        ref=solve_ivp(lambda _,y:Plant(.55,.6).rhs(0,y,.3,-.1),(0,.005),[.1,.2],method='DOP853',rtol=1e-12,atol=1e-13,max_step=.00025)
        assert list(map(float,ev(D(1))))==pytest.approx(ref.y[:,-1],abs=1e-13)
        assert bound<.2 and last<D('1e-30')
