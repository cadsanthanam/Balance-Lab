"""Independent metric oracle tests, not candidate output regression snapshots."""
import math
import pytest
import sympy as sp
from reference_physics import Plant
from reference_metrics import (ALPHA,BETA,IDS,Q,Command,Piece,band_analysis,fixture_cases,
    generate,metrics,ordered,piece_from_segment,poly,rat,roots,segment,timing,abs_integral)

@pytest.fixture(scope="module")
def cases():
    return {c["name"]:c for c in generate()["cases"]}

def test_complete_registry(cases):
    assert len(cases)==15
    for c in cases.values():
        assert tuple(c["metrics"])==IDS
        assert all((r["status"]=="VALID" and math.isfinite(r["value"])) or
                   (r["status"]!="VALID" and r["value"] is None) for r in c["metrics"].values())

def test_analytic_linear_all_21(cases):
    A,B=1/128,1/32
    expected=[A,-A,-B,A/2,A*A/3,A/4,A/math.sqrt(3),B/math.sqrt(3),1,
              3,2,4,2,1,1,1,0,B,0,.08*B*B/3,.08*B*B/3]
    for key,v in zip(IDS,expected):
        row=cases["linear-sign-change"]["metrics"][key]
        assert row["status"]=="VALID"
        assert row["value"]==pytest.approx(v,abs=1e-13)

def test_singleton(cases):
    m=cases["singleton"]["metrics"]
    assert m["peak_angle"]["value"]==.125 and m["final_rate"]["value"]==-.25
    assert m["iae"]["value"]==0
    assert m["rms_angle"]=={"status":"UNAVAILABLE","value":None}
    assert m["peak_raw_torque"]=={"status":"UNAVAILABLE","value":None}

@pytest.mark.parametrize("name,status,t",[
    ("inclusive-band","SETTLED",0),("exact-dwell","SETTLED",.5),
    ("short-dwell","NOT_SETTLED",None),("simultaneous-band-entry","SETTLED",.5),
    ("irrational-band-entry","SETTLED",math.sqrt(1/8)),("post-relative","RECOVERED",.5),
    ("late-exit","NOT_SETTLED",None),("outside-band","NOT_SETTLED",None),
    ("band-tangent","SETTLED",0)])
def test_timing(cases,name,status,t):
    r=cases[name]["timing"]
    assert r["status"]==status
    if t is None: assert r["valueS"] is None
    else: assert r["valueS"]==pytest.approx(t,abs=1e-14)

def test_partial_and_command_boundary(cases):
    m=cases["partial-original-basis"]["metrics"]
    assert m["peak_angle"]["value"]==pytest.approx(.25)
    assert m["final_angle"]["value"]==pytest.approx(.1875)
    assert m["iae"]["value"]==pytest.approx((.75**2-.125**2)/2-(.75**3-.125**3)/3)
    m=cases["command-boundary"]["metrics"]
    assert m["peak_raw_torque"]["value"]==1
    assert m["torque_squared_integral"]["value"]==.5
    assert m["clipped_duration"]["value"]==0
    assert m["disturbance_work_signed"]["value"]==pytest.approx(-1/64)

def test_independent_omega(cases):
    m=cases["omega-not-angle-derivative"]["metrics"]
    assert m["iae"]["value"]==0
    assert m["actuator_work_signed"]["value"]==0
    assert m["actuator_work_absolute"]["value"]==pytest.approx(.125)
    assert m["damping_loss"]["value"]==pytest.approx(.08*.125**2/3)

def test_exact_algebraic_order():
    a=roots(poly((-.5,0,1)),sp.S.Zero,sp.S.One)[0]
    b=roots(poly((-1,0,2)),sp.S.Zero,sp.S.One)[0]
    c=roots(poly((-.500000000001,0,1)),sp.S.Zero,sp.S.One)[0]
    assert ordered([c,b,a])==[a,c]
    assert abs_integral(poly((-.5,1)),poly((1,)),sp.S.Zero,sp.S.One)==sp.Float(.25,80)

def test_gap_rejected():
    z=(0.,)*4
    p=piece_from_segment(segment(.25,.5,z,z))
    with pytest.raises(ValueError,match="gap"):band_analysis([p],0,1)

def test_real_dop853_adapter():
    from scipy.integrate import solve_ivp
    from reference_metrics import dop853_pieces
    p=Plant(0,.6);s=solve_ivp(lambda t,x:p.rhs(t,x,0,0),(0,.01),[.001,0],
        method="DOP853",rtol=1e-12,atol=1e-13,max_step=.005,dense_output=True)
    c=[Command(0,.01,0,0,False,False)]
    pieces=dop853_pieces([(0,.01,s.sol,0.,0.)],c)
    m=metrics(p,pieces,c,0,.01)
    assert m["energy_balance_residual"]["value"]==pytest.approx(0,abs=1e-11)
    assert m["final_angle"]["value"]==pytest.approx(s.y[0,-1],abs=1e-14)

def test_generated_fixture_input_independent():
    assert len(list(fixture_cases()))==15
    assert rat(ALPHA)==sp.Rational(math.pi/180)
    assert rat(BETA)==sp.Rational(5*math.pi/180)

def test_fast_physical_metric_oracle_agrees_with_symbolic():
    from reference_metrics import fast_metrics
    for c in fixture_cases():
        if c["start"]==c["end"]:continue
        p=Plant(c["mp"],c["height"]);ps=[piece_from_segment(s) for s in c["segments"]];cmds=[Command(**x) for x in c["commands"]]
        a,b=c["start"],c["end"]
        actual=fast_metrics(p,ps,cmds,a,b);expected=metrics(p,ps,cmds,a,b)
        for k in IDS:
            assert actual[k]["status"]==expected[k]["status"], (c["name"],k)
            assert actual[k]["value"]==pytest.approx(expected[k]["value"],abs=1e-9,rel=1e-8),(c["name"],k)
