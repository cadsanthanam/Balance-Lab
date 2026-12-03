"""BL05 R013/R016 and BL07 §19.2: independent qualification evidence.
No registered model fit, locked RNG, approval or production artifact writer.
Gain, boundary and staged closed-loop/browser/performance report validators.
Actual devices, trace semantic replay and stage authorization remain separate.
Constructed fixture reports cannot grant a lifecycle capability.
"""
from __future__ import annotations
import argparse
import json
import math
from pathlib import Path
from decimal import Decimal
import platform
import sys
import numpy as np
from dataset import canonical_bytes, feature_record, coverage_definition, sha, file_sha
from reference_control import spectra
from reference_physics import Plant

COUNTS={"VALIDATION":400,"TEST":500,"COVERAGE":119}
STAGES={"VALIDATION":"FITTED","TEST":"VALIDATED_LOCKED","COVERAGE":"VALIDATED_LOCKED","BOUNDARY":"VALIDATED_LOCKED"}
IDENTITY=("candidateIdentity","parameterSha256","trainingConfigSha256","candidateSourceDigest","protocolSha256","environmentSha256")
METRICS=("mae","rmse","maxAbs","medianAbs","p95Abs","meanRelativeAbs","maxRelativeAbs")
REASONS=("UNSUPPORTED_PERIOD","FEATURE_INVALID","ARTIFACT_INVALID","ARTIFACT_INCOMPATIBLE","ARTIFACT_NOT_APPROVED","INFERENCE_NONFINITE","GAIN_OUT_OF_BOUNDS","ANALYSIS_UNAVAILABLE","SAMPLED_BOUNDARY","SAMPLED_UNSTABLE")
ROW_FIELDS=("rowId","rawFeatures","canonicalFeatures","featureKey","target","predicted","status","mlReason","stability","error","relativeAbsError","diagnostic")
REPORT_LIMIT=32*1024*1024

def require(condition,detail):
    if not condition:raise ValueError(detail)
def exact(v,keys):
    require(type(v) is dict and set(v)==set(keys),"unexpected schema fields")
def finite(v):
    return type(v) in (int,float) and abs(v)<=sys.float_info.max and math.isfinite(v)
def digest(v):
    return type(v) is str and len(v)==64 and all(c in "0123456789abcdef" for c in v)
def nonempty(v):
    return type(v) is str and bool(v.strip())
def triple(v,positive=False):
    return type(v) is list and len(v)==3 and all(finite(x) and (not positive or x>0) for x in v)
def bounds(v):
    return triple(v) and all(0<=x<=c for x,c in zip(v,(80,120,20)))
def stable_label(x,edge):
    return "STABLE" if x<edge-1e-7 else "BOUNDARY" if x<=edge+1e-7 else "UNSTABLE"

def strict_bytes(raw,expected):
    require(type(raw) is bytes and len(raw)<=REPORT_LIMIT and digest(expected) and sha(raw)==expected,"report byte/digest mismatch")
    def pairs(items):
        d={}
        for k,v in items:
            require(k not in d,"duplicate JSON key");d[k]=v
        return d
    def number(s):
        v=float(s)
        require(math.isfinite(v) and (v!=0 or Decimal(s)==0),"invalid number")
        return v
    def integer(s):
        v=int(s);require(abs(v)<=2**53-1,"unsafe integer");return v
    def bad(s):raise ValueError("nonfinite token "+s)
    try:
        v=json.loads(raw.decode("utf-8"),object_pairs_hook=pairs,parse_float=number,parse_int=integer,parse_constant=bad)
        stack=[(v,0)];n=0
        while stack:
            a,depth=stack.pop();n+=1
            require(depth<=32 and n<=2_000_000,"report nesting/token cap")
            if type(a) is dict:
                n+=len(a);require(len(a)<=1_000_000,"object cap")
                stack.extend((x,depth+1) for x in a.values())
            elif type(a) is list:
                require(len(a)<=1_000_000,"array cap");stack.extend((x,depth+1) for x in a)
            elif type(a) is str:require(len(a)<=1_048_576,"string cap")
        require(canonical_bytes(v)==raw,"noncanonical report bytes")
        return v
    except (UnicodeError,RecursionError,OverflowError) as e:raise ValueError("invalid report encoding") from e

def identity(binding):
    exact(binding,IDENTITY);require(all(digest(x) for x in binding.values()),"identity digest")
    subset={k:binding[k] for k in ("parameterSha256","trainingConfigSha256","candidateSourceDigest")}
    require(sha(canonical_bytes(subset))==binding["candidateIdentity"],"candidate identity mismatch")
    return dict(binding)

def independent_stability(mp,h,g):
    """SciPy/NumPy reference, not the production exact stability certificate."""
    c,z=spectra(Plant(mp,h),5000,g)
    def pack(values,edge,sampled):
        require(all(math.isfinite(float(x.real)) and math.isfinite(float(x.imag)) for x in values),"nonfinite roots")
        roots=sorted((dict(re=float(x.real),im=float(x.imag)) for x in values),key=lambda r:(r["re"],r["im"]))
        score=max(math.hypot(r["re"],r["im"]) if sampled else r["re"] for r in roots)
        field="rho" if sampled else "maxRealPerS"
        cluster=any(abs(a-b)<=1e-5 and min(abs((abs(a) if sampled else a.real)-edge),abs((abs(b) if sampled else b.real)-edge))<=1e-5 for i,a in enumerate(values) for b in values[i+1:])
        if cluster:return dict(status="ANALYSIS_UNAVAILABLE",roots=[],diagnostic="Independent boundary root cluster",**{field:None})
        return dict(status=stable_label(score,edge),roots=roots,diagnostic=None,**{field:score})
    a,b=pack(c,0.,False),pack(z,1.,True)
    return dict(continuous=a,discrete=b,diagnostic=a["diagnostic"] or b["diagnostic"])

def disposition(stability):
    if stability is None:return "ANALYSIS_UNAVAILABLE"
    if any(stability[k]["status"]=="ANALYSIS_UNAVAILABLE" for k in ("continuous","discrete")):return "ANALYSIS_UNAVAILABLE"
    return {"STABLE":None,"BOUNDARY":"SAMPLED_BOUNDARY","UNSTABLE":"SAMPLED_UNSTABLE"}[stability["discrete"]["status"]]

def gain_row(row_id,mp,h,target,predicted,period=5000):
    """Construct independent row from an already evaluated prediction.
    Does not call a model, open any partition, or grant execution authority.
    """
    raw=dict(mpKg=mp,hM=h) if finite(mp) and finite(h) else None
    r=dict(rowId=row_id,rawFeatures=raw,canonicalFeatures=None,featureKey=None,target=None,predicted=None,
           status="REJECTED",mlReason=None,stability=None,error=None,relativeAbsError=None,diagnostic=None)
    def reject(reason,detail,status="REJECTED"):
        r.update(mlReason=reason,diagnostic=detail,status=status);return r
    if period!=5000:return reject("UNSUPPORTED_PERIOD","Requires 5000 us")
    try:r.update(feature_record(mp,h))
    except ValueError:return reject("FEATURE_INVALID","Invalid feature pair")
    if not triple(target,True):return reject("ANALYSIS_UNAVAILABLE","Target unavailable","UNAVAILABLE")
    r["target"]=list(target)
    if not triple(predicted):return reject("INFERENCE_NONFINITE","Prediction unavailable")
    r["predicted"]=list(predicted)
    err=[p-t for p,t in zip(predicted,target)]
    rel=[abs(e)/max(abs(t),1e-12) for e,t in zip(err,target)]
    if not triple(err) or not triple(rel):return reject("ANALYSIS_UNAVAILABLE","Error arithmetic overflow","UNAVAILABLE")
    r.update(error=err,relativeAbsError=rel)
    if not bounds(predicted):return reject("GAIN_OUT_OF_BOUNDS","Gain outside declared bounds")
    try:r["stability"]=independent_stability(mp,h,predicted)
    except (ValueError,ArithmeticError,np.linalg.LinAlgError) as e:return reject("ANALYSIS_UNAVAILABLE",str(e) or "Spectral failure")
    reason=disposition(r["stability"])
    if reason:return reject(reason,"Independent local spectral rejection")
    r["status"]="ADMITTED";return r

def validate_row(r,regression=False):
    exact(r,ROW_FIELDS);require(nonempty(r["rowId"]),"row ID")
    require(r["status"] in ("ADMITTED","REJECTED","UNAVAILABLE"),"row status")
    for k in ("rawFeatures","canonicalFeatures"):
        if r[k] is not None:
            exact(r[k],("mpKg","hM"));require(all(finite(v) for v in r[k].values()),"feature number")
    raw,c,key=r["rawFeatures"],r["canonicalFeatures"],r["featureKey"]
    if c is None:require(key is None,"feature identity without canonical pair")
    else:
        require(raw is not None,"missing raw features")
        f=feature_record(raw["mpKg"],raw["hM"])
        require(c==f["canonicalFeatures"] and key==f["featureKey"],"canonical feature mismatch")
    t,p=r["target"],r["predicted"]
    require(t is None or triple(t,True),"invalid target")
    require(p is None or triple(p),"invalid prediction")
    expected_error=None;expected_rel=None
    if t is not None and p is not None:
        e=[x-y for x,y in zip(p,t)];z=[abs(x)/max(abs(y),1e-12) for x,y in zip(e,t)]
        if triple(e) and triple(z):expected_error,expected_rel=e,z
        else:require(r["status"]=="UNAVAILABLE","nonfinite reduction not accounted")
    require((r["error"] is None or triple(r["error"])) and (r["relativeAbsError"] is None or triple(r["relativeAbsError"])) and r["error"]==expected_error and r["relativeAbsError"]==expected_rel,"error fields mismatch")
    if r["stability"] is not None:
        require(raw is not None and c is not None and bounds(p),"invalid spectrum input")
        require(canonical_bytes(r["stability"])==canonical_bytes(independent_stability(raw["mpKg"],raw["hM"],p)),"independent spectrum mismatch")
    if r["status"]=="ADMITTED":
        require(c is not None and t is not None and bounds(p) and expected_error is not None and r["stability"] is not None and disposition(r["stability"]) is None and r["mlReason"] is None and r["diagnostic"] is None,"invalid admission")
    else:
        require((r["mlReason"] in REASONS or (regression and r["mlReason"] is None)) and nonempty(r["diagnostic"]),"missing rejection reason")
        if r["mlReason"] in ("FEATURE_INVALID","UNSUPPORTED_PERIOD","ARTIFACT_INVALID","ARTIFACT_INCOMPATIBLE","ARTIFACT_NOT_APPROVED","INFERENCE_NONFINITE"):
            require(p is None and r["stability"] is None,"premature prediction")
        if r["mlReason"]=="GAIN_OUT_OF_BOUNDS":require(p is not None and not bounds(p) and r["stability"] is None,"bounds rejection mismatch")
        if r["mlReason"] in ("SAMPLED_BOUNDARY","SAMPLED_UNSTABLE"):require(disposition(r["stability"])==r["mlReason"],"spectral rejection mismatch")
    return r

def quantile(a,p):
    x=(len(a)-1)*p;i=math.floor(x);j=math.ceil(x)
    return a[i]+(x-i)*(a[j]-a[i])

def summarize(rows):
    numeric=[r for r in rows if r["error"] is not None];out=[]
    for j in range(3):
        if not numeric:out.append(dict.fromkeys(METRICS));continue
        a=sorted(abs(r["error"][j]) for r in numeric);rel=[r["relativeAbsError"][j] for r in numeric]
        n=len(a)
        # hypot avoids intermediate overflow in sum of squares; sum then divide
        # matches the frozen arithmetic definition for the mean.
        try:v=[math.fsum(a)/n,math.hypot(*a)/math.sqrt(n),a[-1],quantile(a,.5),quantile(a,.95),math.fsum(rel)/n,max(rel)]
        except OverflowError:raise ValueError("nonfinite metric reduction")
        require(all(finite(x) and x>=0 for x in v),"nonfinite metric reduction")
        out.append(dict(zip(METRICS,v)))
    return dict(numericCount=len(numeric),admittedCount=sum(r["status"]=="ADMITTED" for r in rows),rejectedCount=sum(r["status"]=="REJECTED" for r in rows),unavailableCount=sum(r["status"]=="UNAVAILABLE" for r in rows),perGain=out)

def expected_ids(kind):
    if kind=="COVERAGE":return [x[0] for x in coverage_definition()]
    prefix={"VALIDATION":"VAL","TEST":"TEST"}[kind]
    return [f"{prefix}-{i+1:04d}" for i in range(COUNTS[kind])]

def envelope(kind,binding,rows,summary,issues,planned):
    return dict(schemaId="BL.ML.REPORT.1",schemaVersion="1.0.0",kind=kind,**identity(binding),
                stage=STAGES[kind],plannedCount=planned,actualCount=len(rows),
                outcome="FAIL" if issues else "PASS",rows=rows,summary=summary,diagnostics=issues)

def gain_report(kind,binding,partition_bytes,partition_sha,rows,regression):
    """Recompute exact report from supplied ordered partition evidence.
    No RNG, filesystem read or candidate access; caller must hold stage authority.
    """
    require(kind in COUNTS,"unsupported gain report")
    partition=strict_bytes(partition_bytes,partition_sha)
    ids=expected_ids(kind);require(type(partition) is list and len(partition)==len(ids),"partition count")
    seen=set()
    for row,rid in zip(partition,ids):
        require(type(row) is dict and row.get("rowId")==rid and row.get("status")=="PASS" and triple(row.get("target"),True) and bounds(row["target"]),"partition identity/target")
        raw=row["rawFeatures"];exact(raw,("mpKg","hM"));f=feature_record(raw["mpKg"],raw["hM"])
        require(all(row.get(k)==v for k,v in f.items()),"partition feature mismatch")
        if kind!="COVERAGE":require(f["featureKey"] not in seen,"partition collision")
        seen.add(f["featureKey"])
    if kind=="COVERAGE":
        require(len(seen)==113 and all(row["rawFeatures"]==dict(mpKg=m,hM=h) for row,(_,m,h) in zip(partition,coverage_definition())),"coverage coordinate/group mismatch")
    issues=[]
    def check_rows(items,source):
        require(type(items) is list,"row list")
        present=set();last=-1;index={rid:i for i,rid in enumerate(ids)}
        for r in items:
            validate_row(r,regression=source=="REGRESSION");rid=r["rowId"]
            require(rid in index and rid not in present and index[rid]>last,"unexpected/duplicate/reordered row")
            last=index[rid];present.add(rid);p=partition[last]
            require(all(r[k]==p[k] for k in ("rawFeatures","canonicalFeatures","featureKey","target")),"row/partition binding mismatch")
        for rid in ids:
            if rid not in present:issues.append(source+" missing "+rid)
    check_rows(rows,"ML");check_rows(regression,"REGRESSION")
    summary=summarize(rows);reg=summarize(regression)
    if summary["admittedCount"]!=len(ids) or summary["numericCount"]!=len(ids):issues.append("ML admission/numeric accounting incomplete")
    for j,v in enumerate(summary["perGain"]):
        if v["maxRelativeAbs"] is None or v["maxRelativeAbs"]>.03 or (kind!="COVERAGE" and (v["meanRelativeAbs"] is None or v["meanRelativeAbs"]>.005)):
            issues.append("ML gain predicate failed "+str(j))
    if kind=="COVERAGE":
        zero=[r for r in rows if r["rawFeatures"]["mpKg"]==0]
        if len(zero)!=7 or any(r["predicted"]!=zero[0]["predicted"] for r in zero):issues.append("Zero-mass prediction invariance failed")
    return envelope(kind,binding,rows,dict(partitionSha256=partition_sha,plannedCount=len(ids),**summary,regression=dict(**reg,rows=regression)),issues,len(ids))

def boundary_cases():
    heights=[.6 if j==6 else .3+j*.05 for j in range(7)]
    cases=[]
    def add(cid,m,h,period=5000,expected="ADMITTED",reason=None,base=None):
        cases.append((cid,m,h,period,expected,reason,base))
    for j,h in enumerate(heights):add(f"ZERO-{j}",0.,h)
    for i,m in enumerate((math.nextafter(0.,1.),1e-12,1e-6)):
        for j,h in enumerate(heights):add(f"ONE-SIDED-{i}-{j}",m,h,base=f"ZERO-{j}")
    for i,(m,h) in enumerate(((.8,.3),(.8,.6),(math.nextafter(.8,0.),.45),(.4,math.nextafter(.3,1.)),(.4,math.nextafter(.6,0.)),(-0.,.6))):add(f"EDGE-{i}",m,h)
    for i,(m,h) in enumerate(((math.nextafter(0.,-1.),.45),(math.nextafter(.8,1.),.45),(0.,math.nextafter(.3,0.)),(0.,math.nextafter(.6,1.)),("0",.45),(True,.45),(None,.45),(float("nan"),.45),(0.,float("inf")),(0.,None))):
        add(f"INVALID-{i}",m,h,expected="REJECTED",reason="FEATURE_INVALID")
    for t in (10000,25000,50000):add("PERIOD-"+str(t),.4,.45,t,"REJECTED","UNSUPPORTED_PERIOD")
    return cases

def boundary_description(m,h,period):
    return f"mpKg={type(m).__name__}:{m!r}; hM={type(h).__name__}:{h!r}; tsUs={period}"

def boundary_report(binding,rows):
    cases=boundary_cases();lookup={c[0]:c for c in cases};seen={};issues=[];last=-1
    exact_fields=ROW_FIELDS+("caseId","caseDescription","expectedAdmission","actualAdmission","checkStatus","oneSidedDifference")
    for r in rows:
        exact(r,exact_fields);cid=r["caseId"];require(cid in lookup and cid not in seen,"boundary case ID")
        i=list(lookup).index(cid);require(i>last,"boundary case order");last=i
        _,m,h,period,expected,reason,base=lookup[cid]
        q={k:r[k] for k in ROW_FIELDS};validate_row(q)
        raw=dict(mpKg=m,hM=h) if finite(m) and finite(h) else None
        require(q["rowId"]==cid and q["rawFeatures"]==raw and r["caseDescription"]==boundary_description(m,h,period),"boundary identity")
        require(r["expectedAdmission"]==expected and r["actualAdmission"]==q["status"],"boundary disposition binding")
        passed=q["status"]==expected and q["mlReason"]==reason
        if expected=="ADMITTED":passed=passed and q["featureKey"]==feature_record(m,h)["featureKey"]
        diff=None
        if base is not None:
            z=seen.get(base)
            if z and q["predicted"] is not None and z["predicted"] is not None:
                diff=[a-b for a,b in zip(q["predicted"],z["predicted"])]
                require(triple(diff),"nonfinite one-sided difference")
            else:passed=False
        require((r["oneSidedDifference"] is None or triple(r["oneSidedDifference"])) and r["oneSidedDifference"]==diff and r["checkStatus"]==("PASS" if passed else "FAIL"),"boundary check mismatch")
        if not passed:issues.append("Boundary failed "+cid)
        seen[cid]=r
    for cid in lookup:
        if cid not in seen:issues.append("Boundary missing "+cid)
    zero=[seen.get(f"ZERO-{j}") for j in range(7)]
    invariant=all(r is not None and r["status"]=="ADMITTED" and r["predicted"]==zero[0]["predicted"] for r in zero)
    if not invariant:issues.append("Zero-mass prediction invariance failed")
    return envelope("BOUNDARY",binding,rows,dict(expectedCases=len(cases),checkedCases=len(rows),failedCases=sum(r["checkStatus"]=="FAIL" for r in rows)+len(cases)-len(rows),zeroMassInvariant=invariant,oneSidedCount=sum(r["oneSidedDifference"] is not None for r in rows)),issues,len(cases))


# BL07 §19.2: these validators consume PREDECLARED expected identities only.
# They are report arithmetic, not authorization or independent device execution.
AI_SOURCES=("BL.GAIN.ML.1","BL.GAIN.SCHEDULED.1","BL.GAIN.NOMINAL.1","BL.GAIN.FIXED_MINIMAX.1","BL.GAIN.SIMPLE_REGRESSION.1")
CHECK_IDS=("FULL_COMPLETION","SETTLING_STATUS","RECOVERY_STATUS","RMS_FIDELITY","SETTLING_TIME","RECOVERY_TIME","ADMISSION_AND_VALIDITY")
STAGES.update(CLOSED_LOOP="GAIN_EVALUATED",BROWSER_PARITY="CLOSED_LOOP_EVALUATED",PERFORMANCE="CLOSED_LOOP_EVALUATED")

def ordered_subset(rows,expected,key):
    require(type(rows) is list and len(set(expected))==len(expected),"invalid expected identity list")
    indexes={k:i for i,k in enumerate(expected)};last=-1;seen=set()
    for row in rows:
        k=key(row);require(k in indexes and indexes[k]>last,"substituted/duplicate/reordered row")
        last=indexes[k];seen.add(k)
    return ["Missing "+str(k) for k in expected if k not in seen]

def browser_report(binding,rows,expected_bytes,expected_sha):
    plan=strict_bytes(expected_bytes,expected_sha)
    require(type(plan) is list and len(plan)>0,"browser protocol not registered")
    keys=[];expected={}
    for e in plan:
        exact(e,("fixtureId","environmentId","buildDigest","expected"))
        require(nonempty(e["fixtureId"]) and nonempty(e["environmentId"]) and digest(e["buildDigest"]) and triple(e["expected"]),"invalid browser protocol")
        k=e["fixtureId"],e["environmentId"];keys.append(k);expected[k]=e
    def key(r):return r["fixtureId"],r["environmentId"]
    issues=ordered_subset(rows,keys,key);errors=[];failed=0
    for r in rows:
        exact(r,("fixtureId","environmentId","buildDigest","expected","actual","maxAbsError","checkStatus","diagnostic"))
        e=expected[key(r)]
        require(canonical_bytes({k:r[k] for k in e})==canonical_bytes(e),"browser build/oracle mismatch")
        a=r["actual"];require(a is None or triple(a),"actual gain triple")
        error=None if a is None else max(abs(x-y) for x,y in zip(a,e["expected"]))
        require(error is None or finite(error),"browser error overflow")
        passed=a is not None and all(abs(x-y)<=max(1e-9,1e-10*abs(y)) for x,y in zip(a,e["expected"]))
        require(r["maxAbsError"]==error and (error is None or finite(r["maxAbsError"])) and r["checkStatus"]==("PASS" if passed else "FAIL"),"browser check mismatch")
        require(r["diagnostic"] is None if passed else nonempty(r["diagnostic"]),"browser diagnostic mismatch")
        if error is not None:errors.append(error)
        if not passed:failed+=1;issues.append("Browser parity failed "+str(key(r)))
    return envelope("BROWSER_PARITY",binding,rows,dict(fixtureCount=len({r["fixtureId"] for r in rows}),environmentIds=list(dict.fromkeys(r["environmentId"] for r in rows)),maxAbsError=max(errors,default=None),failedCount=failed),issues,len(keys))

def performance_report(binding,rows,expected_bytes,expected_sha):
    plan=strict_bytes(expected_bytes,expected_sha)
    require(type(plan) is list and len(plan)>0,"performance protocol not registered")
    keys=[];expected={};groups={}
    def key(r):return r["sourceId"],r["environmentId"],r["measurement"],r["repetition"]
    for e in plan:
        exact(e,("sourceId","environmentId","measurement","repetition","calls","artifactBytes"))
        measure=e["measurement"];require(e["sourceId"] in AI_SOURCES and nonempty(e["environmentId"]) and measure in ("GAIN_ONLY","RESOLVER","COLD_LOAD"),"performance protocol")
        n,calls=(20,1) if measure=="COLD_LOAD" else (100,100)
        require(type(e["repetition"]) is int and 1<=e["repetition"]<=n and type(e["calls"]) is int and e["calls"]==calls and type(e["artifactBytes"]) is int and 0<=e["artifactBytes"]<=131072,"performance counts")
        k=key(e);keys.append(k);expected[k]=e;groups.setdefault(k[:3],[]).append(k[3])
    for k,v in groups.items():require(v==list(range(1,21 if k[2]=="COLD_LOAD" else 101)),"incomplete registered measurement group")
    issues=ordered_subset(rows,keys,key);values={k:[] for k in groups}
    for r in rows:
        exact(r,("sourceId","environmentId","measurement","repetition","elapsedMs","calls","artifactBytes"))
        e=expected[key(r)];require(canonical_bytes({k:r[k] for k in e})==canonical_bytes(e),"performance protocol mismatch")
        require(finite(r["elapsedMs"]) and r["elapsedMs"]>=0,"invalid elapsed measurement")
        values[key(r)[:3]].append(r["elapsedMs"]/r["calls"])
    summary=[]
    for (source,env,measure),v in values.items():
        v.sort();summary.append(dict(sourceId=source,environmentId=env,measurement=measure,count=len(v),medianMs=quantile(v,.5) if v else None,p95Ms=quantile(v,.95) if v else None))
    # PASS here means complete registered measurement evidence, not R013 device
    # budgets or model speed superiority. Full performance gate is separate.
    return envelope("PERFORMANCE",binding,rows,dict(groups=summary),issues,len(keys))

def closed_loop_report(binding,rows,expected_bytes,expected_sha,evidence):
    """Validate report projection against independently registered case identities
    and complete attempt records. Trace hashes are checked against supplied bytes.
    Full trace physics/metric replay belongs to F074/03 and is not replaced here.
    No actual locked data generation or inference.
    """
    require(type(evidence) is dict,"expected bound attempt evidence map")
    plan=strict_bytes(expected_bytes,expected_sha)
    require(type(plan) is list and len(plan)==751,"expected 751 registered cases")
    expected={}
    for e in plan:
        exact(e,("caseId","commonConfigHash","artifacts"))
        require(nonempty(e["caseId"]) and digest(e["commonConfigHash"]) and type(e["artifacts"]) is list and len(e["artifacts"])==5 and all(x is None or digest(x) for x in e["artifacts"]),"closed-loop protocol")
        require(e["artifacts"][0]==binding["parameterSha256"] and e["artifacts"][1:3]==[None,None] and all(digest(x) for x in e["artifacts"][3:]),"artifact protocol")
        require(e["caseId"] not in expected,"duplicate case protocol");expected[e["caseId"]]=e
    require(list(expected)==[f"PRIMARY-T05000-{i:04d}" for i in range(1,361)]+[f"COVERAGE-T05000-{i:04d}" for i in range(1,136)]+[f"AI-RANDOM-T05000-{i:04d}-{j}" for i in range(1,65) for j in range(1,5)],"closed-loop case order")
    issues=ordered_subset(rows,list(expected),lambda r:r["caseId"])
    counts=[dict(id=k,**{"pass":0,"fail":0,"notApplicable":0}) for k in CHECK_IDS]
    per=[dict(sourceId=s,full=0,tilt=0,rejected=0,incomplete=0,settled=0,notSettled=0,recovered=0,notRecovered=0,censored=0,notApplicable=0) for s in AI_SOURCES]
    improved=[0,0,0];used=set()
    def full(l):return l["executionStatus"]=="TERMINATED" and l["terminalReason"]=="HORIZON_REACHED"
    def positive(t,status):return t is not None and t["status"]==status and finite(t["valueS"]) and t["valueS"]>=0
    def timing(t,which):
        if t is None:return
        exact(t,("status","valueS","windowId","window","diagnostic"))
        yes,no=("SETTLED","NOT_SETTLED") if which=="INITIAL" else ("RECOVERED","NOT_RECOVERED")
        require(t["windowId"]==which and t["status"] in (yes,no,"CENSORED","NOT_APPLICABLE","UNAVAILABLE","ANALYSIS_UNAVAILABLE"),"timing schema")
        if t["window"] is not None:
            w=t["window"];exact(w,("id","startS","endS","durationS"))
            require(w["id"]==which and all(finite(w[k]) for k in ("startS","endS","durationS")) and 0<=w["startS"]<=w["endS"]<=8 and w["durationS"]==w["endS"]-w["startS"],"timing window")
        require(positive(t,yes) and t["window"] is not None and t["valueS"]<=t["window"]["durationS"]-.5 if t["status"]==yes else t["valueS"] is None,"timing value")
        require(t["diagnostic"] is None or nonempty(t["diagnostic"]),"timing diagnostic")
    for r in rows:
        exact(r,("caseId","commonConfigHash","lanes","checks","diagnostic"))
        e=expected[r["caseId"]];require(r["commonConfigHash"]==e["commonConfigHash"] and type(r["lanes"]) is list and len(r["lanes"])==5,"case common identity")
        valid=True
        for i,l in enumerate(r["lanes"]):
            exact(l,("sourceId","runId","reproductionHash","artifactSha256","executionStatus","terminalReason","analysisStatus","initialSettling","recovery","rmsAngleF","traceEvidenceSha256"))
            require(l["sourceId"]==AI_SOURCES[i] and l["artifactSha256"]==e["artifacts"][i],"lane source/artifact mismatch")
            timing(l["initialSettling"],"INITIAL");timing(l["recovery"],"POST")
            k=(r["caseId"],l["sourceId"]);require(k in evidence,"missing attempt evidence");used.add(k)
            # Expected evidence is provided independently as immutable bytes and
            # their predeclared digests, not inferred from the report.
            record_raw,record_sha,trace_raw,trace_sha=evidence[k]
            a=strict_bytes(record_raw,record_sha)
            require(a.get("caseId")==r["caseId"] and a.get("sourceId")==l["sourceId"] and a.get("attempt")==1 and a.get("commonConfigHash")==r["commonConfigHash"] and a.get("binding",{}).get("identity")==binding,"attempt identity mismatch")
            for field in ("runId","reproductionHash","executionStatus","terminalReason","analysisStatus","initialSettling","recovery","traceEvidenceSha256"):
                require(canonical_bytes(a.get(field))==canonical_bytes(l[field]),"attempt projection mismatch "+field)
            metrics=a.get("metrics");require(type(metrics) is list,"missing full metric evidence")
            rms=[m for m in metrics if m.get("id")=="rms_angle" and m.get("windowId")=="F"]
            require(len(rms)<=1 and l["rmsAngleF"]==(rms[0] if rms else None),"RMS projection mismatch")
            require(l["executionStatus"] in ("NOT_EXECUTED","TERMINATED","INCOMPLETE") and l["analysisStatus"] in ("NOT_RUN","NOT_APPLICABLE","COMPLETE","INCOMPLETE"),"lane disposition")
            if l["traceEvidenceSha256"] is not None:
                require(digest(trace_sha) and trace_sha==l["traceEvidenceSha256"],"trace identity mismatch")
                trace=strict_bytes(trace_raw,trace_sha);require(trace.get("header",{}).get("runId")==l["runId"] and trace["header"].get("reproductionHash")==l["reproductionHash"] and trace.get("terminal",{}).get("reason")==l["terminalReason"],"trace projection mismatch")
            else:require(trace_raw is None and trace_sha is None and l["runId"] is None and l["reproductionHash"] is None,"unexpected trace identity")
            rejected=a.get("preflight")=="REJECTED" and l["executionStatus"]=="NOT_EXECUTED" and l["traceEvidenceSha256"] is None and not metrics and l["initialSettling"] is None and l["recovery"] is None and nonempty(a.get("diagnostic"))
            physical=l["executionStatus"]=="TERMINATED" and l["terminalReason"] in ("HORIZON_REACHED","TILT_LIMIT")
            valid=valid and ((i==4 and rejected) or (a.get("preflight")=="ACCEPTED" and physical and l["analysisStatus"]=="COMPLETE" and l["traceEvidenceSha256"] is not None and bool(metrics) and all(m.get("status") not in ("ANALYSIS_UNAVAILABLE","UNAVAILABLE") for m in metrics) and all(t is not None and t["status"] not in ("UNAVAILABLE","ANALYSIS_UNAVAILABLE") for t in (l["initialSettling"],l["recovery"]))))
            s=per[i]
            if full(l):s["full"]+=1
            elif physical:s["tilt"]+=1
            elif l["executionStatus"]=="NOT_EXECUTED":s["rejected"]+=1
            else:s["incomplete"]+=1
            for t in (l["initialSettling"],l["recovery"]):
                if t is not None:
                    field={"SETTLED":"settled","NOT_SETTLED":"notSettled","RECOVERED":"recovered","NOT_RECOVERED":"notRecovered","CENSORED":"censored","NOT_APPLICABLE":"notApplicable"}.get(t["status"])
                    if field:s[field]+=1
        m,s=r["lanes"][:2];checks=[]
        def add(k,passed,difference=None,tolerance=None):checks.append(dict(id=k,status="NOT_APPLICABLE" if passed is None else "PASS" if passed else "FAIL",actualDifference=difference,tolerance=tolerance))
        add("FULL_COMPLETION",full(m) if full(s) else None)
        for k,field,yes in (("SETTLING_STATUS","initialSettling","SETTLED"),("RECOVERY_STATUS","recovery","RECOVERED")):
            add(k,positive(m[field],yes) if s[field] is not None and s[field]["status"]==yes else None)
        if full(m) and full(s):
            x,y=m["rmsAngleF"],s["rmsAngleF"]
            if all(v is not None and v["status"]=="VALID" and finite(v["value"]) and v["value"]>=0 for v in (x,y)):
                delta=abs(x["value"]-y["value"]);tol=max(.002,.05*y["value"]);add("RMS_FIDELITY",delta<=tol,delta,tol)
            else:add("RMS_FIDELITY",False)
        else:add("RMS_FIDELITY",None)
        for k,field,yes in (("SETTLING_TIME","initialSettling","SETTLED"),("RECOVERY_TIME","recovery","RECOVERED")):
            if positive(m[field],yes) and positive(s[field],yes):
                delta=abs(m[field]["valueS"]-s[field]["valueS"]);add(k,delta<=.1,delta,.1)
            else:add(k,None)
        add("ADMISSION_AND_VALIDITY",valid)
        require(canonical_bytes(checks)==canonical_bytes(r["checks"]),"closed-loop predicate mismatch")
        fail=any(c["status"]=="FAIL" for c in checks);require(r["diagnostic"]==("Required case predicate failed" if fail else None),"closed-loop diagnostic")
        if fail:issues.append("Case failed "+r["caseId"])
        for c,n in zip(checks,counts):n[{"PASS":"pass","FAIL":"fail","NOT_APPLICABLE":"notApplicable"}[c["status"]]]+=1
        improved[0]+=full(m) and not full(s)
        for j,field,yes in ((1,"initialSettling","SETTLED"),(2,"recovery","RECOVERED")):
            improved[j]+=positive(m[field],yes) and not positive(s[field],yes)
    require(set(evidence)==used,"unaccounted attempt evidence")
    return envelope("CLOSED_LOOP",binding,rows,dict(caseCount=len(rows),checkCounts=counts,perSource=per,improvedCompletion=improved[0],improvedSettling=improved[1],improvedRecovery=improved[2]),issues,751)

def verify_report(raw,expected_sha,binding,partition_bytes=None,partition_sha=None,*,expected_bytes=None,expected_digest=None,evidence=None):
    r=strict_bytes(raw,expected_sha);exact(r,("schemaId","schemaVersion","kind",*IDENTITY,"stage","plannedCount","actualCount","outcome","rows","summary","diagnostics"))
    identity(binding);require(all(r[k]==binding[k] for k in IDENTITY),"report identity mismatch")
    if r["kind"]=="BOUNDARY":expected=boundary_report(binding,r["rows"])
    elif r["kind"]=="BROWSER_PARITY":expected=browser_report(binding,r["rows"],expected_bytes,expected_digest)
    elif r["kind"]=="PERFORMANCE":expected=performance_report(binding,r["rows"],expected_bytes,expected_digest)
    elif r["kind"]=="CLOSED_LOOP":expected=closed_loop_report(binding,r["rows"],expected_bytes,expected_digest,evidence)
    else:
        require(r["kind"] in COUNTS and type(r["summary"]) is dict and type(r["summary"].get("regression")) is dict,"unsupported report kind")
        expected=gain_report(r["kind"],binding,partition_bytes,partition_sha,r["rows"],r["summary"]["regression"]["rows"])
    require(canonical_bytes(expected)==raw,"report semantics/summary mismatch")
    return sha(raw)


REPORT_HASH_FIELDS=("validationReportSha256","testReportSha256","coverageReportSha256",
                    "closedLoopReportSha256","browserParityReportSha256","regressionArtifactSha256",
                    "boundaryReportSha256","performanceReportSha256")
MANIFEST_FIELDS=("schemaId","schemaVersion","parameterSha256","trainingConfigSha256","trainingLogSha256",
                 *REPORT_HASH_FIELDS,"approvalStatus","approvalDecisionId","qualificationStage",
                 "candidateIdentity","candidateSourceDigest","approval","failure")

def verify_validation_lock(manifest_bytes,manifest_sha,binding,blobs,partition_bytes,report_bytes):
    """Verify a detached VALIDATED_LOCKED evidence snapshot without granting access.

    This checks exact immutable bytes and validation semantics, not authenticity
    of the owner decision, full training log semantics, or the F090 wire format.
    The registered adapter must independently establish those prerequisites.
    No file reads, fitting, manifest creation, or test generation occurs here.
    """
    b=identity(binding);m=strict_bytes(manifest_bytes,manifest_sha);exact(m,MANIFEST_FIELDS)
    require(m["schemaId"]=="BL.ML.MANIFEST.1" and m["schemaVersion"]=="1.0.0"
            and m["qualificationStage"]=="VALIDATED_LOCKED" and m["approvalStatus"]=="CANDIDATE"
            and m["approvalDecisionId"] is None and m["approval"] is None and m["failure"] is None,
            "not a locked validation manifest")
    for k in ("candidateIdentity","parameterSha256","trainingConfigSha256","candidateSourceDigest"):
        require(m[k]==b[k],"manifest identity mismatch")
    for k in REPORT_HASH_FIELDS:
        if k in ("validationReportSha256","regressionArtifactSha256"):require(digest(m[k]),"missing required report digest")
        else:require(m[k] is None,"premature report digest")
    expected={"parameters":b["parameterSha256"],"trainingConfig":b["trainingConfigSha256"],
              "trainingLog":m["trainingLogSha256"],"regressionArtifact":m["regressionArtifactSha256"],
              "protocol":b["protocolSha256"],"environment":b["environmentSha256"],"candidateSource":b["candidateSourceDigest"]}
    exact(blobs,expected)
    for k,h in expected.items():
        require(type(blobs[k]) is bytes and len(blobs[k])<=REPORT_LIMIT and digest(h) and sha(blobs[k])==h,
                "bound evidence digest mismatch "+k)
    require(len(blobs["parameters"])<=131072,"parameter byte limit")
    params=strict_bytes(blobs["parameters"],b["parameterSha256"])
    require(type(params) is dict and params.get("schemaId")=="BL.ML.PARAMS.1"
            and params.get("sourceId")=="BL.GAIN.ML.1","incompatible parameter evidence")
    training=params.get("training");require(type(training) is dict,"missing training provenance")
    require(training.get("configSha256")==b["trainingConfigSha256"] and training.get("environmentSha256")==b["environmentSha256"],
            "parameter training identity mismatch")
    partition=training.get("partitionSha256");require(type(partition) is dict and digest(partition.get("validation")),"missing validation partition identity")
    optimizer=training.get("optimizer")
    require(type(optimizer) is dict and optimizer.get("converged") is True and optimizer.get("warnings")==[],
            "unresolved optimizer")
    verify_report(report_bytes,m["validationReportSha256"],b,partition_bytes,partition["validation"])
    report=strict_bytes(report_bytes,m["validationReportSha256"])
    require(report["kind"]=="VALIDATION" and report["outcome"]=="PASS","validation did not pass")
    # Return a digest, never an executable authorization handle.
    return manifest_sha

def verified_transition(stage,kind,outcome):
    """Pure lifecycle predicate; not an authorization or manifest writer."""
    require(stage in ("REGISTERED","FITTED","VALIDATED_LOCKED","GAIN_EVALUATED","CLOSED_LOOP_EVALUATED","VERIFIED","APPROVED","FAILED"),"invalid stage")
    require(stage not in ("FAILED","APPROVED") and outcome in ("PASS","FAIL"),"terminal/invalid transition")
    require(STAGES.get(kind)==stage,"unsupported stage/report transition")
    if outcome=="FAIL":return "FAILED"
    # Test alone does not advance: coverage, boundary, parity and trusted
    # authorization must be verified together by the future candidate adapter.
    return "VALIDATED_LOCKED" if kind=="VALIDATION" else stage

def require_registered(stage):
    # No fully adopted G0 or trusted registration/lock-decision adapter exists.
    # Deny before opening any paths or instantiating any generator.
    raise PermissionError(stage+" blocked: trusted registration and stage authorization absent")

def development_check():
    binding={k:sha(("CONSTRUCTED:"+k).encode()) for k in IDENTITY if k!="candidateIdentity"}
    binding["candidateIdentity"]=sha(canonical_bytes({k:binding[k] for k in ("parameterSha256","trainingConfigSha256","candidateSourceDigest")}))
    rows=[];seen={}
    for cid,m,h,t,expected,reason,base in boundary_cases():
        # Constructed constant target/prediction, not actual dataset or learned weights.
        r=gain_row(cid,m,h,[12.,6.,2.],[12.,6.,2.],t)
        diff=[a-b for a,b in zip(r["predicted"],seen[base]["predicted"])] if base and r["predicted"] is not None and seen[base]["predicted"] is not None else None
        passed=r["status"]==expected and r["mlReason"]==reason
        r.update(caseId=cid,caseDescription=boundary_description(m,h,t),expectedAdmission=expected,actualAdmission=r["status"],checkStatus="PASS" if passed else "FAIL",oneSidedDifference=diff)
        seen[cid]=r;rows.append(r)
    report=boundary_report(binding,rows);raw=canonical_bytes(report)
    verify_report(raw,sha(raw),binding)
    return dict(scope="CONSTRUCTED_FIXTURES_ONLY",registeredFit=False,lockedTestStatus="NOT_OPENED",modelArtifactWritten=False,
                sourceSha256=file_sha(Path(__file__)),python=platform.python_version(),boundaryReportSha256=sha(raw),boundaryReport=report,
                status=report["outcome"])

def main():
    p=argparse.ArgumentParser();p.add_argument("--stage",required=True,choices=["development-check","train-validation","locked-test","closed-loop"])
    p.add_argument("--candidate");p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    if a.stage!="development-check":require_registered(a.stage)
    require(a.candidate is None and a.output.name=="qualification-development.json","fixture output only")
    r=development_check();a.output.parent.mkdir(parents=True,exist_ok=True)
    with a.output.open("xb") as f:f.write(canonical_bytes(r))
    print("Constructed boundary checks:",r["boundaryReport"]["summary"],r["status"])
    return 0 if r["status"]=="PASS" else 2

if __name__=="__main__":raise SystemExit(main())
