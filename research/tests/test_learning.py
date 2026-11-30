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
