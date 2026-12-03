import math
import numpy as np
import pytest
from scipy.integrate import solve_ivp, quad
from reference_physics import Plant,disturbance
from reference_control import design,continuous,spectra,minimax,pid,PERIODS,BASE
from reference_runtime import simulate
from generate_reference import cases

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
