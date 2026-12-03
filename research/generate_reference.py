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

def compare_refinement(a,b,tick,cap):
    """Compare two independent complete reference trajectories at the frozen tolerances.

    Common grid and scheduled command populations are checked, not just the intersection.
    Both inputs are preserved by the caller. A horizon outcome is not convergence.
    """
    import math
    issues=[]; errors=[0.,0.,0.,0.,0.]
    first_state=None;first_command=None;first_branch=None;branch_differences=[]
    def fail(s):
        if s not in issues:issues.append(s)
    def index(rows,key,label):
        out={};previous=None
        for row in rows:
            k=key(row)
            if not math.isfinite(k) or (previous is not None and k<=previous):
                fail(label+' nonmonotonic or duplicate key')
            out[k]=row;previous=k
        return out
    def validate(r,label):
        t=r["time"]
        if not math.isfinite(t) or not 0<t<=8 or r["reason"] not in ("HORIZON_REACHED","TILT_LIMIT"):
            raise ValueError("invalid reference terminal")
        if r["reason"]=="HORIZON_REACHED" and (t!=8 or r["sign"] is not None):
            fail(label+' invalid horizon')
        if r["reason"]=="TILT_LIMIT" and r["sign"] not in (-1,1):
            fail(label+' invalid event sign')
        grid=index(r["grid"],lambda v:v[0],label+' grid')
        commands=index(r["commands"],lambda v:v["tUs"],label+' commands')
        required_grid={us/1e6 for us in range(0,8_000_001,1000) if us/1e6<=t}|{t}
        required_commands={us for us in range(0,8_000_000,tick) if us/1e6<t}
        if set(grid)!=required_grid:fail(label+' grid population mismatch')
        if set(commands)!=required_commands:fail(label+' command population mismatch')
        if any(len(v)!=3 or not all(math.isfinite(q) for q in v) for v in grid.values()):
            raise ValueError("nonfinite or malformed reference state")
        if len(r["state"])!=2 or not all(math.isfinite(x) for x in r["state"]):
            raise ValueError("invalid terminal state")
        if t not in grid or list(grid[t][1:])!=list(r["state"]):fail(label+' terminal state mismatch')
        for v in commands.values():
            if not all(math.isfinite(v[k]) for k in ("raw","applied","integral","next")):
                raise ValueError("nonfinite reference command")
            if v["applied"]!=min(cap,max(-cap,v["raw"])) or v["clipped"]!=(abs(v["raw"])>cap) or v["atLimit"]!=(abs(v["applied"])==cap):
                fail(label+' inconsistent actuator command')
        return grid,commands
    ga,ca=validate(a,"coarse");gb,cb=validate(b,"fine")
    end=min(a["time"],b["time"])
    common={us/1e6 for us in range(0,8_000_001,1000) if us/1e6<=end}
    if a["time"]==b["time"]:common.add(end)
    common_commands={us for us in range(0,8_000_000,tick) if us/1e6<end}
    checked=0;command_checked=0
    for t in sorted(common):
        if t not in ga or t not in gb:fail("missing common grid state");continue
        x,y=ga[t],gb[t];theta=abs(x[1]-y[1]);omega=abs(x[2]-y[2])
        errors[0]=max(errors[0],theta);errors[1]=max(errors[1],omega);checked+=1
        if first_state is None and (theta>1e-4 or omega>1e-3):
            first_state={"timeS":t,"thetaError":theta,"omegaError":omega,"coarse":x,"fine":y}
    for t in sorted(common_commands):
        if t not in ca or t not in cb:fail("missing common command");continue
        x,y=ca[t],cb[t]
        raw=abs(x["raw"]-y["raw"]);applied=abs(x["applied"]-y["applied"]);integral=abs(x["integral"]-y["integral"])
        errors[2]=max(errors[2],raw);errors[3]=max(errors[3],integral);errors[4]=max(errors[4],applied);command_checked+=1
        changed=x["branch"]!=y["branch"] or x["clipped"]!=y["clipped"]
        # Fine reference is the comparison oracle. Record near-cap disagreements as well.
        near_cap=abs(abs(y["raw"])-cap)<=.02
        if changed:
            branch={"timeUs":t,"coarse":x,"fine":y,"withinFineCapTolerance":near_cap}
            branch_differences.append(branch)
            if first_branch is None:first_branch=branch
            if not near_cap:fail("branch or clipping disagreement outside cap tolerance")
        if first_command is None and (raw>.02 or applied>.02 or integral>.002 or changed and not near_cap):
            first_command={"timeUs":t,"coarse":x,"fine":y,"rawError":raw,"appliedError":applied,"integralError":integral}
    if a["reason"]!=b["reason"] or a["sign"]!=b["sign"] or abs(a["time"]-b["time"])>1e-4:fail("terminal outcome disagreement")
    for e,limit,label in zip(errors,(1e-4,1e-3,.02,.002,.02),("angle","angular velocity","raw torque","integral state","applied torque")):
        if e>limit:fail(label+" tolerance exceeded")
    if checked!=len(common) or command_checked!=len(common_commands) or checked<2:fail("incomplete common population")
    return dict(checked=checked,expectedGrid=len(common),commandsChecked=command_checked,expectedCommands=len(common_commands),maxTheta=errors[0],maxOmega=errors[1],maxRaw=errors[2],maxIntegral=errors[3],maxApplied=errors[4],firstStateDisagreement=first_state,firstCommandDisagreement=first_command,firstBranchDisagreement=first_branch,branchDisagreements=branch_differences,issues=issues,converged=not issues)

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
            convergence=None
            # Refine all registered manual-high configurations, including horizon survivors.
            # Preserve the existing event refinement for every threshold outcome.
            if result['reason']=='TILT_LIMIT' or source=='manual-high':
                finer,_=simulate(p,g,tick,angle*np.pi/180,d,cap,mode,max_step=.000125)
                convergence=compare_refinement(result,finer,tick,cap)
                convergence["referenceSteps"]=[.00025,.000125]
                if not convergence["converged"]:
                    out.append(dict(config=config,result=None,diagnostic="oracle refinement disagreement",referenceConvergence=convergence,coarse=result,fine=finer))
                    continue
            if not full and not dense_smoke:
                result['grid']=[result['grid'][0],result['grid'][len(result['grid'])//2],result['grid'][-1]]
                result['commands']=[result['commands'][0],result['commands'][-1]]
            row=dict(config=config,result=result)
            if convergence is not None:row['referenceConvergence']=convergence
            out.append(row)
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
        comparison=compare_refinement(a,b,tick,12.)
        rows.append(dict(sign=sign,physical=[.55,.6,sign*8,d,12],tick=tick,gains=g,referenceSteps=[.00025,.000125],coarse=a,fine=b,localRho=float(max(abs(spectra(p,tick,g)[1]))),**comparison))
    return dict(schema="BL.REFERENCE.REFINEMENT.CANDIDATE.1",python=platform.python_version(),scipy=scipy.__version__,numpy=np.__version__,sourceHashes={name:hashlib.sha256((Path(__file__).resolve().parent/name).read_bytes()).hexdigest() for name in ("reference_physics.py","reference_control.py","reference_runtime.py","generate_reference.py")},rows=rows,passAll=len(rows)==2 and all(r["converged"] for r in rows))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--full',action='store_true');parser.add_argument('--period',type=int,choices=PERIODS);parser.add_argument('--dense-smoke',action='store_true');parser.add_argument('--high-gain-refinement',action='store_true');parser.add_argument('--output',type=Path,required=True);args=parser.parse_args()
    if args.high_gain_refinement:
        result=high_gain_refinement();args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(result,allow_nan=False,separators=(',',':'))+'\n')
        raise SystemExit(0 if result["passAll"] else 2)
    result=generate(args.full,args.period,args.dense_smoke);args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(result,allow_nan=False,separators=(',',':'))+'\n')
    if any(c['result'] is None for c in result['cases']):raise SystemExit(2)
