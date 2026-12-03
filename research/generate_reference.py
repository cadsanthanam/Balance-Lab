"""Generate reproducible oracle data; full campaign opt-in, no locked ML data."""
import argparse, hashlib, json, platform
from pathlib import Path
from itertools import product
import numpy as np
import scipy
from reference_physics import Plant
from reference_control import design, minimax, PERIODS
from reference_runtime import simulate

def cases(full):
    base=[(0,.6,8,1.5,12),(.55,.6,8,1.5,12),(.8,.6,25,5,2),(.8,.6,-25,-5,2),(.8,.3,8,-1.5,20),(.55,.6,0,0,12)]
    if not full: return [(base[0],50000,'nominal','CONDITIONAL'),(base[2],50000,'manual-zero','CONDITIONAL'),(base[3],50000,'manual-zero','CONDITIONAL')]
    physical=list(dict.fromkeys(base+[(m,h,-a,-d,c) for m,h,a,d,c in base]))
    rows=list(product(physical,PERIODS,('nominal','minimax','scheduled'),('CONDITIONAL',)))
    loaded=[base[1],(.55,.6,-8,-1.5,12)]
    rows+=list(product(loaded,PERIODS,('nominal','minimax','scheduled'),('NONE','BACK_CALCULATION')))
    rows+=list(product(loaded,PERIODS,('manual-zero','manual-high'),('CONDITIONAL',)))
    if len(rows)!=172 or len(set(rows))!=172 or any(sum(r[1]==t for r in rows)!=43 for t in PERIODS):
        raise ArithmeticError("invalid preregistered reference population")
    return rows

def generate(full=False, period=None, dense_smoke=False):
    if period is not None and (not full or period not in PERIODS):
        raise ValueError("period sharding requires a supported full-campaign period")
    if full and dense_smoke:
        raise ValueError("dense_smoke is a smoke-only option")
    root=Path(__file__).resolve().parent
    source_hashes={name:hashlib.sha256((root/name).read_bytes()).hexdigest() for name in ('reference_physics.py','reference_control.py','reference_runtime.py','generate_reference.py')}
    fixed={}; out=[]
    for physical,tick,source,mode in cases(full):
        if period is not None and tick != period:
            continue
        m,h,angle,d,cap=physical;p=Plant(m,h)
        if source=='minimax':
            if tick not in fixed: fixed[tick]=minimax(tick)[0]['gains']
            g=fixed[tick]
        elif source=='manual-zero':g=[0.,0.,0.]
        elif source=='manual-high':g=[80.,120.,20.]
        else:g=design(Plant(0,.6) if source=='nominal' else p,tick).tolist()
        config=dict(physical=physical,tick=tick,source=source,mode=mode,gains=g)
        try:
            result,_=simulate(p,g,tick,angle*np.pi/180,d,cap,mode)
            if result['reason']=='TILT_LIMIT':
                finer,_=simulate(p,g,tick,angle*np.pi/180,d,cap,mode,max_step=.000125)
                if finer['reason']!=result['reason'] or finer['sign']!=result['sign'] or abs(finer['time']-result['time'])>1e-4: raise ArithmeticError('oracle refinement disagreement')
            if not full and not dense_smoke:
                result['grid']=[result['grid'][0],result['grid'][len(result['grid'])//2],result['grid'][-1]]
                result['commands']=[result['commands'][0],result['commands'][-1]]
            out.append(dict(config=config,result=result))
        except ArithmeticError as exc:out.append(dict(config=config,diagnostic=str(exc),result=None))
    return dict(schema='BL.REFERENCE.CANDIDATE.1',scope='full-shard' if period is not None else 'full' if full else 'dense-smoke' if dense_smoke else 'smoke',period=period,python=platform.python_version(),numpy=np.__version__,scipy=scipy.__version__,sourceHashes=source_hashes,cases=out)


def high_gain_refinement():
    """Retain both independent solutions for the original six failed comparisons.
    Failure is not waived when the reference itself fails convergence.
    """
    from reference_control import spectra
    rows=[]
    for sign in (1,-1):
        p=Plant(.55,.6);g=[80.,120.,20.];tick=50000;theta=sign*8*np.pi/180;d=sign*1.5
        a,_=simulate(p,g,tick,theta,d,12.,max_step=.00025)
        b,_=simulate(p,g,tick,theta,d,12.,max_step=.000125)
        common={v[0]:v[1:] for v in b["grid"]};errors=[0.,0.];checked=0
        for t,x,y in a["grid"]:
            if t not in common:continue
            errors=[max(errors[0],abs(x-common[t][0])),max(errors[1],abs(y-common[t][1]))];checked+=1
        commands={v["tUs"]:v for v in b["commands"]};first=None;max_raw=0.;max_integral=0.
        for x in a["commands"]:
            y=commands.get(x["tUs"])
            if y is None:continue
            raw=abs(x["raw"]-y["raw"]);integral=abs(x["integral"]-y["integral"])
            max_raw=max(max_raw,raw);max_integral=max(max_integral,integral)
            if first is None and (raw>.02 or integral>.002 or x["branch"]!=y["branch"]):
                first={"timeUs":x["tUs"],"coarse":x,"fine":y}
        passed=a["reason"]==b["reason"] and a["sign"]==b["sign"] and abs(a["time"]-b["time"])<=1e-4 and errors[0]<=1e-4 and errors[1]<=1e-3 and max_raw<=.02 and max_integral<=.002
        rows.append(dict(sign=sign,physical=[.55,.6,sign*8,d,12],tick=tick,gains=g,referenceSteps=[.00025,.000125],coarse=a,fine=b,checked=checked,maxTheta=errors[0],maxOmega=errors[1],maxRaw=max_raw,maxIntegral=max_integral,firstCommandDisagreement=first,localRho=float(max(abs(spectra(p,tick,g)[1]))),converged=passed))
    return dict(schema="BL.REFERENCE.REFINEMENT.CANDIDATE.1",python=platform.python_version(),scipy=scipy.__version__,numpy=np.__version__,rows=rows,passAll=all(r["converged"] for r in rows))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--full',action='store_true');parser.add_argument('--period',type=int,choices=PERIODS);parser.add_argument('--dense-smoke',action='store_true');parser.add_argument('--high-gain-refinement',action='store_true');parser.add_argument('--output',type=Path,required=True);args=parser.parse_args()
    if args.high_gain_refinement:
        result=high_gain_refinement();args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(result,allow_nan=False,separators=(',',':'))+'\n')
        raise SystemExit(0 if result["passAll"] else 2)
    result=generate(args.full,args.period,args.dense_smoke);args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(result,allow_nan=False,separators=(',',':'))+'\n')
    if any(c['result'] is None for c in result['cases']):raise SystemExit(2)
