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
    return rows

def generate(full=False):
    root=Path(__file__).resolve().parent
    source_hashes={name:hashlib.sha256((root/name).read_bytes()).hexdigest() for name in ('reference_physics.py','reference_control.py','reference_runtime.py','generate_reference.py')}
    fixed={}; out=[]
    for physical,tick,source,mode in cases(full):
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
            if not full:
                result['grid']=[result['grid'][0],result['grid'][len(result['grid'])//2],result['grid'][-1]]
                result['commands']=[result['commands'][0],result['commands'][-1]]
            out.append(dict(config=config,result=result))
        except ArithmeticError as exc:out.append(dict(config=config,diagnostic=str(exc),result=None))
    return dict(schema='BL.REFERENCE.CANDIDATE.1',scope='full' if full else 'smoke',python=platform.python_version(),numpy=np.__version__,scipy=scipy.__version__,sourceHashes=source_hashes,cases=out)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--full',action='store_true');parser.add_argument('--output',type=Path,required=True);args=parser.parse_args()
    result=generate(args.full);args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(result,allow_nan=False,separators=(',',':'))+'\n')
    if any(c['result'] is None for c in result['cases']):raise SystemExit(2)
