# BL-SSOT-05 — AI and Learning-Assisted Control

**Issue:** v0.7.0 | 28 November 2026  
**Status:** v0.10 traceability candidate; G0 OPEN; not adopted; production qualification NOT_RUN
**Authority:** eight owners in Balance_Lab_SSOT_Traceability_v0.10.zip; SSOT-00 v0.8.0, SSOT-01–07 v0.7.0; exact identities in master checklist.
**Profile:** Phase 1 FDP, supervised offline gain prediction, browser inference at 200 Hz controller profile

**Integrated authority note:** Current candidate v0.10; previous revision records and source identities describe historical inputs. Current owner bindings and remaining G0 items are in this issue and the accompanying master checklist. No older owner overrides this suite.

## 0. Ownership and historical evidence

Owns target dataset generation, training and evaluation protocol, learned model representation, inference, admissibility, artifact lifecycle and scientific interpretation. 02 owns actual PID gain target and stability; 01 owns physics and measurement; 03 owns execution; 04 owns experiments and metrics; 06 owns view; 07 owns concrete schemas, dependencies, packaging and deployment. IF-07 connects these owners. No AI path may bypass the common PID execution kernel.

Original deployment archive contains `train.py`, `model.json`, `index.html`, README. Historical `train.py` draws 2500 uniform pairs (mass,height), random 80/20 split seed 73, standardizes training inputs and outputs, fits tanh MLP 16×16 using L-BFGS and continuous gain targets `(G+48.24I,43.2I,11.4I-b)`; JSON stores weights, offsets/scales, MAE, max error, split counts and seed. Browser embeds the parameters. This is real supervised regression, not RL or online adaptation. Positive aspects: training-only scalers, small portable model and held-out gain test. Deficiencies: target no longer matches exact sampled design; no explicit validation partition, physical equivalence grouping, boundary qualification, independent artifact inference checks, admissibility stability gate, comparable simple surrogate or independently frozen nonlinear evaluation. Test gain accuracy alone cannot establish closed-loop performance. Original report and model remain historical and unchanged. No claim the historical model is valid for successor design. References [A1–A3] support ML practice, not the thresholds chosen here.

## 1. Model contract and limits

**BL05-R001 — Capability.** `BL.GAIN.ML.1` is a supervised surrogate of `BL.GAIN.ZOH_PP.1` v1.0.0 (02 R009, scale=1), physical model `BL.PENDULUM.FIXED_PIVOT.1` v1.0.0, sample period 0.005 s, output order Kp,Ki,Kd. One prediction at preflight; fixed for whole run. It receives only known payload mass mp (kg) and position h (m) within [0,.8] × [.3,.6]. No angle, cap, disturbance timing, future truth or hidden optimization input. The learned model does not estimate the load or acquire new skills at runtime. All valid gains enter identical controller realization and sampling. No external API, training in browser, direct actuator policy, reinforcement learning or online gain scheduling. This model is an approximation of a known function, not a physical identification model.

**BL05-R002 — Feature equivalence.** Public feature schema `[mp_kg,h_m]` exactly; validate original pair first, including finite bounds. Canonicalize h=.45 only when mp is exactly zero (including -0 normalized to zero); target is independent of h then. Apply identical canonicalization before dataset deduplication, fitting and inference; preserve actual physical config separately. No clipping/extrapolation of out-of-domain inputs, rounding, unit guessing or arbitrary near-zero snapping. Distinct positive masses remain distinct. Both training and inference must use same feature ordering and transform version `BL.FEATURE.MASS_HEIGHT.1`.

## 2. Predeclared data generation and partition protocol

**BL05-R003 — Synthetic oracle.** For each canonical pair derive I,G,b by 01 and exact sampled gains by 02 R009. Cross-check reference labels with independent SciPy expm and place_poles; require gain agreement <=1e-7 absolute or 1e-8 relative (larger), pole residual <=1e-8. Preserve independent target provenance. No training on simulated response metrics; no real-world data claim. Record full precision pairs, ordered labels, target/physical version and generation script hash. If invalid target, block generation and review; no filtering unfavorable samples.

**BL05-R004 — Data sets.** Use NumPy Generator(PCG64(seed)), independent generators for each set; `uniform([0,.3],[.8,.6], size=(n,2))` binary64 in row-major order. Train: 2000 draws seed 73, plus boundary anchors (mp=.8, h=.3,.45,.6), (mp=.2,.4,.6 at h=.3 and .6), and canonical zero pair (0,.45): 2010 rows. Validation: 400 draws seed 74. Test: 500 draws seed 75. Do not generate or read the 500 locked test rows or their labels until the candidate parameter hash, training and validation reports and acceptance decision are frozen. Before that point record only the protocol definition (algorithm, seed, count, bounds, target and version), never the test-row hash. Generate and check disjointness at the locked stage; a collision blocks the candidate rather than silently modifying any partition. Boundaries: coverage grid 17×7 from 02 (`m=i*.05`, `h=.3+j*.05`, i=0..16,j=0..6), exact domain edges set explicitly to .8/.6; canonical zero pair repeated for physical coverage but only one independent equivalence group; any overlaps with training anchors labeled coverage, not independent test. Also test one-sided near-boundary and invalid inputs separately. Train/validation/test random rows must be disjoint under canonical feature identity (exact binary64 pair normalized zero); if collision occurs fail generation, revise/version seed protocol rather than silently dropping data. Boundary anchors not in random holdouts; train-only anchor group not represented as novel test. 04 fixed design evaluation grid and random closed-loop set (first 64 test rows) are not optimization data. Record row IDs, count, seed, hashes, role and canonical pair for each partition when generated; independent data files retained in actual qualification evidence, never included in the public participant bundle. Before test generation retain the test-definition digest only. No pseudo-random runtime sensor noise.

**BL05-R005 — Leakage prevention.** Fit all preprocessing and model parameters on train only. Validation evaluates acceptance before locking artifact; no hyperparameter selection in this fixed Phase 1 profile. Freeze model hash, training logs and validation outcomes before opening test labels for evaluation. Test is a one-time qualification partition for the registered candidate, not feedback for tuning. If failure, report it, revise model specification and register new independent test seed and new closed-loop random set with 04 change control; previous test becomes diagnostic. Classical nonlinear benchmark conditions are also held out from model selection. Retraining with same data for reproducibility is not new evidence. Explicitly distinguish boundary coverage, independent random test and closed-loop matched scenarios. [A1,A3]

## 3. Model architecture and training

**BL05-R006 — Preprocessing.** Fit StandardScaler independently on canonical train X and gain Y, using population variance (ddof=0), binary64; means and positive finite scales serialized. Reject zero/nonfinite variance for release training rather than accepting a silent constant-feature transformation. xnorm=(x-muX)/sigmaX; inverse output y=muY+sigmaY*ynorm. No fit on validation/test. Gain scaling is per component; preserve physical units. No normalization to user-slider percentages.

**BL05-R007 — Fixed MLP training profile.** Use scikit-learn MLPRegressor, architecture 2→16→16→3, tanh hidden activations, linear output, squared-error regression, L-BFGS solver, alpha=1e-4, max_iter=3000, max_fun=30000, tol=1e-10, random_state=73, early_stopping=False, warm_start=False, shuffle=True (not stochastic minibatching for L-BFGS); set loss="squared_error", activation="tanh", solver="lbfgs", hidden_layer_sizes=(16,16), batch_size="auto", learning_rate="constant", learning_rate_init=.001, power_t=.5, verbose=False, momentum=.9, nesterovs_momentum=True, validation_fraction=.1, beta_1=.9, beta_2=.999, epsilon=1e-8, n_iter_no_change=10; these inactive/default parameters are recorded for the pinned library. Verify constructor signature at dependency preflight; unsupported options block compatibility rather than silently change objective. One training attempt per registered configuration; no selecting best test outcome. Objective is normalized squared error plus library L2 weight penalty; record library-defined loss, n_iter, optimizer warnings, convergence state and actual environment. Pin library versions and CPU/BLAS thread count=1; exact re-training weights only required in same pinned environment when deterministic; otherwise inference/metric equivalence with distinct hash. Convergence warning is a disclosed candidate blocker until independently reviewed and resolved through versioned protocol; no silent success if max iteration/function limit. No training on physical time histories or reinforcement reward. scikit-learn docs [A2] describe the solver; project settings are chosen to approximate a smooth low-dimensional map.

**BL05-R008 — Simple non-neural surrogate.** Fit ordinary least squares multioutput linear regression with intercept on raw physical features `[mp*h, mp*h*h]`, training rows only. These features express payload moment and inertia contribution; do not fit on true test gains. Use rank-revealing least squares, reject rank loss, preserve coefficient units, intercept and feature schema. It is a diagnostic comparator, not a fourth or fifth user-facing controller by default. It receives the same two inputs and uses the same gain bounds, local analysis and PID kernel if run. Compare accuracy, closed-loop outcomes, artifact size and inference time (same environment with declared measurement protocol). The continuous design is exactly affine in these moment features; exact sampled design need not be, so report actual evidence without claiming neural complexity is necessary. Exact analytical scheduler remains the principal reference, not a learned model.

## 4. Artifact and inference contract

**BL05-R009 — Logical artifact.** JSON data only, no pickle, Python executable object, dynamic JavaScript, unsafe expression or remote model fetch. Required: artifact schema/version, source/model/target/feature IDs, model profile, Ts, scale, feature and gain names/order/units, validated domain, canonicalization rule, x/y means and positive scales, layer shapes `[2,16],[16,16],[16,3]`, corresponding biases `[16],[16],[3]`, activation identities tanh/tanh/identity, finite binary64 weights, training partition hashes, code and config hashes, environment and dependency versions, seed, optimizer state, validation/test/coverage/closed-loop reports in detached manifest, not embedded in frozen parameter JSON, and immutable raw parameter hash. The detached candidate manifest has null hashes for unopened test/closed-loop reports, approvalDecisionId=null; an approved manifest must have every required report hash and an explicit approval decision. Parameter hash remains unchanged throughout validation/test and approval. Separate candidate and adopted artifact identities; test evidence can be attached after weight hash frozen without mutating parameter payload. 07 defines canonical serialization, detached evidence hash and size limits. No NaN/Infinity, duplicate keys, unexpected fields or arbitrary dimensions; enforce exact shapes and schema at load. Any hash mismatch blocks ML. Model data shipped as static local asset/bundled resource; browser cannot upload custom models in Phase 1.

**BL05-R010 — Forward inference.** For row-vector normalized x, for layers l=0,1,2 compute `v_j=b_l[j]+sum_i a_i*W_l[i][j]` in declared ascending order; tanh for l=0,1, identity for l=2. Denormalize using y scales and means. All numeric intermediates checked finite; no rounding before controller use. Source code must not call analytical gain target and relabel its output as MLP. Use `Math.tanh` or qualified equivalent; no Float32 quantization. Independently test against scikit-learn predict and plain NumPy oracle, across random, anchors and boundary. Inference parity max component absolute error <=1e-9 or relative <=1e-10 (larger); include orientation/transpose fixture and intentional corrupt shape tests. Artifacts are trusted build-time data subject to integrity check, not user executable content.

**BL05-R011 — Runtime admissibility.** Sequence: validate physical configuration and canonical feature domain; verify approved artifact hash/profile/target/Ts (CI-only candidate adapter under §13 excepted); infer once; finite/bounds per 02; recompute local sampled stability of actual predicted gains via 02 (STABLE required, not BOUNDARY); require an available continuous analysis as well (see §12, continuous label is not the sampled stability predicate); only then freeze gains. If any check fails reject with explicit ML_REJECTED and reason (unsupported period, out-of-domain, artifact incompatible/invalid, nonfinite, gain out of bounds, local stability unavailable/unstable/boundary). Do not clamp gains, auto-switch controller or hide lane. No fallback in Phase 1. No online comparison with target to select/correct predicted gains; actual scheduled target is independently available as another lane and for evaluation, not inference patch. If local test passes it only establishes local linear stability, not physical safety, robustness or recovery. All preflight failures separate from threshold outcomes. Runtime use of exact plant for stability is disclosed: this is not a model-free controller.

**BL05-R012 — Explainability.** Expose actual features, target identity, predicted Kp/Ki/Kd, source/artifact version, gain comparison to exact scheduler if selected, model validity domain, inference status, local poles and limits. Explain training/inference distinction, synthetic labels, and absence of continuous learning. Display 2→16→16→3 schematic accurately or label omitted nodes. Show actually measured validation metrics with units/partition, not a generic 'AI accuracy' percentage. No marketing claim that AI beats PID, is more robust, saves electrical energy or replaces control theory without evidence. Rejection must be visible; no fake predicted trajectory. 06 uses same numerical data and no independent calculations beyond presentation conversion.

## 5. Predeclared model qualification gates

**BL05-R013 — Gain approximation criteria.** Evaluate each partition independently with per-output MAE, RMSE, maximum absolute error, median and p95 absolute error; also normalized relative error `abs(pred-target)/max(abs(target),1e-12)` for these strictly positive release labels. No pooling raw gain units across outputs. Report all errors including boundary and rejects, with counts. On validation (400) and locked random test (500), require each output mean relative absolute error <=0.005 and max relative error <=0.03. Same max relative threshold on 119 boundary/coverage rows, including canonical zero. Each row must pass R011 admissibility for the actual plant; zero-mass predictions exactly invariant across valid h due to canonicalization. Baseline simple regression reported with same metrics and predicate outcomes for diagnostic comparison (failure of a diagnostic predicate is not by itself a release failure; missing diagnostic evidence is), no requirement MLP beats it. Do not infer a continuous-domain bound from finite tests. Explicitly check just-inside domain values (nextafter), outside values and invalid types; no silent extrapolation. Thresholds are candidate engineering acceptance targets, not statistically derived confidence bounds.

**BL05-R014 — Closed-loop qualification.** Execute SSOT-04 R013 on frozen model and exact scheduler using common PID, same sample/solver and identical physical cases. All outcomes, metrics and rejections retained. Require stated paired acceptance under SSOT-04 R013 (no additional failures/nonrecovery/nonsettling and defined error/time differences; report improvements, do not reject solely for improvement). Gain accuracy, local stability and actual nonlinear metrics are separate gates; all must pass. Simple surrogate and strong fixed comparator are required interpretive baselines; do not hide if they equal or exceed MLP. Full G3 requires 04/03 production runtime, independent numerical tests and browser parity, not author-level Python screening. No model release on gain-only results. A failed metric requires documented diagnosis and versioned revision, not threshold changes to match observed results.

**BL05-R015 — Resource and performance.** Model has 371 trainable parameters (2*16+16+16*16+16+16*3+3=371). Inference is bounded by fixed sizes; no GPU or server needed. Measure artifact bytes and warm/cold inference latency on 07 declared devices, with same methodology for simple surrogate and exact scheduler. Report median/p95 and repetitions; no speedup claim from theoretical complexity. Threading, memory and page responsiveness limits owned by 07. Reject oversized/corrupt artifacts before allocation. No training task inside participant session.

**BL05-R016 — Lifecycle and reproducibility.** Version independently model parameters, target, feature schema, dataset generator, training configuration, dependencies and qualification results. Artifact manifest binds all. Retraining or any change to target, features, physical parameters, Ts, controller realization or acceptance metrics invalidates affected approval and requires compatibility review and requalification. Use same approved model hash across website and offline build. Preserve previous model and evidence; never silently replace model on same URL/build identifier. Record actual training commands, logs and failure reasons. Author checks are not an approved artifact; no shipped successor weights until G0 and implementation qualification. No reuse of prior continuous model as current learned source.

## 6. Required independent verification

**BL05-R017 — Acceptance definitions.** All tests below are required. Selected historical authoring checks do not count as product qualification.

| ID | Required result |
|---|---|
| AI-T01 | Historical artifact incompatible with new target; reject mismatched model/version/Ts |
| AI-T02 | independent target oracle and gain residual for each data row, version match |
| AI-T03 | seeded partition regeneration, exact row counts and no canonical overlaps, coverage labels; test generator/labels inaccessible before freeze, post-freeze actual test-row digest |
| AI-T04 | scaler train-only fit, finite positive scales, no leakage |
| AI-T05 | fixed training config, convergence status and artifact freeze before test |
| AI-T06 | exact shape/parameter count, schema/hash, malformed and oversized artifact rejection; candidate null report hashes allowed only before respective stage, approved manifest complete, parameter hash unchanged |
| AI-T07 | NumPy/scikit-learn/TypeScript forward parity on all held-out and coverage rows |
| AI-T08 | layer orientation, normalization/denormalization, tanh and identity fixtures |
| AI-T09 | finite gain bounds and local stability accepted on each qualified row |
| AI-T10 | invalid type, negative/outside/nonfinite payload, h, wrong units/period, no extrapolation |
| AI-T11 | zero payload exact prediction invariance; near-zero not snapped |
| AI-T12 | deliberately unstable/boundary predicted gains rejected, no hidden fallback |
| AI-T13 | validation/test/coverage gain errors meet R013, complete per-output records |
| AI-T14 | simpler regression fit and comparison, same feature information, report unfavorable results |
| AI-T15 | 04 matched closed-loop study and acceptance incl. saturation/failure |
| AI-T16 | same gains and settings → same trace regardless of gain source |
| AI-T17 | provenance and reproducible model rebuild, inference parity across supported browsers |
| AI-T18 | no runtime training/API, no unsupported online adaptation claims; rejection visible |
| AI-T19 | artifact integrity and offline load, measured inference latency and resource limits |
| AI-T20 | regression after target/profile/version change; prevent stale model activation |

## 7. Interfaces and extension boundaries

**BL05-R018 — Ownership and extension.** IF-01/02: consume known model identity/config, no estimated sensor claims; IF-03: exact target and common execution; IF-07: artifact, validation and predicted immutable gains; IF-04/06: preflight/provenance and paired experimental results; 06 presents; 07 serializes, pins dependencies and packages. R001–003 trace BL00-R007/008/013 and A01; R004–008 trace R013/017 and A02; R009–012 trace R011/013/015/016; R013–015 trace R008/013/017; R016–018 trace R014/018. Phase 2 may investigate noisy/unknown dynamics, online system identification, adaptive scheduling, residual learning, RL and sim-to-real only after separately owned physical model, action/observation, training, stability/safety and experiment contracts. No implied Phase 2 implementation.

Candidate decisions (elaborated in §§8–17): exact discrete surrogate, canonical zero-payload rule, frozen split, fixed MLP and simple physics-feature comparator, preflight rejection, gain and closed-loop acceptance. Remaining: final G0 adoption and cloud toolchain resolution; trained release artifact and executed full qualification. No production code generation or release authorization.

References (search excerpts verified 28 November 2026): [A1] scikit-learn common pitfalls, https://scikit-learn.org/stable/common_pitfalls.html ; [A2] MLPRegressor reference, https://scikit-learn.org/stable/modules/generated/sklearn.neural_network.MLPRegressor.html ; [A3] cross-validation and held-out test practice, https://scikit-learn.org/stable/modules/cross_validation.html . These are method references, not certification of this candidate.


## 8. Hardening record and normative interpretation

Parent archive SHA-256: `ab2d122a1a7e7c679dae696c3a2e2236ffbdd0d7a2c67e5cf2c4d51f4b6c87ed`. Parent owner file SHA-256: `6c0d22a468bcaaeb2a5797211a92f4a7069f06b1dc4101f50697c05ebfe2e06c`. Staged upstream owner identities (raw bytes):

- `BL_SSOT_00_MASTER_GOVERNANCE.md`: `c1e1a524e6866909e16f613cdb789ea4cfc2d5dd9ef8159f15720632b6655077`
- `BL_SSOT_01_PHYSICAL_SYSTEM.md`: `4c40cb55a5d50623e1579e56966d758b299e8d780f8af8c48654a34381683025`
- `BL_SSOT_02_PID_CLASSICAL_CONTROL.md`: `ada30b580947179d32d82167f3deee4295ba6d36df7c789e3620d9674091b653`
- `BL_SSOT_03_SIMULATION_RUNTIME.md`: `aa3b93a817331b0fa892d5e538eaf8e72ecb8ac874dddd916566545d99c4c0a2`
- `BL_SSOT_04_EXPERIMENTS_EVIDENCE.md`: `5f9d27b8dc266fa1abd9fdd1e5da9247aefd4ea92bc4963cb8172726fb5828a9`

Sections 0–7 preserve the parent obligations; §§8–17 resolve and elaborate them, not create a second profile. If a material discrepancy remains, stop adoption and reconcile in the owning text, not by choosing a convenient interpretation. All SHALL statements are staged until G0. No test data are generated by this document review; no learned candidate is fitted. The authoring checks in §16 use constructed mathematical fixtures only. All eighteen requirement IDs and twenty test IDs are retained. This document is self-contained for its owner domain; the exact plant, controller, solver and metrics remain owned by 01–04.

| Finding | Resolution in this revision |
|---|---|
| AI-F01 Training labels vs historical continuous design | Exact sampled target, independent per-row reference and residual |
| AI-F02 Physical equivalence vs row identity | Canonical zero mass with separate original configuration; exact binary64 key |
| AI-F03 Boundary ordering and leakage | Exact generation order, separate roles, collisions fail |
| AI-F04 Public seed vs inaccessible test | Procedural separation, no claim of cryptographic secrecy |
| AI-F05 Zero-mass feature discontinuity | One-sided diagnostics and explicit prohibition of continuity claims |
| AI-F06 Fit, optimizer and convergence | Full constructor, single fit, environment and warning disposition |
| AI-F07 Regression comparator ambiguity | Explicit raw moment features, coefficient orientation and rank checks |
| AI-F08 Candidate manifest vs release artifact | Separate immutable parameter bytes, evidence states and CI-only capability |
| AI-F09 Inference arithmetic and invalid payload | Deterministic ordering, shape and finite checks, no fallback |
| AI-F10 Continuous analysis unavailable | Conservative reject aligned with 02 §15 |
| AI-F11 Metric denominator and rejection | Row-level raw errors, null/status and full accounting; no survivor-only pass |
| AI-F12 Improved outcome vs target fidelity | Apply 04 R013/§11.4 symmetric fidelity, separate status improvement |
| AI-F13 Evidence integrity vs authenticity | Hash binding plus authorized workflow and approval |
| AI-F14 Timing and performance comparisons | Same scope, device, repetitions, warm/cold distinctions |
| AI-F15 Future change impact | Explicit invalidation and no test-guided retries |

## 9. Exact feature and label contract (R001–R003)

### 9.1 Purpose and information boundary

The function learned is a deterministic two-variable mathematical mapping `g(mp,h) = K_ZOH(plant(mp,h), Ts=0.005, scale=1)`. The problem is supervised multioutput regression, not dynamic system identification, learning a control policy or learning a time-series model. The network does not optimize the actual nonlinear experiment. In particular, minimizing normalized gain errors is not equivalent to minimizing RMS angle, recovery time or electrical consumption; the independent closed-loop gate is essential. Exact scheduled design is available without the MLP. A learned surrogate is valuable here as a transparent example of offline learning, approximation, deployment and qualification, even if the simpler linear regression performs better. Do not assert computational superiority without measurement.

| Field | Logical value and unit |
|---|---|
| sourceId | BL.GAIN.ML.1 |
| physicalModelId / version | BL.PENDULUM.FIXED_PIVOT.1 / 1.0.0 |
| targetId / version | BL.GAIN.ZOH_PP.1 / 1.0.0 |
| featureId / version | BL.FEATURE.MASS_HEIGHT.1 / 1.0.0 |
| tsUs | integer 5000 exactly |
| scale | 1 exactly |
| featureNames / featureUnits | ["mp_kg","h_m"] / ["kg","m"] |
| gainNames / gainUnits | ["Kp","Ki","Kd"] / ["N·m/rad","N·m/(rad·s)","N·m·s/rad"] |
| domain | mpMinKg=0, mpMaxKg=0.8, hMinM=0.3, hMaxM=0.6, inclusive |
| zeroPayloadCanonicalHM | 0.45 |

These spellings are proposed exact wire values for 07 R009; reconcile units with its shared unit registry before adoption. Values in computational interfaces are SI binary64, not localized strings. The plant configuration validated by 01 is immutable; derive feature pair only from its payload mass and position, not from UI text, slider position, derived angle or disturbance. No conversion from unknown units. No user-supplied resolved gain triple, normalization override or candidate artifact path. The preflight caller may know the complete experiment but shall not pass extraneous experimental settings into the feature/inference routine. The independent stability check uses the actual validated plant, not a different design plant. The exact scheduled target may run separately for evaluation or comparison, but is not called inside inference to adjust weights, gains, acceptability by gain error, or to supply a fallback.

### 9.2 Canonicalization and exact identity

Validate both raw coordinates before canonicalization, including height when mass is zero. Accept only finite binary64 numeric primitive values, no Boolean, strings, arrays, missing values, boxed numbers or coercion. Domain comparisons use the specified binary64 literal bounds inclusive; do not use an epsilon outside the domain. Canonicalize signed zero to +0 for mass. Height becomes the binary64 literal .45 if and only if canonical mass equals zero; otherwise unchanged. Never round to the coverage grid. Return a new immutable ordered pair. An imported or untrusted parameter artifact must not define its own canonicalization, bounds or ordering; compare metadata with compiled profile and use the implementation of the fixed feature contract.

```
canonical(mp,h):
    require finite number(mp), finite number(h)
    require 0 <= mp <= 0.8 and 0.3 <= h <= 0.6
    if mp == 0: return (+0, 0.45)
    return (mp,h)
```

Within the data pipeline use exact normalized binary64 bit keys (big-endian IEEE 754 64-bit representation, concatenated 16 bytes for mp and h). Hex form uses 32 lowercase hex digits. This is equality of features as supplied to the algorithm, not a hash-based probability of equivalence. Distinct positive masses, including minimum positive subnormal when admitted, are distinct keys even if downstream products underflow or target gains coincide after floating-point evaluation. Do not infer that the learned map is injective. The row retains original physical pair, canonical pair, role and ID, with labels and predicted gain order separate. Distinct physical height at zero mass is preserved for rendering/experimental case provenance but contributes one canonical feature group. Canonical zero-height substitution is not applied to the actual plant or rendered payload placement. Do not use equality of rounded decimal display or of label triples as deduplication.

The physical target depends on the two combinations `mp*h` and `mp*h*h`. At zero mass it is independent of height. The network uses raw canonical mass and height, so its value at exactly zero is height invariant by construction; as mp approaches zero from above, its noncanonical height input may produce a different limit. This is a potential feature-map discontinuity, not a physical phenomenon or an example of adaptation. Report it explicitly. Coverage includes all zero-height cases; they are correlated duplicates and not seven independent examples. Add one-sided diagnostics at positive nextafter(0,+inf), 1e-12 and 1e-6 kg for each of seven grid heights, with actual target, prediction, admissibility and difference from zero prediction recorded. These are diagnostic boundary cases, not a new independent random test or a new optimization dataset. Require valid-domain handling, finite output and normal admissibility; record gain-error and jump magnitudes, do not invent a continuity guarantee or an extra accuracy threshold. If evidence exposes an unacceptable defect, revise profile under change control rather than snap small masses to zero or fit on these qualification cases. Feature canonicalization is a declared modelling choice; any alternative requires requalification.

### 9.3 Exact target and independent label oracle

Use plant coefficients from SSOT-01 `I=.12+mp*h*h`, `G=9.81*(.3+mp*h)`, `b=.08` in the prescribed operation grouping. For the independent reference use `A=[[0,1],[G/I,-b/I]], B=[[0],[1/I]]`. Form the 3x3 block matrix with A and B in the top blocks, zero bottom row. Compute its exponential multiplied by Ts using SciPy `expm`. Extract `Ad` and `Bd` from upper blocks. Augment with error integral z (not torque-state xI) using `Aa=[[Ad00,Ad01,0],[Ad10,Ad11,0],[-Ts,0,1]]`, `Ba=[Bd0,Bd1,0]^T`. Desired continuous poles `[-1.2,-5.1+sqrt(9.99)j,-5.1-sqrt(9.99)j]`; desired discrete poles exp(Ts*s). Use `place_poles(Aa,Ba,poles)` single input; convert feedback vector [Kp,Kd,-Ki] to [Kp,Ki,Kd]. Cross-check against 02 coefficient matching (scaled root calculation and independent numerical implementation); reference code must not just call candidate design function. For each generated row compare each gain component with `abs(a-b)<=max(1e-7,1e-8*abs(b))`, where b independent reference. Match pole multiset under minimum maximum distance across six permutations (for three roots); require <=1e-8. Use exact target labels from the 02-defined deterministic candidate generator after independent agreement; not the average of two algorithms. 07 must bind reference implementation and target generation direction; no approximate formula, learned labels, rounding or stale historical gain file. If either target calculation is unavailable, rank deficient, nonfinite, out of gain bounds, or fails residual, mark entire stage FAILED, retain row and diagnostics, do not remove it or replace with nearest valid point. Cross-check all training, validation, locked test and coverage label rows when respective stages run. Use canonical pair for labels, check actual-plant local analysis independently where applicable. Distinct continuous design teaching gains never accepted as label source.

## 10. Dataset pipeline and leakage control (R004–R005)

### 10.1 Ordering, identities and cardinality

Use a newly initialized `numpy.random.Generator(numpy.random.PCG64(seed))` per random partition. Generate the entire two-column array by one uniform call as in R004; preserve row order, do not generate columns separately, shuffle, sort or reseed. Validate shape, dtype, exact raw bounds, canonical key and positive finite target. Uniform library rounding can in principle hit an upper endpoint; inclusive domain remains valid. A duplicate within or between random partitions, or an overlap with a training anchor, is a protocol failure, not permission to regenerate a replacement row. Train anchors appended after 2000 random rows in this exact order: (.8,.3),(.8,.45),(.8,.6),(.2,.3),(.2,.6),(.4,.3),(.4,.6),(.6,.3),(.6,.6),(0,.45). Check disjointness of all training rows including anchors, validation against training, locked test against both only after lock. Training count 2010, validation 400, test 500. All are intended distinct canonical keys. Actual counts verified on generation, not assumed by cardinality arithmetic. No training/validation splits made by scikit-learn. Anchor rows carry TRAIN_ANCHOR role, random train rows TRAIN_RANDOM; validation VALIDATION_RANDOM and test TEST_RANDOM. Use stable one-based IDs `TRAIN-0001` through `TRAIN-2010`, `VAL-0001` through `VAL-0400`, `TEST-0001` through `TEST-0500`. IDs distinguish partitions, not proof of independence. 07 owns wire representation, exact version and canonical hashing; logical row order fixed here.

Coverage generation follows 02/01: outer mass i=0..16, inner height j=0..6, `m=i*.05`, `h=.3+j*.05`, explicit terminal literals m=.8 and h=.6. Use `COV-Mii-Hjj` (two digit zero-based indices). Keep 119 physical rows; 113 canonical groups (16*7+1). Evaluate each physical row even at zero, retain anchor overlap key and group membership. Exact canonical bit equality identifies actual overlaps; decimal conceptual anchors may differ by one ULP from grid arithmetic (e.g. 3*.05). Report conceptual coverage relationships as well, never call coverage independent. Grid physical count and canonical group count are distinct. Do not replace grid coordinates with rounded decimal for testing. Report raw row counts, unique keys, counts by role, source version and dataset content hash; no test row hash before freeze. Additional one-sided and invalid fixtures not counted in the 119 or 500. Test rows first 64 in original generated order are consumed by SSOT-04 after freeze, not sorted or selected by error. 751 matched cases are 360 primary,135 coverage,256 from 64×4 tuples; not 751 independent plant draws.

### 10.2 Stage capabilities and access discipline

The seed is public in the SSOT; procedural lock is not cryptographic secrecy and does not prevent a malicious actor from reproducing data. Enforce separation by code paths, workflow job dependencies and artifact access restrictions, review actual logs and file access, and require explicit approval of candidate identity before opening test. Never generate test arrays merely to compute a hash for a training run. During G0 authoring do not instantiate the test generator at all. After G0, train entry point accepts only training generator and training artifact; validation entry point accepts candidate and validation set. No label arrays or metric values from independent test or final closed-loop campaigns are available to either. CI qualification stage has read-only frozen candidate and permission to generate test; it cannot train or overwrite weights. No shared mutable model cache or fit-on-import. In a public repo the data must still be held out procedurally; do not claim hidden seed or blind third-party validation. Do not publish private qualification data unless owner authorizes it. Preserve full raw evidence in required CI artifacts/private qualification storage; only appropriate approved model metadata and aggregate reports reach participant site.

Record protocol definition hash over exact approved dataset algorithm/version, seed, ordered anchor list, bounds, counts, feature/target/physical identities, environment lock and row encoding (07 canonical representation). Prior to opening the test, store definition digest only, never a guessed or precomputed content digest. After opening, attach actual test-row digest and independent target cross-check report to the frozen candidate. Recompute train/val content hashes from exact ordered bytes and verify freeze. Test/coverage/closed-loop reports reference candidate parameter hash, protocol hash, build and reference identities. Exact bytes of data and definition are distinct hash domains. Hash is integrity, not proof of blindness, scientific validity or authorized origin.

A failed validation attempt does not open test. A failed post-lock attempt consumes that test partition for selection purposes. Subsequent material changes require a versioned candidate, new independent test seed and new matched random conditions by 04 and approval before use. Never choose seeds based on achieved errors, never silently exclude adverse cases, never tune on primary/coverage or closed-loop outcomes. If an infrastructure interruption occurs, continuation/retry may use identical frozen bytes, identical protocol and test data with original attempt retained and cause documented; no retry due to unfavorable numerical result. If access status cannot be established, treat test as exposed and require revised protocol. Exact deterministic rebuild after qualification checks reproducibility, not a new independent result. None of these stages is authorized merely by authoring this file.

## 11. Training and diagnostic regression (R006–R008)

### 11.1 Preprocessing

Use C-contiguous float64 matrices X(2010,2) and Y(2010,3), row order fixed, no sample weights. Check all finite before any fit. Fit two independent StandardScaler(with_mean=True,with_std=True,copy=True) instances on training arrays only; means, population variances and scales in order. Compute reference mean and centered squared deviations with independent stable summation to compare within max(1e-12 absolute,1e-10 relative); check positive finite `var_` before allowing `scale_` (library may silently replace zero scale by one). Reject if zero variance, nonfinite or mismatch; no fallback to arbitrary scale. On valid training arrays verify `scale_` agrees with sqrt(var_) within same tolerance; no scaler refit on val/test/coverage. Serialize scaler means and scales at full round-trip precision; preserve actual physical config separately. Fit uses normalized Y, so loss and optimization are dimensionless; do not compare loss directly to physical gain MAE. Validate every transformed matrix finite with exact expected shape; no clipping or hidden rounding. Transform formula `(x-mean)/scale` and inverse `mean+scale*v`; do not use reciprocal multiply or different order unless qualified parity.

### 11.2 Registered training attempt

Full constructor is R007; use explicit keyword dictionary with every recorded parameter, not library defaults selected implicitly. scikit-learn MLPRegressor L-BFGS objective is library-defined normalized squared-error with L2 penalty on weights, not biases; implementation details (including multioutput reduction) are pinned to the actual library rather than replacing with an independently guessed objective. Save estimator get_params(deep=False) and compare approved config before and after fit. Fit once on training matrices with `sample_weight=None` (no weights). No warm starts, internal validation selection, manual epoch intervention, hyperparameter search, ensemble or test-driven stopping. Do not supply held-out arrays to fit. For scikit-learn version 1.8.0 constructor observed in authoring environment, all R007 options exist. This is not registry/lock/cloud verification. Require actual dependency-only cloud preflight and lock before G0. Pin interpreter, platform, dependency lock, BLAS provider, threadpool library and actual threads; set OMP_NUM_THREADS, OPENBLAS_NUM_THREADS, MKL_NUM_THREADS, BLIS_NUM_THREADS and VECLIB_MAXIMUM_THREADS to 1 before imports as applicable; verify effective native pools in training and numerical oracle (threadpoolctl). Record actual CPU/platform, package versions, command, source digest and configuration digest. No GPU or nondeterministic distributed optimizer. Seed 73 exactly for library initialization, separate from dataset RNG. Do not promise bitwise repeatability across different hardware/library builds; exact raw parameter hash if identical environment and deterministic behavior, otherwise distinct candidate identity and controlled equivalence/requalification, never replace approved hash silently.

Record actual `n_iter_`, `loss_`, captured warning categories/messages, stop disposition, fitted feature count, output count, layer count and out_activation_. Require n_iter integral within specified bound, finite nonnegative loss, fitted arrays expected shape and finite. `max_fun` and `max_iter` are configured library limits, not proof of convergence. A warning or abnormal optimizer termination, exceeded limits or missing evidence blocks candidate. Absence of ConvergenceWarning alone is not a mathematical certificate of global optimality. Check actual library return and warnings; any unresolved convergence warning requires documented independent review and versioned disposition under R007, cannot be silently reclassified to pass. Do not invent a gradient norm or optimizer status not exposed by library. If additional diagnostics are needed in implementation, 07 shall bind a supported and verified mechanism, not monkeypatch production optimizer or fit twice. Validation gate after fitting is independent of convergence check. No weight selection on validation in this fixed protocol. A failed validation candidate remains failed even if optimizer reports convergence.

### 11.3 Regression baseline

Use same canonical training rows, same raw physical targets, features u=mp*h and v=(mp*h)*h with fixed operation grouping. Fit `LinearRegression(fit_intercept=True,copy_X=True,positive=False)` on dense float64 Xmom and Y, no sample weights; no scalers used for regression. Validate fitted rank_ equals 2 (centered two-column design), singular_ shape two and positive finite; independently compare using centered rank-revealing least squares with intercept reconstruction, coefficient order and independent predictions. Use library rank decision, record singular values and pinned library tolerance; rank loss or disagreement blocks generation of required diagnostic baseline, not permission to substitute a neural prediction. Regression coefficient matrix library shape (3,2), canonical exported form (2,3), intercept (3,), row-vector prediction `intercept[j] + u*W[0,j] + v*W[1,j]` in ascending feature order. Nine coefficients including intercept. Units of each slope = gain units divided by moment feature units (kg·m and kg·m²). No extrapolation, canonicalization identical, same period and target, same finite/bounds/stability preflight for CI-only `BL.GAIN.SIMPLE_REGRESSION.1`. Do not require regression to satisfy MLP accuracy gates for release; report pass/fail of identical numerical predicates, all rejections and valid metrics. Missing diagnostic baseline generation or missing accounting is a qualification blocker. Report raw differences even if simple model outperforms MLP. Neither regression nor MLP is permitted to call exact scheduler at inference time. Training uses true gain labels, not closed-loop response data. The continuous gain map is affine in moments; exact discrete map may be nonlinear. No need to claim neural complexity is intrinsically beneficial.

## 12. Inference, preflight and explainability (R009–R012)

### 12.1 Parameter arrays and inference algorithm

There are 336 connection weights and 35 biases = 371 trainable scalar parameters. Each output component is independent of display units; array axes are input index then output index (scikit-learn coefs_ orientation). Layer table: W0(2,16), b0(16), tanh; W1(16,16), b1(16), tanh; W2(16,3), b2(3), identity. Frozen array metadata exact; reject transposed matrices even if square middle matrix shape cannot detect transpose (parity tests required). xMean/xScale shape 2, yMean/yScale shape 3, scales finite strictly positive. No arbitrary activation string evaluation. Strict check for exact fields, no duplicate keys, unknown fields, non-number, nonfinite or coercion; raw UTF-8 length cap <=131072 bytes per parameter file before parsing, bounded manifest size per 07; parser must detect duplicate keys before JSON.parse silently overwrites. No trailing content; no executable data. Enforce raw-byte hash and profile comparison before inference, no trusting hash declared only inside same file. Deeply freeze/copy arrays and expected identifiers; avoid exposed mutable typed arrays, runtime data reload or model changes between preflight and run. Candidate and public use same exact numeric implementation, different admission capabilities.

```
infer(frozenParams, canonicalPair):
    a = [finite((x[i]-xMean[i])/xScale[i]) for i=0,1]
    for layer in 0,1,2:
        out = new array of known output dimension
        for j ascending:
            s = bias[j]
            for i ascending:
                product = finite(a[i]*weights[i][j])
                s = finite(s+product)
            out[j] = finite(tanh(s) if layer<2 else s)
        a = out
    return [finite(yMean[j]+finite(yScale[j]*a[j])) for j=0,1,2]
```

Bias-first summation is the exact canonical browser order; no in-place layer overwrite or hidden fused multiply-add requirement. Check finite at product, accumulation, normalization subtraction/division and output transform; `finite` fails instead of mapping NaN or Infinity to a number. Tanh finite input may saturate numerically at ±1; this is ordinary activation behavior, not gain clipping. No Float32, integer quantization, output clipping or precision loss through display formatting. Use Math.tanh, test against independently evaluated tanh and NumPy/scikit predict. Normalize exact signed zero where required by shared canonical serialization, not by approximating small values. Compare output per gain to reference `abs(candidate-reference)<=max(1e-9,1e-10*abs(reference))`. All 400 validation, 500 locked test, 119 coverage and anchors, boundary and independent synthetic orientation fixtures, actual supported browser engines. Record max absolute and relative errors by component and row; no averaging away failed parity. Square middle layer transposition fixture must deliberately use nonsymmetric coefficients and asymmetric activations. Include all-zero synthetic network (bias output), basis path fixture, mixed signed dense weights, nonlinear hidden saturating inputs, invalid finite arithmetic overflow, zero and invalid scales, malformed array, wrong activation, exact boundary inputs. Synthetic weights used in tests never shipped or mistaken for release model. Artifact validation can reject malformed/oversized before numerical test; direct low-level fixtures test arithmetic separately.

### 12.2 Deterministic rejection order and provenance

Experiment preflight first validates request and all lanes per 01/04/03; invalid experiment configuration remains a configuration rejection, not a fabricated ML prediction. At learned-gain resolver validate source and exact period, pair (defensive revalidation of physical data), artifact profile/hash and stage admission; infer; finite/bounds per 02; calculate local spectra using actual plant and predicted gains; reject continuous ANALYSIS_UNAVAILABLE or discrete ANALYSIS_UNAVAILABLE; require discrete STABLE. If continuous is computed BOUNDARY or UNSTABLE but discrete is STABLE, preserve both labels, do not conflate the continuous realization with actual sampled stability. Conservative rejection of unavailable continuous analysis aligns with 02 §15 and is staged. Do not demand continuous STABLE as another unstated predicate. No comparison to exact target errors during runtime acceptance. Freeze resolved ordered gains, local reports and provenance on success. Local analysis tolerances and labels exactly 02; no rounding or using neural gain accuracy as a stability guarantee. Classification boundary is rho near 1 per 02; unavailable is not a computed unstable result. All rejections occur before physical integration; atomic comparison preflight prevents partial execution due to rejected learned lane. If actual inference later fails in invalidated environment, no hidden fallback; preserve previous committed evidence per 06. Do not auto-remove ML lane or change sample period.

| Logical reason (wire enum finalized by 07) | Trigger |
|---|---|
| UNSUPPORTED_PERIOD | Ts not exactly 5000 us |
| FEATURE_INVALID | invalid type, nonfinite or out-of-domain physical pair at resolver boundary |
| ARTIFACT_INVALID | malformed schema/shape, invalid numeric metadata, corrupt data or hash mismatch |
| ARTIFACT_INCOMPATIBLE | wrong identity/version/domain/target/profile/source |
| ARTIFACT_NOT_APPROVED | public admission lacks exact approved manifest and release binding |
| INFERENCE_NONFINITE | arithmetic fails after validated input/artifact |
| GAIN_OUT_OF_BOUNDS | finite predicted triple violates any 02 gain bound |
| ANALYSIS_UNAVAILABLE | either required local analysis unavailable |
| SAMPLED_BOUNDARY | discrete label BOUNDARY |
| SAMPLED_UNSTABLE | discrete label UNSTABLE |

Return `ML_REJECTED` with one primary reason in ordered checks (diagnostics may preserve additional observed reasons, not run subsequent inference after failed required predecessor). Qualification regression uses the same conceptual rejection categories with its own source identity, never labels a regression result ML. Expected invalid cases in unit tests pass if exact rejection occurs; a rejection on valid qualification row fails corresponding ML acceptance. Rejected row has no physical trace, metrics or recovery time. May retain safe raw predicted gains if computed, rejected status and local reports if available; never promote to applied gains. No inferred gain triple on artifact/input rejection; no NaN/Infinity in exported evidence. Distinguish an unavailable prediction from a finite rejected prediction. Wire schema owns field names and null policy in 07; no sentinel zero triple. Rejected candidate cannot be used as a fallback to previous weights, classical source, or historical model. Atomic preflight and cancellation follow 03/04. No gain changes while run executes. Reproduction uses exact model hash/version and same resolver; incompatible archives replay existing trace only, not call current model under old identity.

### 12.3 Participant presentation obligations

06 must expose actual raw feature values and units plus canonical pair when different, target identity, actual predicted triple with source status, model/version/approved parameter identity, sample period and declared validity domain; if exact scheduler lane selected display actual analytical values and differences from committed evidence. No chart calculates its own inference or gain target. State that exact known plant is used for local admissibility. Model card should show measured per-output validation/test/coverage summary with sample counts, units, partition roles, gate status and dataset synthetic provenance, not one opaque accuracy percentage. Report missing metrics as unavailable, not 0 or 100%. If user chooses different Ts, maintain draft and show reason; no automatic retuning or period reset. Distinguish training loss (dimensionless), gain error (per gain units), local pole margin and nonlinear evidence. Neural topology figure represents 2 input, 16/16 hidden, 3 output; if nodes omitted label as schematic. Explain synthetic gain labels and no real sensor estimation, no continual learning, no guarantee of nonlinear safety, no electrical consumption claim. A valid learned lane with a fall is not an inference rejection. Improved result is not proof AI exceeds conventional control; show stronger comparator and simple regression in approved evidence/technical explanation, even if regression equals or beats neural. Historical video/prototype not validation of successor.

## 13. Artifact lifecycle, identity and qualification capability (R009,R016)

The 07 R009 parameter schema remains the concrete base. Required identifiers in §9, exact known fields, bounded JSON, full precision values, training provenance, train/validation content hashes and test/coverage definition hashes. Hash raw UTF-8 parameter bytes via SHA-256; use 07 canonical JSON encoding for data objects, independently verify generated file bytes. An actual parameter file contains no self-hash and no future evaluation result. Do not attach validation/test results by editing parameter JSON. Parameter bytes must be frozen before validation is finalized and remain identical through final approval. Detached manifest binds immutable parameter hash, training/config/log identity and successive report hashes. Distinguish staged prevalidation candidate, validation-passed locked candidate, test/coverage evaluated candidate, closed-loop evaluated candidate, parity-verified candidate and approved artifact. Only CANDIDATE or APPROVED are approvalStatus values; finer qualificationStage is the exact 07 stage enum including FAILED. FAILED after fit retains candidate parameter bytes but prohibits promotion; pre-fit failure has no parameter manifest. Failed candidate is terminal for promotion and preserved with failed report. No public candidate exception.

| Stage | Required inputs | Output and permitted next action |
|---|---|---|
| REGISTERED | G0 adopted, exact code/profile/environment/protocol and owner-approved candidate registration | Train permitted; test inaccessible |
| FITTED | one successful registered fit, valid scalers/weights, training evidence | immutable params and hash; CANDIDATE manifest; validation only |
| VALIDATED_LOCKED | validation acceptance, optimizer review resolved, candidate hash/logs and acceptance frozen; no test generation yet | authorized qualification job may open independent test |
| GAIN_EVALUATED | full locked test and coverage row accounting, parity and admissibility/gain gates | candidate CI closed-loop evaluation permitted |
| CLOSED_LOOP_EVALUATED | 04 matched campaign and required comparison evidence | integrated browser and artifact verification |
| VERIFIED | required G3 subchecks including browser parity on exact candidate and qualifying runtime | authorized approval decision may bind all evidence |
| APPROVED | verified evidence and actual approval decision, exact manifest digest | eligible input to integrated G4 release qualification; not itself release |
| FAILED | any mandatory stage failed | no promotion; preserve evidence, versioned revision if necessary |

CI candidate adapter resolves the circular dependency: tests and qualification harness explicitly accept a registered frozen CANDIDATE artifact under a nonparticipant execution capability, verify expected hashes, stage prerequisites and use exact public feature/inference/stability numerical path. Prior to validation the training/validation harness may perform inference and local checks on fitted candidate only in isolated qualification context. Closed-loop adapter requires validation lock and gain qualification. Integrated browser candidate testing may use a private/non-promoted build with conspicuous candidate identity, same numerical engine; approval and final public build checks occur afterward. Separate CI entry point or compile-time dependency boundary, not query param, UI toggle, imported config, environment string from participant or exposed boolean `allowCandidate`. Public resolver accepts only approved artifact matching trusted build binding; public bundle must not contain training entry points, qualification-only adapter or regression request IDs. Candidate browser parity evidence carries exact engine/params hash; changes to engine, weights, parsing or inference invalidate that evidence. After approval verify approved manifest/package binding and public/offline actual load again, no self-referential build hash. G3 approval and G4 integrated release remain separate. No dependency on prior public deployment for G3 parity. No waiver of mandatory feature due to failed model. Record actual authorized approval actor/decision and hashes; do not invent signatures or authorize release in automated fixture.

Manifest evolves by new bytes and new hash each stage; parameter hash remains same. Missing report hash null only while stage not performed; failure report hash may be present but cannot imply pass. A manifest with all nonnull hashes is not enough: verify referenced reports, matching candidate/config/build/protocol and acceptance results, provenance/authorization. Candidate approval binding needs independent inference parity and regression evidence in addition to four baseline report hashes; 07 shall bind these as required report content or explicit detached fields with schema version reconciliation. Approved manifest includes actual approval decision ID, frozen parameter hash and required nonnull report bindings. The approval decision shall bind candidate and verified evidence hashes, not include its own final digest or refer to a future manifest digest (avoid self-reference). Build manifest binds both parameter and approved manifest raw-byte digests plus relevant approved engine/version. Validate exact model metadata against expected profile and actual bytes; runtime no arbitrary model upload, remote API or code execution. JSON hashes do not prove origin if attacker can replace both bytes and expected hash; trust rests on approved build and deployment provenance plus supply chain and access control. No weights embedded in this specification. Maintain required generated evidence in existing release/CI paths, not duplicate audit documents in SSOT delivery.

## 14. Qualification predicates, metrics and performance (R013–R015)

### 14.1 Gain-accuracy accounting

For every row record physical and canonical pair, ordered target/prediction if available, error values and per-stage status, reason, local analysis and artifact identity. Each output j compute error `e=prediction[j]-target[j]`, abs error `a=abs(e)`, squared error `e*e`, relative abs `r=a/max(abs(target[j]),1e-12)`. Require strictly positive finite target components for this profile (zero or negative indicates target/profile discrepancy, do not silently use denominator epsilon to pass). Compute MAE=sum(a)/n, RMSE=sqrt(sum(e²)/n), max abs, median and p95 by exact 04 quantile rule, mean relative absolute and max relative absolute. All reductions deterministic ordered and compensated where applicable. Report separate physical units and relative fractions, not aggregate across Kp,Ki,Kd raw units. No R² as release substitute; if optional report, label and denominator. n is number of actual finite predictions with valid target, separately show planned count, numeric count, admitted count, rejected count, unavailable count and all rows; finite rejected predictions contribute to error metrics but do not count as admitted. If no finite pair, return unavailable/null, not zero. Do not omit invalid rows from gate denominators: for required ML val/test/coverage all rows must have finite predictions and be admitted; any missing row or rejection fails acceptance. For diagnostic regression report both finite predicted error and admitted count, including rejections; not required to meet MLP quality threshold. Use full unrounded errors for decisions, display percent only as presentation. Equality at threshold passes. Numerical nonfinite reduction blocks metric, no overflow silently treated as favorable. No post-hoc weighting or subgroup selection.

| Set | Count | Required ML gate |
|---|---:|---|
| train | 2010 | complete valid labels/fit/provenance, descriptive error; no independent accuracy claim |
| validation | 400 | per-output mean relative absolute <=0.005 and max <=0.03; all rows admitted |
| locked test | 500 | same per-output predicates; all admitted |
| coverage | 119 physical /113 groups | per-output max relative <=0.03 and all admitted; descriptive mean, not an independent random test |
| near-boundary / invalid | explicit adversarial subcases | expected domain behavior and admissibility, report diagnostics; no silent extrapolation |

Report zero-mass invariance exact equality of predictions across valid heights using same canonical pair and same arithmetic. Near-zero positive input is never snapped. Evaluate binary64 immediate neighbors of both h bounds and upper mass, plus zero and below zero; Python np.nextafter fixtures exported to browser as exact round-trip values. For just inside bounds validate canonical key and no alteration, infer/admit and report errors; outside reject even one ULP; invalid types, NaN/Infinity, missing fields, wrong period reject. Test wrong units via incompatible explicit unit schema or impossible range, not claim that numeric value can reveal unknown units. All boundary rows are coverage not unseen random test. No distribution-wide confidence bound based on 500 deterministic pseudorandom pairs; model domain is intended input range, not proof of uniform accuracy/stability. Runtime checks actual sampled local stability for every accepted learned request.

### 14.2 Matched nonlinear acceptance

Execute 04 R013 and hardened §11.4, not an alternative author-level response script. Use exact frozen weights, common controller kernel, physical model, solver/time profile and experimental metrics. 360 primary and 135 coverage at 5ms plus 256 cases from first 64 locked test rows in original order × four specified tuples `(8,1.5,12),(-8,-1.5,12),(25,5,2),(0,0,12)`. 751 matched ML/exact pairs, 1502 results minimum for these two sources; nominal and minimax fixed and regression diagnostic required under 04, reuse exact compatible results only as permitted there. Count source/case identity, report repeated reference runs, preserve all attempts. No additional preflight ML rejection, numerical fault, ambiguous event or required unavailable analysis. Reference full completion implies ML completion; reference SETTLED implies ML SETTLED for eligible INITIAL window, reference RECOVERED implies ML RECOVERED; improvements in status allowed and reported. For both full completion, RMS abs difference <=max(.002 rad,.05*RMS_ref); if both settled or recovered compare corresponding numeric time <=.10s as in 04. A lower ML RMS or faster recovery can still fail symmetric fidelity; status improvements alone not rejected. No compare censored or unavailable time with zero. Physical outcomes, gain approximation and local stability are separate mandatory gates. Report effort and saturation tradeoffs, no electrical claims, no winner by aggregate rank. No selecting representative cases after outcomes as evidence of release qualification; illustrative examples explicitly marked. Diagnostic regression rejection reported and not treated as missing row; missing diagnostic evidence blocks qualification. All planned case rows accounted for, no retry after unfavorable numerical/physical outcome. If failed, versioned revision and independent test/evaluation rules from §10. No threshold adaptation to measured results. Full G3 requires actual 03/04 production reference qualification and supported browser parity, not Python authoring tests.

### 14.3 Inference performance and resources

Network fixed arithmetic counts: 336 multiply/accumulate terms, 35 bias initializations, 32 tanh calls, two input normalizations, three output transforms, plus validation/provenance and local stability calculation. Counts do not determine measured latency. Parameter bytes include metadata; compare exact raw serialized size and compressed distribution contribution separately. Regression has six weight products, three biases plus two moment features; exact scheduler does matrix exp/solve and residual checks. Compare (a) numerical gain computation only, (b) full resolver including validation, local stability and provenance, and (c) cold artifact load/parse/verification separately. No mixing browser inference time with Python training time. Use same device, browser version/build, same representative predeclared input sequence, no network, same timing clock, warm-up and GC conditions documented. Proposed measurement protocol: 20 unmeasured warmup calls per source, 100 timed batches of 100 calls, time each batch using performance.now, divide batch duration by 100; report median/p95 of batch mean latency, not claim individual-call p95. Use deterministic non-locked coverage pairs in cycling order, retain actual results/checksum so compiler cannot eliminate computation; avoid rendering and logging inside timed section. Cold measure 20 independent fresh loads using same device/caching policy; record whether measured bytes already local, include parse/hash/validation and source readiness; no claim device-wide statistical tail. No external API or GPU. All measured environments per 07 and explicit actual devices; no speed advantage inferred from asymptotics. 07 performance limits remain mandatory; these proposed measurement conventions need reconciliation with device/latency requirements before adoption. Browser runtime memory/worker/cancellation scope owned by 07. No repeated inference per physics sample or animation frame.

## 15. Expanded independent verification definitions (R017)

The original AI-T01–AI-T20 registry remains mandatory. The following subchecks determine substantive acceptance and must be mapped to the existing IDs in the final build checklist. Execute negative fixtures with controlled test-only inputs; never mutate approved artifacts to make tests pass. Use independent references where specified. Test fixtures cannot substitute for actual validation/test/coverage data and nonlinear campaigns. An expected rejection is PASS only when the specified reason and absence of physical execution are observed. In the stage before locked test access, held-out subchecks are BLOCKED, not PASS. Test results must bind actual environment, build, model/parameter and protocol identities, data role, input, expected outcome, observed raw output, tolerance and status. For real qualification no row missing or unaccounted, even when expected predicate fails.

| Test ID | Precise cases and required observations |
|---|---|
| AI-T01 | Actual historical model.json from deploy archive lacks exact sampled identity and has continuous labels; reject, regardless of plausible dimensions. Alter target, feature version, model version, gain order, scale and Ts individually; correct valid fixture accepted by appropriate adapter only. No predictor call or trace on incompatible artifact. |
| AI-T02 | For every generated row in each permitted stage, compare exact 02 target with independent expm/place_poles, all three components per R003 and discrete pole-set residual <=1e-8. Check actual zero mass equivalence and exact source/version. Inject target mismatch and rank/nonfinite failure; whole generation fails with row preserved. No test generation during prefreeze. |
| AI-T03 | Train 2010 (2000+10), val 400, locked test 500 in declared generation order. Check exact regeneration in pinned environment, canonical keys and disjointness, collision failure including signed zero, anchor overlap, coverage 119/113, no silent row removal. Verify test access attempts denied before validation lock, no test content digest before lock, frozen definition digest and actual test-row digest afterward. Review workflow and logs; public seed not secrecy. |
| AI-T04 | Recompute train means/population variance and scales independently, verify §11.1 tolerance and output order. Synthetic zero-variance column, invalid scale and nonfinite input fail. Verify no mutation of fitted scalers after val/test inference; no training from partition metadata or observed performance. |
| AI-T05 | Compare exact constructor settings and actual runtime lock/threadpool, single registered fit, no sample weights or hidden split, capture actual warnings/loss/iterations. Forced failed or nonconvergent fixture cannot advance without authorized versioned review. Validate immutable parameter digest before and after validation and test opening; unauthorized training after lock fails. |
| AI-T06 | Strict parameter schema 371 weights+biases, separate 10 normalization scalars; exact fields, axes, activations, metadata and cap. Reject raw byte over 131072, malformed UTF-8, duplicate/unknown key, extra layer, transpose shape, nonfinite, Boolean, zero scale, hash mismatch, truncated bytes. Valid candidate accepted only by correct CI stage adapter. Approved with null/wrong reports or absent approval rejected; actual report content/identity checked by build. Mutation of detached manifest changes manifest hash not parameter hash. |
| AI-T07 | Compare actual scalar TypeScript with independent NumPy and scikit predict on every required row and all supported browser engines at max(1e-9 absolute,1e-10 relative) per gain. No aggregate-only pass. Parity includes exact source digest and preprocessing; no candidate approval before browser tests. Test training anchors and additional boundaries, label partitions. |
| AI-T08 | Synthetic path and all-zero network with known normalization and inverse output, nonsymmetric middle layer transpose (same shape), mixed sign weights, saturated tanh, invalid scale and intermediate overflow. Match independent numerical oracle, validate exact order and no hidden analytical call. |
| AI-T09 | For every required ML val/test/coverage row, all predicted gains finite/in bounds, actual plant local reports available, sampled STABLE according to 02. Recompute independently for qualification, retain all numeric diagnostics; a rejected row cannot be counted as admitted. |
| AI-T10 | Test every exact inclusive bound, nextafter immediately inside/outside, zero, negative mass, invalid height even with zero mass, wrong Ts, mismatched unit metadata, missing/non-number, NaN/Infinity. Valid boundaries not clipped/snapped, invalid inputs rejected before inference. Unknown units cannot be inferred from an in-range number. |
| AI-T11 | Same exact zero prediction for all seven valid heights, -0 normalized; original config preserved; 21 one-sided positive-mass cases and neighbor diagnostics, actual canonical input identity, target and prediction errors; no arbitrary continuity claim or snapping. |
| AI-T12 | Test-only parameter arrays producing out-of-bounds gain, finite unstable/boundary local spectra, unavailable discrete or continuous analysis. Distinguish reasons, no fallback, no applied torque or generated trace. Computed continuous boundary/unstable alone not equivalent to sampled unstable. Test exact rejection order including unsupported period and incompatible artifact. |
| AI-T13 | Full per-output train descriptive metrics, validation/test mean relative absolute <=0.005, max <=0.03; coverage max <=0.03, each required row admitted, exact denominator and quantile rule, raw values. Synthetic equality at threshold passes; one row just above fails, missing/rejected row fails even with low survivor-only errors. Validation/test/coverage reports bind correct frozen parameters, no tuning. |
| AI-T14 | Regression on identical train rows with raw moment features and target; rank=2 and actual singular values, independently verify orientation and predictions, no fit on other rows. Report same error predicates, local rejection, closed-loop accounting, size and latency including unfavorable comparison. Regression performance below MLP gate not by itself blocker; missing comparator evidence blocks. No public request accepts its ID. |
| AI-T15 | All 751 matched per-source cases per 04 R013/hardened §11.4, correct first64 locked test order and tuples, identical common settings and candidate hash, actual reference and fixed/regression evidence. Execute case-by-case status implications and symmetric RMS/time tolerance. Include analytical fall/ML completion, inverse case, recovered/not, censored time, better RMS outside tolerance, valid fall vs rejected preflight. Preserve adverse and improved results; no tuning or exclusion. |
| AI-T16 | Identical ordered gains, same config and control/numeric profiles under distinct legal source resolution produce identical engineering trace within 03 parity (same environment deterministic arithmetic); only provenance fields differ. Source identity must not change common kernel, solver, actuator, disturbance or observations. |
| AI-T17 | Reproduce registered training in same pinned environment with frozen dataset identities, verify raw parameter identity when deterministic; distinct rebuild hash follows lifecycle, not silent substitution. Browser parity on candidate and final approved load; actual inference artifact identity, no fabricated metrics. Post-lock reproducibility is not new independent validation. |
| AI-T18 | Static and runtime inspection: no training or network model API in participant bundle; no candidate/diagnostic adapters exposed, no hidden fallback. Actual GUI states show input/model identity, rejection, measured metrics and local limitations; inspect all wording, no online-learning/hardware claim. |
| AI-T19 | Actual approved model raw-byte hash and offline load, parameter size and measured gain-only/full resolver/cold latency on declared devices, compare methods fairly. Inspect network trace; reject corrupt bytes. Respect 07 memory, packaging and responsiveness gates. Distinguish measurement scope. |
| AI-T20 | Change target/feature/physical/version/Ts/parameter/config/manifest/build identities individually, reject incompatible artifact and invalidate affected evidence; changing only detached evidence still changes manifest digest and requires binding check. Unauthorized candidate switch, stale cached model, test-used-as-training and replay under wrong artifact are rejected. |

## 16. Embedded reproducible authoring checks (executed; not product qualification)

The following standalone Python feasibility harness was executed in the current authoring environment with NumPy 2.3.5, SciPy 1.17.0 and scikit-learn 1.8.0. It is intentionally small and independent of the eventual application. No prescribed random train, validation or locked test partition is generated, no successor MLP is fitted, no release weights are exported, and no nonlinear qualification is performed. Constructed polynomial-coefficient matching shares SciPy expm with the direct place_poles reference, so it tests the gain mapping, not an independent implementation of the full matrix exponential algorithm; SSOT-02 owns the latter. The fabricated test arrays are assigned to a scikit-learn estimator solely to exercise predict, not a trained candidate. OLS and scaler tests use artificial four-row numeric arrays unrelated to Balance Lab's data partitions. No claims about MLP gain accuracy, optimization convergence, generalization or actual runtime performance can follow from these tests. These source-level feasibility checks do not replace any mandatory AI-T test.

```python
# Specification feasibility only; no partition generation or model training.
import numpy as np, math, itertools, struct, inspect
from scipy.linalg import expm
from scipy.signal import place_poles
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LinearRegression
import sklearn, scipy

def key(m,h):
    return struct.pack('>dd',*canonical(m,h)).hex()
def canonical(m,h):
    if type(m) not in (float,int) or type(h) not in (float,int): raise ValueError('type')
    if not math.isfinite(m) or not math.isfinite(h) or not (0<=m<=.8 and .3<=h<=.6): raise ValueError('domain')
    return (0.,.45) if m==0 else (float(m),float(h))

def targets(m,h):
    I=.12+(m*h)*h; G=9.81*(.3+m*h); T=.005
    E=expm(T*np.array([[0,1,0],[G/I,-.08/I,1/I],[0,0,0]]))
    A=np.array([[E[0,0],E[0,1],0],[E[1,0],E[1,1],0],[-T,0,1]])
    B=np.array([[E[0,2]],[E[1,2]],[0.]])
    s=np.array([-1.2,complex(-5.1,math.sqrt(9.99)),complex(-5.1,-math.sqrt(9.99))]); p=np.exp(T*s)
    K=place_poles(A,B,p).gain_matrix[0]
    H=(A-np.eye(3))/T; V=B/T
    def c(H):
        a,b,c,d,e,f,g,h,i=H.ravel()
        return np.array([-(a+e+i),(a*e-b*d)+(a*i-c*g)+(e*i-f*h),-(a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g))])
    D=np.column_stack([c(H-V@np.eye(3)[j:j+1,:])-c(H) for j in range(3)])
    r=np.expm1(T*s)/T
    ref=np.poly(r).real[1:]; k=np.linalg.solve(D,ref-c(H))
    err=min(max(abs(z-w) for z,w in zip(np.linalg.eigvals(A-B@k[None,:]),q)) for q in itertools.permutations(p))
    return k[[0,2,1]]*[1,-1,1],K[[0,2,1]]*[1,-1,1],err

def infer(x,W,b,xmu,xs,ymu,ys):
    a=[(float(x[i])-float(xmu[i]))/float(xs[i]) for i in range(2)]
    for l,(w,v) in enumerate(zip(W,b)):
        out=[]
        for j in range(len(v)):
            s=float(v[j])
            for i in range(len(a)):
                s+=a[i]*float(w[i,j])
                assert math.isfinite(s)
            out.append(math.tanh(s) if l<2 else s)
        a=out
    return np.array([float(ymu[j])+float(ys[j])*a[j] for j in range(3)])

grid=[(.8 if i==16 else i*.05,.6 if j==6 else .3+j*.05) for i in range(17) for j in range(7)]
assert len(grid)==119 and len({key(m,h) for m,h in grid})==113
anchors=[(.8,.3),(.8,.45),(.8,.6),(.2,.3),(.2,.6),(.4,.3),(.4,.6),(.6,.3),(.6,.6),(0,.45)]
assert len({key(*p) for p in anchors})==10
near=[(m,h) for m in [math.nextafter(0.,1.),1e-12,1e-6] for h in [p[1] for p in grid[:7]]]
assert len({key(*p) for p in near})==21 and all(key(*p)!=key(0,.45) for p in near)
for p in [(-math.nextafter(0.,1.),.45),(math.nextafter(.8,1.),.45),(0,math.nextafter(.3,0)),(0,math.nextafter(.6,1)),(False,.45),('0',.45),(float('nan'),.45),(0,float('inf'))]:
    try: canonical(*p)
    except ValueError: pass
    else: raise AssertionError(p)
assert key(-0.,.3)==key(0.,.6)
points=grid+near+[(.137,.327),(.713,.573),(.55,.6)]
max_gain=max_pole=0.; min_label=np.full(3,np.inf); max_label=np.full(3,-np.inf)
for m,h in points:
    y,z,e=targets(*canonical(m,h)); max_gain=max(max_gain,float(np.max(np.abs(y-z)))); max_pole=max(max_pole,e)
    assert np.all(np.abs(y-z)<=np.maximum(1e-7,1e-8*np.abs(z))) and e<=1e-8
    assert np.all(y>0) and np.all(y<=[80,120,20]); min_label=np.minimum(min_label,y); max_label=np.maximum(max_label,y)
# Deterministic hand-constructed test arrays, not a fitted model, not any data partition.
shapes=[(2,16),(16,16),(16,3)]
W=[np.sin(np.arange(a*b,dtype=float).reshape(a,b)*.31+.13*l)*.23 for l,(a,b) in enumerate(shapes)]
b=[np.cos(np.arange(n,dtype=float)*.7+.2*l)*.1 for l,n in enumerate((16,16,3))]
xmu=np.array([.4,.45]); xs=np.array([.21,.08]); ymu=np.array([20.,12.,3.]); ys=np.array([4.,3.,.7])
assert sum(w.size for w in W)==336 and sum(v.size for v in b)==35
model=MLPRegressor(hidden_layer_sizes=(16,16),activation='tanh',solver='lbfgs',loss='squared_error')
# Only direct predict API fixture; no fit call.
model.coefs_=W; model.intercepts_=b; model.n_layers_=4; model.n_outputs_=3; model.n_features_in_=2; model.out_activation_='identity'
X=np.array([canonical(*p) for p in points]); xn=(X-xmu)/xs
pred=model.predict(xn)*ys+ymu
np_pred=(np.tanh(np.tanh(xn@W[0]+b[0])@W[1]+b[1])@W[2]+b[2])*ys+ymu
out=np.array([infer(x,W,b,xmu,xs,ymu,ys) for x in X])
err1=float(np.max(abs(out-pred))); err2=float(np.max(abs(out-np_pred)))
assert np.all(abs(out-pred)<=np.maximum(1e-9,1e-10*abs(pred)))
assert np.all(abs(out-np_pred)<=np.maximum(1e-9,1e-10*abs(np_pred)))
Wt=[W[0],W[1].T,W[2]]; trans=np.array([infer(x,Wt,b,xmu,xs,ymu,ys) for x in X]); orientation=float(np.max(abs(out-trans))); assert orientation>1e-5
assert np.array_equal(out[:7],np.broadcast_to(out[0],(7,3)))
# Constructed scaler and OLS fixtures unrelated to prescribed random rows.
F=np.array([[1.,2.],[3.,4.],[5.,8.],[7.,16.]])
sc=StandardScaler().fit(F); mu=np.mean(F,axis=0); scale=np.sqrt(np.mean((F-mu)**2,axis=0)); assert np.allclose(sc.mean_,mu) and np.allclose(sc.scale_,scale)
A=np.array([[2.,-1.,.5],[-.5,3.,2.]]); v=np.array([1.,4.,-2.]); Y=F@A+v
ols=LinearRegression(fit_intercept=True,copy_X=True,positive=False).fit(F,Y); assert ols.rank_==2
ols_err=float(max(np.max(abs(ols.coef_.T-A)),np.max(abs(ols.intercept_-v)))); assert ols_err<1e-10
params=dict(loss='squared_error',activation='tanh',solver='lbfgs',hidden_layer_sizes=(16,16),alpha=1e-4,max_iter=3000,max_fun=30000,tol=1e-10,random_state=73,early_stopping=False,warm_start=False,shuffle=True,batch_size='auto',learning_rate='constant',learning_rate_init=.001,power_t=.5,verbose=False,momentum=.9,nesterovs_momentum=True,validation_fraction=.1,beta_1=.9,beta_2=.999,epsilon=1e-8,n_iter_no_change=10)
assert set(params)==set(inspect.signature(MLPRegressor).parameters)
assert all(MLPRegressor(**params).get_params()[k]==v for k,v in params.items())
print('versions',np.__version__,scipy.__version__,sklearn.__version__)
print('coverage rows/groups',len(grid),len({key(*p) for p in grid}),'near-boundary cases',len(near),'anchor count',len(anchors))
print('oracle cases',len(points),'gain max abs',format(max_gain,'.8g'),'pole max',format(max_pole,'.8g'))
print('label min/max',min_label,max_label)
print('handcrafted forward fixtures',len(points),'scalar-vs-sklearn',format(err1,'.8g'),'scalar-vs-NumPy',format(err2,'.8g'),'transpose mismatch',format(orientation,'.8g'))
print('OLS fixture max error',format(ols_err,'.8g'),'constructor parameter count',len(params))
print('NO successor MLP fit; no train/validation/test random partition generated; no nonlinear qualification')
```

Observed authoring output (exact precision as printed by harness):

```text
versions 2.3.5 1.17.0 1.8.0
coverage rows/groups 119 113 near-boundary cases 21 anchor count 10
oracle cases 143 gain max abs 1.811884e-13 pole max 5.2695751e-15
label min/max [8.60378488 5.04666155 1.27326525] [26.87609482 17.13868777  4.50995578]
handcrafted forward fixtures 143 scalar-vs-sklearn 3.5527137e-15 scalar-vs-NumPy 3.5527137e-15 transpose mismatch 0.41370063
OLS fixture max error 7.1054274e-15 constructor parameter count 24
NO successor MLP fit; no train/validation/test random partition generated; no nonlinear qualification
```

The canonical coverage rows number 119 but only 113 unique feature pairs. The intentionally transposed middle-layer array caused a substantial difference in this fixture even though its shape remained valid. This demonstrates the need for independently computed inference parity, not the accuracy of a real model. All checked target labels positive and bounded in the selected 143 cases. The label min/max printed above describe those selected cases, not guaranteed extrema across the continuous domain. Near-boundary pairs were explicitly constructed without random sampling, not generated from the locked partition. The numerical tests have not executed a complete schema validator, browser engine, local stability guard for actual learned weights or approval workflow. They verify arithmetic and constructor feasibility only.

## 17. Implementation ownership and remaining reconciliation

Use existing manifest paths, no new independent audit documents. This table refines owner duties, not the final executable file graph; 07 must determine real imports, file generation order and dependency-only preflight. Pure inference does not import research, CLI, UI or qualification. Reference code does not consume the candidate's computed gain arrays as an independent oracle. CI may invoke public numeric primitives through its separate admission adapter. Keep test evidence in existing required qualification locations with actual identities and hash bindings, not duplicate narrative reports.

| Existing path | Required responsibility |
|---|---|
| research/reference_control.py | 02 independent ZOH/reference label oracle, no ML fitting |
| research/dataset.py | exact role-specific generation, canonical feature key, deterministic IDs, collision checks, ordered row/protocol hashes and target cross-check; no import-time generation |
| research/train_model.py | registered train-only scaler/MLP and OLS fit, warning capture, frozen parameter export, validation stage and logs; no locked test read |
| research/qualify_model.py | consume frozen candidate, check stage prerequisites, locked test generation after lock, independent predict, gain/coverage/parity report and approval evidence preparation; cannot fit or alter weights |
| research/tests/test_learning.py | fixture, constructor, partition stage, leakage and reference checks |
| models/ml-params.json | generated immutable parameter bytes; no manually invented values |
| models/ml-manifest.json | generated detached candidate/approved binding; no self-hash |
| models/simple-regression.json | generated diagnostic coefficients, target/profile and training provenance, CI only |
| src/ai/features.ts | canonical input pair and domain, no target call |
| src/ai/artifact.ts | exact bounded parse, hashes, compatibility, immutable model representation and trusted stage boundary |
| src/ai/inference.ts | deterministic normalization, fixed-size matrix products, tanh, inverse transform, finite checks; no controller tuning |
| src/ai/gainResolver.ts | preflight admission and actual plant stability, reason codes, immutable resolved gains and provenance; no fallback |
| src/qualification/ai.ts | CI-only adapter, paired studies with 04, regression comparison and evidence accounting |
| tests/unit/ai.test.ts | feature, arithmetic, orientation, artifact and rejection subchecks |
| tests/integration/aiQualification.test.ts | frozen row and closed-loop parity, cross-domain preflight, candidate vs approved rules |
| src/ui/ModelCard.tsx | 06 presentation only, actual approved evidence and model/feature description |

Interface acceptance obligations: IF-01/02 consume actual physical configuration, not measured/estimated payload; IF-03 consumes exact 02 target, gain order, bounds, local classification and common controller; IF-04/05/06 consume validated request and actual trace from 03/04, no reimplementation of metric or outcome; IF-07 binds exact logical artifacts and stages above with concrete 07 schemas; IF-08 receives display evidence without mutating committed state. Changes to physical model, target, Ts, feature ordering or canonicalization require target/data/fit compatibility review, new model qualification and invalidation of stale results where applicable. Changes to training hyperparameters, data protocol or library environment require new candidate identity; exposed test cannot be reused for selection. Changes to numeric inference, local stability or closed-loop metrics require requalification of relevant subchecks, even with unchanged weights. Changes to UI wording need proof that no engineering semantics or artifact admission has changed. Previous approved release may be preserved under 00/07 change rules, never promoted as newly qualified without evidence.

Current owner bindings are §18 and 07 §§12/19; the exact report/worker/schema adversarial feasibility, independent label parity and full root/metric availability edge cases, dependency-only preflight, actual CI access and owner publication/license/adoption remain G0 checks. The underlying architecture, physical scope, target, training hyperparameters, data sizes/seeds and all accuracy/paired thresholds remain unchanged. Failed training or test stages cannot be hidden or retuned against exposed test data. No model fit, test access, production readiness or generalization guarantee has been established.

## 18. Integrated training, approval and report binding (v0.4.0)

SSOT-07 §12 and §19 define the detached parameter/manifest/report wire fields; 05 owns the actual training data, fit, admission, per-row and paired predicates. The authoritative performance protocol is §14.3: 20 warm-up calls, 100 batches of 100, median/p95 of batch-mean latency; 20 fresh cold loads, same devices and timing policy. The prior 07 10-warmup/100 cold-warm single repetitions is superseded. Device responsiveness limits stay in 07 R013; actual measurements and logs required. CandidateSourceDigest binds frozen numerical/training source and resolved toolchain used for candidate, independent of future report/approval bytes. Candidate browser parity may require W8 UI; bind exact browser build and candidateIdentity in parity report, not in pre-lock candidate hash. After fit, frozen parameter bytes cannot change; validation lock before independent test generation; candidate qualification uses CI capability only. FAILED is terminal for that candidate; before-fit failure recorded in CI evidence without fictitious parameter artifact. No preapproval public inference or candidate URL switch. 07 approval object and evidence digest must identify actual actor and decision, not a placeholder ID. Stage progression and all report hashes validated before approved model publication. A test failure never grants access to retraining on the exposed partition; versioned re-registration and independent new evaluation protocol require review. No successor training, random partition generation or locked test access occurred in this consolidation.

## 17. Numerical stability certificate binding (v0.8)

Consume the authoritative 02 §14.1 guarded stability result in every learned gain admissibility path, including private candidate evaluation. An exact/approximate disagreement or exhausted certificate is ANALYSIS_UNAVAILABLE and blocks the learned source; no analytical fallback or change to accuracy thresholds, training protocol, independent test partition or model approval. No training or prescribed partition generation was performed by the numerical feasibility exercise.

## v0.9 binding to report and analysis amendments

Use 04 §17 and 07 §21 for certified timing, cancellation and strict report accounting. Candidate report row projection fixtures are synthetic authoring checks only, not actual gain evaluation or model evidence. No dataset was generated or fitted in this checkpoint. Model/target/partition identity, original acceptance thresholds, candidate freeze and locked-test restrictions unchanged.

## v0.10 execution traceability binding

All original normative requirements and test definitions remain unchanged. Use the master checklist §7 and §9 per-ID routing, 07 §22 subcase evidence and actual prerequisite policy. An aggregate test cannot pass on a subset of its required cases. Prior authoring results are evidence only; no production or approval status inferred.
