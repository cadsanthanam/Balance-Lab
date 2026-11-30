"""BL05 R006–R008 / BL07 R009: offline training primitives.

Wave 6B is implementation-only. The checked-in limited adoption is not
training registration. The registered entry point fails closed before reading
data or fitting; a future owner-approved, source-bound registration adapter is
required. Constructed fixture checks are never candidate training or approval.
No locked-test loader, no fit-on-import, no runtime/public model export.
"""
from __future__ import annotations
import argparse
from dataclasses import dataclass
import inspect
import json
import math
import os
from pathlib import Path
import platform
import sys
import warnings
from importlib.metadata import version

THREAD_VARS=("OMP_NUM_THREADS","OPENBLAS_NUM_THREADS","MKL_NUM_THREADS",
             "BLIS_NUM_THREADS","VECLIB_MAXIMUM_THREADS")
# Must precede numerical imports for CLI. Library callers must verify actual pools.
if __name__=="__main__":
    for name in THREAD_VARS:os.environ[name]="1"

import numpy as np
import scipy
import sklearn
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LinearRegression
from threadpoolctl import threadpool_info
from dataset import PROFILE,VERSION,ROOT,canonical,canonical_bytes,sha,file_sha,feature_record,partition_inputs

SHAPES=((2,16),(16,16),(16,3))
ACTIVATIONS=("tanh","tanh","identity")
LIMIT=128*1024
TRAIN_COUNT=2010
# Return fresh dictionaries so callers cannot mutate the approved configuration.
def mlp_config():
    return dict(loss="squared_error",activation="tanh",solver="lbfgs",
        hidden_layer_sizes=(16,16),alpha=1e-4,max_iter=3000,max_fun=30000,tol=1e-10,
        random_state=73,early_stopping=False,warm_start=False,shuffle=True,
        batch_size="auto",learning_rate="constant",learning_rate_init=.001,power_t=.5,
        verbose=False,momentum=.9,nesterovs_momentum=True,validation_fraction=.1,
        beta_1=.9,beta_2=.999,epsilon=1e-8,n_iter_no_change=10)
def regression_config():
    return dict(fit_intercept=True,copy_X=True,positive=False)
def training_config():
    return dict(schemaId="BL.TRAINING.CONFIG.1",schemaVersion=VERSION,
        profile=PROFILE,mlp=mlp_config(),scaler=dict(with_mean=True,with_std=True,copy=True,ddof=0),
        regression=dict(constructor=regression_config(),features=["mp*h","(mp*h)*h"],
                        intercept=True,sampleWeight=None),
        trainCount=TRAIN_COUNT,seed=73,sampleWeight=None,threadCount=1)

def require(condition,detail):
    if not condition:raise ValueError(detail)
def close(actual,expected,absolute=1e-12,relative=1e-10):
    a,b=np.asarray(actual),np.asarray(expected)
    return a.shape==b.shape and bool(np.all(np.isfinite(a)) and np.all(np.isfinite(b))
        and np.all(np.abs(a-b)<=np.maximum(absolute,relative*np.abs(b))))
def matrix(a,columns,rows=None):
    require(type(a) is np.ndarray and a.dtype==np.float64 and a.ndim==2,
            "expected binary64 matrix")
    require(a.shape[1]==columns and a.shape[0]>0 and (rows is None or a.shape[0]==rows),
            "matrix dimensions")
    require(a.flags.c_contiguous and np.isfinite(a).all(),"noncontiguous/nonfinite matrix")
    return a
def immutable_array(a,shape):
    b=np.asarray(a)
    require(b.dtype==np.float64 and b.shape==shape and np.isfinite(b).all(),"invalid fitted array")
    # Bytes-backed, immutable even if caller attempts setflags(write=True).
    return np.frombuffer(np.ascontiguousarray(b).tobytes(),dtype=np.float64).reshape(shape)
def check_constructor():
    expected=mlp_config()
    require(set(inspect.signature(MLPRegressor).parameters)==set(expected),"MLP constructor drift")
    model=MLPRegressor(**expected)
    require(model.get_params(deep=False)==expected,"MLP constructor configuration drift")
    return model

def environment():
    pools=threadpool_info()
    return dict(python=platform.python_version(),implementation=platform.python_implementation(),
        platform=platform.platform(),machine=platform.machine(),processor=platform.processor(),
        numpy=np.__version__,scipy=scipy.__version__,sklearn=sklearn.__version__,
        threadpoolctl=version("threadpoolctl"),nativePools=pools,
        threadSettings={k:os.environ.get(k) for k in THREAD_VARS},
        lockSha256=file_sha(ROOT/"requirements.lock.txt"))
def verify_environment():
    e=environment()
    expected=dict(python="3.13.18",numpy="2.3.5",scipy="1.17.0",sklearn="1.8.0",threadpoolctl="3.8.0")
    require(all(e[k]==v for k,v in expected.items()),"pinned dependency/interpreter mismatch")
    require(e["implementation"]=="CPython" and e["machine"]=="x86_64" and sys.platform=="linux",
            "unqualified training platform")
    require(e["lockSha256"]=="bd9da881b64c423b959344210ee3be859359b1f2a52d72600097519c5415a0ef",
            "training lock digest mismatch")
    require(all(v=="1" for v in e["threadSettings"].values()),"native thread environment mismatch")
    require(bool(e["nativePools"]) and all(p["num_threads"]==1 for p in e["nativePools"]),
            "effective native pool not single-threaded")
    check_constructor()
    return e

@dataclass(frozen=True)
class Scaler:
    mean:np.ndarray
    variance:np.ndarray
    scale:np.ndarray
    def transform(self,a):
        matrix(a,len(self.mean))
        with np.errstate(over="raise",invalid="raise",divide="raise"):
            z=(a-self.mean)/self.scale
        return matrix(np.ascontiguousarray(z),len(self.mean),len(a))
    def inverse(self,a):
        matrix(a,len(self.mean))
        with np.errstate(over="raise",invalid="raise"):
            z=self.mean+self.scale*a
        return matrix(np.ascontiguousarray(z),len(self.mean),len(a))
def fit_scaler(a,columns):
    matrix(a,columns)
    n=len(a)
    means=np.array([math.fsum(float(v) for v in a[:,j])/n for j in range(columns)])
    variance=np.array([math.fsum((float(v)-means[j])**2 for v in a[:,j])/n
                       for j in range(columns)],dtype=np.float64)
    require(np.isfinite(variance).all() and np.all(variance>0),"zero/nonfinite population variance")
    fitted=StandardScaler(with_mean=True,with_std=True,copy=True).fit(a,sample_weight=None)
    require(fitted.n_features_in_==columns and fitted.n_samples_seen_==n,"scaler fit count")
    require(close(fitted.mean_,means) and close(fitted.var_,variance),"independent scaler disagreement")
    require(np.all(fitted.var_>0) and np.all(fitted.scale_>0)
            and close(fitted.scale_,np.sqrt(variance)),"invalid scaler scale")
    return Scaler(immutable_array(fitted.mean_,(columns,)),immutable_array(fitted.var_,(columns,)),
                  immutable_array(fitted.scale_,(columns,)))

@dataclass(frozen=True)
class FrozenNetwork:
    weights:tuple
    biases:tuple
    n_iter:int
    loss:float
    warning_records:tuple
    converged:bool
    def optimizer(self):
        return dict(algorithm="lbfgs",nIter=self.n_iter,loss=self.loss,converged=self.converged,
                    warnings=[f"{category}: {message}" for category,message in self.warning_records])
def freeze_estimator(model,captured):
    require(model.get_params(deep=False)==mlp_config(),"post-fit constructor mismatch")
    require(model.n_features_in_==2 and model.n_outputs_==3 and model.n_layers_==4
            and model.out_activation_=="identity","fitted MLP metadata mismatch")
    require(type(model.n_iter_) in (int,np.int64,np.int32) and 0<model.n_iter_<=3000,
            "invalid optimizer iteration count")
    loss=float(model.loss_);require(math.isfinite(loss) and loss>=0,"invalid optimizer loss")
    require(len(model.coefs_)==len(model.intercepts_)==3,"fitted layer count")
    weights=tuple(immutable_array(a,shape) for a,shape in zip(model.coefs_,SHAPES,strict=True))
    biases=tuple(immutable_array(a,(shape[1],)) for a,shape in zip(model.intercepts_,SHAPES,strict=True))
    records=tuple((w.category.__name__,str(w.message)) for w in captured)
    # Conservatively block any captured warning and the iteration ceiling.
    # Library has no independent exposed gradient/status; do not invent it.
    converged=not records and model.n_iter_<3000
    return FrozenNetwork(weights,biases,int(model.n_iter_),loss,records,converged)

def infer_scalar(pair,network,xs,ys):
    # Same bias-first order as BL05 §12.1. No target solver call.
    require(len(pair)==2,"feature shape")
    def finite(v):
        v=float(v)
        if not math.isfinite(v):raise ArithmeticError("inference nonfinite")
        return v
    a=[finite(finite(float(pair[i])-float(xs.mean[i]))/float(xs.scale[i])) for i in range(2)]
    for l,(w,b) in enumerate(zip(network.weights,network.biases,strict=True)):
        out=[]
        for j in range(len(b)):
            s=float(b[j])
            for i in range(len(a)):s=finite(s+finite(a[i]*float(w[i,j])))
            out.append(finite(math.tanh(s) if l<2 else s))
        a=out
    return [finite(float(ys.mean[j])+finite(float(ys.scale[j])*a[j])) for j in range(3)]

def fit_network(x,y):
    # Private numerical primitive; registered entry is separately fail-closed.
    matrix(x,2);matrix(y,3,len(x))
    for m,h in x:
        require(canonical(float(m),float(h))==(m,h),"noncanonical feature in fit")
    xs,ys=fit_scaler(x,2),fit_scaler(y,3)
    xn,yn=xs.transform(x),ys.transform(y)
    model=check_constructor()
    with warnings.catch_warnings(record=True) as captured:
        warnings.simplefilter("always")
        model.fit(xn,yn,sample_weight=None)  # exactly one fit, no held-out inputs
    net=freeze_estimator(model,captured)
    scalar=np.array([infer_scalar(p,net,xs,ys) for p in x],dtype=np.float64)
    library=ys.inverse(np.ascontiguousarray(model.predict(xn)))
    a=xn
    for l,(w,b) in enumerate(zip(net.weights,net.biases,strict=True)):
        a=a@w+b
        if l<2:a=np.tanh(a)
    independent=ys.inverse(np.ascontiguousarray(a))
    require(close(scalar,library,1e-9,1e-10) and close(scalar,independent,1e-9,1e-10),
            "frozen forward parity failed")
    return net,xs,ys,scalar,float(np.max(np.abs(scalar-library))),float(np.max(np.abs(scalar-independent)))

def moments(x):
    matrix(x,2)
    # Validate canonical coordinates; the actual raw physical pair is retained by dataset.
    for m,h in x:
        require(canonical(float(m),float(h))==(m,h),"noncanonical feature in fit")
    u=x[:,0]*x[:,1]
    return matrix(np.ascontiguousarray(np.column_stack((u,u*x[:,1]))),2,len(x))

@dataclass(frozen=True)
class Regression:
    weights:np.ndarray
    intercept:np.ndarray
    singular:np.ndarray
    rank:int
    rank_tolerance:float
    max_coefficient_error:float
    max_prediction_error:float

def fit_regression(x,y):
    matrix(x,2);matrix(y,3,len(x));z=moments(x)
    # scikit-learn 1.8 dense LinearRegression uses max(shape)*eps as cond.
    cond=max(z.shape)*np.finfo(np.float64).eps
    model=LinearRegression(**regression_config())
    expected={**regression_config(),"n_jobs":None,"tol":1e-6}
    require(model.get_params(deep=False)==expected,"regression configuration drift")
    with warnings.catch_warnings(record=True) as captured:
        warnings.simplefilter("always")
        model.fit(z,y,sample_weight=None)
    require(not captured,"regression warning")
    require(model.rank_==2 and model.singular_.shape==(2,)
            and np.isfinite(model.singular_).all() and np.all(model.singular_>0),"regression rank loss")
    # Independent centered rank-revealing SVD least squares, independent means.
    zm=np.array([math.fsum(float(v) for v in z[:,j])/len(z) for j in range(2)])
    ym=np.array([math.fsum(float(v) for v in y[:,j])/len(y) for j in range(3)])
    # NumPy's independent SVD driver, rather than reuse sklearn's scipy lstsq.
    w,_,rank,s=np.linalg.lstsq(z-zm,y-ym,rcond=cond)
    b=ym-zm@w
    require(rank==2 and close(s,model.singular_),"independent regression rank disagreement")
    coef=model.coef_.T
    require(close(coef,w) and close(model.intercept_,b),"independent coefficient disagreement")
    predicted=np.array([[float(model.intercept_[j])+float(u)*float(coef[0,j])
                         +float(v)*float(coef[1,j]) for j in range(3)] for u,v in z])
    oracle=z@w+b;lib=model.predict(z)
    require(close(predicted,oracle,1e-9,1e-10) and close(predicted,lib,1e-9,1e-10),"regression prediction disagreement")
    return Regression(immutable_array(coef,(2,3)),immutable_array(model.intercept_,(3,)),
        immutable_array(model.singular_,(2,)),int(model.rank_),float(cond),
        float(max(np.max(np.abs(coef-w)),np.max(np.abs(model.intercept_-b)))),
        float(max(np.max(np.abs(predicted-oracle)),np.max(np.abs(predicted-lib)))))

def gain_summary(pred,target):
    matrix(pred,3);matrix(target,3,len(pred))
    require(np.all(target>0),"nonpositive target")
    out=[]
    for j in range(3):
        err=[float(a)-float(b) for a,b in zip(pred[:,j],target[:,j],strict=True)]
        absolute=sorted(abs(v) for v in err)
        rel=[abs(v)/max(abs(float(t)),1e-12) for v,t in zip(err,target[:,j],strict=True)]
        def quantile(p):
            q=(len(absolute)-1)*p;i=math.floor(q);k=math.ceil(q)
            return absolute[i]+(q-i)*(absolute[k]-absolute[i])
        r=dict(mae=math.fsum(absolute)/len(err),rmse=math.sqrt(math.fsum(v*v for v in err)/len(err)),
            maxAbs=absolute[-1],medianAbs=quantile(.5),p95Abs=quantile(.95),
            meanRelativeAbs=math.fsum(rel)/len(err),maxRelativeAbs=max(rel))
        require(all(math.isfinite(v) for v in r.values()),"metric reduction nonfinite")
        out.append(r)
    return out

def is_digest(v):
    return type(v) is str and len(v)==64 and all(c in "0123456789abcdef" for c in v)

def parameter_bytes(net,xs,ys,partitions,code_sha,config_sha,environment_sha):
    """Exact R009 shape, immutable UTF-8 bytes; caller owns stage admission.

    No self hash, report, approval, or test data hash in parameter payload.
    The serializer is tested with constructed fixture parameters only in 6B.
    """
    require(set(partitions)=={"train","validation","testDefinition","coverageDefinition"}
            and all(is_digest(v) for v in partitions.values()),"partition digest shape")
    require(all(is_digest(v) for v in (code_sha,config_sha,environment_sha)),"provenance digest")
    require(net.converged and not net.warning_records and 0<net.n_iter<3000
            and math.isfinite(net.loss) and net.loss>=0,"unresolved optimizer disposition")
    require(len(net.weights)==len(net.biases)==3,"layer count")
    for s,n in ((xs,2),(ys,3)):
        require(s.mean.shape==s.scale.shape==s.variance.shape==(n,) and
                np.isfinite(s.mean).all() and np.isfinite(s.scale).all() and
                np.isfinite(s.variance).all() and np.all(s.scale>0) and np.all(s.variance>0)
                and close(s.scale,np.sqrt(s.variance)),"invalid scaler serialization")
    layers=[]
    for w,b,shape,activation in zip(net.weights,net.biases,SHAPES,ACTIVATIONS,strict=True):
        layers.append(dict(weights=immutable_array(w,shape).tolist(),
                           bias=immutable_array(b,(shape[1],)).tolist(),activation=activation))
    obj=dict(schemaId="BL.ML.PARAMS.1",schemaVersion=VERSION,sourceId="BL.GAIN.ML.1",**PROFILE,
        xMean=xs.mean.tolist(),xScale=xs.scale.tolist(),yMean=ys.mean.tolist(),yScale=ys.scale.tolist(),
        layers=layers,training=dict(partitionSha256=dict(partitions),codeSha256=code_sha,
            configSha256=config_sha,environmentSha256=environment_sha,seed=73,optimizer=net.optimizer()))
    raw=canonical_bytes(obj)
    require(len(raw)<=LIMIT,"parameter byte limit")
    return raw


def _strict_training_rows(raw,expected_sha):
    """Only the registered train partition is accepted; no generic data loader.

    The caller must already hold trusted source/registration admission. This
    numerical guard does not create authorization from a supplied digest.
    """
    require(is_digest(expected_sha) and len(raw)<=2*1024*1024 and sha(raw)==expected_sha,
            "training partition byte/digest mismatch")
    def pairs(items):
        out={}
        for k,v in items:
            require(k not in out,"duplicate JSON key")
            out[k]=v
        return out
    def bad_constant(s):raise ValueError("invalid numeric constant "+s)
    rows=json.loads(raw.decode("utf-8"),object_pairs_hook=pairs,parse_constant=bad_constant)
    require(type(rows) is list and len(rows)==TRAIN_COUNT,"training partition count")
    require(canonical_bytes(rows)==raw,"noncanonical training partition")
    expected=partition_inputs("train") # only after registered gate, never test or validation
    x=[];y=[];keys=set()
    fields={"rowId","role","rawFeatures","canonicalFeatures","featureKey","target",
            "independentTarget","absoluteError","solveResidual","poleResidual",
            "independentPoleResidual","status"}
    for row,(row_id,role,m,h) in zip(rows,expected,strict=True):
        require(type(row) is dict and set(row)==fields,"training row schema")
        require(row["rowId"]==row_id and row["role"]==role and row["status"]=="PASS","training row identity")
        features=feature_record(m,h)
        require(all(canonical_bytes(row[k])==canonical_bytes(v) for k,v in features.items()),
                "training row feature mismatch")
        require(row["featureKey"] not in keys,"training key collision");keys.add(row["featureKey"])
        def finite_number(v):return type(v) in (int,float) and math.isfinite(v)
        for name in ("target","independentTarget"):
            g=row[name]
            require(type(g) is list and len(g)==3 and all(finite_number(v) and 0<v<=cap for v,cap in zip(g,(80,120,20))),
                    "training target bounds")
        g,ref=row["target"],row["independentTarget"]
        err=[abs(a-b) for a,b in zip(g,ref,strict=True)]
        require(canonical_bytes(row["absoluteError"])==canonical_bytes(err)
                and all(e<=max(1e-7,1e-8*abs(b)) for e,b in zip(err,ref)),"training oracle disagreement")
        for name,limit in (("poleResidual",1e-8),("independentPoleResidual",1e-8)):
            require(finite_number(row[name]) and 0<=row[name]<=limit,"training pole residual")
        require(finite_number(row["solveResidual"]) and row["solveResidual"]>=0,"invalid solve residual evidence")
        x.append(canonical(m,h));y.append(g)
    return matrix(np.array(x,dtype=np.float64,order="C"),2,TRAIN_COUNT),matrix(np.array(y,dtype=np.float64,order="C"),3,TRAIN_COUNT)

def _fit_training_stage(train_bytes,partition_digests,source_sha,config_sha,environment_sha):
    """Prevalidation fit and freeze, for a future trusted registered adapter.

    Does not read validation/test rows; validation hash is definition/evidence
    metadata supplied by that adapter. Parameter bytes are frozen before any
    validation inference. No success or approval manifest is produced here.
    """
    _registered_training_admission()  # defense in depth for direct stage invocation
    require(set(partition_digests)=={"train","validation","testDefinition","coverageDefinition"}
            and all(is_digest(v) for v in partition_digests.values()),"partition binding")
    require(is_digest(source_sha) and config_sha==sha(canonical_bytes(training_config())),
            "training source/config identity")
    require(environment_sha==sha(canonical_bytes(verify_environment())),"training environment identity")
    x,y=_strict_training_rows(train_bytes,partition_digests["train"])
    net,xs,ys,p,liberr,nperr=fit_network(x,y)
    log=dict(optimizer=net.optimizer(),count=len(x),partitionSha256=dict(partition_digests),
             configSha256=config_sha,codeSha256=source_sha,environmentSha256=environment_sha,
             trainOnlyScalers=dict(xMean=xs.mean.tolist(),xVariance=xs.variance.tolist(),xScale=xs.scale.tolist(),
                 yMean=ys.mean.tolist(),yVariance=ys.variance.tolist(),yScale=ys.scale.tolist()),
             trainGainErrors=gain_summary(p,y),forwardParity=dict(maxLibraryError=liberr,maxNumpyError=nperr),
             lockedTestStatus="NOT_OPENED",qualificationStage="FAILED")
    if not net.converged:return None,None,log
    try:
        reg=fit_regression(x,y)
        raw=parameter_bytes(net,xs,ys,partition_digests,source_sha,config_sha,environment_sha)
        log.update(qualificationStage="FITTED",parameterSha256=sha(raw),
            regression=dict(rank=reg.rank,singular=reg.singular.tolist(),rankTolerance=reg.rank_tolerance,
                            maxCoefficientError=reg.max_coefficient_error,maxPredictionError=reg.max_prediction_error))
        # The typed immutable regression result is not an adopted F090 wire schema.
        return raw,reg,log
    except Exception as exc:
        log["diagnostic"]=str(exc)
        return None,None,log

def _registered_training_admission():
    # No owner-approved candidate registration exists in the frozen repository.
    # A CLI flag, environment value, fabricated decision JSON or self-computed
    # hash is not approval. Future reviewed adapter must bind actual registration.
    raise PermissionError("REGISTERED training blocked: full G0 adoption and candidate registration absent")

def train_validation(dataset_directory,output_directory):
    # Guard must precede all file access, random generation or numerical fitting.
    _registered_training_admission()
    # Deliberately no post-guard execution until the actual registration adapter
    # and production validation admission service exist. No bypass in this build.
    raise PermissionError("No trusted registered-training execution capability in Wave 6B")

def fixture_arrays():
    # Constructed nonphysical labels; not prescribed train/validation/coverage rows.
    x=np.array([[m,h] for m in (.13,.37,.71) for h in (.33,.47,.57)],dtype=np.float64)
    z=moments(x)
    y=np.ascontiguousarray(z@np.array([[2.,-1.,.5],[-.5,3.,2.]])+[10.,4.,2.])
    return x,y

def development_checks():
    e=verify_environment()
    x,y=fixture_arrays();original_x=x.copy();original_y=y.copy()
    net,xs,ys,p,liberr,nperr=fit_network(x,y)
    reg=fit_regression(x,y)
    require(np.array_equal(x,original_x) and np.array_equal(y,original_y),"fit input mutated")
    require(close(reg.weights,np.array([[2.,-1.,.5],[-.5,3.,2.]])),"constructed regression coefficient mismatch")
    require(close(reg.intercept,np.array([10.,4.,2.])),"constructed regression intercept mismatch")
    # A fixture warning is evidence of a blocked optimizer, never silently passed.
    result=dict(schemaId="BL.TRAINING.DEVELOPMENT.1",schemaVersion=VERSION,
        scope="CONSTRUCTED_FIXTURES_ONLY",registeredFit=False,lockedTestStatus="NOT_OPENED",
        modelArtifactWritten=False,environment=e,environmentSha256=sha(canonical_bytes(e)),
        configSha256=sha(canonical_bytes(training_config())),sourceSha256=file_sha(Path(__file__)),
        command=list(sys.argv),fixtureCount=len(x),constructorParameters=len(mlp_config()),
        optimizer=net.optimizer(),fixtureOptimizerAccepted=net.converged,
        scaler=dict(xMean=xs.mean.tolist(),xVariance=xs.variance.tolist(),xScale=xs.scale.tolist(),
                    yMean=ys.mean.tolist(),yVariance=ys.variance.tolist(),yScale=ys.scale.tolist()),
        fixtureForwardParity=dict(maxLibraryError=liberr,maxNumpyError=nperr),
        fixtureGainErrors=gain_summary(p,y),
        regression=dict(rank=reg.rank,singular=reg.singular.tolist(),rankTolerance=reg.rank_tolerance,
                        maxCoefficientError=reg.max_coefficient_error,maxPredictionError=reg.max_prediction_error),
        status="PASS" if net.converged else "FAIL")
    # Exercise exact immutable serialization only in memory, no candidate bytes on disk.
    if net.converged:
        digests={k:sha(("CONSTRUCTED-FIXTURE:"+k).encode()) for k in
                 ("train","validation","testDefinition","coverageDefinition")}
        raw=parameter_bytes(net,xs,ys,digests,result["sourceSha256"],result["configSha256"],result["environmentSha256"])
        result["fixtureSerialization"]=dict(bytes=len(raw),sha256=sha(raw),parameterCount=sum(w.size for w in net.weights)+sum(b.size for b in net.biases))
    else:result["fixtureSerialization"]=None
    return result

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--stage",required=True,choices=["development-check","train-validation"])
    parser.add_argument("--output",required=True,type=Path)
    parser.add_argument("--dataset",type=Path)
    args=parser.parse_args()
    if args.stage=="train-validation":
        train_validation(args.dataset,args.output)
        return 2
    require(args.dataset is None,"fixture stage cannot consume dataset files")
    require(args.output.name=="training-development.json","fixture report filename must be training-development.json")
    result=development_checks()
    args.output.parent.mkdir(parents=True,exist_ok=True)
    with args.output.open("xb") as f:f.write(canonical_bytes(result))
    print(canonical_bytes(result).decode())
    return 0 if result["status"]=="PASS" else 2

if __name__=="__main__":
    raise SystemExit(main())
