"""Wave 6A development checks. Never instantiate the locked-test RNG."""
import math
import struct
import numpy as np
import pytest
import dataset as d

@pytest.mark.parametrize("mp,h",[(0.,.3),(-0.,.6),(.8,.6),(.8,.3),(.123,.456),(math.nextafter(0.,1.),.3),(math.nextafter(.8,0.),.45),(.4,math.nextafter(.3,1.)),(.4,math.nextafter(.6,0.))])
def test_feature_binary64(mp,h):
    c=d.canonical(mp,h)
    assert d.key(mp,h)==struct.pack(">dd",*c).hex()
    if mp==0:assert c==(0.,.45) and math.copysign(1.,c[0])==1.
    else:assert c==(mp,h)
    assert d.feature_record(mp,h)["rawFeatures"]["hM"]==h

@pytest.mark.parametrize("mp,h",[(False,.45),(0,True),("0",.45),(0,".45"),(None,.45),(0,[]),(np.float64(.1),.45),(float("nan"),.45),(float("inf"),.45),(0,float("nan")),(0,float("inf")),(-math.nextafter(0.,1.),.45),(math.nextafter(.8,1.),.45),(0,math.nextafter(.3,0.)),(0,math.nextafter(.6,1.)),(1e99,.45)])
def test_invalid(mp,h):
    with pytest.raises(ValueError):d.canonical(mp,h)

def test_zero_group_and_one_sided_definition():
    grid=d.coverage_definition()
    assert len(grid)==119 and len({d.key(m,h) for _,m,h in grid})==113
    assert grid[0]==("COV-M00-H00",0.,.3)
    assert grid[-1]==("COV-M16-H06",.8,.6)
    assert len({d.key(m,h) for m in (math.nextafter(0.,1.),1e-12,1e-6) for _,_,h in grid[:7]})==21
    assert d.key(-0.,.3)==d.key(0.,.6)=="00000000000000003fdccccccccccccd"

def test_exact_random_generation_and_anchor_order():
    tr=d.partition_inputs("train");va=d.partition_inputs("validation")
    assert len(tr)==2010 and len(va)==400
    for role,rows,seed,n,prefix in (("train",tr,73,2000,"TRAIN"),("validation",va,74,400,"VAL")):
        independent=np.random.Generator(np.random.PCG64(seed)).uniform([0,.3],[.8,.6],size=(n,2))
        assert np.array_equal(independent,np.array([r[2:] for r in rows[:n]],dtype=np.float64))
        assert [r[0] for r in rows]==[f"{prefix}-{i+1:04d}" for i in range(len(rows))]
        assert rows==d.partition_inputs(role)
    assert tuple(r[2:] for r in tr[2000:])==d.ANCHORS
    assert [r[1] for r in tr]==["TRAIN_RANDOM"]*2000+["TRAIN_ANCHOR"]*10
    assert all(r[1]=="VALIDATION_RANDOM" for r in va)
    tk={d.key(*r[2:]) for r in tr};vk={d.key(*r[2:]) for r in va}
    assert len(tk)==2010 and len(vk)==400 and not tk&vk

def test_locked_roles_deny_before_rng(monkeypatch):
    def forbidden(*args,**kwargs):raise AssertionError("RNG invoked")
    monkeypatch.setattr(d.np.random,"Generator",forbidden)
    p=d.protocol()
    assert p["partitions"]["lockedTest"]=={"seed":75,"count":500}
    assert "sha256" not in p["partitions"]["lockedTest"]
    for role in ("test","lockedTest","locked-test","coverage",None,75):
        with pytest.raises(PermissionError):d.partition_inputs(role)
        with pytest.raises(PermissionError):d.generate_partition(role)

def test_collision_stops_with_original_failed_row(monkeypatch):
    monkeypatch.setattr(d,"partition_inputs",lambda role:[("TRAIN-0001","TRAIN_RANDOM",0.,.3),("TRAIN-0002","TRAIN_ANCHOR",-0.,.6),("TRAIN-0003","TRAIN_RANDOM",.2,.3)])
    monkeypatch.setattr(d,"label",lambda m,h:{"target":[1.,2.,3.]})
    with pytest.raises(d.GenerationFailure) as info:d.generate_partition("train")
    assert len(info.value.rows)==2
    assert info.value.rows[-1]["rowId"]=="TRAIN-0002" and info.value.rows[-1]["status"]=="FAIL"
    assert "collision" in str(info.value)

def test_validation_collision_and_train_only_metadata(monkeypatch):
    keys={"dummy"+str(i) for i in range(2009)}|{d.key(.2,.3)}
    monkeypatch.setattr(d,"partition_inputs",lambda role:[("VAL-0001","VALIDATION_RANDOM",.2,.3)])
    with pytest.raises(d.GenerationFailure,match="collision"):d.generate_partition("validation",keys)
    with pytest.raises(ValueError):d.generate_partition("train",keys)
    with pytest.raises(ValueError):d.generate_partition("validation",set())

@pytest.mark.parametrize("m,h",[(0.,.3),(0.,.6),(.55,.6),(.137,.327),(.8,.6),(math.nextafter(0.,1.),.6)])
def test_two_label_paths(m,h):
    r=d.label(m,h)
    assert all(e<=max(1e-7,1e-8*abs(b)) for e,b in zip(r["absoluteError"],r["independentTarget"]))
    assert r["poleResidual"]<=1e-8 and r["independentPoleResidual"]<=1e-8
    assert all(0<v<=cap for v,cap in zip(r["target"],(80,120,20)))
    if m==0:assert r==d.label(0.,.45)

def test_oracle_failure_preserves_numeric_record(monkeypatch):
    original=d.candidate_label
    def mismatch(m,h):
        g,res=original(m,h);return [g[0]+1,*g[1:]],res
    monkeypatch.setattr(d,"candidate_label",mismatch)
    monkeypatch.setattr(d,"partition_inputs",lambda role:[("TRAIN-0001","TRAIN_RANDOM",.55,.6)])
    with pytest.raises(d.GenerationFailure,match="parity") as info:d.generate_partition("train")
    row=info.value.rows[0]
    assert row["status"]=="FAIL" and row["target"] and row["independentTarget"] and row["absoluteError"][0]>.9

def test_canonical_bytes_known_values():
    assert d.canonical_bytes({"z":-0.,"a":[1.,1e-6,1e-7,1e20,1e21]})==b'{"a":[1,0.000001,1e-7,100000000000000000000,1e+21],"z":0}'
    with pytest.raises(ValueError):d.canonical_bytes(float("nan"))


# Wave 6B: synthetic, non-registered numerical fixtures only.
import train_model as tm
import json
import warnings
from dataclasses import replace
from sklearn.exceptions import ConvergenceWarning
from threadpoolctl import threadpool_limits

def test_frozen_constructor_exact():
    expected=dict(loss="squared_error",activation="tanh",solver="lbfgs",hidden_layer_sizes=(16,16),
        alpha=1e-4,max_iter=3000,max_fun=30000,tol=1e-10,random_state=73,early_stopping=False,
        warm_start=False,shuffle=True,batch_size="auto",learning_rate="constant",learning_rate_init=.001,
        power_t=.5,verbose=False,momentum=.9,nesterovs_momentum=True,validation_fraction=.1,
        beta_1=.9,beta_2=.999,epsilon=1e-8,n_iter_no_change=10)
    assert tm.check_constructor().get_params(deep=False)==expected
    config=tm.mlp_config();config["alpha"]=99
    assert tm.mlp_config()==expected
    assert len(expected)==24

def test_train_only_scaler_and_no_mutation():
    a=np.array([[1.,2.],[3.,4.],[5.,8.],[7.,16.]])
    s=tm.fit_scaler(a,2)
    expected=np.array([4.,7.5])
    assert np.array_equal(s.mean,expected)
    assert np.allclose(s.variance,np.mean((a-expected)**2,axis=0))
    raw=s.mean.tobytes()+s.scale.tobytes()+s.variance.tobytes()
    v=np.array([[1000.,-999.]])
    assert np.allclose(s.inverse(s.transform(v)),v)
    assert raw==s.mean.tobytes()+s.scale.tobytes()+s.variance.tobytes()
    with pytest.raises(ValueError):s.mean.setflags(write=True)
    assert np.array_equal(a,np.array([[1.,2.],[3.,4.],[5.,8.],[7.,16.]]))

@pytest.mark.parametrize("x",[np.array([[1.,2.],[1.,4.]]),np.array([[1.,2.],[3.,np.inf]]),
    np.array([[1.,2.],[3.,4.]],dtype=np.float32),np.array([[1.,2.],[3.,4.]])[:,::-1]])
def test_scaler_rejects_invalid_or_constant(x):
    with pytest.raises((ValueError,ArithmeticError)):tm.fit_scaler(x,2)

def test_ols_independent_orientation_and_rank():
    x,y=tm.fixture_arrays()
    with threadpool_limits(limits=1):
        r=tm.fit_regression(x,y)
    assert r.rank==2 and r.weights.shape==(2,3)
    assert np.allclose(r.weights,[[2.,-1.,.5],[-.5,3.,2.]],atol=1e-12)
    assert np.allclose(r.intercept,[10.,4.,2.],atol=1e-12)
    assert r.max_prediction_error<1e-9
    with pytest.raises(ValueError):r.weights.setflags(write=True)
    x=np.array([[.1,.4],[.2,.4],[.3,.4],[.4,.4]])
    with pytest.raises(ValueError,match="rank"):tm.fit_regression(x,np.ones((4,3)))

def test_noncanonical_zero_not_fit():
    x=np.array([[0.,.3],[.2,.4],[.3,.5]])
    with pytest.raises(ValueError,match="noncanonical"):tm.fit_network(x,np.ones((3,3)))
    with pytest.raises(ValueError,match="noncanonical"):tm.fit_regression(x,np.ones((3,3)))

@pytest.fixture(scope="module")
def constructed_fit():
    x,y=tm.fixture_arrays()
    with threadpool_limits(limits=1):
        return tm.fit_network(x,y)

def test_actual_constructed_network_forward_parity(constructed_fit):
    n,xs,ys,p,liberr,nperr=constructed_fit
    assert sum(w.size for w in n.weights)+sum(b.size for b in n.biases)==371
    assert [w.shape for w in n.weights]==[(2,16),(16,16),(16,3)]
    assert p.shape==(9,3) and np.isfinite(p).all()
    assert liberr<=1e-9 and nperr<=1e-9
    assert n.converged==(not n.warning_records and n.n_iter<3000)
    with pytest.raises(ValueError):n.weights[0].setflags(write=True)
    old=xs.mean.tobytes();xs.transform(np.array([[.8,.6]]));assert xs.mean.tobytes()==old

def fixture_net():
    # Constructed arithmetic fixture, not a fitted candidate; never written to disk.
    x,y=tm.fixture_arrays();xs=tm.fit_scaler(x,2);ys=tm.fit_scaler(y,3)
    weights=tuple(np.zeros(s,dtype=np.float64) for s in tm.SHAPES)
    biases=tuple(np.zeros(s[1],dtype=np.float64) for s in tm.SHAPES)
    n=tm.FrozenNetwork(weights,biases,1,0.,(),True)
    digests={k:d.sha(("FIXTURE:"+k).encode()) for k in ("train","validation","testDefinition","coverageDefinition")}
    return n,xs,ys,digests

def test_parameter_schema_canonical_and_immutable_bytes():
    n,xs,ys,h=fixture_net();ids=("1"*64,"2"*64,"3"*64)
    raw=tm.parameter_bytes(n,xs,ys,h,*ids)
    obj=json.loads(raw)
    assert obj["schemaId"]=="BL.ML.PARAMS.1" and obj["sourceId"]=="BL.GAIN.ML.1"
    assert obj["training"]["partitionSha256"]==h and obj["training"]["optimizer"]["converged"] is True
    assert [l["activation"] for l in obj["layers"]]==["tanh","tanh","identity"]
    assert len(raw)<128*1024 and raw==d.canonical_bytes(obj)
    assert raw==tm.parameter_bytes(n,xs,ys,h,*ids)
    assert isinstance(raw,bytes) and "testReportSha256" not in obj and "approvalStatus" not in obj
    assert np.array_equal(tm.infer_scalar([.2,.4],n,xs,ys),ys.mean)

@pytest.mark.parametrize("case",["warning","ceiling","unconverged","nonfinite","badshape","badscale","badhash","extra"])
def test_parameter_rejects_failed_or_malformed(case):
    n,xs,ys,h=fixture_net()
    if case=="warning":n=replace(n,warning_records=(("ConvergenceWarning","limit"),))
    if case=="ceiling":n=replace(n,n_iter=3000)
    if case=="unconverged":n=replace(n,converged=False)
    if case=="nonfinite":n=replace(n,loss=float("nan"))
    if case=="badshape":n=replace(n,weights=(np.zeros((16,2)),*n.weights[1:]))
    if case=="badscale":xs=replace(xs,scale=np.zeros(2))
    if case=="badhash":h["train"]="bad"
    if case=="extra":h["test"]="0"*64
    with pytest.raises(ValueError):tm.parameter_bytes(n,xs,ys,h,"1"*64,"2"*64,"3"*64)

def test_optimizer_warning_cannot_advance():
    model=tm.check_constructor()
    model.n_features_in_=2;model.n_outputs_=3;model.n_layers_=4;model.out_activation_="identity"
    model.n_iter_=12;model.loss_=.01
    model.coefs_=[np.zeros(s) for s in tm.SHAPES];model.intercepts_=[np.zeros(s[1]) for s in tm.SHAPES]
    with warnings.catch_warnings(record=True) as capture:
        warnings.simplefilter("always");warnings.warn("iteration fixture",ConvergenceWarning)
    n=tm.freeze_estimator(model,capture)
    assert not n.converged and n.warning_records[0][0]=="ConvergenceWarning"
    model.n_iter_=3000
    assert not tm.freeze_estimator(model,[]).converged

def test_registered_training_fails_before_data_or_fit(monkeypatch,tmp_path):
    def forbidden(*a,**kw):raise AssertionError("training data/fit accessed")
    monkeypatch.setattr(tm,"_strict_training_rows",forbidden)
    monkeypatch.setattr(tm,"fit_network",forbidden)
    monkeypatch.setattr(tm,"fit_regression",forbidden)
    monkeypatch.setattr(tm,"partition_inputs",forbidden)
    monkeypatch.setenv("BL_TRAINING_APPROVED","true")
    with pytest.raises(PermissionError,match="registration"):tm.train_validation(tmp_path/"no-data",tmp_path/"no-output")
    with pytest.raises(PermissionError,match="registration"):tm._fit_training_stage(b"",{},None,None,None)
    assert list(tmp_path.iterdir())==[]

def test_partition_rejects_holdout_or_bad_hash_before_regeneration(monkeypatch):
    def forbidden(*a,**kw):raise AssertionError("partition instantiated")
    monkeypatch.setattr(tm,"partition_inputs",forbidden)
    raw=b"[]"
    with pytest.raises(ValueError,match="digest"):tm._strict_training_rows(raw,"0"*64)
    with pytest.raises(ValueError,match="count"):tm._strict_training_rows(raw,d.sha(raw))

def test_gain_metrics_per_output_and_quantile():
    y=np.array([[1.,2.,4.],[2.,4.,8.]])
    p=y+np.array([[1.,0.,0.],[-1.,2.,4.]])
    a,b,c=tm.gain_summary(p,y)
    assert a["mae"]==1 and a["rmse"]==1 and a["meanRelativeAbs"]==.75
    assert b["p95Abs"]==1.9 and c["p95Abs"]==3.8


def test_training_row_loader_constructed_fixture_and_rejection(monkeypatch):
    # Only constructed rows; never read the actual development partition here.
    pairs=[("TRAIN-0001","TRAIN_RANDOM",.13,.33),("TRAIN-0002","TRAIN_ANCHOR",0.,.45)]
    monkeypatch.setattr(tm,"TRAIN_COUNT",2)
    def expected(role):
        assert role=="train"
        return pairs
    monkeypatch.setattr(tm,"partition_inputs",expected)
    rows=[]
    for row_id,role,m,h in pairs:
        rows.append(dict(rowId=row_id,role=role,**d.feature_record(m,h),
            target=[10.,4.,2.],independentTarget=[10.,4.,2.],absoluteError=[0.,0.,0.],
            solveResidual=0.,poleResidual=0.,independentPoleResidual=0.,status="PASS"))
    def load(v):
        raw=d.canonical_bytes(v);return tm._strict_training_rows(raw,d.sha(raw))
    x,y=load(rows)
    assert np.array_equal(x,[[.13,.33],[0.,.45]]) and np.array_equal(y,[[10.,4.,2.],[10.,4.,2.]])
    bad=[dict(rows[0],role="VALIDATION_RANDOM"),rows[1]]
    with pytest.raises(ValueError,match="identity"):load(bad)
    bad=[dict(rows[0],target=[True,4.,2.]),rows[1]]
    with pytest.raises(ValueError,match="bounds"):load(bad)
    bad=[dict(rows[0],poleResidual=1e-7),rows[1]]
    with pytest.raises(ValueError,match="pole"):load(bad)
    raw=b'[{"a":1,"a":2}]'
    with pytest.raises(ValueError,match="duplicate"):tm._strict_training_rows(raw,d.sha(raw))

def test_pinned_environment_rejects_drift(monkeypatch):
    env=tm.environment()
    env["python"]="0.0.0"
    monkeypatch.setattr(tm,"environment",lambda:env)
    with pytest.raises(ValueError,match="pinned dependency"):tm.verify_environment()


# Wave 6D: constructed fixtures only; no registered data or locked RNG.
import qualify_model as qm

def q_binding():
    b={k:d.sha(("FIXTURE:"+k).encode()) for k in qm.IDENTITY if k!="candidateIdentity"}
    b["candidateIdentity"]=d.sha(d.canonical_bytes({k:b[k] for k in ("parameterSha256","trainingConfigSha256","candidateSourceDigest")}))
    return b

def q_partition(kind="VALIDATION"):
    # Deterministic constructed coordinates, not PCG64 or true labels.
    ids=qm.expected_ids(kind)
    pairs=[(m,h) for _,m,h in d.coverage_definition()] if kind=="COVERAGE" else [(.2+i*.0001,.45) for i in range(len(ids))]
    target=[25.,6.,2.]
    rows=[qm.gain_row(rid,m,h,target,target) for rid,(m,h) in zip(ids,pairs)]
    partition=[dict(rowId=r["rowId"],rawFeatures=r["rawFeatures"],canonicalFeatures=r["canonicalFeatures"],featureKey=r["featureKey"],target=r["target"],status="PASS") for r in rows]
    return d.canonical_bytes(partition),rows

def test_q_gain_summary_rejected_numeric_and_null():
    r=qm.gain_row("a",0.,.45,[25.,6.,2.],[81.,6.,2.])
    assert r["status"]=="REJECTED" and r["mlReason"]=="GAIN_OUT_OF_BOUNDS"
    u=qm.gain_row("b",0.,.45,[25.,6.,2.],None)
    s=qm.summarize([r,u])
    assert s["numericCount"]==1 and s["rejectedCount"]==2
    assert s["perGain"][0]["mae"]==56
    assert all(v is None for g in qm.summarize([u])["perGain"] for v in g.values())

@pytest.fixture(scope="module")
def q_validation():
    return q_partition()

def test_q_exact_threshold_missing_and_regression_not_gate(q_validation):
    raw,base=q_validation;b=q_binding();rows=list(base)
    # .005 exact mean, .03 exact max; 66*.03 + .02 = 2 / 400.
    for i in range(67):
        r=base[i];p=[25.75 if i<66 else 25.5,6.,2.]
        rows[i]=qm.gain_row(r["rowId"],r["rawFeatures"]["mpKg"],.45,r["target"],p)
    reg=list(base);r=base[0]
    reg[0]=qm.gain_row(r["rowId"],r["rawFeatures"]["mpKg"],.45,r["target"],[81.,6.,2.])
    report=qm.gain_report("VALIDATION",b,raw,d.sha(raw),rows,reg)
    assert report["outcome"]=="PASS",report["diagnostics"]
    assert report["summary"]["perGain"][0]["meanRelativeAbs"]==.005
    assert report["summary"]["perGain"][0]["maxRelativeAbs"]==.03
    assert report["summary"]["regression"]["rejectedCount"]==1
    encoded=d.canonical_bytes(report)
    assert qm.verify_report(encoded,d.sha(encoded),b,raw,d.sha(raw))==d.sha(encoded)
    r=base[0];rows[0]=qm.gain_row(r["rowId"],r["rawFeatures"]["mpKg"],.45,r["target"],[math.nextafter(25.75,math.inf),6.,2.])
    assert qm.gain_report("VALIDATION",b,raw,d.sha(raw),rows,reg)["outcome"]=="FAIL"
    missing=qm.gain_report("VALIDATION",b,raw,d.sha(raw),base[:-1],base)
    assert missing["actualCount"]==399 and missing["outcome"]=="FAIL" and "ML missing VAL-0400" in missing["diagnostics"]
    assert qm.gain_report("VALIDATION",b,raw,d.sha(raw),base,base[:-1])["outcome"]=="FAIL"

def test_q_report_semantic_tamper(q_validation):
    raw,rows=q_validation;b=q_binding()
    for bad in ([rows[0],*rows],[rows[1],rows[0],*rows[2:]]):
        with pytest.raises(ValueError,match="duplicate/reordered"):qm.gain_report("VALIDATION",b,raw,d.sha(raw),bad,rows)
    report=qm.gain_report("VALIDATION",b,raw,d.sha(raw),rows,rows)
    report["summary"]["numericCount"]=0
    data=d.canonical_bytes(report)
    with pytest.raises(ValueError,match="semantics"):qm.verify_report(data,d.sha(data),b,raw,d.sha(raw))
    r=dict(rows[0],error=[1,0,0])
    with pytest.raises(ValueError,match="error fields"):qm.validate_row(r)
    r=dict(rows[0],stability=None)
    with pytest.raises(ValueError,match="admission"):qm.validate_row(r)

@pytest.mark.parametrize("raw",[b'{"a":0,"a":1}',b'{"a":1e999}',b'{"a":1e-999}',b'{}{}',b'\xff',b'\xef\xbb\xbf{}',b'{"a": 1}',b'['*34+b'0'+b']'*34])
def test_q_strict_bytes(raw):
    with pytest.raises(ValueError):qm.strict_bytes(raw,d.sha(raw))

def test_q_boundary_and_invariance():
    v=qm.development_check()
    assert v["status"]=="PASS",v["boundaryReport"]["diagnostics"]
    r=v["boundaryReport"];s=r["summary"]
    assert s["oneSidedCount"]==21 and s["zeroMassInvariant"] and s["failedCases"]==0
    assert v["lockedTestStatus"]=="NOT_OPENED" and not v["modelArtifactWritten"]
    assert len(r["rows"])==s["expectedCases"]
    assert qm.boundary_report({k:r[k] for k in qm.IDENTITY},r["rows"][:-1])["outcome"]=="FAIL"

def test_q_coverage_max_only_and_group_count():
    raw,rows=q_partition("COVERAGE")
    r=qm.gain_report("COVERAGE",q_binding(),raw,d.sha(raw),rows,rows)
    assert r["plannedCount"]==119 and r["outcome"]=="PASS"
    assert len({x["featureKey"] for x in rows})==113

def test_q_lifecycle_and_denial(monkeypatch):
    assert qm.verified_transition("FITTED","VALIDATION","PASS")=="VALIDATED_LOCKED"
    assert qm.verified_transition("FITTED","VALIDATION","FAIL")=="FAILED"
    assert qm.verified_transition("VALIDATED_LOCKED","TEST","PASS")=="VALIDATED_LOCKED"
    with pytest.raises(ValueError):qm.verified_transition("FAILED","TEST","PASS")
    with pytest.raises(ValueError):qm.verified_transition("FITTED","TEST","PASS")
    def forbidden(*args,**kw):raise AssertionError("RNG touched")
    monkeypatch.setattr(qm.np.random,"Generator",forbidden)
    for stage in ("train-validation","locked-test"):
        with pytest.raises(PermissionError):qm.require_registered(stage)


def test_q_constructed_500_row_schema_never_locked_rng(monkeypatch):
    def forbidden(*args,**kw):raise AssertionError("locked RNG touched")
    monkeypatch.setattr(qm.np.random,"Generator",forbidden)
    raw,rows=q_partition("TEST") # deliberately constructed coordinates, not locked data
    r=qm.gain_report("TEST",q_binding(),raw,d.sha(raw),rows,rows)
    assert r["plannedCount"]==500 and r["actualCount"]==500 and r["outcome"]=="PASS"
    assert r["stage"]=="VALIDATED_LOCKED"

def test_q_mean_gate_independent_and_coverage_mean_descriptive(q_validation):
    raw,base=q_validation;rows=list(base)
    for i in range(67):
        r=base[i];rows[i]=qm.gain_row(r["rowId"],r["rawFeatures"]["mpKg"],.45,r["target"],[25.75,6.,2.])
    report=qm.gain_report("VALIDATION",q_binding(),raw,d.sha(raw),rows,base)
    assert report["summary"]["perGain"][0]["maxRelativeAbs"]==.03
    assert report["summary"]["perGain"][0]["meanRelativeAbs"]>.005 and report["outcome"]=="FAIL"
    raw,base=q_partition("COVERAGE")
    rows=[qm.gain_row(r["rowId"],r["rawFeatures"]["mpKg"],r["rawFeatures"]["hM"],r["target"],[25.5,6.,2.]) for r in base]
    report=qm.gain_report("COVERAGE",q_binding(),raw,d.sha(raw),rows,base)
    assert report["summary"]["perGain"][0]["meanRelativeAbs"]==.02 and report["outcome"]=="PASS"

def test_q_validation_lock_byte_binding(q_validation):
    raw,rows=q_validation
    blobs={k:d.canonical_bytes({"constructedFixture":k}) for k in ("trainingConfig","trainingLog","regressionArtifact","protocol","environment","candidateSource")}
    net,xs,ys,parts=fixture_net();parts["validation"]=d.sha(raw)
    blobs["parameters"]=tm.parameter_bytes(net,xs,ys,parts,d.sha(blobs["candidateSource"]),d.sha(blobs["trainingConfig"]),d.sha(blobs["environment"]))
    b={k:d.sha(blobs[v]) for k,v in (("parameterSha256","parameters"),("trainingConfigSha256","trainingConfig"),("candidateSourceDigest","candidateSource"),("protocolSha256","protocol"),("environmentSha256","environment"))}
    b["candidateIdentity"]=d.sha(d.canonical_bytes({k:b[k] for k in ("parameterSha256","trainingConfigSha256","candidateSourceDigest")}))
    report=d.canonical_bytes(qm.gain_report("VALIDATION",b,raw,d.sha(raw),rows,rows))
    manifest=dict.fromkeys(qm.MANIFEST_FIELDS)
    manifest.update(schemaId="BL.ML.MANIFEST.1",schemaVersion="1.0.0",qualificationStage="VALIDATED_LOCKED",approvalStatus="CANDIDATE",
        **{k:b[k] for k in ("candidateIdentity","parameterSha256","trainingConfigSha256","candidateSourceDigest")},
        trainingLogSha256=d.sha(blobs["trainingLog"]),regressionArtifactSha256=d.sha(blobs["regressionArtifact"]),validationReportSha256=d.sha(report))
    mr=d.canonical_bytes(manifest)
    assert qm.verify_validation_lock(mr,d.sha(mr),b,blobs,raw,report)==d.sha(mr)
    for name in blobs:
        with pytest.raises(ValueError,match="digest mismatch"):qm.verify_validation_lock(mr,d.sha(mr),b,{**blobs,name:b"changed"},raw,report)
    with pytest.raises(ValueError,match="digest mismatch"):qm.verify_validation_lock(mr,d.sha(mr),b,blobs,raw,report+b" ")
    bad=d.canonical_bytes(dict(manifest,testReportSha256="a"*64))
    with pytest.raises(ValueError,match="premature"):qm.verify_validation_lock(bad,d.sha(bad),b,blobs,raw,report)
    with pytest.raises(PermissionError):qm.require_registered("locked-test")


# Wave 6E: constructed report protocols, no locked inputs or device claims.
def test_q_browser_parity_exact_order_and_recomputed_summary():
    b=q_binding();plan=[dict(fixtureId="F1",environmentId="E1",buildDigest="a"*64,expected=[1.,2.,3.])]
    raw=d.canonical_bytes(plan);h=d.sha(raw)
    row={**plan[0],"actual":[1.,2.,3.],"maxAbsError":0.,"checkStatus":"PASS","diagnostic":None}
    report=qm.browser_report(b,[row],raw,h);encoded=d.canonical_bytes(report)
    assert report["outcome"]=="PASS"
    assert qm.verify_report(encoded,d.sha(encoded),b,expected_bytes=raw,expected_digest=h)==d.sha(encoded)
    assert qm.browser_report(b,[],raw,h)["outcome"]=="FAIL"
    with pytest.raises(ValueError):qm.browser_report(b,[row,row],raw,h)
    with pytest.raises(ValueError):qm.browser_report(b,[dict(row,fixtureId="F2")],raw,h)
    with pytest.raises(ValueError):qm.browser_report(b,[dict(row,buildDigest="b"*64)],raw,h)
    with pytest.raises(ValueError):qm.browser_report(b,[dict(row,maxAbsError=1)],raw,h)
    missing=dict(row,actual=None,maxAbsError=None,checkStatus="FAIL",diagnostic="No output")
    assert qm.browser_report(b,[missing],raw,h)["outcome"]=="FAIL"

def test_q_performance_registered_measurement_counts_and_missing_rows():
    b=q_binding();plan=[dict(sourceId=qm.AI_SOURCES[0],environmentId="FIXTURE",measurement="GAIN_ONLY",repetition=i,calls=100,artifactBytes=1000) for i in range(1,101)]
    raw=d.canonical_bytes(plan);h=d.sha(raw);rows=[dict(e,elapsedMs=float(e["repetition"])) for e in plan]
    report=qm.performance_report(b,rows,raw,h)
    assert report["outcome"]=="PASS"
    g=report["summary"]["groups"][0]
    assert g["count"]==100 and g["medianMs"]==pytest.approx(.505) and g["p95Ms"]==pytest.approx(.9505)
    out=d.canonical_bytes(report);assert qm.verify_report(out,d.sha(out),b,expected_bytes=raw,expected_digest=h)==d.sha(out)
    assert qm.performance_report(b,rows[:-1],raw,h)["outcome"]=="FAIL"
    with pytest.raises(ValueError):qm.performance_report(b,[dict(rows[0],calls=99),*rows[1:]],raw,h)
    with pytest.raises(ValueError):qm.performance_report(b,rows,d.canonical_bytes(plan[:-1]),d.sha(d.canonical_bytes(plan[:-1])))

def test_q_closed_loop_missing_population_and_protocol_binding():
    b=q_binding();ids=[f"PRIMARY-T05000-{i:04d}" for i in range(1,361)]+[f"COVERAGE-T05000-{i:04d}" for i in range(1,136)]+[f"AI-RANDOM-T05000-{i:04d}-{j}" for i in range(1,65) for j in range(1,5)]
    plan=[dict(caseId=i,commonConfigHash="a"*64,artifacts=[b["parameterSha256"],None,None,"b"*64,"c"*64]) for i in ids]
    raw=d.canonical_bytes(plan);h=d.sha(raw);r=qm.closed_loop_report(b,[],raw,h,{})
    assert r["plannedCount"]==751 and r["actualCount"]==0 and r["outcome"]=="FAIL" and len(r["diagnostics"])==751
    data=d.canonical_bytes(r);assert qm.verify_report(data,d.sha(data),b,expected_bytes=raw,expected_digest=h,evidence={})==d.sha(data)
    plan[0]["caseId"]="WRONG";raw=d.canonical_bytes(plan)
    with pytest.raises(ValueError,match="case order"):qm.closed_loop_report(b,[],raw,d.sha(raw),{})

def test_q_closed_loop_stage_denied_and_no_promotion():
    with pytest.raises(PermissionError):qm.require_registered("closed-loop")
    assert qm.verified_transition("GAIN_EVALUATED","CLOSED_LOOP","PASS")=="GAIN_EVALUATED"
    assert qm.verified_transition("GAIN_EVALUATED","CLOSED_LOOP","FAIL")=="FAILED"
