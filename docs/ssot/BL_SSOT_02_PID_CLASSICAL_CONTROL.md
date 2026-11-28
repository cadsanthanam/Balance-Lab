# BL-SSOT-02 — PID and Classical Control Engineering

**Issue:** v0.7.0 | 28 November 2026  
**Status:** v0.10 traceability candidate; G0 OPEN; not adopted; production qualification NOT_RUN
**Authority:** eight owners in Balance_Lab_SSOT_Traceability_v0.10.zip; SSOT-00 v0.8.0, SSOT-01–07 v0.7.0; exact identities in master checklist.
**Profile:** Phase 1 FDP; ideal sampled-state, fixed-pivot plant; simulation only

**Integrated authority note:** Current candidate v0.10; previous revision records and source identities describe historical inputs. Current owner bindings and remaining G0 items are in this issue and the accompanying master checklist. No older owner overrides this suite.

## 0. Source basis and ownership

This specification owns the controller law, its state realization, gain selection, stability analysis, classical comparator design and gain target exposed to the AI domain. It does not own plant dynamics, actuator clipping, clock execution, metrics, ML training, UI or concrete serialization. Read with SSOT-01 and SSOT-03. All SHALL clauses are candidate obligations until G0 adoption. Original deployment and PID audit archives are the historical evidence identified by the historical source archive hashes in SSOT-00. The original HTML `simulate` uses measured theta and omega, raw=-Kp*theta+Ki*z-Kd*omega, clipping, and post-command conditional integral update; the historical `analytic` gains use continuous pole placement. The audit proves the nominal design is not an adequate sole comparator. Historical numerical values are not successor results. The current wave does not modify or rerun that historical application.

Reference basis: Åström and Murray, *Feedback Systems*, PID chapter [C1], for derivative action and anti-windup; exact ZOH and state-feedback placement [C2,C3]. The particular gain bounds, desired poles, discrete execution order and finite minimax search below are project design decisions, not recommendations attributed to these sources. Historical author checks use independent SciPy matrix exponential, cont2discrete, place_poles and characteristic coefficient matching. They are not an executed production test suite.

## 1. Control boundary and vocabulary

**BL02-R001 — Control identity.** `BL.CTRL.PID.IDEAL.1` is the sole Phase 1 execution kernel. Reference theta_ref=0 rad throughout a run. Angular rate reference is zero. All gains are constant during each run. Nominal fixed, strong fixed, analytical scheduled, ML scheduled and manual configurations differ only by pre-run gain source. No online retuning, direct RL policy, gain switching, filtered derivative, derivative kick from changing setpoints, actuator lag, observer, physical actuation or wheel control is in scope. P/PI/PD/PID are specializations by exact zero gains, not independent implementations. All four principal gain-source comparison lanes use the same kernel, sampling, anti-windup and observation contracts. The dedicated ANTI_WINDUP comparison deliberately varies only that mode under 04 R002. The reference does not depend on disturbance timing.

**BL02-R002 — Inputs and state.** Consume validated plant identity, exact Ts, gains, anti-windup selection, cap and accepted ideal observation from IF-01/02. Angle and rate are signed radians and rad/s, not degrees. The only persistent controller state is the integral torque contribution xI (N·m) when Ki>0; initialize exactly zero. If Ki=0 there is no integral state, and xI is represented as zero for telemetry only. No hidden historical state, warm start, integral carryover or rounding. For gain design, z=integral(error dt) is a mathematical coordinate related by xI=Ki*z for Ki>0; z is not an additional runtime state.

| Setting | Allowed values / units | Default |
|---|---|---|
| Kp | finite [0,80] N·m/rad | selected by gain source |
| Ki | finite [0,120] N·m/(rad·s) | selected by gain source |
| Kd | finite [0,20] N·m·s/rad | selected by gain source |
| sample period Ts | 0.005, 0.010, 0.025, 0.050 s | 0.005 s (200 Hz) |
| anti-windup | CONDITIONAL, BACK_CALCULATION, NONE | CONDITIONAL |
| tracking time Tt | 0.10 s, fixed for back-calculation | 0.10 s |

These are computational release limits and design choices, not stability guarantees. Manual gains may deliberately be unstable; accept valid bounds and display the stability result, not silently repair. Ki exactly zero disables the integral and all anti-windup updates even in back-calculation. Tt has no effect outside its enabled mode. Reject missing, wrong type, non-finite and incompatible settings at the engine boundary. ML is supported only with the default Ts until separately qualified; other Ts remain available for classical experiments. Reject a four-way comparison with unsupported ML settings before execution, with actionable explanation; do not silently omit a lane. SSOT-06 shall permit an explicitly selected classical-only comparison.

## 2. Exact digital realization

**BL02-R003 — Sample transaction.** At sample k (accepted physical state x_k):

```
e = -theta_k
P = Kp * e
Iterm = xI_k if Ki>0 else 0
D = -Kd * omega_k
raw = P + Iterm + D
actuator = physicalActuator(raw, cap)  # SSOT-01, exact clipping semantics
applied = actuator.appliedNm
```

P, Iterm, D are torques. The derivative is negative measured rate, not a finite difference of noisy angle; ideal angular rate is an explicit modeling assumption. The actuator is the only authority for clipping. All calculations binary64; reject nonfinite intermediate values as numerical fault. Evaluate raw as `(P + Iterm) + D`. Do not clamp xI or raw to cap. A high raw command is not a numerical fault if finite. No controller observes an RK stage or a future sample.

**BL02-R004 — Anti-windup and state update.** For Ki>0 compute q=Ki*e. Conditional integration uses:

- if not clipped, delta=Ts*q;
- if raw>cap and q<0, or raw< -cap and q>0, delta=Ts*q;
- otherwise delta=0.

Equality at the actuator limit is not clipping; the branch follows the physical actuator contract. Back-calculation uses `delta=Ts*(q+(applied-raw)/Tt)`; NONE uses `delta=Ts*q`. `xI_next=xI+delta`. These are explicit Euler controller updates, not continuous integral evaluation at RK stages. Use only actual applied torque; d does not enter the anti-windup feedback. Compute the proposed update once from the same observation/command transaction. Commit it only when a full sample period has executed and another sample could follow; terminal state is not a new controller sample. SSOT-03 specifies interrupted interval attribution. No partial controller update on a terminal fractional interval. When Ki=0 return xI_next=0 and delta=0 in all modes. No bumpless transfer needed because changes only apply to a new run.

**BL02-R005 — Observability.** Each executed command record SHALL expose observation timestamp, theta, omega, error, source/controller IDs, Kp/Ki/Kd, P/I/D, xI_before, raw, actual cap, applied, clipped, atLimit, mode, integration branch, proposed delta and next xI; runtime adds executed duration and whether next state was committed. The sum P+I+D equals raw up to binary64 arithmetic. Plot held command intervals, not a fabricated terminal sample. Controller internal state is distinct from the two physical states. Gain design, execution and analysis modules must be independently callable and testable.

## 3. Continuous design and local stability

**BL02-R006 — Continuous analysis.** For unsaturated ideal feedback, linearize at upright with zero d. With Ki>0 the polynomial is

$$I s^3+(b+K_d)s^2+(K_p-G)s+K_i=0.$$

Equivalently with z-state, theta_dot=omega, omega_dot=((G-Kp)*theta-(b+Kd)*omega+Ki*z)/I, z_dot=-theta. Routh–Hurwitz for a positive leading coefficient: b+Kd>0, Kp-G>0, Ki>0, (b+Kd)(Kp-G)>I*Ki. These conditions are strict. With Ki=0 use the reduced second-order polynomial `I*s²+(b+Kd)*s+Kp-G`, with strict stability iff b+Kd>0 and Kp-G>0. Do not include a fictitious unused integrator pole. P/PI cases follow their actual zero gains. Anti-windup branches coincide with ordinary integration in an open neighborhood of zero torque because cap>=2; the analysis is local, unsaturated, disturbance-free, not a guarantee of recovery or capture under finite disturbances.

**BL02-R007 — Continuous pole-placement option.** Design parameters are alpha=1.2 s^-1, omega_n=6 rad/s, zeta=0.85. Desired polynomial `(s+alpha)*(s²+2*zeta*omega_n*s+omega_n²)` gives coefficients 11.4,48.24,43.2. Gains `(G+48.24 I,43.2 I,11.4 I-b)` in order Kp,Ki,Kd. Default historical nominal at zero payload is (8.7318,5.184,1.288). Preserve as a labeled continuous-design teaching option; it is not the successor ML target and its sampled poles must be calculated for the chosen period. The desired roots are -1.2 and -5.1±j*sqrt(9.99). These numerical poles are declared learning/design settings, not optimal industrial requirements.

## 4. Exact sampled plant and design

**BL02-R008 — Discrete analysis.** Use the exact continuous linearization A and B from SSOT-01 (B is actuator column; the disturbance column is not used here). Let `(Ad,Bzoh)` be the top two rows/blocks of `exp(Ts*[[A,B],[0,0]])` with bottom row zero in the exponent. This uses zero-order hold, not Euler plant discretization or RK4 linear approximation. With Ki>0 and mathematical state `[theta,omega,z]`, form

```
Aa = [[Ad00,Ad01,0], [Ad10,Ad11,0], [-Ts,0,1]]
Ba = [Bzoh0,Bzoh1,0]^T
K  = [Kp,Kd,-Ki]
F  = Aa - Ba*K
```

Equivalently in implemented xI coordinates the top-right column is Bzoh and bottom row is `[-Ts*Ki,0,1]`. Both are similar for Ki>0. For Ki=0 use `F=Ad-Bzoh*[Kp,Kd]`, 2x2. For continuous and discrete stability report eigenvalues (complex pairs), max real part and spectral radius respectively. No numerical analysis result may be fabricated if the calculation fails. Compute the discrete spectrum using the prescribed conditioned algorithm in §§13–14: roots of the characteristic polynomial of `(F-identity)/Ts`, then map to `1+Ts*lambda`; independent oracle uses direct eigenvalues. Compare complex root sets by minimum-cost permutation, not by arbitrary order. Use continuous label STABLE if max real part<-1e-7 s^-1, UNSTABLE if >1e-7 s^-1, otherwise BOUNDARY; discrete label STABLE if rho<1-1e-7, UNSTABLE if rho>1+1e-7, otherwise BOUNDARY. BOUNDARY means numerical/engineering classification near a boundary, not a proof of marginal stability. A solver/linear-algebra error yields ANALYSIS_UNAVAILABLE and blocks an automatically designed gain source. A valid finite classical source (including nominal, continuous or manual) may be locally unstable or near boundary at the actual plant: report this and permit execution, not a silent gain change. If either requested local analysis is unavailable, block every nonmanual public classical source at preflight (distinct from a computed unstable result); a valid manual configuration with unavailable analysis may execute with explicit diagnostic. ML requires an available sampled STABLE report and compatible artifact as in R013; see §15 for unresolved continuous-report handling. ML has the stricter STABLE-only preflight of R013. Display actual values, not just labels.

**BL02-R009 — Exact discrete placement (authoritative target).** `BL.GAIN.ZOH_PP.1`, target design version 1.0.0, uses roots from R007 and desired discrete roots `exp(Ts*s_i)`. For offline strong-fixed candidate generation only, multiply all desired continuous roots by the specified positive scale before exponentiation. Solve `Aa-Ba*K` for the desired polynomial. The production method shall be deterministic coefficient matching in scaled coordinates, as follows:

1. `H0=(Aa-identity)/Ts`, `V=Ba/Ts`, desired scaled roots `r_i=(exp(Ts*s_i)-1)/Ts` (for s=a+ib, use Re r = [expm1(Ts*a)*cos(Ts*b)-2*sin(Ts*b/2)^2]/Ts and Im r=exp(Ts*a)*sin(Ts*b)/Ts; real roots use expm1(Ts*a)/Ts).
2. Define `c(H)` as the coefficients `[c2,c1,c0]` of `det(lambda*identity-H)=lambda³+c2*lambda²+c1*lambda+c0`. Compute from trace, second principal minors and determinant, with a stable double precision method.
3. For unit row `ej`, column j of Dmat is `c(H0-V*ej)-c(H0)`. Rank-one update makes the coefficient vector affine in K. Form target coefficients from the three scaled roots (real conjugate pair); solve `Dmat*K^T=c_target-c(H0)` by pivoted linear solve. Do not invert an unconditioned matrix or accept rank loss.
4. Convert to public order `(Kp,Ki,Kd)=(K[0],-K[2],K[1])`; verify finite gains, independently recomputed F poles and target residual <=1e-8 in discrete root units. For a release source require all gain bounds. During R011 enumeration only, a finite mathematically valid candidate outside the release bounds is ineligible (record reason and continue); a numerical failure is not an out-of-bounds candidate and blocks the artifact until resolved. Reject incompatible/unresolved results. Matrix solve residual and root residual both checked; scaled residual `norm(Dmat*K-rhs,inf) <=1e-10*max(1,norm(rhs,inf))`. No hidden clipping.

Independent oracle uses SciPy expm and place_poles; do not compare the implementation only with itself. Implement the prescribed small-matrix routine; a different dependency or algorithm requires controlled revision and independent parity evidence. The deterministic small-matrix algorithm in §§13–14 refines the existing 07 R014 candidate; 07 shall reconcile the concrete implementation and pins before adoption. This is not a license to use an approximate sampled plant. Reference gains and grids can be independently regenerated from this specification; historical author checks are archived. At Ts=.005 and no payload, approximately (8.603784883,5.046661546,1.273265248); at m=.55,h=.6 approximately (21.165997270,13.359928951,3.498489651). Recompute for each permitted period.

## 5. Gain source registry and fairness

**BL02-R010 — Gain source IDs.**

| Source ID | Deterministic pre-run input | Output rule |
|---|---|---|
| BL.GAIN.NOMINAL.1 | Ts only | R009 at mp=0,h=.6, scale=1 |
| BL.GAIN.FIXED_MINIMAX.1 | Ts only | frozen R011 artifact, not adjusted for actual load |
| BL.GAIN.SCHEDULED.1 | validated mp,h,Ts | R009 at actual mp,h, scale=1 |
| BL.GAIN.ML.1 | validated mp,h, fixed Ts=.005 | SSOT-05 artifact approximating R009 target; common validation |
| BL.GAIN.MANUAL.1 | explicit gains | use validated values as entered |
| BL.GAIN.CONTINUOUS.1 | declared design mp,h | R007; teaching only |

Short aliases in SSOT-04 are documentation labels, not wire values: NOMINAL = BL.GAIN.NOMINAL.1; FIXED_MINIMAX = BL.GAIN.FIXED_MINIMAX.1; SCHEDULED = BL.GAIN.SCHEDULED.1; ML = BL.GAIN.ML.1; MANUAL = BL.GAIN.MANUAL.1; CONTINUOUS = BL.GAIN.CONTINUOUS.1. Qualification-only IDs `BL.GAIN.MIDPOINT_FIXED.1` and `BL.GAIN.SIMPLE_REGRESSION.1` are never accepted from participant requests. SSOT-07 defines distinct internal qualification adapters.

All use R003/R004. No gain source receives d or initial angle/torque cap as a hidden optimization input. Actual plant parameters are known experiment configuration; the fixed comparators deliberately keep gains constant across payloads. Any design changes apply to future runs only. Label nominal design vs historical continuous design separately; historical audit results will not match the new gains.

**BL02-R011 — Strong fixed comparator: finite minimax design.** Freeze the search before evaluation. For each permitted Ts, candidate family is the Cartesian product design mass {0.2,0.4,0.6,0.8} kg, design height {0.45,0.60} m, pole-speed scale {0.75,1,1.25,1.5}; generate 32 candidate gain triples using R009. Design set D consists of mass {0,0.2,0.4,0.6,0.8} × height {0.30,0.45,0.60}; 15 configurations. Retain only finite bounded candidates with `max_D rho <= exp(-0.5*Ts)` (discrete local decay margin). Minimize `max_D rho`. Compare the integer quantization of objective×10^12 rounded to nearest integer (ties to even, explicit implementation, not JavaScript Math.round at ties), then ascending design mass, height, scale. Freeze one candidate artifact per period from the independent design run; runtime never reruns the minimax search. Publish full precision winning gains, raw score, candidate IDs, eligible count, code/data/version/hash. No tuning on evaluation data. If none eligible, block design and revise SSOT rather than silently weaken criterion. This is a finite constrained local-linear minimax search, not a claim of continuous-domain optimality, global nonlinear robust control or H-infinity synthesis. Label UI 'fixed PID — minimax design' until independently qualified; never imply robustness to all disturbances.

**BL02-R012 — Evaluation of fixed comparator.** Hold out interior linear configurations mp={.1,.3,.5,.7}, h={.375,.525}; require every rho<1-1e-7. Additionally evaluate 119 grid points of SSOT-01 including design points; report grid as coverage, not held-out data. Nonlinear design/evaluation protocol belongs to SSOT-04, but mandatory constraints are: use frozen gains, include nominal, midpoint-designed fixed candidate (R009 at .4,.6) and scheduled comparisons, both signs, no-pulse, actuator-limited cases and zero-equilibrium; record failure/nonrecovery counts, saturation, error and effort, never omit failures. Use identical control settings and physical conditions. On the prespecified nonlinear evaluation set, the strong fixed candidate must not have more threshold failures than the nominal comparator, and may not be declared stronger than the midpoint baseline unless comparative results support it. Apply the exact per-period acceptance predicates of 04 R012; if any fails, release review must resolve comparator adequacy explicitly (not tune against the same held-out data); register a new design and independent evaluation set in a revised SSOT. The final report may show unfavorable outcomes. The finite design checks in §18 are only local stability feasibility checks; nonlinear benchmark qualification remains open.

## 6. AI interface, failure semantics and UX

**BL02-R013 — Target identity contract.** SSOT-05 SHALL train against `BL.GAIN.ZOH_PP.1` v1.0.0, Ts=.005, order [Kp,Ki,Kd], features mp kg,h m, physics model BL.PENDULUM.FIXED_PIVOT.1 v1.0.0, target scale=1. At zero mass exact target is h invariant. The predecessor MLP trained continuous targets is incompatible and cannot be reused as the primary release artifact without retraining. Prediction is once before run, not online adaptation. Learned gain acceptance requires finite bound checks, correct target/model/Ts, local sampled stability STABLE, plus stricter SSOT-05 validity tests. Reject invalid/unstable prediction before execution; no hidden replacement with exact scheduler, no claim that rejection is a physical fall. If later fallback is proposed, it requires explicit mode and separate provenance; not Phase 1 default. Same input information and execution kernel for scheduled and ML. The AI is a surrogate of a known mathematical map, not a source of demonstrated superiority by definition.

**BL02-R014 — Failure and preflight.** Distinguish invalid configuration, design failure, prediction rejected, analysis unavailable, and numerical fault during execution. Invalid/rejected runs do not produce ranked physical metrics. Manual unstable gains or saturated but finite commands are not engine faults. Local stability is independent of horizon completion, nonlinear threshold and recovery. No gain adjustment based on an observed run unless user creates a new immutable configuration; preserve old results and trace. Gain display includes source, version, design plant where relevant, Ts, SI units and analysis assumptions. No marketing labels that imply adaptive learning, safety or industrial hardware validation.

## 7. Interface and traceability

| ID | Producer → consumer | Contract |
|---|---|---|
| BL02-IF-A / IF-01/02 | 01 → 02 | validated I,G,b, ideal observations, cap, physical model IDs, actuator feedback |
| BL02-IF-B / IF-03 | gain designer → kernel, 03,05 | immutable ordered gains, design identity, Ts, bounds, admissibility and local poles |
| BL02-IF-C / IF-02/05 | controller → 03 | one sample transaction, proposed integral update, component/actuator trace, no clock mutation |
| BL02-IF-D / IF-06 | controller analysis → 04/06 | local continuous/discrete labels and roots, separate from physical results |
| BL02-IF-E / IF-07 | 02 → 05 | exact target/version/feature domain and rejection contract |
| BL02-IF-F | 02 → 07 | logical ports and validation; concrete types and algorithm candidate in SSOT-07; adoption pending |

**BL02-R015 — Qualification.** Verify independent references before release. Algebra tolerances: max absolute or relative error 1e-10 (larger allowance) for P/I/D, delta and formula fixtures; exact branch outcomes. Gain target agreement with independent SciPy <=1e-7 absolute or 1e-8 relative (larger); root set agreement <=1e-8 discrete, <=1e-6 s^-1 continuous for nondegenerate fixtures; near repeated roots compare polynomial residual and independently agreed boundary classification. R009 residual as specified. Do not classify boundary test by rounded displayed values. Run all 119 configurations at all four periods, both integral state realizations where Ki>0, and independent negative input tests. Independent linear oracle and nonlinear runtime qualification are distinct. Tests below are required definitions; only the specification-level checks expressly identified in §18 have run.

| Test | Expected acceptance |
|---|---|
| CTL-T01 | theta=omega=xI=0: raw, applied, delta zero for any valid gains/modes |
| CTL-T02 | theta=.1, omega=.2, xI=.3, gains 10,5,2: P=-1,I=.3,D=-.4,raw=-1.1, delta=-.0025 at Ts=.005 unsaturated |
| CTL-T03 | raw=-10,cap=4,e=-1,Ki=5,Ts=.005,xI=0: conditional next=0; NONE=-.025; BACK_CALCULATION=.275; mirrored case opposite |
| CTL-T04 | negative clipping with positive q and positive clipping with negative q: integration allowed; at exact cap not clipped |
| CTL-T05 | Ki=0, back-calculation or any other mode, saturated raw: zero integral state/delta; reduced 2x2 poles |
| CTL-T06 | all gains zero: open-loop poles; unstable upright even if trace remains zero |
| CTL-T07 | negative, nonfinite, missing, string, out-of-range gains; invalid Ts or mode: reject |
| CTL-T08 | continuous nominal/loaded formulas and historical candidate root checks; actual sampled classification separately |
| CTL-T09 | exact ZOH via independent scipy.signal.cont2discrete; all grid/periods |
| CTL-T10 | R009 gain/pole parity across 476 grid/period cases and independent interior points |
| CTL-T11 | equivalence of z and xI coordinate roots for Ki>0; reduced cases independently checked |
| CTL-T12 | continuous/discrete stable, unstable, boundary fixtures including Kp=G,Ki=0 root at zero/unit circle |
| CTL-T13 | fixed minimax search exact enumeration, ineligible out-of-bounds candidate vs numerical failure, ties-to-even, manifest, held-out linear checks, no per-run load dependence |
| CTL-T14 | frozen nonlinear benchmark vs nominal/midpoint/scheduled, report all outcomes per 04 |
| CTL-T15 | gain source consistency, zero-mass h invariance for exact scheduler, ML target mismatch rejected |
| CTL-T16 | common kernel produces identical trace if gains/settings identical regardless of source |
| CTL-T17 | component sum and held-command attribution, reset and no terminal phantom command |
| CTL-T18 | deliberately unstable manual run allowed; fault/preflight/physical termination distinct |
| CTL-T19 | unsupported ML Ts or old continuous target rejected without fallback |
| CTL-T20 | saturation and anti-windup comparative scenarios; direction symmetry with signed disturbance |

| Requirement group | Master and historical repair |
|---|---|
| R001–005 | BL00-R006/007/008/009/011; P04–P08/P12 |
| R006–009 | BL00-R010/012; P03 |
| R010–012 | BL00-R008; P01 |
| R013–014 | BL00-R013/014; A01/A02/P02/P13 |
| R015 | BL00-R017; P15 |

## 8. Phase 2 and remaining decisions

**BL02-R016 — Extension boundary.** Filtered derivative adds a state, and any sensor dynamics or actuator lag changes the plant/controller realization. Re-derive exact sampled stability for such profiles. Online gain changes require bumpless transfer, timing and admissibility; RL/MPC/LQR/observer designs require separate algorithms and comparison contracts. No reuse of Phase 1 stability claims for those variants.

Candidate decisions: D02-01 integral torque-state realization; D02-02 exact sampled target and four periods; D02-03 gain bounds and fixed tracking constant; D02-04 finite minimax comparator; D02-05 reject incompatible learned gains; D02-06 stability boundary tolerances. SSOT-04 defines nonlinear evaluation and metric windows; 05 defines learned artifact/admissibility; 06 defines interaction; 07 defines numeric method and software bindings. Remaining G0 conditions are in the consolidated checklist. No automatic claim that this document has been adopted.

## 9. References

- [C1] K.J. Åström and R.M. Murray, *Feedback Systems*, PID Control chapter (author-hosted draft, § anti-windup), https://www.cds.caltech.edu/~murray/books/AM05/pdf/am08-pid_19Jul11.pdf ; search excerpt verified 28 November 2026. Supports PID and back-calculation principles, not the specific project parameters.
- [C2] SciPy `cont2discrete` zero-order-hold method, https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.cont2discrete.html ; documentation search excerpt 28 November 2026.
- [C3] SciPy `place_poles`, A-BK pole assignment, https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.place_poles.html ; documentation search excerpt 28 November 2026. Author checks executed with SciPy 1.17.0; production versions to pin in 07.


## 10. Historical source lineage — Exact revision identity and scope of this hardening

- Lean parent archive: `Balance_Lab_SSOT_Lean_v0.6.zip` SHA-256 `ab2d122a1a7e7c679dae696c3a2e2236ffbdd0d7a2c67e5cf2c4d51f4b6c87ed`.
- Staged SSOT-00: `BL_SSOT_00_MASTER_GOVERNANCE.md` SHA-256 `c1e1a524e6866909e16f613cdb789ea4cfc2d5dd9ef8159f15720632b6655077`.
- Staged SSOT-01: `BL_SSOT_01_PHYSICAL_SYSTEM.md` SHA-256 `4c40cb55a5d50623e1579e56966d758b299e8d780f8af8c48654a34381683025`.
- Parent owner member `BL_SSOT_02_PID_CLASSICAL_CONTROL.md` SHA-256 `499d3ebe206da1caacf17684579894357b00e10890190074f1b8590d647fee55`.

The complete parent text, with identified surgical clarifications, is retained in §§0–9. §§11–19 elaborate the existing R001–R016 and CTL-T01–T20; they do not constitute a second controller profile or a separate acceptance scheme. Read each R clause with its elaboration. An inconsistency discovered in the staged suite blocks adoption, rather than permitting the implementation to choose the convenient interpretation. The numerical routine detailed here is an owner-level refinement of the candidate already described in 07 R014, not a claim that any TypeScript routine has been built. No Phase 2, new runtime sensor, motor model or controller source is authorized. The original 16 requirement IDs, 20 test IDs and six owner interface IDs are retained. The PID audit is historical evidence; no reported Instagram measurements are adopted as fixtures.

## 11. Controller realization, precise ports and transaction semantics (R001–R005)

### 11.1 Information boundary and invariants

The physical model supplies accepted observations in SI. The fixed reference is the upright angle, not an arbitrary step input; a requested reference change is unsupported, not converted to an initial angle. Gains are selected before execution and frozen even if the plant becomes saturated, oscillatory, locally unstable or reaches the failure threshold. No controller reads the upcoming pulse schedule, applied disturbance, future states, actual trajectory of another lane, recovery metrics, simulation step, playback time, UI settings or random generator. The common ideal observation is `{timeUs,thetaRad,omegaRadS,sensorProfileId:'BL.SENSOR.IDEAL_SAMPLE.1'}`. Mass and position are pre-run design features only for the appropriate source; they are not instantaneous sensor estimates. The exact `PlantDefinition`, fixed constants and actuator contract are from hardened 01. Gains are nonnegative finite binary64 values; no epsilon threshold substitutes for zero. At exactly Ki=0 the integrator dimension is absent from the mathematical realization, not a pole at one. At arbitrarily small positive Ki it is present, even if numerical analysis is unavailable. P=0, D=0 or all gains zero are legitimate manual experiments. Negative zero is normalized in canonical configuration per 07; internal signed zero has no different branch meaning.

### 11.2 Field-level control contracts

| Logical object/field | Type and domain | Producer and consumer / invalid behaviour |
|---|---|---|
| `Gains.kp`, `.ki`, `.kd` | finite number in inclusive [0,80], [0,120], [0,20]; units R002 | resolver or manual request; kernel receives validated immutable triple; no array-order inference or coercion |
| `tsUs` | exactly 5000,10000,25000,50000 integer | experiment/runtime; derive Ts=tsUs/1000000 once; never accept a conflicting seconds value |
| `antiWindup` | exact enum CONDITIONAL/BACK_CALCULATION/NONE | lane; reject unknown aliases; Tt fixed 0.10 s, not user-editable |
| `capNm` | finite [2,20] N·m | physical contract; no controller-specific limit |
| `observation` | exact 01 record, accepted state before terminal, scheduled sample time | runtime creates via 01 sensor; incorrect profile, timestamp, missing field or nonfinite value is invalid |
| `PidState.xINm` | finite N·m, initially exactly 0; must equal 0 when Ki=0 | runtime-owned prior committed state; no imported initial integral value |
| `errorRad` | `-thetaRad` | output, radians; no angle wrapping |
| `pNm,iNm,dNm` | finite signed N·m | output, `iNm=xIBeforeNm` if Ki>0 else 0 |
| `rawNm,capNm,appliedNm,clipped,atLimit` | exact physical actuator record | use 01 once per transaction; no duplicate clip implementation |
| `xIBeforeNm,deltaProposedNm,xINextProposedNm` | finite N·m | output; proposal not commitment |
| `branch` | INTEGRAL_DISABLED, CONDITIONAL_INTEGRATE, CONDITIONAL_HOLD, BACK_CALCULATION, NONE_INTEGRATE | branch selection independent of sign of rounded display |
| `observation,gains,antiWindup` | immutable snapshot or canonical reference resolved to exact values | output provenance; source ID in resolved lane/header, not a conflicting independently editable field |

No public constructor accepts arbitrary controller initial state; test fixtures may supply state directly via isolated test-only calls. Public object shape and exact serialization remain 07 R005; no additional public fields introduced here. The R005 prose source/controller identifiers may be resolved from immutable run/lane records; every command must be traceable to its source without copying mutable user inputs. Validate external request strictly and enforce finite/internal invariants at the execution boundary; do not reparse JSON inside each RK substep. Invalid configuration is not a numerical fault of an already executing run. A failure during sample computation does not yield a partly valid command. Keep diagnostic stage and cause, not nonfinite values in exported data. Numerical values shall never be rounded prior to stability analysis, control or integration.

### 11.3 Normative sample computation pseudocode

```
stepPid(obs, state, gains, tsUs, capNm, mode):
    require valid resolved controller configuration and accepted ideal observation
    require finite state.xINm; if ki == 0 require state.xINm == 0
    Ts = tsUs / 1000000
    e = -obs.thetaRad
    P = kp * e
    Iterm = state.xINm if ki > 0 else 0
    D = -(kd * obs.omegaRadS)
    raw = (P + Iterm) + D
    require every intermediate finite
    act = actuator(raw, capNm)  # owning SSOT-01
    if ki == 0:
        branch = INTEGRAL_DISABLED; delta = 0; next = 0
    else:
        q = ki * e; require finite q
        if mode == CONDITIONAL:
            allow = not act.clipped or (raw > capNm and q < 0) or (raw < -capNm and q > 0)
            branch = CONDITIONAL_INTEGRATE if allow else CONDITIONAL_HOLD
            delta = Ts*q if allow else 0
        elif mode == BACK_CALCULATION:
            branch = BACK_CALCULATION
            correction = (act.appliedNm - raw)/0.10
            require finite correction and (q + correction)
            delta = Ts*(q + correction)
        else:  # validated NONE, never an unknown mode fallback
            branch = NONE_INTEGRATE; delta = Ts*q
        next = state.xINm + delta
    require finite delta and next
    return immutable transaction, no mutation of state or clock
```

This is a parallel, positional PID on measured angular rate. The sum order is fixed; use ordinary binary64 arithmetic, not rounded telemetry or float32. An arithmetic overflow even in a proposed integral update makes the sample invalid before applying its command. The actuator itself accepts very large finite raw values, per 01; the full controller can still reject an overflowing anti-windup correction. The physical model and runtime do not silently repair such a fault. For valid Phase 1 traces bounded initial states and finite time normally prevent such extremes; injection tests deliberately verify the fault boundary. Do not add an integral clamp to hide these tests.

### 11.4 Anti-windup truth table and interpretation

| Requested torque | Integral demand q | CONDITIONAL branch | Applied |
|---|---|---|---|
| raw inside inclusive [-cap,+cap] | any, including zero | integrate | raw |
| raw > cap | q < 0 | integrate (toward feasible command) | +cap |
| raw > cap | q >= 0 | hold | +cap |
| raw < -cap | q > 0 | integrate (toward feasible command) | -cap |
| raw < -cap | q <= 0 | hold | -cap |

For Ki=0, all entries are INTEGRAL_DISABLED. Equality is not clipping; integration at exact limit may cause clipping on the next sample. This is intentional and must not be changed to `>=` to make graphs smoother. `atLimit` is a separate physical flag. With back-calculation the correction sign always tends to reduce the raw-applied difference, but the combined increment may have either sign because q also contributes. At exact equality correction is zero. With no anti-windup the integral continues to update during saturation; never interpret this choice as a production hardware recommendation. With fixed P and D, constant e and persistent clipping on one side, the homogeneous xI update in back-calculation has factor 1−Ts/Tt, equal to .95,.90,.75,.50 for allowed periods. This is a local statement about the isolated integral tracking update, not a proof of nonlinear closed-loop stability. In particular neither anti-windup method can guarantee recovery when required torque exceeds available authority.

### 11.5 Runtime commitment and observations

At t=0 runtime initializes physical state and xI; if a threshold or validity fault already terminates the run, no controller sample occurs. The kernel returns a proposal with the held applied torque. A sample interval `[kTs,(k+1)Ts)` may be split by solver and pulse boundaries without invoking the kernel again. When a valid full interval reaches the next nonterminal sample boundary and continuation is authorized, runtime commits the prior proposal, then obtains a new observation and computes a new transaction. At the horizon or a threshold event (including exact tick coincidence), do not commit the prior proposal or generate a new command. A shortened interval due to a terminal event, cancellation or fault never prorates delta. A command with zero accepted elapsed duration is not emitted in the trajectory. The actual accepted interval owns torque attribution. A prior proposal may already have been committed before a fault in computing the following sample; committed means that exact controller-state transition occurred, not that the following proposed command acquired positive duration. If cancellation is observed before boundary processing, no new commit. SSOT-03 owns precise ordering and interruption diagnostics; reconcile this distinction and CTL-T17/NUM-T09 in its hardening. No simulated time moves in a replay, no re-evaluation at each animation frame. No integral-state carryover between lanes, presets or repeated runs.

## 12. Continuous and sampled mathematical analysis (R006–R009)

### 12.1 Derivation and state dimension

With xI in torque units, the unsaturated upright linearization for positive Ki is

```
Ac = [[0,1,0],[(G-Kp)/I,-(b+Kd)/I,1/I],[-Ki,0,0]]
```

In z coordinates the upper right entry becomes Ki/I and the bottom left becomes −1; the similarity transformation diag(1,1,Ki) maps z to xI. Do not divide by a tiny Ki in the production runtime or root solver; use the z coordinate for discrete coefficient analysis as R008 specifies. For Ki=0 remove the third row/column completely. The Routh criterion is strict and assumes an unsaturated disturbance-free equilibrium; compare the actual polynomial coefficients before rounding. For Ki>0 define a2=(b+Kd)/I, a1=(Kp−G)/I, a0=Ki/I. Routh test a2>0,a1>0,a0>0,a2*a1>a0 is a mathematical cross-check, not a replacement for reported root values or the numerical label deadband. At exact equality a1=0 with Ki=0 one continuous root is zero; in the digital ideal feedback system one sampled root is one. A stationary zero-state trajectory of an unstable model is still a possible exact solution. Do not infer stability from lack of visible motion. A nonzero constant d shifts equilibria and may cause saturation; the reported linear analysis always refers to d=0, theta=0, omega=0, xI=0.

The exact zero-order hold formula follows by integrating the linear system on the held input interval. The augmented exponential is valid even for singular A and avoids `A^-1(Ad−I)B`. Its top-left block is Ad, top-right column Bzoh, final row [0,0,1]. The augmented controller state update uses the left-end error, not an integral of the dense plant angle; the latter would change the discrete characteristic polynomial. In xI coordinates F's top two rows are `[Ad−Bzoh*[Kp,Kd],Bzoh]`; final row `[−Ts*Ki,0,1]`. In z coordinates use R008. For zero Ki the 2×2 feedback matrix is Ad−Bzoh*[Kp,Kd]. These are exact for the *linear* plant and digital controller with ideal sample/hold; actual RK4 nonlinear results require the separate runtime qualification. The discrete root label is the controlling local-stability description for the implemented sampled system. Continuous analysis is a teaching/design comparison; no silent substitution of one result for the other.

### 12.2 Desired target and gain construction

The desired continuous roots are −alpha and −zeta*omega_n ± i*omega_n*sqrt(1−zeta²); the declared parameters yield −1.2 and −5.1±i*sqrt(9.99). The discrete target is exp(Ts*s_i) without mapping the *plant* by forward Euler. The speed multiplier scales all three roots, not just omega_n or the resulting gains. For target scaled roots w real and u±iv, use real coefficient formulas:

```
c2 = -(w + 2*u)
c1 = (u*u + v*v) + 2*w*u
c0 = -w*(u*u + v*v)
```

Use R009 cancellation-aware `expm1` and `sin(b/2)` formulas for w,u,v; do not subtract nearly equal complex exponentials. The coefficient map for `H0−V*K` is affine because determinant is multilinear and terms involving two rank-one updated columns vanish. Hence the three unit-row evaluations in R009 construct the exact mathematical linear system, without finite-difference step selection or nonlinear iteration. Compute the full scaled coefficient residual on the original unscaled Dmat equations; verify gain bounds separately. Re-evaluate actual closed matrix F using the selected gains (not the target polynomial as a proxy) and match target root multiset by minimum over all six permutations of maximum pairwise distance. No sorted-index matching when conjugate roots exchange order. The target gain triple is immutable; no rounding to a GUI precision, no clipping, no auto-retuning in response to actual plant stability.

## 13. Deterministic numerical realization (R008/R009; reconciles 07 R014)

### 13.1 Matrix operations and exact ZOH

Small matrices are real binary64 row-major logical arrays of fixed dimension 2 or 3. Matrix multiplication sums products in increasing column index, starting at zero; check dimensions and finiteness. Identity and zeros explicit. No external eigensolver at participant runtime. Compute M=Ts*[[A,B],[0,0]] where bottom row is three zeros. For the exponential use the existing 07 candidate:

```
N = max_i sum_j abs(M[i,j])
if N==0: return identity
s = max(0, ceil(log2(N/0.5))); require integer s <=32
Q=M/(2**s); T=identity; S=identity; small=0
for j=1..80:
    T=(T*Q)/j     # matrix product then scalar division
    S=S+T
    check all finite
    if normInf(T) <= 2**(-54)*max(1,normInf(S)): small += 1
    else: small=0
    if small==2: break
if small!=2: return numerical design/analysis failure
repeat s times: S=S*S; require finite
return S
```

The convergence criterion is a bounded algorithmic stopping rule, not an a priori rigorous forward-error bound on all possible matrices. Verify against independent SciPy `cont2discrete` on the prescribed plant domain (maximum element difference <= max(1e-12 absolute,1e-11 relative), new explicit numerical verification tolerance). Reject other matrix sizes and nonfinite values at the owning port. Ad and Bzoh come from the resulting top blocks without rounding. Compare computed bottom row with the exact structural row in test fixtures; do not silently overwrite arbitrary bad outputs. The matrix exponential primitive must not be used to approximate nonlinear integration.

### 13.2 Coefficients and pivoted solve

For H entries `[[a,b,c],[d,e,f],[g,h,i]]`, evaluate coefficient vector in order:

```
c2 = -(a+e+i)
c1 = (a*e-b*d)+(a*i-c*g)+(e*i-f*h)
c0 = -(a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g))
```

For 2×2 H use `[-trace(H), det(H)]`. For gain design H0=(Aa−I3)/Ts, V=Ba/Ts, Dmat columns as R009. Construct the three target coefficients with §12.2 and solve Dmat K = target−c(H0). Work on copies. Divide each coefficient row and its right-hand side by maximum absolute entry in that row, rejecting zero/nonfinite row scale. For k=0,1,2 choose largest absolute remaining entry in column k, choosing lowest current row index on exact tie; swap row and right-hand side. Reject scaled pivot <=1e−14. Eliminate below without forming inverse, then back-substitute from last row to first. Check each intermediate finite. Check the original unscaled infinity residual divided by max(1,normInf(rhs)) <=1e−10. A finite out-of-bounds minimax design is INELIGIBLE_BOUNDS, not numerical failure; for a public automatically designed gain it is a design failure. A failed solve, unacceptable target-root match or nonfinite coefficient is not an ineligible candidate to skip. Record design context and first diagnostic; do not substitute a previous winner.

### 13.3 Numerical root solver

Use the existing 07 real monic degree-2/3 candidate, with the following explicit conventions. Let C=[1,a,b] or [1,a,b,c]. Set L=max(1,abs(a),sqrt(abs(b)),cbrt(abs(c)) when cubic). Work in y=x/L with coefficients a'=a/L,b'=(b/L)/L,c'=((c/L)/L)/L, avoiding overflow from explicit powers of L. `signNonZero(x)=−1 if x<0 else +1`; `cbrt` is real including negative arguments; never use `x**(1/3)` for a negative real. Quadratic discriminant D=a'^2−4*b'. For D>=0 compute q=−0.5*(a'+signNonZero(a')*sqrt(D)); roots q and b'/q, or two zeros if q=0 and both coefficients zero. A q=0 with a nonzero coefficient is numerical failure. For D<0 use −a'/2±i sqrt(−D)/2. Multiply roots by L. Do not use the unstable naive subtraction formula for both real roots.

For cubic depress y=w−a'/3; p=b'−a'^2/3, q=2*a'^3/27−a'*b'/3+c', X=(q/2)^2, Y=(p/3)^3, D=X+Y. Let epsilon=2^-52; Dtol=64*epsilon*max(abs(X),abs(Y),smallest positive subnormal binary64). The three cases are:

- D>Dtol: u=cbrt(−q/2−signNonZero(q)*sqrt(D)); v=−p/(3*u) if u!=0, otherwise cbrt(−q/2+sqrt(D)). w roots u+v and −(u+v)/2 ± i*sqrt(3)*(u−v)/2.
- D<−Dtol: require p<0 and Y<0, r=2*sqrt(−p/3); arg=(−q/2)/sqrt(−Y). Reject arg outside [−1−64*epsilon,1+64*epsilon]; clamp only the allowed roundoff. phi=acos(arg)/3, roots r*cos(phi−2*pi*j/3) for j=0,1,2.
- abs(D)<=Dtol: w candidates 2*cbrt(−q/2), −cbrt(−q/2) twice. These are clustered approximations, not proof of exact algebraic multiplicity.

Undo depression and scale: x=L*(w−a'/3). Validate finite real/imag parts. Evaluate monic polynomial residual with complex Horner and term-magnitude allowance `abs(P(x)) <= 1e-10*max(1,sum_j abs(C[j])*abs(x)^(n-j))`. Independently reconstruct coefficients from the product of factors (complex arithmetic) and require each absolute complex error <=1e−10*max(1,abs(C[j])). Reject nonfinite allowances or intermediate operations. Root sets that fail either check are unavailable; no silent retry with arbitrary looser tolerance. Preserve multiplicity in available result, normalize zero for serialization, order by real then imaginary value, and compare to independent reference by minimum permutation distance. No root accuracy assertion from coefficient reconstruction alone near multiple roots. This is a degree-specific release algorithm, not a general complex polynomial library. Runtime event polynomial roots belong to SSOT-03; its stationary-root/event tolerances cannot be inherited automatically from this stability routine.

## 14. Stability classification and edge-case policy (R006/R008/R014/R015)

For continuous analysis apply §13.3 directly to normalized continuous coefficients. For sampled analysis form H=(F−I_n)/Ts, evaluate its characteristic coefficients, solve for lambda and map z=1+Ts*lambda, preserving complex parts. This shift/scale reduces near-unit cancellation; it does not eliminate uncertainty around multiple roots. Compute `maxRealPerS=max(real(s))` and `rho=max(hypot(real(z),imag(z)))` on available roots. Use exact comparisons with R008 thresholds. A BOUNDARY result is not an engineering certificate of a marginally stable physical system. For a cluster guard, within each spectrum flag any distinct indexed root pair with complex distance <=1e−5 (continuous s^-1 or dimensionless z), where either member is within 1e−5 of the corresponding physical stability boundary (abs(real(s)) or abs(abs(z)−1)). For such a pair return ANALYSIS_UNAVAILABLE for that spectrum, with explicit diagnostic; the guard includes both sides of the numerical deadband. Do not emit misleading poles, rho or max real from a rejected spectrum. Use the exact independent classification for non-clustered fixtures, and only compare residual/reconstruction in cases where individual roots are ill-conditioned; if a cluster affects a boundary decision, the conservative unavailable policy is mandatory until a separately qualified algorithm is adopted. A valid manual experiment may still demonstrate the dynamics. Do not label unavailable as stable or unstable based on the finite trajectory.

| Case | Continuous | Sampled | Required interpretation |
|---|---|---|---|
| all gains 0 | reduced open-loop positive root | root outside unit circle | unstable even for exactly zero trajectory |
| Kp=G, Ki=0, Kd=0 | single zero root | single unit root | BOUNDARY if no cluster guard applies |
| Kp=G, Ki=1e−14, Kd=0 on nominal plant | third state present; near-zero cluster | near-unit cluster | unavailable when guard applies; manual run allowed |
| valid computed unstable fixed comparator | report actual roots and label | report actual roots and label | do not change gains or reject solely for instability |
| invalid/nonfinite gains | no report | no report | invalid configuration or design/prediction rejection |
| near repeated poles far from boundary | residual/reconstruction and root-set tests | same | label only when guard and quality checks pass |

The independent authoring tests in §18 exercise this policy on actual manual plant matrices and selected synthetic polynomial fixtures. This is not exhaustive verification over the continuous gain box. Before G0 closure check near triple roots, just-inside/outside numerical boundary values, complex pair splitting and cancellation with high precision or independently conditioned reference; the actual TypeScript tests remain G1 obligations. The owner of 07 must reconcile the explicit guard definition, matrix operation order, unavailable diagnostics and reference test tolerances. Do not weaken threshold tolerances after seeing failed test output.

### 14.1 Mandatory exact stability-band certificate (v0.8; normative elaboration of R008/R011/R015)

The approximate root solver and the pair-distance guard in §§13.3–14 alone cannot certify the reported classification, even for nonclustered roots extremely close to a classification cutoff. Keep the existing pole solver, residual/coefficient reconstruction, pair-distance guard, threshold values and reporting semantics. In addition require agreement with a separate exact-rational classification predicate. For continuous analysis use the represented canonical normalized characteristic coefficients (before scaling in §13.3) interpreted as exact binary64 dyadics. For sampled analysis form the characteristic polynomial directly from the canonical represented closed-loop matrix F in R008 (the augmented error-integral coordinates for Ki>0, reduced 2×2 for Ki=0); calculate its coefficients using exact dyadic arithmetic, not the rounded shifted-matrix coefficients. The shifted-matrix route still supplies the approximate reported roots. This certifies the represented numerical local model, not an exact unrounded matrix exponential, global nonlinear stability, or physical hardware. Do not derive the certificate from the approximate roots.

For a real polynomial Q of degree n<=3, trim exact leading zeros; multiply all coefficients by −1 if the leading coefficient is negative. The resulting nonzero constant is vacuously strictly and weakly Hurwitz. For degree 1 or 2 with positive leading coefficient, all lower coefficients must be strictly positive for strict Hurwitz; all must be nonnegative for weak Hurwitz (all roots in the closed left half-plane). For cubic Q=q3*s^3+q2*s^2+q1*s+q0, strict additionally requires q2*q1>q3*q0; weak requires q2*q1>=q3*q0, with the corresponding coefficient signs. In the cubic equality case the polynomial factors as (q3*s+q2)*(s^2+q1/q3); the zero-coefficient cases follow by the same factorization or a zero root, including repeated roots on the imaginary axis. The weak predicate means root location only, not asymptotic or Lyapunov stability in a defective realization. An identically zero transformed polynomial is a fault.

Let P(x) be the exact characteristic polynomial. For continuous, define e as the binary64 value 1e-7; inner= strictHurwitz(P(s−e)), outer=weakHurwitz(P(s+e)), using the binomial expansion in ascending coefficients. For sampled, define Rlo=the binary64 result of 1−1e-7, Rhi=the binary64 result of 1+1e-7. For each positive radius R form Q(s)=(1−s)^n P(R*(1+s)/(1−s)) by exact expansion `sum_j p[j]*R^j*(1+s)^j*(1−s)^(n−j)`. Under z=R(1+s)/(1−s), Re(s)<0 iff |z|<R. A degree drop represents roots at z=−R, which prevents strict membership but is permitted for closed membership; after trimming, apply the corresponding strict/weak Hurwitz rule to the finite mapped roots. Inner requires strict membership at Rlo; outer requires closed membership at Rhi. Classify STABLE iff inner, BOUNDARY iff not inner and outer, UNSTABLE iff not outer. Inner true and outer false is a numerical contract fault. This preserves the exact inclusive deadband and strict stable/unstable inequalities. Never classify BOUNDARY solely from rounded pole display.

Use bounded reduced BigInt rationals with the primitive arithmetic convention of 03 §13.2: maximum 65,536 counted integer add/subtract/multiply/divide/remainder/shift operations and conservative 8,192-bit preallocation bound for all intermediate operands/results, across the entire two-radius or two-shift certificate. Fixed loops degree<=3 and bounded gcd; finite validated input only. Budget failure, exact/approximate label disagreement, failed root quality, or existing cluster guard yields ANALYSIS_UNAVAILABLE, with no published rejected pole set or scalar. Existing manual versus automatically resolved gain-source admission remains unchanged. In minimax evaluation additionally compare the approximate decay-margin predicate with closed disk membership at binary64 `exp(-0.5*Ts)` using the same certificate; disagreement is a numerical design failure, not ineligibility or silently skipped case. Preserve prescribed score/tie-break. No changed acceptance tolerance or candidate tuning. Verify boundary and cancellation fixtures, actual plant spectra and all design-grid margin evaluations as part of CTL-T08–T12 and applicable ARC tests; exact test routing remains in checklist.

## 15. Gain resolution, preflight and fairness (R010–R014)

### 15.1 Deterministic resolution and provenance

1. Validate complete experiment config and every lane's exact source discriminator before any run allocation. Use shared comparison settings from 04; allow declared per-lane anti-windup differences only in its dedicated study. In manual-gain comparison all lanes manual, distinct canonical gain triples and same anti-windup. For gain-source comparison distinct canonical source IDs and shared anti-windup. In anti-windup comparison identical canonical gain spec and distinct modes. Reject unsupported ML sampling period atomically; no automatic lane omission. Preserve old committed results.
2. Resolve plant definition from 01. Nominal exact design uses m=0,h=.6,scale=1 regardless of actual load. Fixed minimax reads approved frozen period row; midpoint fixed internal qualification source uses .4,.6,scale=1. Scheduled uses actual m,h with scale=1. Continuous teaching design consumes explicitly declared valid design plant m,h (not actual plant unless selected to coincide); evaluate its sampled response at experiment Ts. Manual accepts exactly supplied gains; do not infer target identity for manual. ML consumes actual m,h, approved artifact, canonical feature rules of 05 and Ts=.005 only. Simple regression is a qualification-only adapter under 05, never participant selection. A design plant is not the actual physical plant unless values coincide; all stability reporting and simulation use actual plant.
3. Validate resulting gain bounds. Recompute both local spectra for actual plant; attach full provenance, exact gains and status. Do not recompute gain target for learned inference as an acceptance-time correction. For ML, apply 05's stricter sampled STABLE-only gate, artifact and input checks. For public nonmanual classical sources, unavailable analysis is a preflight rejection; computed BOUNDARY or UNSTABLE remains a valid experiment outcome. Manual unavailable permits execution with a diagnostic. For ML a continuous analysis unavailable with discrete STABLE is not explicitly adjudicated in 05/07; conservative staged decision: reject with ML_REJECTED/analysis unavailable, pending 05/07 alignment before adoption; no qualification assumption. For regression diagnostic follow its own 05 admissibility; report rejection, do not drop row.
4. Freeze `ResolvedGain` per 07 R005. `sourceId` exact canonical ID; target/version present for exact discrete design or learned surrogate; continuous teaching identity is `BL.GAIN.CONT_PP.1` v1.0.0, scale=1, not the ZOH target; manual no target. Design mass/height/scale populated only where meaningful, including nominal, fixed, scheduled, continuous; ML input features trace via config/artifact, not a fictitious design plant. Design artifact hash required for minimax; model artifact hash required for ML; null when not applicable. Artifact encoding and version fields owned by 07. Analysis diagnostics separate from gain-spec input. No user-supplied overrides to resolved gain record. Evidence import validates canonical config and resolved record rather than trusting embedded gains alone.
5. If any lane fails preflight, reject comparison atomically, no partial new trajectories; evaluated preflight reports may be displayed, unexecuted lanes remain unexecuted. Reason INVALID_CONFIGURATION for invalid user settings, DESIGN_FAILURE for gain computation/required fixed artifact failure, ANALYSIS_UNAVAILABLE for classical analysis failure, ML_REJECTED with reason for learned incompatibility or instability, RESOURCE_LIMIT per runtime. An internal sample arithmetic failure after accepted execution is NUMERICAL_FAULT, not a fall, and retains only valid accepted prefix. Final concrete diagnostics and priority belong to 07; no new unregistered serialized enum names introduced here.

### 15.2 Fixed minimax reproducibility and nonlinear acceptance

Freeze the algorithm, allowed periods, candidate ordering, design set, score and eligibility exactly as R011. Enumerate lexicographic (design mass, design height, scale), count exactly 32 per period; no random sampling. For each candidate evaluate mathematical pole-placement residual and gain bounds. Only finite bounded candidates with all design spectra available and max rho<=exp(−0.5 Ts) enter selection. An unavailable design spectrum prevents certifying the search; do not silently skip a numerical failure. Quantize only the score, never individual gains, to integer at 1e12 scale: floor f, fractional r, choose f if r<.5, f+1 if r>.5, at exact equality choose the even of f,f+1. Integers in this objective range are exactly representable; tie order lexicographic. The eligibility test is on unquantized score, not rounded score. Freeze all four selected records and identities before opening independent nonlinear evaluation. Exact output artifact fields and hash in 07; keep actual full precision from the qualified generator, not rounded values in a table. If a numerical difference changes eligible count or winner, investigate rather than silently replace the algorithm. If candidates tie at quantization, deterministic choice is not a claim of physical superiority.

Evaluate 119 plant grid points as coverage (17 masses 0:.05:.8, seven heights .30:.05:.60) and eight held-out interior plants per period, separate from 15 design points. Use independent reference for root and gain parity; do not choose a design by these evaluation results. Nominal and midpoint are strong explanatory controls, analytical scheduler is exact model-based comparator, learned surrogate receives the same features as scheduler. R012's term “materially inferior” is resolved by 04 R012's already specified criteria, not a subjective extra threshold. Per period primary and coverage scenarios must be valid physical outcomes; minimax failures <= nominal, and the declared midpoint failure, nonsettling, nonrecovery and median paired RMS ratio criteria (including zero baseline and nonempty pairing) all pass before G1 strong-comparator acceptance. The 1.10 threshold is inherited unchanged. No tuning on the held-out scenarios; revision requires new independently defined set. Qualify no claim of global robustness, continuous-domain guarantee, hardware safety or AI superiority. Distinguish fixed minimax candidate label from qualified finite-envelope claim.

## 16. Concrete test expansion (R015, retains existing test IDs)

Use independent inputs and expected values, not a production function to generate its own oracle. All tests below are implementation acceptance definitions unless identified as executed author checks in §18. For scalar algebra use `abs(actual−reference)<=max(1e−10,1e−10*abs(reference))`; exact booleans/enums/state dimension/tick values; no relative tolerance for zero bounds. For gain comparison use max(1e−7,1e−8*abs(reference)); root sets as R015. Use high precision where near multiple roots make individual comparison ill-conditioned. Keep all fault cases; assert failures not silently omitted. Production tests must cover both sources and core kernel separately.

| Existing test | Expanded executable acceptance cases |
|---|---|
| CTL-T01 | All four periods, three modes, gains {0,0,0}, {10,5,2}, extremes {80,120,20}, cap 2 and 20; zero state and xI give zero torque/delta; branch mode as specified; no drift in exact zero-reference run even when locally unstable. |
| CTL-T02 | theta=.1, omega=.2, xI=.3, g=(10,5,2), cap=12, Ts=.005: P=−1,I=.3,D=−.4,raw=applied=−1.1,delta=−.0025,next=.2975. Repeat sign mirror; test each Ts and all three modes unsaturated; compare with independently computed arithmetic. |
| CTL-T03 | theta=1,omega=0,xI=0,g=(10,5,0),cap=4,Ts=.005: raw=−10,applied=−4,q=−5; conditional 0, none −.025, back-calc .275; mirror every signed value. At Ts=.05 expected deltas 0,−.25,2.75. |
| CTL-T04 | Use theta=−1,omega=0,xI=−20,g=(10,5,0),cap=4,Ts=.005: raw=−10,q=+5, conditional delta=.025; mirror. Equality raw=±cap via theta=∓1,g=(4,5,0),xI=0; equality not clipped; use adjacent representable values at both boundaries via direct actuator tests, and q=0 clipped via omega or prior xI. Verify exact branch flags, not formatted output. |
| CTL-T05 | g=(10,0,2),theta=1,omega=0,cap=2,xI=0; raw=−10,applied=−2,all modes disabled,delta=0,next=0; no third pole. Inject nonzero Ki=0 state and reject internal invalid state; tiny positive Ki retains dimension. |
| CTL-T06 | All zero gains, all plants/periods; continuous open-loop eigenvalues and exact ZOH open-loop eigenvalues independent; both unstable. Verify zero-equilibrium still valid trajectory, not proof of stability. |
| CTL-T07 | Each gain exact endpoints, nextafter inside/outside, negative, NaN, ±Infinity, string, null, boolean, missing, extra field; each allowed/disallowed tsUs incl fractional, wrong type; wrong source, mode, cap, observation profile and invalid timestamp. Direct kernel internal nonfinite values, overflow in P or D, raw sum and back-calc correction; no partial command emitted. |
| CTL-T08 | Continuous formula nominal (8.7318,5.184,1.288), loaded (.55,.6) reference formula, desired roots independently; classify actual plant rather than design plant, compute sampled label separately. |
| CTL-T09 | 476 grid/period cases and eight interior per period, compare Ad/Bzoh with `cont2discrete`, check augmented bottom row and finite values; use semigroup check E(T/2)^2 approx E(T), independent reference not solely self consistency. |
| CTL-T10 | Same 508 cases plus all 128 candidate gain designs, independent `place_poles`, both residual predicates, target root multiset; exact zero mass invariance over valid heights; do not use historical continuous target as oracle. |
| CTL-T11 | For strictly positive Ki compare z and xI realizations on design and seeded manual cases (use normal positive gains for direct similarity numeric test; tiny Ki guard separately); Ki=0 2x2; no fake integrator root. |
| CTL-T12 | Synthetic monic quadratic/cubic roots from known factors including real, complex, repeated, triple zero, three distinct real, near-degenerate, near-boundary; compare independent conditioned reference. Actual nominal Kp=G,Ki=0; all zero; Kp=G,Ki=1e−14; verify stable and unstable cases, boundary deadband and cluster guard; ensure analysis unavailable fields null and empty roots only for unavailable component. |
| CTL-T13 | Exact 32×15 per-period design enumeration; inject finite out-of-bounds candidate and numerical failure independently; test synthetic tie scores and even rounding; validate selected artifact hash, period mapping and no actual load dependence. Reproduce all eligible counts/winners against independent oracle. 119 grid and eight interior per period. |
| CTL-T14 | Run full 04 R011/R012 primary and coverage sets per period with frozen gains; verify failures/nonrecovery/settling/RMS ratio including all invalid rows, zero denominator and empty survivors; no selective row removal. Block until runtime and metrics exist. |
| CTL-T15 | Each public resolver produces exact specified design plant/source, actual plant analysis, target compatibility; fixed gains unchanged across payloads; manual/continuous not mislabeled; ML wrong feature, model, period rejected; direct tests separate from AI training. |
| CTL-T16 | Equal gains, mode, observation, state → equal numerical transaction for all permitted sources; same full trace and metrics except provenance when runtime integrated; no source-based solver or limit difference. |
| CTL-T17 | At t=0 command then hold; full sample nonterminal commits once; threshold inside interval or exactly next sample, horizon, cancel before boundary, pulse split, sample computation fault; validate interval duration and prior commit flag as §11.5; no phantom terminal samples or zero-duration command. |
| CTL-T18 | Valid unstable manual and fixed sources run; unavailable manual explicit diagnostic; unavailable automatic blocks; injected invalid request, design fault, ML rejection, numerical fault and true threshold separated; previous evidence retained on rejection. |
| CTL-T19 | Unsupported ML periods, stale target and profile, corrupted model hash, nonfinite/negative/out-of-bounds gains, BOUNDARY/UNSTABLE/unavailable sampled result; atomic preflight rejection, no fallback; actual ML tests owned jointly with 05. |
| CTL-T20 | Signed mirror trajectories under identical gain/mode with reversed theta0,d; zero-disturbance, cap equality and severe saturation; all three anti-windup modes on identical gain spec; compare sign symmetry to independent numerical oracle, classify metrics consistently per 04. |

For CTL-T04, fixture injection with nonzero prior xI is a test-only input, not a user setting. For CTL-T12, do not use a root solver under test to generate polynomial fixtures; generate coefficients from known factored roots using independent arithmetic or high precision. At a classification edge evaluate both perturbation directions and record unavailable if guard applies. For CTL-T16, equal source-independent numeric trace does not mean identical reproduction hash (gain provenance differs). Tests needing runtime/metrics/AI remain blocked until owning implementation available, not skipped-pass. Independent production reference code must not import TS computational kernels. No evidence of passing the complete production tests is asserted here.

## 17. Integration and downstream reconciliation

| Interface | Hardened binding / required downstream action |
|---|---|
| BL02-IF-A | 01 physical actuator field `appliedNm` rather than obsolete `.tau`; accepted sensor record exact; all plant calculations and physical saturation remain owned by 01. |
| BL02-IF-B | Immutable gain triple, exact source IDs, target version and pre-run design provenance; both design-plant and actual-plant context unambiguously separate. 07 finalize target identity for continuous teaching source and nullable field rules. |
| BL02-IF-C | 03 consumes proposal, commits at valid nonterminal sample boundary only, distinguishes actual executed command durations; explicitly reconcile fault during next sample after prior commit and cancellation at boundary. No controller owns clock. |
| BL02-IF-D | 04 and 06 consume actual numerical local spectra, unavailable independently per component, distinct from physical outcome; graph no fake pole, no stability inference from trace. 04 owns finite campaign acceptance. |
| BL02-IF-E | 05 exact target BL.GAIN.ZOH_PP.1 v1.0.0, scale 1, Ts=.005; no label changes; canonical zero-mass rule and locked test partition remain; reconcile conservative continuous-analysis-unavailable ML policy with 05/07. |
| BL02-IF-F | 07 R005/R006/R014 reconcile concrete schemas, analysis diagnostics, root guard, deterministic matrix operations and file ordering; no direct UI computation. |

Existing manifest F036 `src/control/pid.ts` owns §11; F037 `smallMatrix.ts` owns exponential, polynomial and pivoted solve primitives; F038 `stability.ts` owns §12/14 matrices and reports; F039 `gainDesign.ts` owns exact target and continuous teaching design; F040 `fixedDesign.ts` owns finite search; F041 `classicalGainResolver.ts` owns pre-run source selection and common provenance; F042 `models/fixed-minimax.json` generated only after design qualification; F043–045 unit tests exercise expanded CTL-T01–T13/T15/T17–T20 as applicable. Runtime F052 and 04 campaign F075–077 own integration/benchmark tests. 07 must adjust direct import prerequisites to actual calls (e.g. gainDesign/stability consume smallMatrix), avoid cycles and reconcile shared polynomial/event primitives without merging their different tolerances. This is not a request for new repository files or duplicated requirements. The consolidated checklist is to be updated only at final suite reconciliation.

## 18. Executed authoring-stage verification and reproducibility

The following checks were executed in the current authoring environment with NumPy 2.3.5 and SciPy 1.17.0. A small Python transcription of the proposed matrix, coefficient, pivot and root routines was compared with independent SciPy exact ZOH and state feedback placement; manual discrete spectrum comparison used direct NumPy eigenvalues on independently discretized matrices. This is a feasibility check of the specified numerical methods, not TypeScript parity, device performance, independent production qualification or a proof over all admissible continuous parameters. The script uses NumPy products and norm operations; platform-dependent floating-point last bits may differ from the future explicit TypeScript loops. The full acceptance requirements remain R015 and §16. No AI training or locked test access occurred. No new nonlinear benchmark campaign was executed; the v0.6 screening is historical. No successor code is authorized.

| Check | Executed result |
|---|---|
| Grid and independent interior gain-design cases | 508 = 476 + 32 |
| Maximum absolute gain component difference (mixed units, componentwise) | 4.08562e-13 |
| Maximum sampled matrix entry difference | 1.77636e-15 |
| Maximum matched discrete target root error | 1.87679e-15 |
| Candidate design gain comparisons | 128, all within prescribed tolerance |
| Seeded manual sampled-spectrum cases | 2000; maximum root error 4.02192e-14; 0 cluster-guard unavailable in this seeded set |
| Synthetic polynomial fixtures | 10; residual/reconstruction checks passed |
| Actual-plant boundary cases | 16; tiny positive Ki example guarded unavailable at all four periods; exact Ki=0,Kp=G boundary at all four periods |
| PID arithmetic/signed symmetry and torque bounds | 1512 cases |
| Production unit, browser, reference nonlinear and full campaign tests | NOT_RUN |

### 18.1 Selected minimax candidate numerical fixtures (not release artifacts)

| Ts ms | Design m,h,scale | Eligible / 32 | Kp | Ki | Kd | Max design rho | Grid max rho | Interior max rho |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 5 | [0.2, 0.45, 1.5] | 29 | 20.651847700173 | 22.450191400555 | 2.604844829133 | 0.991745683869 | 0.991745683869 | 0.991458855187 |
| 10 | [0.2, 0.45, 1.5] | 29 | 20.079113560634 | 21.539337649354 | 2.547249803579 | 0.983613775697 | 0.983613775697 | 0.983024144938 |
| 25 | [0.2, 0.6, 1.5] | 27 | 21.639746399914 | 22.743399394414 | 2.862347234244 | 0.960189901671 | 0.960189901671 | 0.958862546764 |
| 50 | [0.2, 0.6, 1.5] | 23 | 18.889113937869 | 18.509234724547 | 2.576421617831 | 0.923621237054 | 0.923621237054 | 0.920594222687 |

Values are display fixtures only; the generated artifact must contain qualified full-precision values and provenance. No design candidate was excluded for bounds in these checks; the remaining ineligible candidates failed the decay-margin criterion. The held-out checks are local linear results, not nonlinear benchmark acceptance. The seeded manual cases cover samples across the box but do not sample all near-degenerate conditions. Explicit synthetic and near-boundary tests are required in addition.

### 18.2 Embedded reproducibility script

Extract only the following Python fenced block and execute in a compatible NumPy/SciPy environment. It is authoring evidence, not production code or an additional normative implementation. Independent fixtures and test logic are embedded to keep the delivery lean. It does not read the model, historical application, AI dataset or locked partition.

```python
import numpy as np, scipy, math, itertools, json
from scipy.signal import cont2discrete, place_poles
from scipy.linalg import expm
from itertools import product, permutations
EPS=np.finfo(float).eps
PER=(.005,.01,.025,.05)
GRID=list(product([i/20 for i in range(17)],[i/20 for i in range(6,13)]))
INTERIOR=list(product([.1,.3,.5,.7],[.375,.525]))
DESIGN=list(product([0,.2,.4,.6,.8],[.3,.45,.6]))
BASE=np.array([-1.2,complex(-5.1,math.sqrt(9.99)),complex(-5.1,-math.sqrt(9.99))])
def plant(m,h):
    I=.12+m*h*h; G=9.81*(.3+m*h); b=.08
    return I,G,b,np.array([[0,1],[G/I,-b/I]]),np.array([[0],[1/I]])
def series_expm(M):
    n=np.linalg.norm(M,np.inf); s=max(0,math.ceil(math.log2(n/.5))) if n else 0
    assert s<=32
    T=np.eye(len(M)); S=T.copy(); count=0
    for j in range(1,81):
        T=(T@(M/(2**s)))/j; S=S+T
        assert np.isfinite(S).all() and np.isfinite(T).all()
        count=count+1 if np.linalg.norm(T,np.inf)<=2**-54*max(1,np.linalg.norm(S,np.inf)) else 0
        if count==2:break
    else:raise ArithmeticError('series')
    for _ in range(s):S=S@S
    return S
def sampled(m,h,ts,reference=False):
    I,G,b,A,B=plant(m,h)
    if reference:
        ad,bd,*_=cont2discrete((A,B,np.eye(2),np.zeros((2,1))),ts,method='zoh')
    else:
        M=np.zeros((3,3)); M[:2,:2]=A; M[:2,2:]=B
        E=series_expm(M*ts); ad=E[:2,:2]; bd=E[:2,2:]
    aa=np.eye(3); aa[:2,:2]=ad; aa[2,0]=-ts
    ba=np.r_[bd[:,0],0.]
    return aa,ba
def coeff(H):
    a,b,c=H[0]; d,e,f=H[1]; g,h,i=H[2]
    return np.array([-(a+e+i),(a*e-b*d)+(a*i-c*g)+(e*i-f*h),-(a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g))])
def solve_rows(A,b):
    A=A.copy(); b=b.copy(); scales=np.max(abs(A),axis=1); assert min(scales)>0
    A/=scales[:,None]; b/=scales
    for k in range(3):
        j=k+int(np.argmax(abs(A[k:,k]))); A[[k,j]]=A[[j,k]]; b[[k,j]]=b[[j,k]]
        assert abs(A[k,k])>1e-14
        for j in range(k+1,3):
            f=A[j,k]/A[k,k]; A[j,k]=0; A[j,k+1:]-=f*A[k,k+1:]; b[j]-=f*b[k]
    x=np.zeros(3)
    for k in reversed(range(3)):x[k]=(b[k]-A[k,k+1:]@x[k+1:])/A[k,k]
    return x
def design(m,h,ts,scale=1):
    aa,ba=sampled(m,h,ts); H=(aa-np.eye(3))/ts; V=ba/ts
    r=BASE*scale; a=r[1].real*ts; b=r[1].imag*ts
    u=(math.expm1(a)*math.cos(b)-2*math.sin(b/2)**2)/ts; v=math.exp(a)*math.sin(b)/ts
    w=math.expm1(r[0].real*ts)/ts
    target=np.array([-w-2*u,u*u+v*v+2*w*u,-w*(u*u+v*v)])
    c=coeff(H); D=np.column_stack([coeff(H-np.outer(V,e))-c for e in np.eye(3)])
    K=solve_rows(D,target-c); res=np.max(abs(D@K-(target-c)))/max(1,np.max(abs(target-c)))
    assert res<=1e-10
    return K[[0,2,1]]*[1,-1,1]
def oracle(m,h,ts,scale=1):
    aa,ba=sampled(m,h,ts,True); K=place_poles(aa,ba[:,None],np.exp(BASE*scale*ts)).gain_matrix[0]
    return K[[0,2,1]]*[1,-1,1]
def closed(m,h,ts,g,reference=False):
    aa,ba=sampled(m,h,ts,reference); kp,ki,kd=g
    return aa-np.outer(ba,[kp,kd,-ki]) if ki>0 else aa[:2,:2]-np.outer(ba[:2],[kp,kd])
def match(a,b):return min(max(abs(x-y) for x,y in zip(a,p)) for p in permutations(b))
def roots(c):
    # Candidate formulas from 07, scaled monic polynomial; residual guard below.
    a,b=c[:2]; L=max(1,abs(a),math.sqrt(abs(b)),abs(c[2])**(1/3) if len(c)==3 else 0); a/=L; b=(b/L)/L
    if len(c)==2:
        d=a*a-4*b
        if d>=0:
            q=-.5*(a+math.copysign(math.sqrt(d),a if a else 1)); out=[q,b/q] if q else [0,0]
        else:out=[complex(-a/2,math.sqrt(-d)/2),complex(-a/2,-math.sqrt(-d)/2)]
    else:
        z=((c[2]/L)/L)/L; p=b-a*a/3; q=2*a*a*a/27-a*b/3+z; X=(q/2)**2; Y=(p/3)**3; d=X+Y; tol=64*EPS*max(abs(X),abs(Y),np.nextafter(0.,1.))
        if d>tol:
            u=np.cbrt(-q/2-math.copysign(math.sqrt(d),q if q else 1)); v=-p/(3*u) if u else np.cbrt(-q/2+math.sqrt(d)); out=[u+v,complex(-(u+v)/2,math.sqrt(3)*(u-v)/2),complex(-(u+v)/2,-math.sqrt(3)*(u-v)/2)]
        elif d<-tol:
            arg=(-q/2)/math.sqrt(-Y); assert abs(arg)<=1+64*EPS
            phi=math.acos(min(1,max(-1,arg)))/3; r=2*math.sqrt(-p/3); out=[r*math.cos(phi-2*math.pi*j/3) for j in range(3)]
        else:
            u=np.cbrt(-q/2); out=[2*u,-u,-u]
        out=[w-a/3 for w in out]
    out=np.array(out,dtype=complex)*L
    C=np.r_[1.,c]; recon=np.poly(out)
    assert np.all(abs(recon-C)<=1e-10*np.maximum(1,abs(C)))
    for x in out:
        assert abs(np.polyval(C,x))<=1e-10*max(1,sum(abs(C[j])*abs(x)**(len(c)-j) for j in range(len(C))))
    return out
def candidate_spectrum(F,ts):
    H=(F-np.eye(len(F)))/ts
    C=coeff(H) if len(F)==3 else np.array([-np.trace(H),H[0,0]*H[1,1]-H[0,1]*H[1,0]])
    return 1+ts*roots(C)
def label(r,discrete=True):
    metric=abs(r)-1 if discrete else r.real
    if any(abs(r[i]-r[j])<=1e-5 and min(abs(metric[i]),abs(metric[j]))<=1e-5 for i in range(len(r)) for j in range(i)):
        return 'ANALYSIS_UNAVAILABLE'
    m=max(metric); return 'STABLE' if m<-1e-7 else 'UNSTABLE' if m>1e-7 else 'BOUNDARY'
max_gain=max_zoh=max_root=0.; n=0; winners=[]
for ts in PER:
    for m,h in GRID+INTERIOR:
        g=design(m,h,ts); ref=oracle(m,h,ts); max_gain=max(max_gain,max(abs(g-ref)))
        a,b=sampled(m,h,ts); ar,br=sampled(m,h,ts,True); max_zoh=max(max_zoh,np.max(abs(a-ar)),np.max(abs(b-br)))
        F=closed(m,h,ts,g); r=candidate_spectrum(F,ts); err=match(r,np.exp(BASE*ts)); max_root=max(max_root,err); assert err<=1e-8
        assert label(r)=='STABLE'; n+=1
    valid=[]; total=0; excluded=0
    for m,h,s in product([.2,.4,.6,.8],[.45,.6],[.75,1,1.25,1.5]):
        g=design(m,h,ts,s); total+=1
        assert np.allclose(g,oracle(m,h,ts,s),rtol=1e-8,atol=1e-7)
        if np.any(g<0) or np.any(g>[80,120,20]):excluded+=1; continue
        score=max(max(abs(candidate_spectrum(closed(mm,hh,ts,g),ts))) for mm,hh in DESIGN)
        if score<=math.exp(-.5*ts):valid.append((round(score*1e12),m,h,s,score,g))
    best=min(valid,key=lambda q:q[:4]); _,m,h,s,score,g=best
    coverage=max(max(abs(np.linalg.eigvals(closed(mm,hh,ts,g,True)))) for mm,hh in GRID)
    held=max(max(abs(np.linalg.eigvals(closed(mm,hh,ts,g,True)))) for mm,hh in INTERIOR)
    assert held<1-1e-7
    winners.append(dict(ts=ts,design=[m,h,s],gains=g.tolist(),score=score,eligible=len(valid),excluded=excluded,coverage=coverage,held=held))
# Seeded manual cases (including reduced state) and independent direct eigensolve.
rng=np.random.default_rng(280226); worst_manual=0.; unavailable=0; manual_n=2000
for j in range(manual_n):
    m=rng.uniform(0,.8); h=rng.uniform(.3,.6); ts=PER[j%4]; g=rng.uniform(0,[80,120,20]);
    if j%4==0:g[1]=0
    if j%7==0:g[0]=0
    if j%11==0:g[2]=0
    F=closed(m,h,ts,g); actual=candidate_spectrum(F,ts); ref=np.linalg.eigvals(closed(m,h,ts,g,True)); err=match(actual,ref); worst_manual=max(worst_manual,err)
    assert err<=1e-8
    if label(actual)=='ANALYSIS_UNAVAILABLE':unavailable+=1
    else:assert label(actual)==label(ref)
# Explicit repeated, zero and near-boundary fixtures; residual only for clustered roots.
polys=[[0,0],[2,1],[1,0],[0,0,0],[3,3,1],[0,-3,2],[0,-3,-2],[0,0,-1],[-1,0,0],[-3,3,-1]]
for p in polys:roots(np.array(p,dtype=float))
# Exact boundary and deliberately tiny Ki in actual plant.
boundary=[]
for ts in PER:
    I,G,b,*_=plant(0,.6)
    for g in ([G,0,0],[G,1e-14,0],[0,0,0],[G+1,0,1]):
        F=closed(0,.6,ts,g); r=candidate_spectrum(F,ts); ref=np.linalg.eigvals(F); boundary.append([ts,g,label(r),label(ref)])
        if label(r)!='ANALYSIS_UNAVAILABLE':assert label(r)==label(ref)
# Sample arithmetic oracle, compare conditional branch to signed demand.
def step(theta,omega,x,g,cap,ts,mode):
    kp,ki,kd=g; e=-theta; p=kp*e; i=x if ki>0 else 0.; d=-kd*omega; raw=(p+i)+d; applied=max(-cap,min(cap,raw)); q=ki*e
    if ki==0:delta=0.; nxt=0.
    elif mode=='BACK_CALCULATION':delta=ts*(q+(applied-raw)/.1); nxt=x+delta
    elif mode=='NONE' or abs(raw)<=cap or raw>cap and q<0 or raw< -cap and q>0:delta=ts*q; nxt=x+delta
    else:delta=0.; nxt=x
    return np.array([p,i,d,raw,applied,delta,nxt])
assert np.allclose(step(.1,.2,.3,[10,5,2],12,.005,'CONDITIONAL'),[-1,.3,-.4,-1.1,-1.1,-.0025,.2975])
count=0
for ts,theta,omega,x,g,cap,mode in product(PER,[-1.,0.,1.],[-.2,0,.2],[-1.,0.,1.],[[10,5,2],[4,0,0],[0,5,0]],[2,12],['CONDITIONAL','BACK_CALCULATION','NONE']):
    if g[1]==0 and x!=0:continue
    a=step(theta,omega,x,g,cap,ts,mode); b=step(-theta,-omega,-x,g,cap,ts,mode); assert np.allclose(a,-b,rtol=0,atol=1e-12); assert abs(a[4])<=cap; count+=1
print(json.dumps(dict(numpy=np.__version__,scipy=scipy.__version__,design_cases=n,max_gain_abs=float(max_gain),max_zoh_abs=float(max_zoh),max_target_root=float(max_root),winners=winners,manual_n=manual_n,manual_max_root=float(worst_manual),manual_unavailable=unavailable,polynomial_fixtures=len(polys),boundary=boundary,pid_symmetry_cases=count),indent=2))
```

## 19. Integrated change record and open decisions

| Area | Change and reason | Reconciliation / qualification |
|---|---|---|
| R001/R002 | explicit comparison exception, exact fields and zero Ki dimension, source information boundary | 03/04/06/07 |
| R003–R005 | actual actuator field and branch table, proposal/commit ordering, sample fault semantics | 03/07; CTL-T01–T07/T17 |
| R006–R009 | derivations, exact ZOH, conditioned coefficient and root algorithms, repeated-root guard and bounded residual checks | 07 R014 and G0-d remaining edge cases; CTL-T08–T12 |
| R010–R012 | deterministic resolver sequence, artifact criteria, fixed design and exact existing 04 acceptance | 04/07; CTL-T13–T16 |
| R013/R014 | actual-plant stability, atomic rejection, conservative learned continuous analysis unavailable decision | 05/07 must reconcile this staged policy; CTL-T18/T19 |
| R015 | executable test expansion and embedded current independent checks | substantive checklist mapping at suite closure; all production tests pending |
| R016 | Phase 2 boundary unchanged | no extra scope |

The individual hardening introduced staged arithmetic ordering, a cluster guard and conservative ML availability policy. Current provenance binding is §20 and 07. Remaining exact near-degenerate spectral feasibility, schema fixtures, dependency preflight, nonlinear qualification and adoption are open. No production implementation/model training or OEM certification. Use the integrated package, not older staged files.

### Additional checked public references for this revision

- [C4] SciPy `cont2discrete` documentation, https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.cont2discrete.html — zero-order hold option, checked public search excerpt 28 November 2026. Not a dependency pin.
- [C5] SciPy `place_poles` documentation, https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.place_poles.html — A−BK pole assignment, checked public search excerpt 28 November 2026.
- [C6] MathWorks PID Controller documentation, https://www.mathworks.com/help/simulink/slref/pidcontroller.html — clamping and back-calculation terminology; checked public search excerpt 28 November 2026. Does not establish the exact Balance Lab discrete realization or tuning values; those are project-specific.

## 20. Integrated gain and stability contract (v0.4.0)

The continuous teaching target ID is `BL.GAIN.CONT_PP.1` v1.0.0, with scale fixed at 1. The public continuous GainSpec accepts exactly `designMpKg,designHM` in addition to sourceId. Nominal uses 0,.6,1; scheduled uses actual configured mp,h,1; midpoint CI uses .4,.6,1; minimax uses the selected frozen row and its recorded design scale. These sources carry targetId/version and design coordinates; only minimax carries designArtifactSha256. Manual has null target/version, design fields and both artifact hashes. Learned and CI regression sources carry targetId/version `BL.GAIN.ZOH_PP.1`/1.0.0, null design coordinates/scale, modelArtifactSha256 equal raw parameter/regression artifact digest, and null designArtifactSha256. Public ML compatibility additionally binds the approved detached manifest hash at experiment/build level. No manual scale override. The fixed design artifact hash refers to immutable selected design bytes, not a changing qualification report; later evidence binds rather than edits those bytes. Use 07 §9.2 exact typed port and 05 rejection order. Continuous and discrete unavailable statuses are independent: manual allowed with explicit diagnostic; all other public classical sources reject if either unavailable; computed instability or boundary is allowed for classical sources. ML requires both reports available and discrete STABLE, irrespective of computed continuous instability/boundary. CI regression rejection is diagnostic, not missing evidence. Exact label and report proof obligations remain CTL-T09–T19, AI-T02/T09 and ARC-T04/T08. The strengthened near-cluster guard has not been independently proven for every gain vector; G0-d targeted edge review remains open.

## 21. Executed exact spectral decision feasibility (v0.8)

The previous approximate-root decision was checked on 120 nonclustered cutoff fixtures. 24 disagreed with exact represented-polynomial classification (11 continuous cases exercising §13.3 directly; 13 direct discrete-polynomial probes of the root-label primitive, not the full shifted F implementation). Example continuous ascending coefficients `[7.999999999999999e-07, 8.0000006, 6.0000001, 1]`: approximate old label STABLE, exact represented polynomial BOUNDARY. Do not interpret this as 24 observed failures of a production application. The stricter certificate in §14.1 detects disagreement and returns unavailable rather than silently replacing poles or changing thresholds.

| Verification | Actual scope/result |
|---|---|
| Exact rational known-factor cases (real, repeated, triple, conjugate, radius degree drop) | 480, agreement with known root locations |
| Actual plant/sample/gain matrices | 324, 189 conservatively unavailable under existing approximate/cluster policy; no unsafe accepted label against exact certificate |
| Independent mpmath 100-digit direct eigensolutions | 46 selected actual matrices; agreement |
| Rounded synthetic cluster probes | 120 |
| Nonclustered cutoff probes | 120, 24 old primitive disagreements now guarded |
| Bounded Node certificate parity vs independent Python rational calculation | 564 actual/synthetic represented cases; all agree |
| Scheduled design matrices | 508, all stable and agree |
| Minimax decay-margin matrices | 1920, zero decision disagreements; no change in candidate search |

The maximum counted operations in the 564-case Node certificate check was 20,891, conservative intermediate bit estimate 978. The additional 2,428 design/margin checks used at most 18203 operations and 714 bits. These are authoring reference checks against represented numerical matrices, not qualification of the future TypeScript engine or the complete plant/gain continuum.

Reproduce in the same scratch directory as the 03 §20 `root.mjs`: first extract the exact first Python fence from 02 §18.2 into `spectral_candidate.py`, retaining only the prefix before `max_gain=max_zoh=max_root=`, as in the original execution. Then extract the following three blocks and run `OPENBLAS_NUM_THREADS=1 python spectrum.py` and `OPENBLAS_NUM_THREADS=1 python designcheck.py`. These are authoring harnesses, not extra production paths. The independent Python predicate uses Fraction, and 46 selected actual matrices are also compared against high-precision mpmath eigensolutions. The generated Node certificate computes from represented F or represented continuous coefficients independently of the reported roots.

Extract this fenced block verbatim to a scratch file named `cert.mjs` (not a planned production file).

```javascript
import {Budget} from './root.mjs';
import fs from 'node:fs';
const zero=[0n,1n],one=[1n,1n],choose=[[1],[1,1],[1,2,1],[1,3,3,1]];
function certify(x){let B=new Budget(),p=[];try{
const add=(a,b)=>B.plus(a,b),mul=(a,b)=>B.times(a,b),sub=(a,b)=>B.sub(a,b),neg=a=>B.neg(a),int=i=>[BigInt(i),1n],pow=(a,k)=>{let r=one;for(let i=0;i<k;i++)r=mul(r,a);return r};
if(x.matrix){let A=x.matrix.map(r=>r.map(v=>B.from(v))),[a,b,c]=A[0],[d,e,f]=A[1];p=A.length===2?[sub(mul(a,e),mul(b,d)),neg(add(a,e)),one]:(()=>{let [g,h,i]=A[2],ei=sub(mul(e,i),mul(f,h)),di=sub(mul(d,i),mul(f,g)),dh=sub(mul(d,h),mul(e,g));return [neg(add(sub(mul(a,ei),mul(b,di)),mul(c,dh))),add(add(sub(mul(a,e),mul(b,d)),sub(mul(a,i),mul(c,g))),ei),neg(add(add(a,e),i)),one]})();}
else p=x.coeff.map(v=>B.from(v));
if(p.length<3||p.length>4||!p.at(-1)[0])throw Error('INPUT');
const trim=p=>{p=p.slice();while(p.length>1&&!p.at(-1)[0])p.pop();return p};
function hurwitz(q,strict){q=trim(q);let n=q.length-1;if(!q.at(-1)[0])throw Error('ZERO');if(q.at(-1)[0]<0n)q=q.map(neg);if(n===0)return true;if(q.slice(0,-1).some(v=>strict?v[0]<=0n:v[0]<0n))return false;if(n<3)return true;let delta=sub(mul(q[2],q[1]),mul(q[3],q[0]));return strict?delta[0]>0n:delta[0]>=0n}
function shift(t){return p.map((_,i)=>{let v=zero;for(let j=i;j<p.length;j++)v=add(v,mul(mul(p[j],int(choose[j][i])),pow(t,j-i)));return v})}
function disk(r,strict){let n=p.length-1,q=Array(n+1).fill(zero);for(let j=0;j<=n;j++)for(let a=0;a<=j;a++)for(let b=0;b<=n-j;b++)q[a+b]=add(q[a+b],mul(mul(p[j],pow(r,j)),int(choose[j][a]*choose[n-j][b]*(b%2?-1:1))));return (!strict||trim(q).length===n+1)&&hurwitz(q,strict)}
if(x.cutoff!==undefined){return {eligible:disk(B.from(x.cutoff),false),ops:B.n,peak:B.peak}}
let inner=x.discrete?disk(B.from(1-1e-7),true):hurwitz(shift(B.from(-1e-7)),true),outer=x.discrete?disk(B.from(1+1e-7),false):hurwitz(shift(B.from(1e-7)),false);if(inner&&!outer)throw Error('INCONSISTENT');return {label:inner?'STABLE':outer?'BOUNDARY':'UNSTABLE',ops:B.n,peak:B.peak};
}catch(e){return {label:'ANALYSIS_UNAVAILABLE',reason:e.message,ops:B.n,peak:B.peak}}}
let t=performance.now(),data=JSON.parse(fs.readFileSync(0,'utf8')),r=data.map(certify);console.log(JSON.stringify({elapsedMs:performance.now()-t,results:r}));
```

Extract this fenced block verbatim to a scratch file named `spectrum.py` (not a planned production file).

```python
import math, json, random, itertools, numpy as np, mpmath as mp
from fractions import Fraction as F
from pathlib import Path
from collections import Counter
# Existing candidate arithmetic, extracted from exact baseline by run driver.
exec(Path('spectral_candidate.py').read_text())
from math import comb
mp.mp.dps=100
E=F.from_float(1e-7); Rlo=F.from_float(1-1e-7); Rhi=F.from_float(1+1e-7)
def trim(p):
    p=list(p)
    while len(p)>1 and p[-1]==0:p.pop()
    return p
def hurwitz(p,strict):
    p=trim(p); n=len(p)-1
    if p[-1]<0:p=[-v for v in p]
    if n==0:return p[0]!=0
    a=p[:-1]
    if strict and min(a)<=0 or not strict and min(a)<0:return False
    if n<3:return True
    d=p[2]*p[1]-p[3]*p[0]
    return d>0 if strict else d>=0

def shift(p,t):return [sum(p[j]*comb(j,i)*t**(j-i) for j in range(i,len(p))) for i in range(len(p))]
def disk(p,r,strict):
    n=len(p)-1; q=[F(0)]*(n+1)
    for j,c in enumerate(p):
        for a in range(j+1):
            for b in range(n-j+1):q[a+b]+=c*r**j*comb(j,a)*comb(n-j,b)*(-1)**b
    return (not strict or len(trim(q))==n+1) and hurwitz(q,strict)
def classify(p,discrete):
    inner,outer=(disk(p,Rlo,True),disk(p,Rhi,False)) if discrete else (hurwitz(shift(p,-E),True),hurwitz(shift(p,E),False))
    assert not inner or outer
    return 'STABLE' if inner else 'BOUNDARY' if outer else 'UNSTABLE'
def mul(p,q):
    r=[F(0)]*(len(p)+len(q)-1)
    for i,a in enumerate(p):
        for j,b in enumerate(q):r[i+j]+=a*b
    return r

def known(real, pair=None):
    p=[F(1)]
    for r in real:p=mul(p,[-r,F(1)])
    if pair:
        a,b=pair;p=mul(p,[a*a+b*b,-2*a,F(1)])
    return p

def expected(real,pair,discrete):
    if discrete:
        r2=[r*r for r in real]+([pair[0]**2+pair[1]**2] if pair else []); v=max(r2)
        return 'STABLE' if v<Rlo**2 else 'UNSTABLE' if v>Rhi**2 else 'BOUNDARY'
    v=max(real+([pair[0]] if pair else []))
    return 'STABLE' if v<-E else 'UNSTABLE' if v>E else 'BOUNDARY'

def fcoeff(Fm):
    A=[[F.from_float(float(v)) for v in row] for row in Fm];a,b=A[0][:2];d,e=A[1][:2]
    if len(A)==2:return [a*e-b*d,-a-e,F(1)]
    c=A[0][2];f=A[1][2];g,h,i=A[2]
    return [-(a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g)),(a*e-b*d)+(a*i-c*g)+(e*i-f*h),-a-e-i,F(1)]

def mpq(q):return mp.mpf(q.numerator)/q.denominator
nodeCases=[]; nodeExpected=[]
rng=random.Random(280326); counts=Counter(); old_mismatch=[]; unavailable=0; checked=0; worstbits=0
# Exact independent factored oracle: real, repeated/triple, conjugate, strict/closed and radius -R degree loss.
for discrete in (False,True):
    cuts=[-E,E,F(0)] if not discrete else [-Rhi,-Rlo,F(0),Rlo,Rhi]
    vals=[t+d for t in cuts for d in [F(0),F(1,2**60),-F(1,2**60),F(1,2**25),-F(1,2**25)]]
    for a in vals:
        for b in (a,F(-1,4),F(0)):
            for rr,cc in [([a,b],None),([a,a,b],None),([b],(a,F(1,2**26))),([b],(a,F(0)))]:
                p=known(rr,cc);ex=expected(rr,cc,discrete);ac=classify(p,discrete);assert ac==ex,(p,ex,ac);counts['factored']+=1
# Actual plant matrices: old spectral candidate vs exact char polynomial certificate and independent high-precision eigensolutions.
# Focus Ki tiny, Kp=G near zero modes, Kd near 0; plus representative ordinary gains.
for ts in PER:
    for m,h in [(0,.6),(.55,.6),(.8,.3)]:
        I,G,b,*_=plant(m,h)
        gs=[[G+d,k,dd] for d in [-1e-6,0,1e-6] for k in [0,1e-20,1e-14,1e-8] for dd in [0,.5]]
        gs += [[20,22,2.6],[0,0,0],[80,120,20]]
        for g in gs:
            A=closed(m,h,ts,g); p=fcoeff(A); exact=classify(p,True)
            try:
                old=label(candidate_spectrum(A,ts))
            except (AssertionError,ValueError,ZeroDivisionError): old='ANALYSIS_UNAVAILABLE'
            new=old if old==exact else 'ANALYSIS_UNAVAILABLE'
            if old not in (exact,'ANALYSIS_UNAVAILABLE'):old_mismatch.append(dict(ts=ts,m=m,h=h,g=g,old=old,exact=exact))
            nodeCases.append(dict(matrix=A.tolist(),discrete=True));nodeExpected.append(exact)
            counts['actual_matrix']+=1;unavailable+=new=='ANALYSIS_UNAVAILABLE'
            assert new in (exact,'ANALYSIS_UNAVAILABLE')
            # High-precision independent eigensolutions for subset (avoid numerically exact boundary from finite precision).
            if counts['actual_matrix']%7==0:
                M=mp.matrix([[mpq(F.from_float(float(v))) for v in row] for row in A]); roots_hp=mp.eig(M,left=False,right=False);rho=max(abs(v) for v in roots_hp);delta=min(abs(rho-mpq(Rlo)),abs(rho-mpq(Rhi)))
                if delta>mp.mpf('1e-50'):
                    hp='STABLE' if rho<mpq(Rlo) else 'UNSTABLE' if rho>mpq(Rhi) else 'BOUNDARY';assert hp==exact,(g,ts,hp,exact);checked+=1
# Synthetic actual binary64 polynomials close to classification boundary, including a rounded triple around s=+E.
for discrete in (False,True):
    for j in range(60):
        t=F.from_float((1+1e-7) if discrete else 1e-7); d=F(rng.choice([-1,1]),2**rng.randint(24,56)); real=[t+d,t-d,t+2*d]
        pp=known(real); pp=[F.from_float(float(v)) for v in pp];ex=classify(pp,discrete)
        try:old=label(roots(np.array([float(z) for z in reversed(pp[:-1])])),discrete)
        except (AssertionError,ValueError,ZeroDivisionError):old='ANALYSIS_UNAVAILABLE'
        if old not in (ex,'ANALYSIS_UNAVAILABLE'):old_mismatch.append(dict(synthetic=True,discrete=discrete,coeff=[float(z) for z in pp],old=old,exact=ex))
        # certificate for represented coefficients, not the unrounded factor roots
        nodeCases.append(dict(coeff=[float(v) for v in pp],discrete=discrete));nodeExpected.append(ex)
        counts['rounded_cluster']+=1
print(json.dumps(dict(cases=counts,highPrecisionActual=checked,actualUnavailable=unavailable,oldLabelDisagreements=len(old_mismatch),examples=old_mismatch[:6]),indent=2))
# Nonclustered threshold cases: compare previous finite root label with exact coefficient decision.
cut_cases=[]
for discrete in (False, True):
    centers=[float(-E),float(E)] if not discrete else [float(Rlo),float(Rhi),-float(Rlo),-float(Rhi)]
    for t in centers:
        for direction in (-math.inf,math.inf):
            for steps in (0,1,2,4,16):
                z=t
                for _ in range(steps):z=math.nextafter(z,direction)
                for others in [[F(-1,4)],[F(-1,4),F(-1,2)]] if discrete else [[F(-2)],[F(-2),F(-4)]]:
                    p=[F.from_float(float(v)) for v in known([F.from_float(z),*others])];expected_label=classify(p,discrete)
                    try: previous=label(roots(np.array([float(v) for v in reversed(p[:-1])])),discrete)
                    except (AssertionError,ValueError,ZeroDivisionError):previous='ANALYSIS_UNAVAILABLE'
                    nodeCases.append(dict(coeff=[float(v) for v in p],discrete=discrete));nodeExpected.append(expected_label)
                    if previous not in (expected_label,'ANALYSIS_UNAVAILABLE'):cut_cases.append(dict(discrete=discrete,coeff=[float(v) for v in p],previous=previous,exact=expected_label))
print(json.dumps(dict(nonclustered_cases=120,disagreements=len(cut_cases),continuousDisagreements=sum(not x['discrete'] for x in cut_cases),directDiscretePolynomialDisagreements=sum(x['discrete'] for x in cut_cases),examples=cut_cases[:5]),indent=2))

import subprocess
r=json.loads(subprocess.run(['node','cert.mjs'],input=json.dumps(nodeCases),text=True,capture_output=True,check=True).stdout)
assert [x['label'] for x in r['results']]==nodeExpected
print(json.dumps(dict(nodeCertificateCases=len(nodeCases),maxOps=max(x['ops'] for x in r['results']),maxBits=max(x['peak'] for x in r['results']),nodeElapsedMs=r['elapsedMs']),indent=2))
```

Extract this fenced block verbatim to a scratch file named `designcheck.py` (not a planned production file).

```python
import json,subprocess,numpy as np,math,itertools
from pathlib import Path
# Reuse only definitions, not existing test loops.
s=Path('spectrum.py').read_text();exec(s.split('nodeCases=[];')[0]);cases=[];expected=[];design_n=0;design_disagree=0;decay_n=0;decay_disagree=0
for ts in PER:
    for m,h in GRID+INTERIOR:
        g=design(m,h,ts);A=closed(m,h,ts,g);p=fcoeff(A);ex=classify(p,True);assert ex=='STABLE' and label(candidate_spectrum(A,ts))==ex;cases.append(dict(matrix=A.tolist(),discrete=True));expected.append(ex);design_n+=1
    for m,h,scale in itertools.product([.2,.4,.6,.8],[.45,.6],[.75,1,1.25,1.5]):
        g=design(m,h,ts,scale)
        if np.any(g<0) or np.any(g>[80,120,20]):continue
        for mm,hh in DESIGN:
            A=closed(mm,hh,ts,g);p=fcoeff(A);cutoff=math.exp(-.5*ts);ex=disk(p,F.from_float(cutoff),False);actual=max(abs(candidate_spectrum(A,ts)))<=cutoff;assert actual==ex;cases.append(dict(matrix=A.tolist(),discrete=True,cutoff=cutoff));expected.append(ex);decay_n+=1
r=json.loads(subprocess.run(['node','cert.mjs'],input=json.dumps(cases),text=True,capture_output=True,check=True).stdout);assert [z.get('eligible',z.get('label')) for z in r['results']]==expected
print(json.dumps(dict(gainDesignSpectra=design_n,minimaxMarginMatrices=decay_n,certificateMismatches=0,maxOps=max(z['ops'] for z in r['results']),maxBits=max(z['peak'] for z in r['results']),nodeElapsedMs=r['elapsedMs']),indent=2))
```

## v0.10 execution traceability binding

All original normative requirements and test definitions remain unchanged. Use the master checklist §7 and §9 per-ID routing, 07 §22 subcase evidence and actual prerequisite policy. An aggregate test cannot pass on a subset of its required cases. Prior authoring results are evidence only; no production or approval status inferred.
