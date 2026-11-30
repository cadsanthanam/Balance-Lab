"""BL05 development-only partition generation. No fit or locked-test access.

Labels use a scalar transcription of BL02's deterministic scaled Taylor
exponential and coefficient solve. SciPy expm/place_poles is independent.
All ordered rows and failures are retained. Locked stage is deliberately
not implemented here: a seed is not an authorization or a security secret.
"""
from __future__ import annotations
import argparse
from decimal import Decimal
import hashlib
from itertools import permutations
import json
import math
import os
from pathlib import Path
import platform
import struct
import sys

# Entry-point execution sets these before numerical imports; library callers
# must also meet the effective pool check at actual generation.
for _name in ("OMP_NUM_THREADS","OPENBLAS_NUM_THREADS","MKL_NUM_THREADS","BLIS_NUM_THREADS","VECLIB_MAXIMUM_THREADS"):
    os.environ.setdefault(_name,"1")
import numpy as np
import scipy
from scipy.linalg import expm
from scipy.signal import place_poles
from threadpoolctl import threadpool_info

VERSION="1.0.0"
TS_US=5000
T=TS_US/1e6
ANCHORS=((.8,.3),(.8,.45),(.8,.6),(.2,.3),(.2,.6),(.4,.3),(.4,.6),(.6,.3),(.6,.6),(0.,.45))
ROOT=Path(__file__).resolve().parent
PROFILE=dict(physicalModelId="BL.PENDULUM.FIXED_PIVOT.1",physicalModelVersion=VERSION,
             targetId="BL.GAIN.ZOH_PP.1",targetVersion=VERSION,featureId="BL.FEATURE.MASS_HEIGHT.1",
             featureVersion=VERSION,tsUs=TS_US,scale=1,featureNames=["mp_kg","h_m"],
             featureUnits=["kg","m"],gainNames=["Kp","Ki","Kd"],gainUnits=["N·m/rad","N·m/(rad·s)","N·m·s/rad"],
             domain=dict(mpMinKg=0,mpMaxKg=.8,hMinM=.3,hMaxM=.6),zeroPayloadCanonicalHM=.45)
def sha(b): return hashlib.sha256(b).hexdigest()
def file_sha(p): return sha(p.read_bytes())

def canonical_json(value):
    """Restricted ASCII-key dataset JSON, JS shortest-number notation.
    CI independently compares exact bytes with Node canonical serialization.
    No claim of general-purpose RFC8785 Unicode-key compatibility.
    """
    if value is None:return "null"
    if type(value) is bool:return "true" if value else "false"
    if type(value) is str:return json.dumps(value,ensure_ascii=False,separators=(",",":"))
    if type(value) in (int,float):
        if type(value) is int and abs(value)>2**53-1:raise ValueError("unsafe integer")
        x=float(value)
        if not math.isfinite(x):raise ValueError("nonfinite JSON")
        if x==0:return "0"
        s=repr(x)
        if 1e-6<=abs(x)<1e21:
            t=format(Decimal(s),"f")
            return t.rstrip("0").rstrip(".") if "." in t else t
        mant,e=s.lower().split("e") if "e" in s.lower() else (s,"0")
        if mant.endswith(".0"):mant=mant[:-2]
        e=int(e)
        return mant+"e"+("+" if e>=0 else "-")+str(abs(e))
    if isinstance(value,(list,tuple)):return "["+",".join(canonical_json(x) for x in value)+"]"
    if type(value) is dict:
        if not all(type(k) is str and k.isascii() for k in value):raise ValueError("unsupported key")
        return "{"+",".join(canonical_json(k)+":"+canonical_json(value[k]) for k in sorted(value))+"}"
    raise TypeError("unsupported dataset JSON value")

def canonical_bytes(v):return canonical_json(v).encode("utf-8")
def canonical(mp,h):
    if type(mp) not in (float,int) or type(h) not in (float,int):raise ValueError("feature type")
    if not math.isfinite(mp) or not math.isfinite(h) or not (0<=mp<=.8 and .3<=h<=.6):raise ValueError("feature domain")
    return (0.,.45) if mp==0 else (float(mp),float(h))
def key(mp,h):return struct.pack(">dd",*canonical(mp,h)).hex()
def feature_record(mp,h):
    c=canonical(mp,h)
    return dict(rawFeatures=dict(mpKg=0. if mp==0 else float(mp),hM=float(h)),
                canonicalFeatures=dict(mpKg=c[0],hM=c[1]),featureKey=key(mp,h))

def protocol():
    # A definition only. This function never instantiates any partition RNG.
    return dict(schemaId="BL.DATASET.PROTOCOL.1",schemaVersion=VERSION,profile=PROFILE,
        generator=dict(algorithm="NumPy Generator(PCG64)",version=np.__version__,
                       call="uniform([0,.3],[.8,.6],size=(n,2))",dtype="binary64",order="row-major"),
        partitions=dict(train=dict(seed=73,randomCount=2000,count=2010,anchors=ANCHORS),
                        validation=dict(seed=74,count=400),lockedTest=dict(seed=75,count=500)),
        coverage=dict(massCount=17,heightCount=7,massStep=.05,heightStep=.05,
                      massLast=.8,heightLast=.6,physicalCount=119,canonicalCount=113),
        rowEncoding="canonical JSON UTF-8; ordered rows; exact big-endian feature key",
        lockSha256=file_sha(ROOT/"requirements.lock.txt"))

def identity():return [[1. if i==j else 0. for j in range(3)] for i in range(3)]
def ascending_sum(values):
    s=0.
    for x in values:s+=x
    return s
def norm(a):return max(ascending_sum(abs(x) for x in r) for r in a)
def product(a,b):
    return [[ascending_sum(a[i][k]*b[k][j] for k in range(3)) for j in range(3)] for i in range(3)]
def candidate_expm(a):
    n=norm(a)
    if not math.isfinite(n):raise ArithmeticError("nonfinite norm")
    if n==0:return identity()
    s=max(0,math.ceil(math.log2(n/.5)))
    if s>32:raise ArithmeticError("scaling limit")
    q=[[x/(2**s) for x in r] for r in a];term=identity();total=identity();small=0
    for j in range(1,81):
        term=[[x/j for x in r] for r in product(term,q)]
        total=[[total[i][k]+term[i][k] for k in range(3)] for i in range(3)]
        if not all(math.isfinite(x) for r in term+total for x in r):raise ArithmeticError("nonfinite exponential")
        small=small+1 if norm(term)<=2**-54*max(1,norm(total)) else 0
        if small==2:break
    if small!=2:raise ArithmeticError("exponential convergence")
    for _ in range(s):total=product(total,total)
    if not all(math.isfinite(x) for r in total for x in r) or total[2]!=[0.,0.,1.]:raise ArithmeticError("invalid exponential")
    return total
def coeff(a):
    x,b,c=a[0];d,e,f=a[1];g,h,i=a[2]
    return [-(x+e+i),(x*e-b*d)+(x*i-c*g)+(e*i-f*h),-(x*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g))]
def solve(a,rhs):
    m=[r[:] for r in a];b=rhs[:]
    for i in range(3):
        scale=max(map(abs,m[i]))
        if not math.isfinite(scale) or scale==0:raise ArithmeticError("invalid row scale")
        m[i]=[v/scale for v in m[i]];b[i]/=scale
    for k in range(3):
        p=max(range(k,3),key=lambda j:abs(m[j][k]))
        if abs(m[p][k])<=1e-14:raise ArithmeticError("rank loss")
        m[k],m[p]=m[p],m[k];b[k],b[p]=b[p],b[k]
        for i in range(k+1,3):
            f=m[i][k]/m[k][k]
            for j in range(k,3):m[i][j]-=f*m[k][j]
            b[i]-=f*b[k]
    x=[0.]*3
    for i in range(2,-1,-1):
        v=b[i]
        for j in range(i+1,3):v-=m[i][j]*x[j]
        x[i]=v/m[i][i]
    res=max(abs(ascending_sum(v*x[j] for j,v in enumerate(r))-rhs[i]) for i,r in enumerate(a))
    if not all(math.isfinite(v) for v in x+[res]) or res>1e-10*max(1,*map(abs,rhs)):raise ArithmeticError("solve residual")
    return x,res
def target_matrix(mp,h):
    I=(1*.6*.6)/3+(mp*h)*h;G=9.81*((1*.6)/2+mp*h)
    return [[0.,T,0.],[(G/I)*T,(-.08/I)*T,(1/I)*T],[0.,0.,0.]]
def candidate_label(mp,h):
    E=candidate_expm(target_matrix(mp,h))
    H=[[(E[0][0]-1)/T,E[0][1]/T,0.],[E[1][0]/T,(E[1][1]-1)/T,0.],[-1.,0.,0.]]
    V=[E[0][2]/T,E[1][2]/T,0.];base=coeff(H)
    columns=[]
    for j in range(3):
        c=coeff([[H[i][k]-(V[i] if k==j else 0.) for k in range(3)] for i in range(3)])
        columns.append([c[i]-base[i] for i in range(3)])
    a=-5.1;b=math.sqrt(9.99);w=math.expm1(-1.2*T)/T
    u=(math.expm1(T*a)*math.cos(T*b)-2*math.sin(T*b/2)**2)/T
    v=math.exp(T*a)*math.sin(T*b)/T;mag=u*u+v*v
    target=[-(w+2*u),mag+2*w*u,-w*mag]
    k,res=solve([[columns[j][i] for j in range(3)] for i in range(3)],[target[i]-base[i] for i in range(3)])
    return [k[0],-k[2],k[1]],res
def independent_label(mp,h):
    # Separate matrix construction and SciPy exponential/placement.
    I=.12+(mp*h)*h;G=9.81*(.3+mp*h)
    E=expm(T*np.array([[0.,1.,0.],[G/I,-.08/I,1/I],[0.,0.,0.]],dtype=np.float64))
    A=np.array([[E[0,0],E[0,1],0.],[E[1,0],E[1,1],0.],[-T,0.,1.]])
    B=np.array([[E[0,2]],[E[1,2]],[0.]])
    desired=np.exp(T*np.array([-1.2,-5.1+1j*math.sqrt(9.99),-5.1-1j*math.sqrt(9.99)]))
    K=place_poles(A,B,desired).gain_matrix[0]
    return [float(K[0]),float(-K[2]),float(K[1])],A,B,desired
def label(mp,h):
    m,z=canonical(mp,h)
    g,res=candidate_label(m,z);ref,A,B,poles=independent_label(m,z)
    for triple in (g,ref):
        if not all(math.isfinite(v) and 0<v<=b for v,b in zip(triple,(80,120,20),strict=True)):
            raise ArithmeticError("invalid target bounds")
    errors=[abs(a-b) for a,b in zip(g,ref,strict=True)]
    def pole_error(k):
        roots=np.linalg.eigvals(A-B@np.array([[k[0],k[2],-k[1]]]))
        return float(min(max(abs(a-b) for a,b in zip(roots,p)) for p in permutations(poles)))
    pe=pole_error(g);re=pole_error(ref)
    if not all(e<=max(1e-7,1e-8*abs(b)) for e,b in zip(errors,ref)) or not all(math.isfinite(e) and e<=1e-8 for e in (pe,re)):
        raise ArithmeticError("independent target parity or pole residual failure")
    return dict(target=g,independentTarget=ref,absoluteError=errors,solveResidual=res,poleResidual=pe,independentPoleResidual=re)

def partition_inputs(role):
    # Deliberately no locked test or qualification coverage path in this wave.
    if role not in ("train","validation"):raise PermissionError("partition unavailable before authorized candidate lock")
    n,seed,prefix,kind=(2000,73,"TRAIN","TRAIN_RANDOM") if role=="train" else (400,74,"VAL","VALIDATION_RANDOM")
    arr=np.random.Generator(np.random.PCG64(seed)).uniform([0,.3],[.8,.6],size=(n,2))
    if arr.shape!=(n,2) or arr.dtype!=np.float64 or not arr.flags.c_contiguous:raise ArithmeticError("random array contract")
    rows=[(f"{prefix}-{i+1:04d}",kind,float(m),float(h)) for i,(m,h) in enumerate(arr)]
    if role=="train":rows.extend((f"TRAIN-{n+i+1:04d}","TRAIN_ANCHOR",m,h) for i,(m,h) in enumerate(ANCHORS))
    return rows

def coverage_definition():
    # Coordinate definition only, no target calculation or model qualification.
    return [(f"COV-M{i:02d}-H{j:02d}",.8 if i==16 else i*.05,.6 if j==6 else .3+j*.05)
            for i in range(17) for j in range(7)]

class GenerationFailure(Exception):
    def __init__(self,message,rows):
        super().__init__(message);self.rows=rows

def generate_partition(role,previous_keys=frozenset()):
    if role not in ("train","validation"):raise PermissionError("locked partition not authorized")
    if role=="train" and previous_keys:raise ValueError("training must not consume holdout metadata")
    if role=="validation" and len(previous_keys)!=2010:raise ValueError("validation requires complete training keys")
    seen=set(previous_keys);rows=[]
    for row_id,kind,m,h in partition_inputs(role):
        row=dict(rowId=row_id,role=kind,rawFeatures=dict(mpKg=m,hM=h))
        try:
            row.update(feature_record(m,h))
            if row["featureKey"] in seen:raise ValueError("canonical partition collision")
            seen.add(row["featureKey"])
            row.update(label(m,h));row["status"]="PASS"
        except Exception as exc:
            row.update(status="FAIL",diagnostic=str(exc));rows.append(row)
            raise GenerationFailure(f"{row_id}: {exc}",rows) from exc
        rows.append(row)
    return rows

def run_development(out):
    """Only private train and validation labels; no candidate fit/approval."""
    out.mkdir(parents=True,exist_ok=False)
    p=protocol();(out/"protocol.json").write_bytes(canonical_bytes(p))
    # No test content hash exists. Only the protocol definition digest.
    evidence=dict(schemaId="BL.DATASET.DEVELOPMENT.1",schemaVersion=VERSION,scope="DEVELOPMENT_ONLY",
        protocolSha256=sha(canonical_bytes(p)),sourceSha256=file_sha(Path(__file__)),
        referenceControlSha256=file_sha(ROOT/"reference_control.py"),referencePhysicsSha256=file_sha(ROOT/"reference_physics.py"),
        python=platform.python_version(),numpy=np.__version__,scipy=scipy.__version__,platform=platform.platform(),
        command=list(sys.argv),nativePools=threadpool_info(),lockedTestStatus="NOT_OPENED",partitions=[],status="FAIL")
    try:
        if not evidence["nativePools"] or any(v["num_threads"]!=1 for v in evidence["nativePools"]):
            raise RuntimeError("effective native pool not single-threaded")
        keys=set()
        for role in ("train","validation"):
            rows=generate_partition(role,keys)
            content=canonical_bytes(rows);(out/(role+".json")).write_bytes(content)
            unique={r["featureKey"] for r in rows};keys.update(unique)
            evidence["partitions"].append(dict(role=role,count=len(rows),uniqueCount=len(unique),sha256=sha(content),
                maxGainError=max(max(r["absoluteError"]) for r in rows),maxPoleResidual=max(r["poleResidual"] for r in rows)))
        evidence["status"]="PASS"
    except GenerationFailure as exc:
        (out/"failed-prefix.json").write_bytes(canonical_bytes(exc.rows));evidence["diagnostic"]=str(exc)
        raise
    except Exception as exc:
        evidence["diagnostic"]=str(exc);raise
    finally:
        (out/"development-report.json").write_bytes(canonical_bytes(evidence))
    return evidence

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--stage",choices=["development"],required=True)
    parser.add_argument("--output",type=Path,required=True)
    args=parser.parse_args()
    result=run_development(args.output)
    print(json.dumps(result,ensure_ascii=False,allow_nan=False))
