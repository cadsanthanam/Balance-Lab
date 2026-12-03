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
from reference_control import candidate_label, independent_label
from threadpoolctl import threadpool_info

VERSION="1.0.0"
TS_US=5000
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
    if not (0<=mp<=.8 and .3<=h<=.6) or not math.isfinite(mp) or not math.isfinite(h):raise ValueError("feature domain")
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

class LabelFailure(ArithmeticError):
    def __init__(self,message,record):
        super().__init__(message);self.record=record

def label(mp,h):
    m,z=canonical(mp,h)
    g,res=candidate_label(m,z);ref,A,B,poles=independent_label(m,z)
    record=dict(target=g if all(math.isfinite(v) for v in g) else None,independentTarget=ref if all(math.isfinite(v) for v in ref) else None,solveResidual=res if math.isfinite(res) else None)
    for triple in (g,ref):
        if not all(math.isfinite(v) and 0<v<=b for v,b in zip(triple,(80,120,20),strict=True)):
            raise LabelFailure("invalid target bounds",record)
    errors=[abs(a-b) for a,b in zip(g,ref,strict=True)]
    def pole_error(k):
        roots=np.linalg.eigvals(A-B@np.array([[k[0],k[2],-k[1]]]))
        return float(min(max(abs(a-b) for a,b in zip(roots,p)) for p in permutations(poles)))
    pe=pole_error(g);re=pole_error(ref)
    record.update(absoluteError=[v if math.isfinite(v) else None for v in errors],poleResidual=pe if math.isfinite(pe) else None,independentPoleResidual=re if math.isfinite(re) else None)
    if not all(e<=max(1e-7,1e-8*abs(b)) for e,b in zip(errors,ref)) or not all(math.isfinite(e) and e<=1e-8 for e in (pe,re)):
        raise LabelFailure("independent target parity or pole residual failure",record)
    return record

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
            if isinstance(exc,LabelFailure):row.update(exc.record)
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
