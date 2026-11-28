# BL-SSOT-03 — Numerical Solver and Simulation Runtime

**Issue:** v0.7.0 | 28 November 2026  
**Status:** v0.10 traceability candidate; G0 OPEN; not adopted; production qualification NOT_RUN
**Authority:** eight owners in Balance_Lab_SSOT_Traceability_v0.10.zip; SSOT-00 v0.8.0, SSOT-01–07 v0.7.0; exact identities in master checklist.
**Release profile:** Phase 1 FDP; one deterministic fixed-pivot plant per run; browser-based simulation

**Integrated authority note:** Current candidate v0.10; previous revision records and source identities describe historical inputs. Current owner bindings and remaining G0 items are in this issue and the accompanying master checklist. No older owner overrides this suite.

## 0. Source basis and ownership

Read this document with the exact preceding master and physical documents and the accompanying controller candidate. Historical sources are the deployment/audit archives identified by the historical source archive hashes in SSOT-00. Original `simulate` couples control and RK4 at 5 ms, checks the ±90-degree threshold only on sampled states and records a final command that never acts. Its audit demonstrates good numerical agreement in eight reference cases but does not qualify threshold localization or successor timing/metrics. Retain RK4 as a justified efficient method for the smooth two-state plant; separate timing, discontinuities, state/command recording and numeric faults. References [N1–N3] support RK methods, DOP853 and event detection limitations, not the project's numerical tolerances or release validity.

This specification owns numerical execution, time semantics, event detection, trace integrity, bounded deterministic scheduling and the runtime-facing evidence contract. SSOT-01 owns f, physical state and actuator/disturbance semantics; SSOT-02 owns control and gain design; SSOT-04 owns metrics/windows, experimental protocols and export meaning; SSOT-05 owns learned artifact; SSOT-06 presentation; SSOT-07 concrete schemas, worker protocol and deployment. No UI, training script or metric routine may independently advance the simulation. SHALL clauses become normative only on adoption. This is not a production implementation or hardware validation.


Exact input identities (SHA-256 of source bytes):

- `BL_SSOT_03_SIMULATION_RUNTIME.md` (Balance_Lab_SSOT_Lean_v0.6): `46e3ebad51de9d5ecca38ce7063078c07f3a9511acd6789b059139d49b4abb4a`
- `BL_SSOT_00_MASTER_GOVERNANCE.md` (Balance_Lab_Hardened_SSOT_00): `c1e1a524e6866909e16f613cdb789ea4cfc2d5dd9ef8159f15720632b6655077`
- `BL_SSOT_01_PHYSICAL_SYSTEM.md` (Balance_Lab_Hardened_SSOT_01): `4c40cb55a5d50623e1579e56966d758b299e8d780f8af8c48654a34381683025`
- `BL_SSOT_02_PID_CLASSICAL_CONTROL.md` (Balance_Lab_Hardened_SSOT_02): `ada30b580947179d32d82167f3deee4295ba6d36df7c789e3620d9674091b653`
- Parent archive: `ab2d122a1a7e7c679dae696c3a2e2236ffbdd0d7a2c67e5cf2c4d51f4b6c87ed`. CRC and published SHA-256 verified.

## 1. Numerical profile and immutable run configuration

**BL03-R001 — Execution identity.** `BL.RUNTIME.SAMPLE_HOLD_RK4.1` v1.0.0, binary64, planar fixed-pivot physical model version 1.0.0, PID realization `BL.CTRL.PID.IDEAL.1`. Use only qualified profile combinations. One physical trajectory per lane. Comparative execution is an assembly of independently reset runs with identical plant settings and explicitly permitted comparison differences per 04 (including same gain source where appropriate), not a coupled four-plant simulation. No online training, load mutation, wall-clock real-time control, hardware communications, stochastic sensor models or contact dynamics in Phase 1.

**BL03-R002 — Timing envelope.** Use integer microsecond tick coordinates for exact scheduled times (safe integers); convert to seconds for differential equations and durations. Threshold event time is fractional, binary64 seconds, and is never rounded to the scheduler grid internally. Display may round, but export retains full precision. The runtime may use a split step shorter than the configured maximum to meet a scheduled boundary. All durations positive, except an already terminal state may have zero observation duration. The release physical initial conditions are those in SSOT-01; analytical test fixtures may use other declared values outside UI configuration and must not be published as valid participant runs.

| Parameter | Phase 1 allowed | Default |
|---|---|---|
| Horizon H | 8 s (8,000,000 us) | 8 s |
| Sample period Ts | 5, 10, 25, 50 ms (5,000–50,000 us discrete set) | 5 ms |
| Maximum RK4 step hmax | 0.25, 0.50, 1.00 ms | 1 ms |
| Pulse | 2.50–2.75 s, half-open; signed amplitude from physical config | 1.5 N·m |
| Reference | theta=0 | fixed |
| Failure threshold | abs(theta)=pi/2 | fixed |
| Sensor profile | ideal sampled state | fixed |
| Actuator profile | instantaneous saturated torque | fixed |
| Randomness | none in Phase 1 runtime; seed explicitly null | null |

Each Ts is an integer multiple of each hmax and both pulse boundaries align with all permitted sample periods. The implementation shall still support independent segment scheduling; test off-sample boundaries in isolated scheduler fixtures. Horizon is not user-editable for this release, avoiding inconsistent metric windows and resource use. Controller period is independent from physics step; refinement cannot change gains or sample rate. ML source is valid at Ts=5 ms only, per SSOT-02. No automatic adaptive change of hmax or Ts during a normal run. Numerical reference profiles, not participant modes, may refine further.

**BL03-R003 — Preflight and identity.** Freeze all physical, controller, numerical and experiment inputs, selected gains, gain source/design/ML provenance, sample period, horizon, metrics contract version and artifact hashes before allocating trajectories. Validate once through each domain boundary; verify compatible version/profile combinations and resource budget. Compute deterministic canonical configuration identity through SSOT-07 serialization; separate unique request/run ID from reproducibility identity. A repeated run of the same validated configuration may receive a new run ID but identical computation semantics. Runtime must not read mutable UI state. Invalid configuration, gain design failure, prediction rejection or analysis unavailable (where automatic source blocked by SSOT-02) are preflight rejection, not physical failure or zero metric. A valid manual unstable configuration is permitted. No hidden substitution, defaulting, resampling or clipping of settings.

## 2. Causal sample/hold algorithm

**BL03-R004 — Initialization and sample order.** At t=0 create plant state (theta0,0) and xI=0. First record accepted state. Check finiteness and threshold before any sample. If terminal, record terminal reason without command. Otherwise execute SSOT-02 sample transaction against accepted observation exactly at t=0, resolve actual applied torque via SSOT-01, and compute proposed next controller state. Preserve that state proposal separately from committed xI. Select disturbance for current segment by half-open interval. Do not use future pulse information in the controller. For sample k, hold its applied torque constant until next sample or earlier terminal event. Disturbance may change inside that interval independently. Neither controller nor actuator is reevaluated at RK stages.

**BL03-R005 — Boundary order and transactions.** At each accepted time, select next step end = min(t+hmax, next controller sample, next disturbance edge, H). At the start of each physics segment evaluate d by the physical profile; keep it fixed through all stages including the right endpoint. The following interval uses the new d. Schedule with integer tick arithmetic; never compare accumulated floating-point time to trigger a pulse or sample. For a full accepted step, atomically append accepted state and segment data, advance time and account executed duration. If threshold event occurs before or at endpoint, truncate segment, close active command and terminate immediately. Do not proceed to scheduled boundary processing. At a nonterminal controller sample boundary, commit prior proposal (only after full sample interval executed), then take a new observation and command. At H, terminate without a fresh command or integral commit; no next sample follows. Reached pulse/H markers are retained independently of sample processing (§12.3). If a pulse edge and a sample coincide, physical state is continuous, previous segment used previous d, sample sees accepted state, new segment uses new d. This approximates sampling a continuous plant under piecewise constant inputs with explicit Euler PID integration at its own rate; RK4 is not exact continuous propagation.

Precedence at identical logical time: accepted state validity/threshold event first, horizon second, then scheduled next sample and next disturbance segment. Invalid numerical state supersedes an event computed from invalid data. Cancellation observed between transactions stops before another step or command. A user cancel arriving after a completed terminal transaction does not replace that completed outcome. No phantom terminal command, no skipped first interval, no use of command computed at end of interval for that interval. Disturbance exposure and controller updates are distinct records even if aligned.

## 3. RK4 integration and dense trace

**BL03-R006 — Integrator.** For continuous state x=[theta,omega], held u=applied torque and d, let f be the pure SSOT-01 derivative. For step length dt seconds:

```
k1 = f(x,u,d)
k2 = f(x+dt*k1/2,u,d)
k3 = f(x+dt*k2/2,u,d)
k4 = f(x+dt*k3,u,d)
xNext = x + dt*(k1+2*k2+2*k3+k4)/6
```

Check finiteness of each intermediate stage, derivative, proposed state and all accepted outputs. Stage values beyond threshold are allowed only for bracketing, not accepted continuation. Do not wrap theta, clip omega, or inject artificial damping. Do not interpolate pre-recorded physics. Same pure kernel for every gain source. RK4 is fourth order globally for smooth fixed-input intervals; discontinuities are explicit boundaries and are never integrated across using mixed stage torques. Controller decisions may change with step refinement near saturation branches; compare full realized closed-loop trajectories with independent reference, not just open-loop order claims.

**BL03-R007 — Dense representation.** Record the two endpoint states and their derivatives f0 and f1 evaluated with the same held torque and d for that step. For normalized q=(t-t0)/dt in [0,1], define componentwise cubic Hermite interpolation:

$$p(q)=(2q^3-3q^2+1)x_0+(q^3-2q^2+q)dt f_0+(-2q^3+3q^2)x_1+(q^3-q^2)dt f_1.$$

The dense representation is an approximation, not an exact continuous solution. Theta and omega are interpolated as separate state components; the derivative of interpolated theta need not equal interpolated omega exactly. The discrepancy must meet reference and energy criteria. No derivative reconstructed from rendering. For partial terminal step preserve original interpolation basis (full trial endpoints, derivatives, original dt, accepted qEnd); the beyond-event trial endpoint is not an accepted trace sample or viewable continuation. All accepted queries restrict q to [0,qEnd]. Metrics and replay use the same dense state, and step boundaries have a unique state. Commands/d are left-held on half-open executed intervals; at a terminal timestamp no new command exists. An end-of-run display may identify the last applied interval explicitly.

## 4. Threshold event localization

**BL03-R008 — First reachable threshold in numerical interpolation.** At each valid trial step, find earliest root of `p_theta(q)-pi/2=0` or `p_theta(q)+pi/2=0` on [0,1], including tangency. Use the certified exact-root primitive in §13.2 for both signed boundaries and stationary extrema; test both endpoints, and isolate every distinct root with bounded refinement. Do not assume endpoint signs alone catch all crossings. Classify a root from the actual interpolant signs or exact equality, not by rounding a near miss into contact. Flag NEAR_GRAZING when an interior stationary value differs from either signed threshold by <=1e-9 rad; include any roots with near-zero interpolated rate, and slow near-threshold endpoint misses, in refinement per §13.3. Nonfinite coefficients are NUMERICAL_FAULT; finite unresolved root topology follows the EVENT_AMBIGUOUS protocol in §13.3. If no interpolant root is located but near-grazing classification is present, do not fabricate threshold time: require diagnostic refinement; if agreement cannot be established within the declared profile, terminate as EVENT_AMBIGUOUS (unless cancellation, resource or nonfinite fault takes precedence as specified in §13.3). If root exists, choose earliest q, evaluate both states by dense output, preserve event direction and residual; no artificial angle snapping. A near-grazing root requires refinement agreement before acceptance of that segment, not only before ranked comparison. Bisection stop when time bracket <=1e-10 s AND abs(theta residual)<=1e-9 rad; max 80 iterations, else fault. For an exact endpoint root use the endpoint. No global guarantee of detecting a true continuous crossing hidden by numerical approximation; this locates the first event of the numerical interpolant. Near-grazing cases must be independently tested and reported; production qualification compares transversal events to high-accuracy reference.

**BL03-R009 — Event and terminal truncation.** On event at qEnd, accepted dtExecuted=qEnd*dt and state=p(qEnd). Close active controller interval at event time; preserve command and disturbance only over executed portion. Do not append trial endpoint to accepted state sequence. Do not commit proposed integral state if terminal, even when full sample elapsed (no subsequent sample). Threshold equals pedagogical failure, not collision. Zero-duration segments are not emitted; if starting state already at threshold, no command is computed. Terminal record contains reason, time, state, optional sign, localization residual, original step index and event quality flags. Numerical ambiguity or inability to establish reliable event is not a physical outcome. Required refinement for near grazing: start from the original trial step x0,t0 with exactly the same held inputs, integrate that exact trial duration using 2 and 4 equal RK4 substeps (at most six diagnostic attempts total, stop refined path at first event). Locate earliest event independently in each refined dense trace. If original and both refined traces reach the same signed threshold and event times agree pairwise within 1e-4 s, retain the original event and record agreement. If all three have no root and both refined traces have strictly greater than 1e-9 rad minimum distance from either boundary, accept the original full segment, with recorded no-event agreement. Any other case, including original/refined existence or sign disagreement, persistent near miss, unresolved localization or conflicting times, terminates EVENT_AMBIGUOUS at the last accepted state (not at a speculative root). Never change original accepted profile to a diagnostic profile. Record each investigation, including successful no-event cases, original step/time, original sign/time or null, each refined sign/time or null, minimum boundary distance for no-event cases, disposition and counts.

## 5. Trace contract and metric handoff

**BL03-R010 — Distinct record families.** Exact logical contracts, concrete fields/schema in SSOT-07:

| Family | Required semantics |
|---|---|
| Header | schema, runtime/model/controller/gain IDs and versions, immutable config, provenance/hash, Ts,hmax,H, solver identity, seed=null, units, run/request ID |
| State samples | accepted initial, all accepted solver endpoints, terminal; monotonically increasing timestamps, theta/omega, energy from physical model if stored |
| Controller intervals | start,end, observation, gains and P/I/D, raw, applied, cap, clipped/atLimit, proposed integral delta/state, committed flag; end may be shortened by terminal/cancel/fault |
| Physics segments | start,end, original trial dt and qEnd, x0,x1trial,f0,f1, command interval index, d, accepted duration; positive duration and contiguous accepted time |
| Scheduled markers | actual reached pulse start/end and horizon; SAMPLE only for positive executed command; include zero-amplitude scheduled pulse separately from actual disturbance exposure |
| Terminal | reason, last valid state/time, diagnostic and event quality; no unexecuted command; numerical validity status |

State samples have no intrinsic torque field representing future command. For table presentation combine records only by explicit timestamp/interval association. All accepted intervals cover [0,Tend] without overlaps or gaps: adjacent records share the identical stored endpoint time, scheduled times use exact tick conversion, and reconstructed dense endpoint state/time comparisons use absolute 1e-10 s, 1e-9 rad and 1e-8 rad/s tolerances. Command records with zero executed duration are not emitted (including cancel/fault before the first accepted interval). No accepted segment spans a control or disturbance boundary. Partial fault/cancel trace may exist only through last valid accepted state; no invalid state serialized or synthetic values. Do not confuse trial endpoint fields with accepted trajectory. Export must make this distinction machine-readable. Exact replay may use stored samples/segments with no resimulation; a separate reproduce action recomputes using the original configuration and versions. Rendering seeks in accepted time, never beyond terminal.

**BL03-R011 — Integration evidence for SSOT-04.** Runtime supplies the accepted dense segment and held inputs, plus exact interval exposure. SSOT-04 computes metrics from that contract, not from chart samples or nominal sample count. For energy/reference checks runtime author/test harness may integrate independent physical power along dense traces. Proposed production metric integration handoff: integrate polynomial moments on accepted q intervals exactly or by sufficiently high-order quadrature; split absolute-valued integrands at real roots of the relevant dense state; apply held d/torque on each segment. For example signed work integrates tau*omega, absolute mechanical work integrates abs(tau*omega) with velocity zero crossings, and damping loss integrates b*omega². No endpoint averaging across discontinuities. Time-weighted error uses actual t, not array indices. SSOT-04 owns final quadrature definitions, tolerance bands, recovery and failure censoring; no metric from an invalid partial result can enter rankings. On partial terminal interval, use actual accepted dt; no normalization to planned H unless explicitly defined as a censored/penalized analysis in 04. No electrical energy inference.

## 6. Status, faults and reproducibility

**BL03-R012 — Execution statuses.** Preflight result either ACCEPTED or REJECTED with reason (INVALID_CONFIGURATION, DESIGN_FAILURE, ML_REJECTED, ANALYSIS_UNAVAILABLE, RESOURCE_LIMIT or incompatible artifact). Accepted run terminal reasons: HORIZON_REACHED, TILT_LIMIT, CANCELLED, NUMERICAL_FAULT, EVENT_AMBIGUOUS, RESOURCE_LIMIT, ENGINE_FAULT. ENGINE_FAULT is a runtime/orchestration failure, never a physical failure; a forced worker termination without an independently committed valid trace has no trace and only a lane-level execution outcome. An accepted lane never executed after another lane is rejected or request is cancelled has execution status NOT_EXECUTED and no terminal reason. Local stability fields from 02 remain independent. Recovery fields from 04 are separate (not present until defined there); HORIZON_REACHED alone says nothing about recovered/stable. TILT_LIMIT is a finite valid physical outcome within simulation semantics; CANCELLED, numerical/engine/resource failure and preflight reject are unrankable. A zero-disturbance run must not manufacture disturbance recovery; 04 defines NOT_APPLICABLE. No fabricated samples after terminal, no NaN/Infinity in JSON, no missing values converted to zero. Use last valid state and structured diagnostic; report partial data as incomplete, not a successful run.

**BL03-R013 — Resource and scheduling bounds.** Maximum normal accepted steps 32,000 per lane at 0.25 ms × 8 s (plus initial sample); max 1,600 sample commands. Four-lane comparison at most 128,000 normal physics steps and 6,400 sample commands. Reference/diagnostic event refinement bounded separately by R009. Count attempted steps and event operations, including diagnostic work; normal profile hard limit 32,000+4 per lane, diagnostic maximum six additional RK steps per event investigation under R009, at most 128 investigations (768 additional steps) per lane; at most 80 bisection iterations per bracket, at most 6 threshold brackets per trial or diagnostic substep. Exceeding the investigation limit is RESOURCE_LIMIT, not an accepted unrefined event. If limits exceeded, RESOURCE_LIMIT/NUMERICAL_FAULT with explicit reason, not indefinite loop. Use a worker and bounded typed numeric storage or equivalent compact representation; SSOT-07 fixes byte budgets and measured device latency. Prevent unbounded queue, more than one active experiment request, uncontrolled concurrency and repeated stale commits. Phase 1 permits four lanes within a single comparative request; schedule sequentially in declared lane order without sharing controller state. No interactive research sweep beyond that request.

**BL03-R014 — Cancellation and progress.** Check cooperative cancellation at least every 128 normal steps and before/after diagnostic localization and before final commit. Worker must yield or use a cancellation mechanism that can actually receive the signal; a synchronous loop merely reading an inaccessible message queue is not acceptable. SSOT-07 defines protocol/timeout and forced termination recovery. Progress is completed accepted simulated intervals/lanes relative to planned workload; terminal early states count lane completion only when outcome committed. Progress wall-clock independent, no fabricated percent. Request ID/config hash accompanies every progress/result message. Stale responses cannot replace newer runs. Pause/play controls operate on replay, not the numerical integration clock; cancellation is the only in-flight user execution intervention. Changes to settings create a new configuration, not mutation of existing trace.

**BL03-R015 — Reproducibility.** Same inputs, algorithms and runtime version in same supported environment shall produce identical deterministic numerical records excluding IDs/timestamps/progress; across supported engines require numerical equivalence as below, not bitwise identity of math library functions. Use full precision numeric serialization and explicit versions. Replay cannot change data; rerun compares derived trace and outcome. No random sensor data, current time or rendering frame rate in computation. Export only validated records; 04/07 own canonical schema, import validation and content hash. Compare signed symmetric cases by negating theta,omega,torques and integral contributions, preserving statuses and magnitudes within tolerance.

## 7. Numerical qualification plan and predeclared tolerances

**BL03-R016 — Independent oracle and reference cases.** Independent Python implementation (NumPy/SciPy versions pinned in 07) integrates each held-input segment with solve_ivp(method='DOP853',rtol=1e-12,atol=1e-13,max_step<=0.00025 s), resetting at scheduled sample/pulse times; independent controller update reproduces SSOT-02 mathematical equations (not importing production kernel). Exact linear matrix methods from 02 used for linear tests only. For first threshold use independent event root search and refined max step; SciPy's sign-change detection alone can miss multiple crossings. Use dense sampling/extrema checks for near-grazing fixtures and confirm convergence with max_step halved; if oracle itself ambiguous, classify diagnostic and do not assert exact reference. Compare actual realized discrete command sequence and continuous states, not continuous PID substituted for sampled PID. Reference trajectories must not be generated using production numerical output. Document every fixture, solver versions, event classification and comparison window.

**BL03-R017 — Acceptance thresholds.** Candidate numerical tolerances specified before production tests. See §§12–15 for exact operational elaboration. All valid tested trajectories must be finite, torque bound exact, clocks/segment boundaries exact integer ticks, no invalid state accepted and no terminal continuation. For transversal events with abs(omega_event)>=0.05 rad/s in oracle, compare event time absolute <=1e-4 s, event theta residual <=1e-9 rad relative to interpolant, sign/outcome equal. At shared times through min terminal times require max absolute error <=1e-4 rad theta and <=1e-3 rad/s omega, including default and coarser sample periods at hmax=1ms; compare at every controller tick, pulse edge and fixed 1ms grid, plus terminal where common. Torque commands compared at identical nonterminal ticks with absolute <=0.02 N·m (raw and applied); saturation branch equality except when oracle raw lies within 0.02 N·m of cap, in which case record and inspect difference, do not hide trajectory discrepancy. Integral state <=0.002 N·m at common ticks. Recheck step refinement .5 and .25ms at fixed Ts/gains; same accuracy requirements, errors not worse beyond 1e-9 rad/1e-8 rad/s allowance for smooth analytic fixtures, where expected order demonstrated in separate larger-step fixture. Non-smooth branch trajectories assessed by accuracy/outcome, no universal fourth-order convergence ratio asserted. Cross-browser equivalence same thresholds and outcomes for qualified nonambiguous runs; any discrepancy outside tolerances blocks affected profile.

For physics-only constant-input tests compare conservation/dissipation residual `Eend-Estart-Wa-Wd+D` using independent quadrature; absolute <=1e-5 J + 1e-6 times sum of absolute energy/work/dissipation magnitudes over valid reference test window. Use dense integration with independent high-order Gaussian quadrature in author/reference tests. This is numerical consistency, not motor efficiency. For unforced undamped fixture energy residual <=1e-5 J over declared window; damped unforced should not increase energy beyond per-step tolerance 1e-8 J. Exact zero equilibrium stays zero. Analytic linear smooth fixture y'=lambda*y (lambda=-2 s^-1) at h=.1,.05,.025 s over 1s demonstrates RK4 global order: error ratios 12–20 where above floating point floor. These larger steps are fixture-only, not release settings. Event grazing and classification near tolerance require explicit diagnostic handling, not artificial success. Production tolerances may be tightened through adopted revision; no loosening after failures without review.

## 8. Required test registry

| ID | Test definition / independent expected result |
|---|---|
| NUM-T01 | zero equilibrium, zero pulse across all gain sources incl unstable manual; all state values zero, local stability separate |
| NUM-T02 | analytic RK4 order fixture; analytic constant-rate and constant-acceleration fixtures; verify accepted times |
| NUM-T03 | compare nominal and loaded nonlinear traces to segmented DOP853 at all Ts and hmax combinations, with both signs and at least one run per anti-windup option |
| NUM-T04 | signed threshold crossing near start of a step and event coincident with controller/horizon boundary; interpolate root, no phantom sample |
| NUM-T05 | synthetic cubic with two crossings despite equal endpoint signs and tangency; test extrema partition and earliest event; original+2/4 substeps agreement on signed event or clear no-event; original/refined disagreement, persistent near miss and budget exhaustion are explicit incomplete outcomes |
| NUM-T06 | actual physical threshold case vs refined DOP853, both signs, low actuator cap |
| NUM-T07 | pulse boundaries half-open; exact integrated disturbance impulse; off-grid independent scheduler fixture verifies split and left-input endpoint |
| NUM-T08 | independent sample/solver periods: fixed gains/period, changing hmax leaves controller timestamps unchanged until terminal |
| NUM-T09 | initial state recorded once, final H has state but no new command; previous integral proposal not committed at terminal |
| NUM-T10 | partial terminal segment: command and d durations sum to accepted time; no trial endpoint accepted |
| NUM-T11 | zero and saturated actuator commands; trace raw/applied/flags and P/I/D exact; negative cap rejected |
| NUM-T12 | free undamped/damped and driven physics fixtures with energy identity and independent integration; sign symmetry |
| NUM-T13 | deliberate nonfinite stage/fault injection and invalid configuration; no fabricated continuation or rankable metrics |
| NUM-T14 | repeated run/reset, same deterministic config; same values; playback independent of render speed/frame drops |
| NUM-T15 | compare single and four-lane execution identical lane outcomes; no cross-lane state leakage |
| NUM-T16 | cancel before first tick, mid-run, at terminal; no zero-duration command; last valid trace, never-executed lanes, forced worker failure without trace, correct request identity and no late overwrite |
| NUM-T17 | budget bounds at min hmax and max lanes; diagnostic and memory limits; no unbounded work |
| NUM-T18 | cross-browser reference parity, actual anonymous deployment and offline tests owned by 07 |
| NUM-T19 | dense state at boundaries, velocity zero within step and partial interval; integration consumers receive restricted q range |
| NUM-T20 | trace export/import reconstruction with exact timestamps, no missing/duplicate intervals and invalid field rejection |

Minimum nonlinear reference matrix for NUM-T03/T06: (mp,h,theta0 degrees,d,cap) = (0,.6,8,1.5,12), (.55,.6,8,1.5,12), (.8,.6,25,5,2), (.8,.6,-25,-5,2), (.8,.3,8,-1.5,20), (.55,.6,0,0,12); use nominal, minimax and analytical sources, default conditional mode, all periods and three step profiles. In addition compare loaded default for NONE and BACK_CALCULATION at all periods and both signs. Add manual zero gains and deliberately high gains within bounds to exercise instability and clipping. SSOT-04 adds independent experimental qualification design and full signed stress grid; neither this matrix nor the 119 linear points establishes probability of physical reliability. Oracle runs may be compute-heavy; cloud CI only, not participant UI. Exact fixtures and runnable production test paths to be frozen in 07.

## 9. Logical handoffs and traceability

| Interface | Producer/consumer | Semantics |
|---|---|---|
| BL03-IF-A / IF-01/02 | 01/02 → 03 | physical evaluator, held torque/disturbance, ideal sample, integral proposal |
| BL03-IF-B / IF-03 | 02 → 03 | immutable gains, Ts and source, local analysis separate from runtime |
| BL03-IF-C / IF-04 | 04 → 03 | validated experiment snapshot, horizon/profile, no mutable UI references |
| BL03-IF-D / IF-05 | 03 → 04/06/07 | state/command/segment/terminal records and accepted dense representation |
| BL03-IF-E / IF-08 | 06/07 ↔ 03 | request/cancel/progress/result identity, playback reads only |

| Requirements | Master/historical repair |
|---|---|
| R001–003 | BL00-R002/006/007/009/011/014; P08/P11/P13 |
| R004–007 | BL00-R009/012/014; P05/P06/P11 |
| R008–009 | BL00-R010/012; P09 |
| R010–011 | BL00-R014; P05/P06/P10/P13 |
| R012–015 | BL00-R010/011/014/015/016/020; P02/P08/P13/P14 |
| R016–017 | BL00-R012/017; P15 |

## 10. Deferred runtime features and open decisions

**BL03-R018 — Phase 2 boundary.** Stiff motor electrical dynamics, contacts, wheel traction, stochastic sensors, adaptive solvers, variable mass, multi-agent simulation and long-running campaigns require separately identified numerical profiles, new event/causal contracts and qualification. This runtime cannot claim those capabilities from Phase 1. Do not expose the research campaign UI until separately adopted.

Decisions proposed for G0 review: D03-01 fixed 8s horizon and four periods, three hmax profiles; D03-02 integer microsecond scheduling with fractional terminal time; D03-03 RK4 and cubic Hermite dense traces; D03-04 threshold localization/ambiguity handling; D03-05 interval attribution and terminal precedence; D03-06 numerical tolerance and resource profiles. SSOT-04–07 now specify the downstream bindings; exact toolchain resolution, implementation and qualification remain pending. The selected authoring checks in §16 are not full trajectory qualification. Cross-domain adoption and all production runtime tests remain pending.

## 11. References

- [N1] E. Hairer, S.P. Nørsett, G. Wanner, *Solving Ordinary Differential Equations I: Nonstiff Problems*, Springer, 2nd revised ed., https://link.springer.com/book/10.1007/978-3-540-78862-1 . Book listing and contents search checked 28 November 2026; standard RK methods and global error theory.
- [N2] SciPy DOP853 documentation, https://docs.scipy.org/doc/scipy/reference/generated/scipy.integrate.DOP853.html ; search excerpt checked 28 November 2026; high-order independent reference solver.
- [N3] SciPy solve_ivp documentation, https://docs.scipy.org/doc/scipy/reference/generated/scipy.integrate.solve_ivp.html ; search excerpt checked 28 November 2026, event detection relies on sign changes and can miss multiple crossings per step. That limitation motivates explicit interpolation extrema checks and separate grazing qualification.

## 12. Exact numerical execution contracts (normative elaboration of R001–R006)

The following sections specialize the above requirement IDs; they are not a second runtime profile. Read all sections together. Where an abbreviated clause in §§1–10 is expanded below, the detailed sequence/condition applies; no algorithm from an older prototype may override it. This staged revision leaves the 8 s horizon, permitted periods and maximum steps, plant equations, reference angle and controller realization unchanged. All quantities in the engine are SI; the unit suffixes in the logical types are part of their contract. Concrete public shapes are bound in SSOT-07 at suite reconciliation. Test-only injection ports must not be reachable by external evidence, worker requests, configuration or UI. Do not implement an alternative production entrypoint just to enable the fixtures.

### 12.1 Inputs, output and invariants

The runtime receives the immutable **resolved** experiment from the domain preflight, not a GUI slider object. The exact identity chain includes physical model profile/version, runtime profile/version, PID profile/version, gain source and resolved gain triple (and source artifact identity), numerical settings, original experiment identity and per-lane identity. A configuration with a different anti-windup selection may be compared only under the controlled comparison purpose prescribed by SSOT-04; R001 does not force distinct gain sources in manual-gain or anti-windup studies. Every physical lane starts at its own independent initial state with its own controller state; no copying integral or trace buffers from the preceding lane. The run result is a lane-level outcome plus zero or one validated accepted trace. A trace is not a proof of stability, convergence or hardware validity.

| Logical input | Validation and interpretation | Owner |
|---|---|---|
| PlantDefinition | already validated immutable SI constants/derived values, canonical physical config | 01 |
| InitialState | exact plant initial tuple, no external override; omega0=0 | 01 |
| Resolved controller | gain triple, mode, realization, tracking constant if applicable, design/stability provenance; finite in-domain | 02 |
| `TsUs` | one of 5000,10000,25000,50000 | 03 |
| `hMaxUs` | one of 250,500,1000 | 03 |
| `HUs` | exactly 8000000 | 03 |
| Disturbance profile | 2500000 inclusive to 2750000 exclusive; signed amplitude as validated plant configuration | 01 |
| IDs and artifact identities | validated exact identities, no runtime guessing | 00/07 |
| Cancellation signal | per-request lifecycle; cannot mutate physics or controller gains | 03/07 |
| Storage allocation | bounded by declared run profile; no lazy unbounded growth | 03/07 |

Only validated config enters normal execution. External type/enum/version/domain failure is rejection before numerical execution; a valid controller with unstable local poles is not inherently a rejected physical experiment. An internal failure to calculate a finite derivative, state, command or proposal is not a user configuration error when the input passed preflight. Reject the whole comparative request before starting lanes if any required lane fails preflight, identify individual rejected lanes and mark the otherwise accepted lanes NOT_EXECUTED. No partial successful comparison from a deliberately reduced set. A failed in-flight lane is different: preserve already completed lanes, do not fabricate results for later lanes, and mark the comparison incomplete. For this Phase 1 candidate select **sequential lane execution in declared lane order** (one active numerical lane; maximum four lanes per request). On internal runtime fault stop the batch at the faulted lane; on valid TILT_LIMIT continue the next lane. Cancellation stops further lanes. This removes scheduling-dependent completion sets and avoids duplicated working buffers; 07 shall reconcile the previous optional bounded parallelism language. Independent single-lane versus comparison equivalence is tested on normal noncancelled runs only.

### 12.2 Time arithmetic

Use `tUs=0` initially. The next sample tick is maintained as an integer, not recomputed from floating elapsed time. At t=0 after the initial sample transaction, `nextSampleUs=TsUs`. Next pulse edge is the smallest of 2500000 and 2750000 strictly greater than tUs, or HUs if neither exists; it is independent of amplitude. Set `endUs=min(tUs+hMaxUs,nextSampleUs,nextPulseUs,HUs)`. A nonterminal continuation requires `endUs>tUs` and exact safe integer arithmetic; a zero or negative scheduled step is an ENGINE_FAULT, not an accepted segment. `dt=(endUs-tUs)/1000000`; convert tick endpoints independently (`tUs/1000000`, `endUs/1000000`). Never obtain a scheduled endpoint by adding a succession of binary64 durations. Even where the release grids align, this contract is required; a fixture with Ts=5000, hMax=3000 and pulse edges 4200, 7600 must generate the same split at every invocation (fixture only). The edge at 4200 must not advance the sample clock. No event at t=0 due to an admissible release initial angle; initial threshold events exist solely as isolated numerical fixtures.

Normal no-terminal steps for each fixed hMax are exactly HUs/hMaxUs: 8000, 16000, 32000. Number of scheduled sample transactions including t=0 and excluding H: 1600, 800, 320, 160 respectively. All schedules are invariant under solver refinement until an earlier termination. Markers may occur at a shared timestamp but do not cause duplicate states or intervals. Use hMax only for normal step proposal; do not let a diagnostic event refinement become a new normal step. Binary64 q for terminal interpolation is independent of tick arithmetic; for q=1 use the exact scheduled end tick conversion, for q=0 use the exact start conversion, otherwise tEvent=tStartS+q*dt. An interior q whose rounded time is not strictly inside the scheduled interval is an unresolved localization fault, not a snapped interior event. Terminal event at q=1 has exact tick provenance even though no subsequent sample runs. All duration calculations for metric integration use the physical segment's own `trialDtS*qEnd`; interval endpoints agree to the original declared tolerances. Use exact tick-derived durations for normal steps, not a subtraction of rounded displayed times.

### 12.3 Atomic run and sample transaction

The following is the execution ordering, including the otherwise ambiguous case of a failure during the next sample. A sample transaction is a proposal, not proof that a torque was executed. A normal numerical step is a transactional unit: validate all derived numeric values and event diagnostics before adding it to the accepted prefix. Cancellation is observed only at safe transaction boundaries (not halfway through a committed record). Store the last consistent accepted prefix; never append state and then fail before the corresponding segment exists. If allocation/resource check would fail, do not start the next accepted transaction.

```
preflight every lane; reject request if required lane rejected
for each lane in declared order:
    initialize trace with exactly one valid accepted state at t=0
    initialize committed controller integral to zero
    if initial state invalid: fault without trace
    if initial state terminal (fixture): terminate at t=0 without command
    while not terminal:
        if cancellation observed: terminate at last accepted state
        if tUs == HUs: terminate HORIZON_REACHED
        if sample tick due:
            if prior full command interval exists:
                commit prior proposal once; mark its nextStateCommitted=true
            obtain accepted physical observation for this tick
            compute and validate PID transaction using committed state
            if fails: terminate with prior trace; no new command or sample marker
            stage pending command and staged SAMPLE marker
            advance nextSampleUs by TsUs
        choose endUs and segment-held dNm from exact start tick
        attempt RK4 and dense construction with pending/applied command
        check all values, first event, refinement if required, budget
        if fault: terminate at previous accepted state
        else atomically accept positive segment and endpoint state
             if first segment for command: materialize command and SAMPLE marker
             extend that command end to accepted segment end
             record reached pulse/horizon markers by rules below
        if event: terminate TILT_LIMIT with actual dense state (no next commit)
        else advance tUs=endUs
        if HUs reached: terminate HORIZON_REACHED (no next commit)
    finalize trace invariants and outcome; no numerical replay mutation
    stop batch if cancellation or internal fault; otherwise continue
```

`nextStateCommitted` means a previous full interval's integral proposal was actually committed before the next observation, including if the next transaction or its first step fails. It is **not** equivalent to “there exists a following positive-duration command.” At a valid nonterminal sample boundary, cancellation observed before committing prevents the commit; if cancellation is first observed after that commit the flag remains true. At a physical event (including a scheduled sample), or H, do not commit. Never prorate or scale the proposed controller increment for an interrupted command. Integral proposal remains telemetry and is never retroactively altered. `xI` at terminal is the most recently committed state; consumers shall not use a terminal proposal as an executed state. No pending command exists after finalization. A pending sample with no accepted duration is omitted from the trajectory, even if PID arithmetic succeeded; diagnostic counters may indicate its attempted execution. A marker cannot falsely imply that a new positive-duration command was applied. This explicitly distinguishes SAMPLE marker semantics from an internal observation attempt and is a binding update to 07 marker validation.

| At boundary | Prior full interval commit | New command / SAMPLE record | Outcome |
|---|---|---|---|
| Ordinary sample, valid first segment | yes | yes, when positive duration accepted | continuing |
| Ordinary sample, next PID fails | yes | none | incomplete numerical/engine fault |
| Ordinary sample, next trial fails | yes | none | incomplete numerical/engine fault |
| Cancel observed before sample processing | no | none | cancelled |
| Cancel observed after commit but before accepted next segment | yes | none | cancelled |
| Pulse edge only | no new commit | none; hold prior command | continuing unless terminal |
| TILT_LIMIT coincident sample or horizon | no | none | physical threshold |
| H with no threshold | no | none | full horizon |
| Initial terminal fixture | none | none | threshold, zero duration |

Pulse marker is a *reached scheduled boundary*, independent of whether disturbance subsequently acts. Materialize PULSE_START/PULSE_END when a valid accepted state reaches that exact time, including if threshold or cancellation also terminates there; no marker for a future edge or one merely within a trial. HORIZON marker similarly means exact H reached (even if TILT_LIMIT takes precedence); it is not a success classification. At tied timestamp order marker entries by PULSE_START, PULSE_END, HORIZON, SAMPLE (only applicable markers); 07 must bind this deterministic order. Zero amplitude yields reached markers, but no nonzero physical disturbance exposure. Pulse start at terminal does not imply nonzero executed impulse. Pulse end at terminal includes the entire executed half-open pulse when the trajectory started before it. SAMPLE only at start of positive-duration command; no sample at H. A threshold event is the terminal reason even if H marker exists. The marker semantics repair the previous ambiguity in “actually reached under precedence.”

### 12.4 RK4 arithmetic, stage validation and ownership

`rk4Step(f,x0,dt,u,d)` is pure, returns trial endpoint plus f0,f1, or structured numerical failure; it must not mutate x0, controller or clocks. Use the explicit RK4 ordering from R006 for both components. At each intermediate stage compute scaled increments with grouping `dt*k_i/2` for half step, `dt*k_i` for full step, and sum `((k1+2*k2)+2*k3)+k4` before multiplying by dt and dividing by 6. For consistency with existing R006 evaluate `xNext=x+(dt*sum)/6`. Validate every scaled increment, summed term, stage state, derivative and final state before acceptance; check finite positive dt. Held inputs are validated from the pending transaction and physical disturbance evaluator; do not run actuator or observer in `f`. `f0=k1`, `f1=f(xNext,u,d)`; k4 is not f1 in general. Check f1 even if the full trial will be truncated. Intermediate theta beyond threshold is permitted for finite mathematical trial; accepted trajectory cannot continue beyond first localized contact. Numerical stage failures are NUMERICAL_FAULT, even when an earlier apparent threshold in the invalid trial might have been plausible. No hidden substepping in normal solver. Count the trial attempt before evaluation, not just successful steps. Record counters for diagnostics separately. Zero equilibrium must remain exactly zero; no noise floor or epsilon in the dynamics. Neither controller nor runtime should clamp velocity as a substitute for valid numerical behavior.

## 13. Dense polynomial, root and event contracts (R007–R009)

### 13.1 Canonical polynomial and queries

For each of theta and omega, let `delta=x1Trial-x0`, `m0=dt*f0`, `m1=dt*f1`. Use ascending coefficients `[a0,a1,a2,a3]=[x0,m0,3*delta-2*m0-m1,-2*delta+m0+m1]`. Evaluation for interior q by Horner `((a3*q+a2)*q+a1)*q+a0`. All coefficients/intermediates finite. At q=0 and q=1 return the stored x0/x1Trial exactly (to avoid a rounding-created discontinuity at a shared boundary). For a shifted polynomial at an endpoint compute stored endpoint minus level, not a re-evaluation of reconstructed coefficients. For the root topology proof shift a0 by the level in exact rational arithmetic as §13.2; approximate residual calculation may use shifted Horner with rounding, never as the proof of equality. This is a finite-precision evaluation convention for the same Hermite basis, not a new interpolation model. If the small endpoint reconstruction discrepancy changes root classification in the tolerance band, flag unresolved numerical analysis; never invent a crossing by interpolating discontinuous rounded endpoint values. Derivatives of this polynomial are with respect to q, so the time derivative is `(a1+2*a2*q+3*a3*q*q)/trialDtS`. The separately interpolated omega is the state rate used by physics/metrics; the derivative of theta interpolant is used to find stationary points, not to replace omega. For a physical root where either derivative magnitude or dense omega magnitude is small, trigger refinement as below. At interior qEnd retain original full-trial coefficients and state; do not rebuild a polynomial using truncated endpoint derivatives. A query at qEnd returns the stored terminal state exactly. On accepted full segments, shared boundaries return stored state exactly and the **right-held** input if a following accepted segment exists. At terminal return null current torque/d, last interval metadata separately. This applies to playback, table cursor and export; no extrapolation or interpolated command.

### 13.2 Certified real-root primitive (authoritative; R007–R009 and 04 R009)

`roots.ts` is the single shared real-polynomial root provider; the SSOT-02 complex spectral solver is not used for this purpose. `RootSet={kind:'ALL'|'NONE'|'FINITE',roots:RootEnclosure[]}`, `RootEnclosure={loQ,hiQ,representativeQ,exact:boolean}`. Return through 07 `Result<RootSet>`; finite unresolved topology/conditioning returns ANALYSIS_UNAVAILABLE, nonfinite input returns NUMERICAL_FAULT at a runtime internal call. Domain is closed finite binary64 `[lo,hi]` within [0,1], lo<=hi, polynomial degree<=3 (ascending coefficients), optional level finite binary64, and owner time/residual limits. Exact zero leading coefficient reduces degree, not an epsilon. `ALL` only for identically zero polynomial (including after level subtraction); `NONE` proves absence; FINITE contains every distinct root once, including endpoints and tangencies. For a singleton domain test exact sign/equality. Constant nonzero NONE. A constant derivative has no isolated stationary extrema; constant state uses endpoints only.

**Exact topology algorithm.** A counted operation is an integer add (including subtraction), multiply, divide, remainder or variable shift, including the operations inside gcd and exact comparisons/rounding. Fixed-size decoding, sign/length inspection and bounded structural loop/control actions do not consume a separate integer-arithmetic token. Before allocation, conservatively bound intermediate bit length: addition/subtraction <= max(operand lengths)+1; multiplication <= sum; left shift <= operand length+shift; division/remainder <= numerator length. A conservative bound exceeding the cap fails closed even if later cancellation could reduce it. Check remaining operation budget before each operation, not after incrementing beyond the limit. Within an exact invocation use positive common-denominator integerized Sturm polynomials and their successive derivatives for one-sided signs: for integer coefficients c and x=n/d, d>0, evaluate the homogeneous integer `d^k P(n/d)` by Horner-like recurrence starting at leading coefficient and multiplying the denominator power by d each step. Its sign is exact; no rational reductions per Horner stage. Compute common denominators via gcd/lcm and positive multiplication, all under the same bound. This is algebraically identical to the rational Sturm sequence and is required to avoid operation-budget exhaustion on ordinary cubics. Exact linear roots are obtained directly as -p0/p1, with the same range, rounding and residual proof. The outward interval-Horner fast path uses binary64 interval add/multiply with one outward nextDown/nextUp per finite rounded operation, including coefficient shift and exact integer derivative scaling enclosure; if any endpoint becomes nonfinite, fall back. No approximate root/no-root shortcut.

 Interpret the canonical binary64 Hermite coefficients, requested level and domain endpoints as exact dyadic rationals. Form shifted polynomial by exact rational subtraction from a0, derivative by exact integer multiplication of coefficients; no rounded coefficient normalization may change its root topology. Binary64 approximate Horner remains the numerical state evaluation (13.1). Use reduced rational numerator/positive denominator with BigInt, Euclidean gcd reduction after each operation. Trim exact zero leading terms. Calculate exact polynomial gcd(p,p') by descending-degree Euclidean polynomial division, then square-free polynomial S=p/gcd; normalize by positive leading magnitude only (preserve sign). For nonconstant S form Sturm sequence S,S', then negative remainders of preceding pair until exact zero remainder; positive normalization of each remainder is allowed. One-sided sign of a nonzero polynomial at a rational endpoint x: evaluate exactly; if zero, successively differentiate until first nonzero value, multiply its sign by side^derivativeOrder for side +1 or -1. `V(x,side)` counts sign changes in this one-sided sequence. The number of distinct roots strictly inside (l,r) is V(l,+1)-V(r,-1). Test actual endpoint roots by exact evaluation of p. A split at m=(l+r)/2 counts two open child intervals and an exact midpoint root separately; assert child counts plus midpoint indicator equals parent count. Never count the same boundary twice. Use a bounded iterative stack, increasing q order in final output, not unbounded recursion. This handles repeated roots and tangencies without relying on rounded discriminants or treating small residuals as equality.

For each open interval with one root and nonroot rational endpoints, retain an isolated certificate, then refine it until both caller time-bracket width and residual requirement are met. If the midpoint is an exact root, retain that rational singleton. Count child roots by the same exact Sturm rule. For distinct outward enclosures that touch or overlap, refine their retained certificates in increasing order until strictly separated, or return unavailable under the original aggregate bounds. Do not restart with fresh budgets. If multiple roots, refine until separated; exact midpoint roots are recorded as singleton rational enclosures. Maximum 80 isolation splits along any path, then at most 80 further enclosure refinements per isolated root; max 512 total processed work intervals (isolation and refinement combined), max 65,536 exact integer arithmetic operations, max 8,192 bits per intermediate numerator/denominator. Check length before arithmetic/allocation and return unresolved if any bound would be exceeded. No unbounded retry, no mutation of coefficients. Require at most degree many distinct roots. At completion round rational lower bound toward minus infinity and upper toward plus infinity: nearest binary64 conversion followed by exact rational comparison and nextDown/nextUp if inward; intersect with original closed domain only because the root is proved inside it. Use exact sign/order of rational bounds, require outward binary64 enclosures disjoint (strictly separated for distinct roots); if necessary refine further within budget, else unresolved. `exact=true` iff a representable q is proven an exact root and loQ=hiQ=representativeQ=q. For a nonrepresentable rational exact root, enclosure still spans outward adjacent binary64 values and exact=false. Choose midpoint of rational enclosure rounded to nearest binary64 (ties-to-even) as representative. Compute nearest conversion by integer quotient/remainder rounding at the binary64 exponent grid (including the 2^-1074 subnormal grid); do not divide independently rounded Number(numerator)/Number(denominator), which can overflow or round incorrectly. An exact representative must belong to the original isolated rational enclosure and be proved a root there; otherwise retain exact=false.  validate within enclosure, residual and caller time width. Event tolerance 1e-10 s and 1e-9 rad; metric root time <=1e-9 s and scaled residual <=1e-10*max(1,coefficient magnitude), plus metric-specific value tolerance. If neither a representable exact root nor acceptable enclosure/representative can be produced, return unavailable rather than silently merge roots.

**Certified signs and extrema.** An exact rational sample strictly between disjoint enclosures proves open-cell sign where Sturm count excludes further roots. For coincident roots across different polynomials, exact gcd with overlap root-count proof is required to identify a common root: the intersection of the two certified rational enclosures must contain a gcd root and each input enclosure must contain exactly one root of its own polynomial. Handle ALL as a separate equality constraint, not a root list. If gcd gives no shared root, refine the retained rational intervals in fixed order, within the aggregate 80-refinement/root and 512-interval limits, until outward binary64 enclosures are strictly separated, or report unavailable. Do not merge even touching outward intervals without common-root proof. A pair of distinct roots may have irreducibly touching outward enclosures (e.g. 1/3 and 1/nextUp(3)); conservative unavailable is correct. Keep proof handles transient within a single analysis call; public RootEnclosure remains unchanged. Cross-polynomial comparison and interval-sign work use a separate bounded aggregate budget per segment/window partition (65,536 integer operations, 8,192 bits, at most 512 work intervals, at most 80 further refinements per root including previous refinements; at most 66 unordered comparisons among 12 band roots). If insufficient, mark only the dependent result unavailable. No unbounded retries or hidden fresh budgets. For a stationary enclosure evaluate level polynomial by exact rational interval Horner with interval operations (multiplication uses min/max of all four products), refine until sign proved or common-root proof holds. Use the exact enclosure to bound extremum value, not merely residual at a rounded representative. Dwell/closed-band equality and uncertainty propagation belong to 04 §9.3. For a stationary root that is also a level root, exact gcd and isolation prove tangency/equality at that root; the representative is still approximate unless representable. Use exact point bounds at physical stored endpoints. If endpoint convention in §13.1 disagrees with the polynomial sign/equality in a way that can change event topology, extrema or band classification, return unresolved for the affected quantity; no invented crossing or tolerance slack. A conservative interval bound may flag near-grazing even if exact distance is not yet proved; acceptance of no event after refinement requires certified strict distance above threshold.

**Fast path and feasibility.** Exact proof must not require BigInt for every polynomial with an obviously constant sign. A bounded interval-Horner evaluation on the whole query interval, using outward-enclosed binary64 coefficient intervals (including exact rational level subtraction and derivative multiplication, rounded outward by comparison as above), and outward-rounded binary64 addition/multiplication (round each finite endpoint toward the appropriate next representable number; overflow or ambiguous nonfinite -> exact fallback), can prove strictly positive/negative and return NONE. No approximate-sign shortcut is acceptable. The general exact path is the required fallback for uncertain sign; derivative extrema use the same root primitive. Cancellation checks at root-call boundaries and during iterative work at intervals no greater than 128 exact operations; the aggregate worker yields per 07. This is proof for the declared dense polynomial, not for the continuous physical ODE. Selected bounded Node feasibility, rational rounding, cross-polynomial and physical grazing checks are recorded in §20. They do not qualify actual browser performance, integrated worker cancellation or every cross-polynomial partition; unresolved cases remain explicit, never permission to weaken accuracy or the browser budget.

### 13.3 Physical threshold detection and conservative ambiguity

Per original step search theta=+pi/2 and theta=−pi/2 independently. First check valid start state (outside or equal threshold in a fixture: terminal immediately, not an integration step); in normal continuation accepted start must be strictly inside. If root helper unresolved because of nonfinite coefficients, return NUMERICAL_FAULT; if finite polynomial root topology/partition cannot be resolved, mark EVENT_AMBIGUOUS unless the fixed diagnostic refinement procedure can establish agreement under the same definitions. An original unresolved root result cannot be treated as “no root” in the agreement test. Return no false confirmation. For all detected roots, certify ordering of signed-boundary enclosures and choose the earliest; if distinct signed enclosures overlap, refine within §13.2 budget or report ambiguity. The sign is the contacted boundary; check finite reconstructed state/residual. For a proved exact q=1 endpoint root use the stored scheduled trial endpoint time; do not recalculate a nearby floating tick. A nonexact interior root whose representative rounds to q=0 or q=1, or whose mapped time cannot be represented distinctly from the relevant boundary, must not be promoted to an exact endpoint event: refine/choose a valid interior representative within the certified tolerances if possible, otherwise EVENT_AMBIGUOUS. For a positive interior event the accepted duration must be positive. Equality flags require proof, not representative equality. For topology-sensitive boundary checks compare the exact sign of the polynomial-minus-level at q=0/1 with the exact dyadic sign of the actual stored endpoint-minus-level. A sign/equality discrepancy that affects the queried topology is unresolved; a rounded residual alone never repairs it. Simultaneous distinct signed roots at same time are impossible for a valid continuous polynomial; report fault if such result appears. Crossing direction may be positive/negative or tangent from dense derivative; it is not the sign of torque. Do not snap theta to threshold. At q=0 do not emit an accepted segment (valid release never encounters this at a normal step start); at q>0 truncate exactly there. The accepted endpoint may lie a tiny tolerance beyond the threshold, only as the terminal record; it is never a subsequent trial initial state.

Near-grazing flag is mandatory for interior stationary values within 1e-9 rad of either threshold (root or no root), for *any* root whose abs(dense omega) or abs(dtheta/dt) <=0.05 rad/s, and for an endpoint within 1e-9 rad with either slow rate (including a no-root near miss). This extends previous endpoint-only slow-rate detection; conservative additional diagnostic work is counted. A transversal root outside these triggers is accepted if localization succeeded. A no-root path with no near flag is accepted only if maximum absolute theta stays strictly below threshold (including endpoints and stationary extrema). Otherwise fault rather than accept a continuation. Diagnostics cannot establish a true continuous global bound on RK4 error; their purpose is to avoid false certainty near the terminal boundary.

Perform two and four equal diagnostic substeps over the original interval, using the same held command and disturbance, starting each refined path from original x0. Substep time is fractional local time, not a new scheduler clock; no observation, command, integral update or marker inside either diagnostic path. Evaluate original and both refined paths independently. If refined path finds first root, no later refined substep is needed; budget upper bound six attempts (not necessarily all six), and record actual counts. For no-root result, minimum boundary distance = min over all accepted full diagnostic pieces and their extrema of `min(abs(theta-P),abs(theta+P))`; require every piece finite and valid. If an unresolved derivative or root appears, path status is UNRESOLVED, not found=false with a valid distance. For a root record sign/time and null minimum distance. Require same sign, found on all three and pairwise event-time difference <=1e-4 s to accept original; preserve original localization state and time, not refined state. If all three are valid no-root and both refined distances >1e-9 accept original and record no-event confirmation. If original root/no-root classification is unresolved, agreement is impossible under this version; end at last accepted state with EVENT_AMBIGUOUS. A nonfinite stage in a diagnostic is NUMERICAL_FAULT, no evidence of a physical event. Budget failure is RESOURCE_LIMIT; cancel observed before committing the event investigation discards speculative segment and terminates CANCELLED. Keep a bounded diagnostic entry even on incomplete investigation, including attempted substeps; concrete nullable/status fields in 07 §19.1. The closed investigation dispositions are EVENT_CONFIRMED, NO_EVENT_CONFIRMED, AMBIGUOUS, NUMERICAL_FAULT, CANCELLED, RESOURCE_LIMIT; they are not an additional physical terminal type. Record original and refined times, signs, minimum distance when defined, counts, and reason; no fabricated completed refined path. Diagnostics do not enter the physical trace or numerical metrics except as qualification/validity metadata.

### 13.4 Adversarial polynomial fixtures

Use exact symbolic shifted polynomials and independent analytic roots, or exact binary-rational signs with a high-precision numerical oracle for non-exact coefficients. Table gives normalized q, P=pi/2, and theta=P+g(q) unless specified. Numeric root comparisons satisfy R008; no real event claimed from a synthetic fixture alone. Separate unit testing of polynomial root isolation from physical diagnostic integration so tests can inject paths rather than assume a realizable physical plant for every cubic.

| Case | g(q) or theta | Expected root / behavior |
|---|---|---|
| equal endpoint sign | -1/8+q-q² | earliest (1−sqrt(1/2))/2; second root must not hide first |
| exact tangency | -1/4+q-q² | q=1/2; near-grazing, diagnostic required |
| near miss | -1/4−1e-10+q-q² | no root, near flag; no snapping |
| clear miss | -1/4−1e-6+q-q² | no root, no near flag |
| right endpoint | -1/4+q/4 | q=1 exactly; ties precedence |
| negative sign | theta=−P+1/4−q/2 | q=1/2, sign −1 |
| triple root | (q−1/2)^3 | q=1/2, repeated derivative root; square-free Sturm count must establish the distinct root |
| identically at limit | g=0 | earliest q=0, no positive segment |
| constant below | theta=0 | no roots |
| partial query | roots at q=.25,.75; qEnd=.5 | metric helper cannot return .75 |
| nonfinite | coefficient NaN/Inf | structured fault, no sign test |

For exact tangent/root fixtures construct shifted coefficients directly to avoid rounding from adding/subtracting P. The physical wrapper must also be tested with actual endpoint states and derivatives; exact mathematical tangency may become a near miss under finite coefficient formation and must enter ambiguity protocol. Test refined decisions as finite injected paths: three same-sign roots at times 0.00045,0.00046,0.00044 agree; change one sign or time to 0.00070 -> ambiguous; all valid no root and distances 2e-9,3e-9 for refined paths -> confirm no event; one distance exactly 1e-9 -> ambiguous; unresolved path -> ambiguous; 129th requested investigation -> resource limit before new refinement. Keep normal trial and diagnostic traces separately; inspect that a confirmed event uses original q/state.

## 14. Trace storage, diagnostics and validation (R010–R015)

### 14.1 Accepted prefix and record relations

Use chronological contiguous accepted segments, never a state-array-only trace. For N accepted positive-duration segments there are exactly N+1 accepted states, including t=0 (unless there is no trace at all). Each segment j references state j and state j+1; its x0 equals accepted state j; its x1Trial equals state j+1 only when qEnd=1. For a partial event qEnd<1, reconstruct accepted endpoint using the original polynomial and compare with stored terminal state. Partial qEnd appears at most once and only as last segment of TILT_LIMIT. A cancellation/fault never creates a speculative partial step. For a valid initial terminal fixture N=0, one initial state, zero intervals and no positive-duration markers. The strict public configuration cannot produce such a fixture; do not accept external evidence that masquerades as a fixture. All HORIZON_REACHED traces end exactly H, no event metadata. A TILT_LIMIT trace has sign and residual; no state before its final accepted state reaches the limit. A numerical fault, cancel or resource/engine fault may have a valid prefix ending before H, never a fabricated full-horizon trace. An engine fault without independently validated committed prefix has no trace, not a zero trajectory. If prefix validation fails at finalize do not publish it as valid diagnostic evidence; record ENGINE_FAULT and discard invalid trace. Retain prior already committed experiment in the application state under 06/07 rules.

| Record / relation | Check at accepted commit or import |
|---|---|
| State time | finite, strictly increasing except single initial state; t0=0; end <=8 s; scheduled endpoint exact tick conversion where applicable |
| State components | finite, exact shared-state identity; preterminal abs(theta)<P, final event residual allowed |
| Segment qEnd | finite in (0,1]; trialDtS finite positive <=hMaxS (fixture exception); end<=trial end; duration consistent within R010 |
| Segment state and f | finite two-vectors; x0 agrees with corresponding accepted state; f0/f1 recompute from held physical inputs, within numeric reference tolerances when import engine/build compatible |
| Segment references | commandIndex in [0,commands.length); monotonically nondecreasing; index stays same or increments by one; each command referenced at least once |
| Command intervals | contiguous, positive; t0 exact controller tick; duration <=Ts; start/end equal first/last referenced accepted segment times; command t0 matches SAMPLE marker |
| Controller transaction | observation equals accepted state at exact sample; gains and IDs equal resolved header; actuator clip recomputed; proposal/branch independently validated against 02 |
| Integral relation | first xIBefore=0; each subsequent actual sample xIBefore equals preceding committed proposal; preceding committed flag true; last flag may be true only if full interval followed by an attempted next sample or commit before interruption, never H/event |
| Disturbance | segment d equals 01 resolver for exact start tick; no segment crosses edge; finite amplitude held independent of torque |
| Event | final accepted state, signed first event of final trial, actual residual <=1e-9; qEnd and time agree; event diagnostics if near-grazing; no fabricated trial endpoints |
| Markers | exact tick identities, allowed multiplicity, deterministic tie order §12.3; no future or unexecuted sample markers |
| Counters | normal attempts >=accepted segments, diagnostic attempts separate and bounded; command attempts may exceed emitted intervals by one at final incomplete transaction; never beyond planned number of scheduled ticks |
| Terminal | one reason, exact last accepted state/time, nullable structured event and diagnostic; no extra command after terminal |

A rejected lane/NOT_EXECUTED has no trace, no terminal reason and no numerical metrics. A forced worker failure can have lane execution status incomplete/ENGINE_FAULT without any validated trace: no fake terminal state or arrays. A zero-time cancellation after initialization can have one accepted initial state and zero segments; 04 decides availability of diagnostic metrics. Do not give both a valid trace and incompatible absent-trace status. Exact ownership rules distinguish request failure, lane failure, local stability and physical outcome. Proposed additional trace metadata `sampleAttempts`, `lastCommittedSampleUs` (tick of the prior command whose state was committed or null) and interruption phase (nullable enum `BEFORE_SAMPLE`,`SAMPLE`,`BEFORE_STEP`,`TRIAL`,`REFINEMENT`,`FINALIZE`,`ORCHESTRATION`) provide enough information to validate a final committed proposal with no following recorded command. Do not create a second integral-state record for every stage. 07 must bind exact names/serialized representation; these are semantic requirements, not independent wire schema definitions.

### 14.2 Exact query algorithm

For `sampleAt(tS)` require finite `0<=tS<=Tend` with no rounding into range. At terminal first return final accepted state, null current command and d, last interval metadata if present. At interior use binary search by stored segment start/end; pick unique interval with `start<=tS<end`. At exact accepted endpoint/state return stored accepted state, otherwise q=(tS-start)/trialDtS; require q within accepted domain. If arithmetic creates a one-ulp q excursion from a proven in-range timestamp, clamp only the computed q to the accepted domain, not the supplied time; record invariant test, no general clipping of time. Return state, held applied/raw command fields, d and associated sample tick, not re-evaluated controller. Interpolation of P,I,D or torque between command values is prohibited. `pageStates`/`pageCommands` require integer offset>=0, positive bounded limit (07 page budget); out-of-range offset gives empty page, invalid argument structured rejection. Rows derived from same validated trace. Export full-precision state and segment data, not decimated arrays. State qEnd and trial endpoint remain distinct in exported CSV; `sampleAt` cannot expose full-trial continuation. When plotting extrema or integrating a clipped window [a,b], intersect with each accepted segment first; map into [0,qEnd] using original trial dt. A zero-length intersection contributes zero measure, not an additional step. 04 owns closed band classifications and window-duration metrics; 06 owns visual chart sampling; neither mutates the trace or calls PID again.

### 14.3 Memory, numeric storage and iteration bounds

Existing planned limits: per lane up to 32001 accepted state rows, 32000 segments, 1600 positive controller intervals, 1604 markers and 128 investigations. Count attempts before attempting operations; check capacity before atomic append. Exact layout in 07 §10.1: 3 float64 state columns, 14 float64 segment columns, 18 float64 command columns and 5 Uint8 flag columns. Base numeric payload at maximum = `32001*3*8 + 32000*14*8 + 1600*18*8 + 1600*5 = 4590424` bytes (4.37777 MiB); excludes markers, diagnostics and work buffers; allocated capacity and overhead separately measured under the existing budgets. 07 owns exact layout and total buffer instrumentation; preallocation counts against budget, even unused capacity. Transfer buffers only once after validation; no object-per-segment persistent storage or unbounded copies. If old and new result coexist, count both; honor app cap and explicit user consent before dropping previous result. A trace may be stored compactly without altering logical records. After terminal release temporary stage/diagnostic storage. Playback and metrics never grow retained numerical history. Max normal attempt count 32004, accepted 32000; since release grid aligned no additional valid normal step is necessary beyond 32000, reserve is a defensive limit, not permission to accept extra segments. Diagnostic hard cap 128 investigations, 768 RK4 substeps; six threshold brackets per original/diagnostic step, max 80 iterations each. The conservative absolute ceiling for bisections of physical event search is `(32004+768)*6*80=15,730,560` per lane, not an expected workload; metric root operations have separate bounds in 04/07. Root-helper calls cannot create a recursive unbounded computation. All resource checks fail closed; no accepting an unrefined ambiguous step to stay within time budget.

### 14.4 Cancellation, progress and determinism

A normal worker must actually process cancellation requests. Select cooperative task-level yielding (not only a resolved Promise/microtask, which can starve incoming worker messages) after at most 128 normal attempts, before and after each investigation, and before final result commit. After yielding, check cancel flag before entering the next transaction. While processing a bounded transaction a newly arrived cancellation is observed only when the implementation yields/checks; do not claim instantaneous stopping. If cancel is observed after last accepted horizon/threshold transaction, preserve that lane's valid terminal outcome; cancel may prevent further lanes from starting. If request already fully committed, cancellation cannot alter it. Forced worker termination by 07 watchdog must never reconstruct numerical samples or assume last progress payload is a valid trace. A new request has a new ID; ignore stale messages/results, including late forced-worker callbacks. No state carryover after retry. No wall-clock timer can modify step size, gains, simulation horizon, event criteria or controller law. Progress is not stability or recovery. Define logical fraction for active lane `acceptedTime/H` (zero before first accepted step); on terminal transaction committed count completed lane as one workload unit, including threshold or fault. Request progress = `(finishedLaneCount + activeFraction)/requestedLaneCount`; never imply 100% success when cancellation/rejection/incomplete batch ends early. Report status separately, terminal progress for incomplete not forcibly set to one. Throttle outgoing updates using 07 10 Hz maximum, not by changing numerical steps. Report final state once even if throttle pending; terminal message precedes any later UI actions. Record requestId, config/requestHash and laneId; 07 binds types. Same approved build/environment, config and resolved gains must give equal deterministic arrays, counters and event decisions independent of yielding, playback, frame rate, lane order in normal successful comparisons, wall-clock clock, CPU load or browser zoom. Same-build identity excludes request IDs/time and wall latency; cross-engine comparison uses tolerances rather than false bitwise claims. Test cancel at each specified interruption phase and stale result arrival; no nondeterministic cancel timing assertion except actual committed-prefix contract.

## 15. Independent qualification and test execution detail (R016–R017)

### 15.1 Oracle construction and comparison

Reference uses independent plant evaluator and controller equations in Python, not the TypeScript runtime, and DOP853 continuous integration between each scheduled sample or pulse boundary. Restart reference solver at each held-input discontinuity. Use rtol=1e-12, atol=1e-13, max_step<=0.00025 s; halve max_step for oracle convergence check when terminal or near-grazing classification disputed. Preserve held input at right-hand evaluation of each old segment, then start new segment with new input. No continuous PID in place of sample/hold. Use independent exact ZOH/design computation in SciPy where applicable and compare resolved gains separately before trajectory qualification. For fair testing hold the same exact resolved gains and same anti-windup between candidate and oracle. Reference sample update independently follows 02's integral torque state. Reference event search includes dense extrema/near-grazing checks beyond sign-change alone. In oracle design, search each DOP853 dense piece with independent high-precision or sufficiently refined continuous evaluation, bracket first signed root and compare refinement stability; if reference cannot resolve event topology, flag diagnostic ambiguity, not pass by default. Authoring script in §16 uses sign-change SciPy events for four selected non-grazing cases only; not adequate for full oracle qualification. Record versions, case ID, actual gains, periods, steps, comparison windows, outcome, max discrepancies and diagnostics. Use common time grid of scheduled controller ticks, pulse edges and 1ms grid through common valid duration. Evaluate each candidate's dense state at that time, not nearest sample. For fractional terminal use candidate event state and independent reference event state plus event time difference; where both are valid at same time compare dense trajectories at common endpoint. Do not extrapolate reference beyond its event to obtain a matched sample. Independently compare common nonterminal controller times, raw/applied, branch and integral. Fail if required expected sample tick absent before common terminal. If threshold/horizon outcome differs, fail nonambiguous fixture regardless of RMS error. Branch exception near clipping limit per R017 does not permit ignoring other accuracy checks. All tolerances remain the original R017 thresholds; do not tune after observing failures without approved revision.

For a smooth constant input use analytical or independent numerical quadrature of E, work and damping. No motor electrical claim. Signed actuator work from integral of tau*omega; use independent quadrature not chart points. Free-undamped fixture is isolated test model (not exposed to participant). Damped unforced monotonic-energy checks as R017; local unstable upright can still dissipate energy while falling. For scalar analytic y'=-2y, y0=1 over 1s exact exp(-2), compare h=.1,.05,.025, expect ratio 12–20. Constant derivative fixture x'=[omega,0] yields exact affine theta; constant acceleration x'=[omega,a] yields exact quadratic theta and affine omega, full and partial Hermite should reproduce analytic to binary64 tolerance. Include zero derivative, sign mirror, zero and negative signed disturbance, branch threshold, terminal event exactly at H and sample (analytic fixture). These fixture-only dynamics cannot be used as release model. Compare dense derivative mismatch `d(thetaInterp)/dt-omegaInterp` in smooth fixtures against independent trajectory accuracy; report maximum, no claim exact kinematic equality for two independently interpolated components. Adopt a proposed diagnostic tolerance <=1e-3 rad/s on the declared smooth actual-plant reference cases (not an additional physical constraint on trial polynomials); verify feasibility before adoption, production acceptance during G2. No automatic refinement of normal profile in response to error; selection remains explicit.

### 15.2 Expanded executable acceptance cases (preserves NUM-T01–T20)

| ID | Mandatory cases / exact acceptance |
|---|---|
| NUM-T01 | all periods/steps and qualified sources incl manual zeros and unstable gain, zero initial/d; exact state zero, raw/applied and integral zero; HORIZON_REACHED; local poles independent; no ML test until model approved |
| NUM-T02 | scalar error ratios, constant velocity/acceleration, full/partial cubic interpolation; schedule exact fixture §12.2; no floating accumulation; validate exact endpoints and max steps |
| NUM-T03 | full original matrix plus signed and anti-windup extensions; independent DOP853 comparison, fixed gains at same period across refinements; every R017 tolerance, no missing common ticks |
| NUM-T04 | positive/negative first root near q=0, q=1, exact scheduled sample/pulse/H; threshold precedence, no new sample/commit, reached markers per §12.3; no root snap |
| NUM-T05 | §13.4 all fixtures, original vs refined found/no-root/ambiguous decisions, exact boundary inequality for 1e-9 distance, 1e-4 time agreement, 129th investigation rejection; no silent unresolved polynomial classification |
| NUM-T06 | actual low-cap failing plant both signs; high accuracy oracle, event time/sign/outcome/state residual, no continuation; compare physical event at slow vs transversal where realizable, diagnostic if oracle unresolved |
| NUM-T07 | off-grid test schedule 3000/5000/4200/7600; exact event edge split and held d at old endpoint stages; release signed pulse impulse d*max(0,min(Tend,2.75)-2.5) incl zero and terminal at edge |
| NUM-T08 | fixed Ts/gains and 3 hMax, all sample times identical to terminal prefix; count 1600/800/320/160 commands for H, 8000/16000/32000 steps; no solver-dependent gain changes |
| NUM-T09 | initialization and horizon state count; no phantom commands; integral commit semantics incl failed next sample or failed first step, cancel before/after commit, marker absence; compare controller independent fixtures CTL-T17 |
| NUM-T10 | truncation qEnd in (0,1), state is dense evaluation not x1Trial; same stored interval endpoint, sum durations, last command and pulse exposure; no query beyond terminal |
| NUM-T11 | cap edge exact equality vs clipping, P/I/D/raw/applied, each anti-windup branch, signed saturation; reject invalid cap before execution; no disturbance clipping |
| NUM-T12 | free damped/undamped and driven energy cases; independent quadrature and R017 conservation/dissipation criteria; mirrored signs and energy invariants |
| NUM-T13 | inject nonfinite derivative at each RK stage/f1, overflow sum, invalid dense coefficients, unresolved polynomial, invalid config; distinguish numeric, event, engine, resource faults; rollback invalid step, no invalid JSON |
| NUM-T14 | repeated same config and same build numerical records exactly equal; different playback rates, yielding and frame drops cannot change values; cross-engine numerical equivalence separately |
| NUM-T15 | four-lane versus single-lane, independent reset and ordering; full normal comparison identical lane outputs; fault and cancellation stop remaining lanes, valid tilt does not stop later lanes |
| NUM-T16 | cancel before initialization, before first sample, before first positive segment, between steps, before/after commit, during diagnostic, after terminal; forced worker failure, stale result and NOT_EXECUTED semantics; last valid prefix only |
| NUM-T17 | exact capacity limits, normal/diagnostic attempts including failure, root iteration/bisection cap, worker cancellation scheduling, no unbounded allocation; 07 actual memory and latency qualification separate |
| NUM-T18 | cross-browser numerical equivalence and direct-file/hosted replay parity; 07 device/performance/anonymous hosting tests; no authoring-level browser claim |
| NUM-T19 | exact shared-state queries at boundaries, held input right-hand convention, terminal null current command, partial q domain, arbitrary window intersection, omega zero and peak extrema; metric helper no outside-domain roots |
| NUM-T20 | complete export/import, corrupt index, duration, qEnd, duplicated state, missing marker, invalid commitment, mismatched physical derivative, invalid terminal and identity; reject malformed trace even with valid recomputed hash; 07 owns actual parser |

Full matrix determinism: preserve the six original R017 physical tuples crossed with nominal/minimax/analytical × all four Ts × all three hmax (216 runs). The phrase “both signs” is operationally specified by adding the mirrored `(theta0,d)` for each of the six tuples, excluding exact duplicates (zero/zero and already mirrored stress tuples). This yields 3 additional tuples (0,.6,-8,-1.5,12), (.55,.6,-8,-1.5,12), (.8,.3,-8,1.5,20), 108 additional runs, total 324 conditional runs. Loaded default plus mirrored at every Ts and hMax for NONE and BACK_CALCULATION, all three classical gain sources = 144 runs. Manual all-zero gains and high valid gains `(80,120,20)` for signed loaded default, all four Ts and three hMax, conditional = 48 runs. Total candidate minimum before other fixtures = 516, with independent reference for each unique physical/gain/sample/anti-windup configuration reused across hMax, not reused across different Ts. This expands the previously underspecified additional cases without replacing the full SSOT-04 benchmark; 07/master must reflect the final counts after reconciliation. ML uses identical qualified runtime, and additional qualification in 05/04; no locked test samples generated in this wave. Reference/qualification workloads run in CI, not UI. Tests blocked by downstream dependencies remain explicitly pending, not waived. Record failures without changing targets. A full runtime test pass is necessary but not sufficient for integrated release.

## 16. Executed authoring checks — scope, evidence and reproducibility

The authoring harness below is embedded as a single self-contained fixture, not a production module or a separate audit artifact. It was run with Python 3.13.5, NumPy 2.3.5, SciPy 1.17.0. It compares an RK4/Hermite transcription against independently integrated segmented DOP853 trajectories. Both use the same small Python sampled-controller arithmetic and SciPy gain design; therefore this check isolates integration/event feasibility, not independent verification of controller implementation. The four selected configurations cover all four Ts values across cases (not their full Cartesian product), three hMax profiles each, two complete trajectories and two signed threshold trajectories. Low-cap zero-gain cases terminate before the pulse. The DOP853 sign-change event oracle is suitable for these selected transversal fixtures only; no claim of grazing coverage, exact root guard coverage, marker/cancellation/trace validation or full 516-run matrix qualification. The script compares at common 1ms grid points and common controller ticks; it does not independently compare every possible dense query. The production tests in §15 remain required.

- Analytic scalar RK4 global error ratios: 17.3958064322, 16.6819971392 (both in 12–20).
- Five synthetic root fixtures (equal endpoint signs, tangency, right endpoint, negative threshold, near miss): passed.
- Four reference integrations; 12 candidate runs; 118,650 RK4 trial steps; all selected outcome signs and event-time checks passed.

| Quantity | Maximum observed absolute discrepancy | R017 limit |
|---|---:|---:|
| Angle (rad) | 4.030775713204e-12 | 1e-4 |
| Rate (rad/s) | 2.312461333531e-11 | 1e-3 |
| Raw torque (N·m) | 4.366285111246e-12 | 0.02 |
| Applied torque (N·m) | 4.366285111246e-12 | 0.02 |
| Integral torque state (N·m) | 1.333932964087e-12 | 0.002 |
| Transversal event time (s) | 1.212185907207e-11 | 1e-4 |

| mp | h | theta0 deg | d | cap | Ts us | Source | AW | hMax us | outcome | terminal s | angle error rad | rate error rad/s |
|---:|---:|---:|---:|---:|---:|---|---|---:|---|---:|---:|---:|
| 0 | 0.6 | 8 | 1.5 | 12 | 5000 | nominal | conditional | 1000 | HORIZON_REACHED | 8.000000000000 | 7.753242e-13 | 5.734357e-12 |
| 0 | 0.6 | 8 | 1.5 | 12 | 5000 | nominal | conditional | 500 | HORIZON_REACHED | 8.000000000000 | 4.843348e-14 | 3.589351e-13 |
| 0 | 0.6 | 8 | 1.5 | 12 | 5000 | nominal | conditional | 250 | HORIZON_REACHED | 8.000000000000 | 2.942091e-15 | 2.337019e-14 |
| 0.55 | 0.6 | -8 | -1.5 | 12 | 25000 | scheduled | back | 1000 | HORIZON_REACHED | 8.000000000000 | 3.009537e-13 | 1.634082e-12 |
| 0.55 | 0.6 | -8 | -1.5 | 12 | 25000 | scheduled | back | 500 | HORIZON_REACHED | 8.000000000000 | 1.894318e-14 | 1.026540e-13 |
| 0.55 | 0.6 | -8 | -1.5 | 12 | 25000 | scheduled | back | 250 | HORIZON_REACHED | 8.000000000000 | 1.339207e-15 | 7.077672e-15 |
| 0.8 | 0.6 | 25 | 5 | 2 | 50000 | zero | conditional | 1000 | TILT_LIMIT (+1) | 0.474901985258 | 4.028333e-12 | 2.312461e-11 |
| 0.8 | 0.6 | 25 | 5 | 2 | 50000 | zero | conditional | 500 | TILT_LIMIT (+1) | 0.474901985258 | 2.515765e-13 | 1.453060e-12 |
| 0.8 | 0.6 | 25 | 5 | 2 | 50000 | zero | conditional | 250 | TILT_LIMIT (+1) | 0.474901985258 | 1.421085e-14 | 1.030287e-13 |
| 0.8 | 0.6 | -25 | -5 | 2 | 10000 | zero | conditional | 1000 | TILT_LIMIT (-1) | 0.474901985258 | 4.030776e-12 | 2.312106e-11 |
| 0.8 | 0.6 | -25 | -5 | 2 | 10000 | zero | conditional | 500 | TILT_LIMIT (-1) | 0.474901985258 | 2.540190e-13 | 1.449507e-12 |
| 0.8 | 0.6 | -25 | -5 | 2 | 10000 | zero | conditional | 250 | TILT_LIMIT (-1) | 0.474901985258 | 1.665335e-14 | 9.947598e-14 |

Re-execute the following fenced Python code in the authoring/CI environment with NumPy and SciPy. This code is intentionally a limited feasibility fixture: the conservative discriminant sign fallback, exact endpoint evaluation, refinement, atomic trace storage, cancellation and resource policy specified above require their own production tests. Do not copy this simplified fixture as production code.

```python
import math,json
import numpy as np
from scipy.integrate import solve_ivp
from scipy.linalg import expm
from scipy.signal import place_poles
P=math.pi/2

def rk(f,x,h):
    a=f(x);b=f(x+h*a/2);c=f(x+h*b/2);d=f(x+h*c)
    return x+h*(a+2*b+2*c+d)/6

def coeff(x,y,f0,f1,h):
    delta=y-x;m0=h*f0;m1=h*f1
    return np.array([x,m0,3*delta-2*m0-m1,-2*delta+m0+m1])

def val(c,q):return ((c[3]*q+c[2])*q+c[1])*q+c[0]

def stationary(c):
    a,b,d=3*c[3],2*c[2],c[1];s=max(abs(a),abs(b),abs(d))
    if s==0:return []
    a,b,d=a/s,b/s,d/s
    if a==0:r=[] if b==0 else [-d/b]
    else:
        D=b*b-4*a*d
        if D<0:r=[]
        elif D==0:r=[-b/(2*a)]
        else:
            w=-.5*(b+math.copysign(math.sqrt(D),b if b else 1));r=[w/a,d/w]
    return sorted(set(t for t in r if 0<t<1))

def first(c,h):
    pts=[0,*stationary(c),1];out=[]
    for sign in (-1,1):
        cc=c.copy();cc[0]-=sign*P
        for a,b in zip(pts,pts[1:]):
            fa,fb=val(cc,a),val(cc,b)
            if fa==0:out.append((a,sign));continue
            if fb==0:out.append((b,sign));continue
            if (fa<0)==(fb<0):continue
            for _ in range(80):
                m=(a+b)/2;fm=val(cc,m)
                if fm==0:a=b=m;break
                if (fm<0)==(fa<0):a=m;fa=fm
                else:b=m
                if (b-a)*h<=1e-10 and abs(val(cc,(a+b)/2))<=1e-9:break
            else:raise AssertionError('root budget')
            out.append(((a+b)/2,sign))
    return min(out) if out else None

def design(I,G,ts):
    a=np.array([[0,1],[G/I,-.08/I]]);b=np.array([[0],[1/I]])
    mat=np.zeros((3,3));mat[:2,:2]=a;mat[:2,2:]=b;e=expm(mat*ts)
    aug=np.zeros((3,3));aug[:2,:2]=e[:2,:2];aug[2]=[-ts,0,1]
    bu=np.vstack((e[:2,2:],[[0]]));p=math.sqrt(9.99)
    k=place_poles(aug,bu,np.exp(ts*np.array([-1.2,-5.1+1j*p,-5.1-1j*p]))).gain_matrix[0]
    return np.array([k[0],-k[2],k[1]])

def simulate(case,h_us,oracle=False):
    m,l,deg,d,cap,ts,source,aw=case;I=.12+m*l*l;G=9.81*(.3+m*l)
    gains=design(.12,2.943,ts/1e6) if source=='nominal' else design(I,G,ts/1e6) if source=='scheduled' else np.zeros(3)
    x=np.array([math.radians(deg),0.]);xi=0.;t=0;step=0;cmd=[];states=[(0.,*x)];event=None;proposal=0.
    while t<8000000:
        if t%ts==0:
            if t:xi=proposal
            raw=-gains[0]*x[0]+xi-gains[2]*x[1];u=max(-cap,min(cap,raw));q=-gains[1]*x[0]
            if aw=='conditional' and ((raw>cap and q>=0) or (raw< -cap and q<=0)):q=0.
            if aw=='back':q+=(u-raw)/.1
            proposal=xi+ts/1e6*q if gains[1]!=0 else 0.
            cmd.append((t/1e6,raw,u,xi))
        dist=d if 2500000<=t<2750000 else 0.;end=min(t+h_us if not oracle else 8000000,(t//ts+1)*ts,*(v for v in (2500000,2750000,8000000) if v>t));h=(end-t)/1e6
        def f(x):return np.array([x[1],(G*math.sin(x[0])-.08*x[1]+u+dist)/I])
        if oracle:
            def evp(t,x):return x[0]-P
            def evn(t,x):return x[0]+P
            evp.terminal=evn.terminal=True
            sol=solve_ivp(lambda t,x:f(x),(t/1e6,end/1e6),x,method='DOP853',rtol=1e-12,atol=1e-13,max_step=.00025,events=(evp,evn),dense_output=True)
            stop=sol.t[-1];x=sol.y[:,-1]
            for tick in range((t//1000+1)*1000,end+1,1000):
                if tick/1e6<=stop:states.append((tick/1e6,*sol.sol(tick/1e6)))
            if sol.status==1:event=(stop,1 if len(sol.t_events[0]) else -1);break
        else:
            y=rk(f,x,h);c=coeff(x,y,f(x),f(y),h);root=first(c[:,0],h);step+=1
            if root:
                q,sign=root;event=(t/1e6+h*q,sign);x=val(c,q);assert abs(x[0]-sign*P)<=1e-9;break
            x=y
            if end%1000==0:states.append((end/1e6,*x))
        t=end
    return np.array(states),np.array(cmd),event,step

def main():
    errors=[]
    for n in (10,20,40):
        y=1.
        for _ in range(n):y=rk(lambda x:-2*x,y,1/n)
        errors.append(abs(y-math.exp(-2)))
    ratios=[errors[i]/errors[i+1] for i in range(2)];assert all(12<r<20 for r in ratios)
    fixtures=[([P-.125,1.,-1.,0.],.5-math.sqrt(.125)),([P-.25,1.,-1.,0.],.5),([P-.25,.25,0.,0.],1.),([-P+.25,-.5,0.,0.],.5),([P-.2500000001,1.,-1.,0.],None)]
    for c,expected in fixtures:
        result=first(np.array(c),.001)
        assert (result is None) if expected is None else abs(result[0]-expected)<=1e-7
    cases=[(0,.6,8,1.5,12,5000,'nominal','conditional'),(.55,.6,-8,-1.5,12,25000,'scheduled','back'),(.8,.6,25,5,2,50000,'zero','conditional'),(.8,.6,-25,-5,2,10000,'zero','conditional')]
    results=[]
    for case in cases:
        ref,rc,re,_=simulate(case,1000,True)
        for h in (1000,500,250):
            a,c,e,n=simulate(case,h);N=min(len(a),len(ref));K=min(len(c),len(rc));assert np.array_equal(a[:N,0],ref[:N,0]);assert np.array_equal(c[:K,0],rc[:K,0]);err=np.max(abs(a[:N,1:]-ref[:N,1:]),axis=0);cerr=np.max(abs(c[:K,1:]-rc[:K,1:]),axis=0);assert err[0]<=1e-4 and err[1]<=1e-3 and max(cerr[:2])<=.02 and cerr[2]<=.002;assert (e is None)==(re is None);et=0 if e is None else abs(e[0]-re[0]);assert et<=1e-4 and (e is None or e[1]==re[1]);results.append(dict(case=list(case),h_us=h,steps=n,theta=float(err[0]),omega=float(err[1]),raw=float(cerr[0]),applied=float(cerr[1]),integral=float(cerr[2]),event_error=et,event=e))
    print(json.dumps(dict(order_ratios=ratios,polynomial_fixtures=len(fixtures),runs=results),indent=2))
if __name__=='__main__':main()
```

## 17. Downstream binding and staged revision record

| Planned path | Responsibility / acceptance |
|---|---|
| F046 `src/runtime/rk4.ts` | pure held-input step, all finite stages, full trial endpoint and f0/f1; NUM-T02/03/12/13 |
| F047 `src/runtime/dense.ts` | canonical coefficients, endpoint and restricted q evaluation; NUM-T02/10/19 |
| F048 `src/runtime/roots.ts` | bounded real degree<=3 interval roots, stationary helper, exact-sign guard, unresolved result; NUM-T05/19 and 04 metric roots |
| F049 `src/runtime/events.ts` | signed earliest event, near-grazing and diagnostic disposition; NUM-T04–06/17 |
| F050 `src/runtime/schedule.ts` | integer boundary planner and marker/tie order; NUM-T02/07/08/09 |
| F051 `src/runtime/traceStore.ts` | bounded atomic prefix storage, schema/relations, query/export; NUM-T09/10/13/17/19/20 |
| F052 `src/runtime/runLane.ts` | sequential sample-hold transaction, cancellation and terminal mapping; NUM-T01/03/04/08–17 |
| F053–056 | `tests/unit/runtime.test.ts`, `events.test.ts`, `trace.test.ts`, `tests/integration/reference.test.ts` direct independent assertions, including expanded fixtures |
| F058–061 | independent reference physics/control/runtime and fixture generator; do not import production engine |

Exact dependency reconciliation belongs to 07 and manifest. `roots.ts` must not depend on UI or PID spectral solver; `dense.ts` depends only on numeric/physical data; `events.ts` consumes root and dense helpers and controlled step diagnostics; `runLane.ts` composes all owner ports. No new production file requested by this revision. Keep trace record shapes readonly at external boundaries. 04 must consume root helper unresolved status, clipped q domain and exact held-input intervals, including reached pulse markers not implying exposure. 05 must consume common qualified runtime only. 06 must distinguish terminal null current torque from previous applied interval, partial/incomplete traces and prior result preservation, use committed trace and actual state. 07 must reconcile marker order/reached semantics, diagnostic statuses and counters, final committed sample provenance and interruption phase, sequential lane execution, concrete wire types, worker protocol, memory budget, exact file dependencies and test manifest. 00 governs baseline authority; no adopting this owner in isolation.

| Staged change | Reason and impact |
|---|---|
| Sequential lane execution | deterministic interruption set and memory; 07 worker protocol |
| Explicit next-sample commit and pending record materialization | fixes phantom sample/command ambiguity; 02/04/06/07 |
| Reached pulse/H marker separate from sample | resolves coincident event and boundary interpretation; 04/07 |
| Exact Hermite evaluation and guarded interval roots | no silent degree reduction, near-degenerate sign or fake crossing; 04/07 |
| Slow-root/near-miss diagnostic triggers | conservative numerical event ambiguity, additional bounded work; 04/07 |
| Trace and query invariants plus interruption metadata | correct accepted prefix, reproducibility and import validation; 04/06/07 |
| Explicit full reference matrix expansion | clear signed cases and anti-windup coverage; master checklist/07 |

All 18 requirement IDs, 20 acceptance test IDs and five runtime interface identifiers remain. Earlier authoring decisions are now integrated with 04/07, including §13.2 and §19. Remaining exact root feasibility, full runtime qualification, dependency preflight, device measurements and implementation are OPEN/NOT_RUN. No physical model, gain target, solver step profile, horizon or numerical acceptance tolerance has been weakened. Use this integrated candidate only.

## 19. Integrated event metadata, proof fixture and remaining verification (v0.4.0)

For a valid TILT_LIMIT event, qualityFlags are an ordered unique list from `ENDPOINT_ROOT`, `EXACT_ROOT`, `NEAR_GRAZING`, `REFINEMENT_CONFIRMED` in that order; empty is permitted for ordinary nonexact interior crossing. ENDPOINT_ROOT requires q=0 or 1 proved endpoint root, EXACT_ROOT requires representable equality per §13.2, NEAR_GRAZING requires §13.3 trigger, REFINEMENT_CONFIRMED requires successful signed-event agreement. NEAR_GRAZING on a terminal event entails REFINEMENT_CONFIRMED; a failed refinement instead yields a fault/ambiguous terminal without physical event object. Store investigationIndex zero-based or null, segmentIndex zero-based or null only for initial terminal test fixture. Valid event metadata includes signed boundary, residual, actual localized tS, root enclosure and diagnostic references. For unresolved refinements preserve status `UNRESOLVED`/`FAULT`/`CANCELLED`/`RESOURCE_LIMIT`, not false `found=false` with fabricated distance. Canonical wire enum/fields in 07 §10.1/§19. Marker order at tied ticks PULSE_START, PULSE_END, HORIZON, SAMPLE; amplitude equals configured d for pulse markers, null otherwise. Markers never imply positive exposure. Sample count and integral commitment semantics remain §12.3. Pure numerical trace query returns terminal current input null and never extrapolates. Singleton trace representing actual accepted initial sample followed by fault/cancellation is valid incomplete evidence; a public TILT_LIMIT singleton is inadmissible under configured initial angle bounds. No-trace is distinct.

### 19.1 Executed exact rational topology feasibility fixture

The following independent Python authoring fixture was executed on 255 deterministic constructed polynomials, including endpoint and repeated roots, zero/constant cases, extremely small coefficients and seeded integer/dyadic cases. SymPy square-free root counting independently checks the total roots and each enclosure. It implements the essential rational Sturm count and isolation, not the full production 8192-bit/operation budget instrumentation, endpoint override guard, interval-Horner fast path, cross-polynomial sign propagation or browser timing. Those remain required. It does not generate any AI dataset or train a model.

```python
# Specification-level exact rational root topology/enclosure fixture; no production engine.
from fractions import Fraction as F
import math, random, sympy as sp

def trim(p):
    p=list(p)
    while p and p[-1]==0: p.pop()
    return p

def ev(p,x):
    r=F(0)
    for c in reversed(p): r=r*x+c
    return r

def der(p): return trim([i*p[i] for i in range(1,len(p))])
def divrem(p,q):
    p=trim(p); q=trim(q); out=[F(0)]*max(0,len(p)-len(q)+1)
    while p and len(p)>=len(q):
        k=len(p)-len(q); d=p[-1]/q[-1]; out[k]=d
        for j,c in enumerate(q): p[k+j]-=d*c
        p=trim(p)
    return trim(out),p

def sturm(p):
    a=trim(p); b=der(a)
    if not b: return [a]
    # gcd then square-free quotient; normalise only by positive scalar.
    aa,bb=a,b
    while bb: aa,bb=bb,divrem(aa,bb)[1]
    s,rem=divrem(a,aa); assert not rem
    s=[v/abs(s[-1]) for v in s]; seq=[s,der(s)]
    while seq[-1]:
        r=[-v for v in divrem(seq[-2],seq[-1])[1]]
        if not r: break
        seq.append([v/abs(r[-1]) for v in r])
    return seq

def sign_side(p,x,side):
    # one-sided sign at x, for a nonzero polynomial
    order=0
    while p:
        v=ev(p,x)
        if v: return (1 if v>0 else -1)*(side**order)
        p=der(p); order+=1
    raise AssertionError('zero Sturm polynomial')

def variation(seq,x,side):
    z=[sign_side(p,x,side) for p in seq]
    return sum(a!=b for a,b in zip(z,z[1:]))
def count_open(seq,a,b): return variation(seq,a,1)-variation(seq,b,-1)
def outward(q,side):
    f=float(q); fq=F.from_float(f)
    if (side<0 and fq>q) or (side>0 and fq<q): f=math.nextafter(f, -math.inf if side<0 else math.inf)
    assert (F.from_float(f)<=q if side<0 else F.from_float(f)>=q)
    return f

def isolate(coeff,lo=0.,hi=1.,width=F(1,10**12)):
    p=trim([F.from_float(float(x)) for x in coeff]); a,b=F.from_float(lo),F.from_float(hi)
    if not p: return 'ALL',[]
    if a==b: return ('FINITE',[(a,a)]) if ev(p,a)==0 else ('NONE',[])
    if len(p)==1: return 'NONE',[]
    seq=sturm(p); roots=[]
    if ev(p,a)==0: roots.append((a,a))
    if ev(p,b)==0: roots.append((b,b))
    stack=[(a,b,count_open(seq,a,b),0)]
    while stack:
        l,r,n,depth=stack.pop()
        if n==0: continue
        if n==1 and r-l<=width and ev(p,l)!=0 and ev(p,r)!=0: roots.append((l,r)); continue
        if depth>=80: return 'UNRESOLVED',[]
        m=(l+r)/2; exact=ev(p,m)==0
        nl,nr=count_open(seq,l,m),count_open(seq,m,r)
        assert nl+nr+int(exact)==n
        if exact: roots.append((m,m))
        stack.extend([(m,r,nr,depth+1),(l,m,nl,depth+1)])
    roots.sort()
    if any(roots[i][1]>=roots[i+1][0] for i in range(len(roots)-1)): return 'UNRESOLVED',[]
    return ('FINITE' if roots else 'NONE'),roots

x=sp.Symbol('x'); rng=random.Random(281126)
fixtures=[[0,0,0,0],[1],[-.5,1],[-.25,0,1],[.25,-1,1],[-.125,.75,-1.5,1],[0,1,-1],[0,-.5,1],[1e-300,0,1],[-1e-300,0,1],[1,-2,1],[.125,-.75,1],[-.1,1,1,-2],[0,0,1],[.125,-.75,1.5,-1]]
fixtures += [[rng.randint(-64,64)/32 for _ in range(rng.randint(2,4))] for i in range(240)]
checked=unresolved=0
for p in fixtures:
    status,rs=isolate(p); poly=sp.Poly(sum(sp.Rational(float(c))*x**i for i,c in enumerate(p)),x)
    if poly.is_zero: assert status=='ALL'; checked+=1; continue
    if status=='UNRESOLVED': unresolved+=1; continue
    oracle=poly.sqf_part().count_roots(0,1); assert len(rs)==oracle,(p,rs,oracle)
    for a,b in rs:
        assert poly.sqf_part().count_roots(sp.Rational(a.numerator,a.denominator),sp.Rational(b.numerator,b.denominator))==1
        assert F.from_float(outward(a,-1))<=a and F.from_float(outward(b,1))>=b
    checked+=1
print(f'exact rational Sturm fixtures: {len(fixtures)}, checked {checked}, conservatively unresolved {unresolved}; oracle: SymPy square-free count_roots; no false resolved classification')
```

Actual output: `exact rational Sturm fixtures: 255, checked 255, conservatively unresolved 0; oracle: SymPy square-free count_roots; no false resolved classification`. This result is scoped to the fixture set. G0-d still requires targeted feasibility checks for the complete bounded implementation contract, outward-rounded disjointness, close nonidentical roots across polynomials, dwell equality, original/refined event interactions, and workload latency. Production NUM-T05/T19, EXP-T06/T11 and ARC-T06 remain NOT_RUN. The updated root algorithm is a staged engineering choice requiring adoption; no event or metric tolerance was loosened.

## 20. Executed bounded numerical feasibility — v0.8

Actual authoring environment Node v22.16.0, Python with NumPy/SciPy/SymPy. A bounded BigInt/dyadic reference transcription was executed in the web authoring environment, not the participant's browser and not production code. The original v0.7 transcription repeatedly evaluated exact rationals in the Sturm sign routine and exhausted the 65,536-operation budget on an ordinary cubic; the positive-denominator integerized sign evaluation in §13.2 removed this demonstrated failure. The tests intentionally include forced budget/representation failures; they are safe unavailable outcomes, not waived failures. The reference harness includes the two-phase isolation/refinement, outward rounding, linear exact roots, cross-polynomial gcd and interval-sign probes. It is not the full public event/metric/trace engine, nor a proof over all finite binary64 input.

| Probe | Actual result |
|---|---|
| Root topology/enclosure oracle cases | 367 |
| Resolved vs independent SymPy | 363 (1 ALL, 196 NONE, 166 FINITE); zero observed false resolved classifications |
| Intentional safe unavailable | 4: one unrepresentable requested tolerance, one reduced operation budget, one reduced bit budget, one reduced isolation-depth limit |
| Maximum counted operations / conservative bit estimate | 36681 / 2152 (reported including resolved and bounded-failure cases) |
| Cross-polynomial, enclosure/interval probes | 9; include touching outward intervals of distinct roots and positive subnormal root rounded to zero |
| Exact rational dwell predicates | 4 (inclusive equality, both sides, straddling) |
| Physical local near-grazing fixtures | 18 signed fixtures, 252 root queries, 10 confirmed contacts, 4 confirmed no-event, 4 ambiguous; exact-reference-near-equality cases not independently certified as real contact |
| Largest event timing difference for separated positive oracle cases | 6.50239e-11 s vs DOP853 |
| Additional synthetic event/endpoint decision checks | 6 |

The four ambiguous physical local cases lie in the near-boundary negative-offset fixtures; no forced contact or continuation. The local physical fixtures start near the tilt boundary as internal accepted-state test inputs; not public initial-condition examples. Reference integration near equality is not rigorous exact ODE proof. No AI data/model involved.

Representative workload (one Node process, single observed timing per profile, illustrative fixed gain triples, 4 complete lanes, 8 s, 5 ms sampling, held pulse; integrate and query the two threshold levels, theta stationary, theta zero/bands and omega zero/bands once per segment, no GL4 accumulation, no full partition/trace serialization, no browser/worker/GUI). This is feasibility only, not the exact default approved four-controller experiment or production p95.

| Step | Steps | Root queries | Exact-path queries | Unresolved | Observed elapsed |
|---|---:|---:|---:|---:|---:|
| 1 ms | 32,000 | 288,000 | 127 | 0 | 0.573 s |
| 0.25 ms | 128,000 | 1,152,000 | 127 | 0 | 1.302 s |

Reproduce by extracting the following four blocks to an isolated scratch directory, then run `python tests.py`, `node bench.mjs`, `OPENBLAS_NUM_THREADS=1 python events.py`. Node timing varies by environment. The test oracle checks each resolved enclosure against exact represented coefficients via SymPy, not the candidate result as truth. The bench is not an acceptance test. Keep all existing production test IDs NOT_RUN. Remaining targeted G0-d feasibility: integrated multi-polynomial partition refinement and uncertainty bounds across actual windows, aggregate cancellation/resource proof and full numerical-analysis timing; later actual-device performance and complete NUM/EXP/ARC test matrices remain mandatory.

Extract this fenced block verbatim to a scratch file named `root.mjs` (not a planned production file).

```javascript
import fs from 'node:fs';
const b=new ArrayBuffer(8), dv=new DataView(b), MIN=Number.MIN_VALUE;
const bits=x=>{dv.setFloat64(0,x);return dv.getBigUint64(0)};
const num=x=>{dv.setBigUint64(0,x);return dv.getFloat64(0)};
function next(x,up){if(Number.isNaN(x))throw Error('nan');if(x===0)return up?MIN:-MIN;if(x===Infinity)return up?x:Number.MAX_VALUE;if(x===-Infinity)return up?-Number.MAX_VALUE:x;return num(bits(x)+((x>0)===up?1n:-1n))}
const down=x=>next(x,false),up=x=>next(x,true);
function fadd(a,c){let l=a[0]+c[0],h=a[1]+c[1];if(!Number.isFinite(l)||!Number.isFinite(h))throw Error('fallback');let r=[down(l),up(h)];if(!r.every(Number.isFinite))throw Error('fallback');return r}
function fmul(a,c){let v=[a[0]*c[0],a[0]*c[1],a[1]*c[0],a[1]*c[1]];if(v.some(x=>!Number.isFinite(x)))throw Error('fallback');let r=[down(Math.min(...v)),up(Math.max(...v))];if(!r.every(Number.isFinite))throw Error('fallback');return r}
function fast(co,level,lo,hi,derivative){try{let p=co.map(x=>[x,x]);if(derivative)p=p.slice(1).map((x,i)=>fmul(x,[i+1,i+1]));if(!p.length)return false;p[0]=fadd(p[0],[-level,-level]);let v=p.at(-1);for(let i=p.length-2;i>=0;i--)v=fadd(fmul(v,[lo,hi]),p[i]);return v[0]>0||v[1]<0}catch{return false}}
const abs=x=>x<0n?-x:x, bl=x=>abs(x).toString(2).length;
export class Budget {constructor(maxOps=65536,maxBits=8192){this.n=0;this.peak=0;this.maxOps=maxOps;this.maxBits=maxBits} tick(){if(this.n>=this.maxOps)throw Error('BUDGET_OPS');this.n++} chk(n){if(n>this.maxBits)throw Error('BUDGET_BITS');this.peak=Math.max(this.peak,n)} add(a,b){this.tick();this.chk(Math.max(bl(a),bl(b))+1);return a+b} mul(a,b){this.tick();this.chk(bl(a)+bl(b));return a*b} div(a,b){this.tick();return a/b} mod(a,b){this.tick();return a%b} sh(a,n){this.tick();this.chk(bl(a)+n);return a<<BigInt(n)} gcd(a,b){a=abs(a);b=abs(b);while(b){[a,b]=[b,this.mod(a,b)]}return a} rat(n,d=1n){if(!d)throw Error('ZERO_DEN');if(!n)return [0n,1n];if(d<0n){n=-n;d=-d}this.chk(Math.max(bl(n),bl(d)));let g=this.gcd(n,d);return [this.div(n,g),this.div(d,g)]} from(x){if(!Number.isFinite(x))throw Error('NONFINITE');if(x===0)return [0n,1n];let u=bits(x), e=Number((u>>52n)&2047n), n=(u&((1n<<52n)-1n))+(e?1n<<52n:0n), k=(e?e-1023:-1022)-52;if(u>>63n)n=-n;return k>=0?this.rat(this.sh(n,k)):this.rat(n,this.sh(1n,-k))} plus(a,b){return this.rat(this.add(this.mul(a[0],b[1]),this.mul(b[0],a[1])),this.mul(a[1],b[1]))} neg(a){return [-a[0],a[1]]} sub(a,b){return this.plus(a,this.neg(b))} times(a,b){return this.rat(this.mul(a[0],b[0]),this.mul(a[1],b[1]))} over(a,b){return this.rat(this.mul(a[0],b[1]),this.mul(a[1],b[0]))} cmp(a,b){let d=this.sub(a,b)[0];return d<0n?-1:d>0n?1:0} nearest(a){if(a[0]===0n)return 0;let n=abs(a[0]),d=a[1],e=bl(n)-bl(d);if(e>=0? n<this.sh(d,e):this.sh(n,-e)<d)e--;let k=Math.max(-1074,e-52);let N=k<0?this.sh(n,-k):n,D=k>0?this.sh(d,k):d;let q=this.div(N,D),r=this.mod(N,D),twice=this.mul(r,2n);if(twice>D||(twice===D&&(q&1n)))q=this.add(q,1n);let x=Number(q)*2**k;return a[0]<0n?-x:x} outward(a,upper){let x=this.nearest(a);if(!Number.isFinite(x))throw Error('ROUND_RANGE');let c=this.cmp(this.from(x),a);return upper&&c<0?up(x):!upper&&c>0?down(x):x}}
const zero=[0n,1n], one=[1n,1n],two=[2n,1n];
function context(B){const trim=p=>{p=p.slice();while(p.length&&!p.at(-1)[0])p.pop();return p};const ev=(p,x)=>p.reduceRight((v,c)=>B.plus(B.times(v,x),c),zero);const der=p=>trim(p.slice(1).map((c,i)=>B.times(c,[BigInt(i+1),1n])));function divrem(p,q){p=trim(p);q=trim(q);if(!q.length)throw Error('ZERO_POLY');let out=Array(Math.max(0,p.length-q.length+1)).fill(zero);while(p.length>=q.length){let k=p.length-q.length,d=B.over(p.at(-1),q.at(-1));out[k]=d;for(let j=0;j<q.length;j++)p[k+j]=B.sub(p[k+j],B.times(d,q[j]));p=trim(p)}return [trim(out),p]}function gcd(p,q){while(q.length)[p,q]=[q,divrem(p,q)[1]];return p}const norm=p=>p.map(c=>B.over(c,[abs(p.at(-1)[0]),p.at(-1)[1]]));function sturm(p){let [s,r]=divrem(p,gcd(p,der(p)));if(r.length)throw Error('DIV');s=norm(s);let seq=[s,der(s)];while(seq.at(-1).length){let r=divrem(seq.at(-2),seq.at(-1))[1].map(c=>B.neg(c));if(!r.length)break;seq.push(norm(r))}return seq}const integerize=p=>{let den=1n;for(let c of p)den=B.mul(B.div(den,B.gcd(den,c[1])),c[1]);return p.map(c=>B.mul(c[0],B.div(den,c[1])))};const signEv=(p,x)=>{let [n,d]=x,v=p.at(-1),power=1n;for(let i=p.length-2;i>=0;i--){power=B.mul(power,d);v=B.add(B.mul(v,n),B.mul(p[i],power))}return v<0n?-1:v>0n?1:0};const signTable=seq=>seq.map(p=>{let row=[];for(let a=integerize(p);a.length;a=a.slice(1).map((c,i)=>B.mul(c,BigInt(i+1))))row.push(a);return row});function variation(seq,x,side){let prev=0,n=0;for(let row of seq){let j=0,v;while(!(v=signEv(row[j],x)))j++;let s=v*(j%2?side:1);if(prev&&prev!==s)n++;prev=s}return n}const count=(s,l,r)=>variation(s,l,1)-variation(s,r,-1);return {trim,ev,der,divrem,gcd,sturm,signTable,count,integerize,signEv}}
export function solve(f){let {co,level=0,lo=0,hi=1,dt=.001,timeTol=1e-9,resTol=1e-10,derivative=false,maxOps=65536,maxBits=8192,maxDepth=80,disableFast=false}=f;let B=new Budget(maxOps,maxBits);let stats={};const done=(kind,roots=[],reason=null)=>({kind,roots,reason,ops:B.n,peak:B.peak,...stats});try{if(!Array.isArray(co)||co.length>4||co.length===0||![...co,level,lo,hi,dt,timeTol,resTol].every(Number.isFinite)||lo<0||hi>1||lo>hi||dt<=0||timeTol<=0||resTol<0)return done('FAULT',[],'INPUT');if((derivative?co.slice(1).every(x=>x===0)&&level===0:co[0]===level&&co.slice(1).every(x=>x===0)))return done('ALL');if(!disableFast&&fast(co,level,lo,hi,derivative))return done('NONE');let C=context(B),p=co.map(x=>B.from(x));if(derivative)p=C.der(p);if(!p.length)p=[zero];p[0]=B.sub(p[0],B.from(level));p=C.trim(p);if(!p.length)return done('ALL');let a=B.from(lo),z=B.from(hi),roots=[];let widthOK=(l,r)=>B.cmp(B.times(B.sub(r,l),B.from(dt)),B.from(timeTol))<=0;let toOut=(l,r)=>{let L=Math.max(lo,B.outward(l,false)),R=Math.min(hi,B.outward(r,true)),mid=B.over(B.plus(l,r),two),rep=B.nearest(mid),qr=B.from(rep);if(rep<L||rep>R||!widthOK(B.from(L),B.from(R)))return null;let resid=C.ev(p,qr), ar=[abs(resid[0]),resid[1]];if(B.cmp(ar,B.from(resTol))>0)return null;let exact=!resid[0]&&B.cmp(qr,l)>=0&&B.cmp(qr,r)<=0;return exact?{loQ:rep,hiQ:rep,representativeQ:rep,exact:true}:{loQ:L,hiQ:R,representativeQ:rep,exact:false}};if(lo===hi){return C.ev(p,a)[0]?done('NONE'):done('FINITE',[toOut(a,a)])}if(p.length===1)return done('NONE');if(p.length===2){let q=B.over(B.neg(p[0]),p[1]);if(B.cmp(q,a)<0||B.cmp(q,z)>0)return done('NONE');let r=toOut(q,q);return r?done('FINITE',[r]):done('UNRESOLVED',[],'ROUND_RESIDUAL')}
let seq=C.signTable(C.sturm(p)), ip=C.integerize(p), sign=x=>C.signEv(ip,x);let candidates=[];const record=(l,r)=>candidates.push({l,r,ref:0});if(!sign(a))record(a,a);if(!sign(z))record(z,z);let stack=[[a,z,C.count(seq,a,z),0]],processed=0;const chargeInterval=()=>{if(++processed>512)throw Error('INTERVAL_LIMIT')};while(stack.length){chargeInterval();let [l,r,n,depth]=stack.pop();if(n<0||n>3)throw Error('COUNT');if(!n)continue;if(n===1&&sign(l)&&sign(r)){record(l,r);continue}if(depth>=maxDepth)throw Error('DEPTH');let m=B.over(B.plus(l,r),two),hit=!sign(m),nl=C.count(seq,l,m),nr=C.count(seq,m,r);if(nl+nr+Number(hit)!==n)throw Error('COUNT');if(hit)record(m,m);stack.push([m,r,nr,depth+1],[l,m,nl,depth+1])}
function refine(c){chargeInterval();if(c.ref>=80||B.cmp(c.l,c.r)===0)throw Error('REFINEMENT_LIMIT');c.ref++;let m=B.over(B.plus(c.l,c.r),two);if(!sign(m)){c.l=c.r=m;return}let nl=C.count(seq,c.l,m),nr=C.count(seq,m,c.r);if(nl+nr!==1)throw Error('COUNT');if(nl===1)c.r=m;else c.l=m}
function finish(c){for(;;){if(widthOK(c.l,c.r)){let o=toOut(c.l,c.r);if(o)return o}refine(c)}}
candidates.sort((x,y)=>B.cmp(x.l,y.l));roots=candidates.map(finish);for(let i=1;i<roots.length;i++){while(roots[i-1].hiQ>=roots[i].loQ){let progress=false;for(let j of [i-1,i]){let c=candidates[j];if(B.cmp(c.l,c.r)!==0){refine(c);roots[j]=finish(c);progress=true}}if(!progress)throw Error('OVERLAP')}}return done(roots.length?'FINITE':'NONE',roots)}catch(e){return done('UNRESOLVED',[],e.message)}}
export function relation(f){let B=new Budget();try{let C=context(B),p=C.trim(f.p.map(x=>B.from(x))),q=C.trim(f.q.map(x=>B.from(x))),a=B.from(f.lo),z=B.from(f.hi);let g=C.gcd(p,q);if(g.length<2)return {common:false};let s=C.signTable(C.sturm(g));return {common:!C.ev(g,a)[0]||!C.ev(g,z)[0]||C.count(s,a,z)>0}}catch(e){return {common:null,reason:e.message}}}
export function intervalSign(f){let B=new Budget();try{let p=f.p.map(x=>B.from(x)),l=B.from(f.lo),r=B.from(f.hi),v=[zero,zero];for(let c of p.reverse()){let x=[B.times(v[0],l),B.times(v[0],r),B.times(v[1],l),B.times(v[1],r)].sort((a,b)=>B.cmp(a,b));v=[B.plus(x[0],c),B.plus(x[3],c)]}return {sign:B.cmp(v[0],zero)>0?1:B.cmp(v[1],zero)<0?-1:null}}catch(e){return {sign:null,reason:e.message}}}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){let input=JSON.parse(fs.readFileSync(0,'utf8'));let t=performance.now();let result=input.cases.map(f=>f.relation?relation(f):f.intervalSign?intervalSign(f):solve(f));console.log(JSON.stringify({node:process.version,elapsedMs:performance.now()-t,result}));}
```

Extract this fenced block verbatim to a scratch file named `tests.py` (not a planned production file).

```python
import json, subprocess, random, math, sympy as s, time
from fractions import Fraction as F
from collections import Counter
x=s.Symbol('x'); rng=random.Random(281126)
cases=[]
def add(co,**kw): cases.append(dict(co=co,**kw))
for p in [[0,0,0,0],[1],[-.5,1],[-.25,0,1],[.25,-1,1],[-.125,.75,-1.5,1],[0,1,-1],[0,-.5,1],[1e-300,0,1],[-1e-300,0,1],[1,-2,1],[.125,-.75,1],[-.1,1,1,-2],[0,0,1],[.125,-.75,1.5,-1],[-1,3],[-1,10],[0,0,0,1],[math.ulp(0.),-1],[1e308,-1e308,1e308],[-1e308,1e308],[math.ulp(0.),1e308],[0,math.ulp(0.)],[-1/4-1e-10,1,-1],[-1/4+1e-10,1,-1]]: add(p)
for i in range(220): add([rng.randint(-64,64)/32 for _ in range(rng.randint(2,4))],lo=rng.choice([0.,.125,.25]),hi=rng.choice([.5,.875,1.]))
for i in range(60):
    a,b,c=[F(rng.randrange(0,33),32) for _ in range(3)]; p=s.Poly((x-a)*(x-b)*(x-c),x);add([float(z) for z in reversed(p.all_coeffs())])
for i in range(40): add([rng.uniform(-1,1) for _ in range(4)],level=rng.uniform(-.5,.5),derivative=i%2==0)
for k in [10,20,25,26,27,30,40,50,52]:
    # exact binary coefficients, close double roots or cancellation-created near pair
    a=F(1,2); b=a+F(1,2**k);p=s.Poly((x-a)*(x-b),x);add([float(z) for z in reversed(p.all_coeffs())])
for k in [20,100,300,1000,1074]: add([-2.**-k,0,1],disableFast=True,timeTol=1e-20,resTol=1e-25)
add([-math.ulp(0.),2]);add([-1,3],timeTol=1e-25);add([-1,3.0000000000000004]);add([-1,3],lo=.25,hi=.25);add([-.25,1],lo=.25,hi=.25)
add([-.123,0,1],maxOps=5);add([-.123,0,1],maxBits=8);add([.09375,-.625,1],maxDepth=1)
# Independent oracle exact binary64 coefficients, level and domain; classify budget failures explicitly.
r=subprocess.run(['node','root.mjs'],input=json.dumps({'cases':cases}),text=True,capture_output=True,check=True); out=json.loads(r.stdout); counts=Counter(); reasons=Counter(); worst=0; peak=0; fails=[]
for f,z in zip(cases,out['result']):
    c=f['co']; p=sum(s.Rational(v)*x**i for i,v in enumerate(c));p=s.diff(p,x) if f.get('derivative') else p;p=s.Poly(p-s.Rational(f.get('level',0)),x); lo=s.Rational(f.get('lo',0));hi=s.Rational(f.get('hi',1));kind=z['kind']; counts[kind]+=1; worst=max(worst,z['ops']);peak=max(peak,z['peak']); assert z['ops']<=f.get('maxOps',65536);assert z['peak']<=f.get('maxBits',8192)
    if kind=='UNRESOLVED': reasons[z['reason']]+=1;fails.append((f,z['reason']));continue
    if p.is_zero: assert kind=='ALL';continue
    n=0 if p.degree()==0 else int(p.sqf_part().count_roots(lo,hi)); assert n==len(z['roots']),(f,z,n);assert kind==('FINITE' if n else 'NONE')
    for root in z['roots']:
        a,b,rep=[s.Rational(root[k]) for k in ['loQ','hiQ','representativeQ']];assert lo<=a<=rep<=b<=hi;assert p.sqf_part().count_roots(a,b)==1,(f,root);assert (b-a)*s.Rational(f.get('dt',.001))<=s.Rational(f.get('timeTol',1e-9));assert abs(p.eval(rep))<=s.Rational(f.get('resTol',1e-10));assert not root['exact'] or a==b==rep and p.eval(rep)==0
    assert all(z['roots'][i-1]['hiQ']<z['roots'][i]['loQ'] for i in range(1,n))
rel=[dict(relation=True,p=[-.5,1],q=[.25,-1,1],lo=.49,hi=.51),dict(relation=True,p=[-.5,1],q=[-math.nextafter(.5,1),1],lo=.49,hi=.51),dict(relation=True,p=[-1,3],q=[1,-6,9],lo=.3,hi=.4),dict(relation=True,p=[-1,3],q=[1,-6,9],lo=.4,hi=.5),dict(intervalSign=True,p=[-.25,0,1],lo=.6,hi=.7),dict(intervalSign=True,p=[-.25,0,1],lo=.49,hi=.51),dict(intervalSign=True,p=[-.25,0,1],lo=.1,hi=.2)]
a=json.loads(subprocess.run(['node','root.mjs'],input=json.dumps({'cases':rel}),text=True,capture_output=True,check=True).stdout)['result'];assert [z.get('common',z.get('sign')) for z in a]==[True,False,True,False,1,None,-1]
# Cross-polynomial enclosures may touch even for distinct exact algebraic roots.
# Such a pair cannot be ordered by the public binary64 enclosure representation.
extra=[dict(co=[-1,3]),dict(co=[-1,3.0000000000000004]),dict(relation=True,p=[-1,3],q=[-1,3.0000000000000004],lo=0,hi=1),dict(co=[-math.ulp(0.),2])]
z=json.loads(subprocess.run(['node','root.mjs'],input=json.dumps({'cases':extra}),text=True,capture_output=True,check=True).stdout)['result'];A,B=z[0]['roots'][0],z[1]['roots'][0];assert B['hiQ']==A['loQ'] and not z[2]['common'];assert not z[3]['roots'][0]['exact'] and z[3]['roots'][0]['representativeQ']==0
# Dwell classification using exact rational absolute time bounds, inclusive equality.
def dwell(b,W,l,h):return 'PASS' if b-h>=W else 'FAIL' if b-l<W else 'UNAVAILABLE'
assert [dwell(F(8),F(1,2),*map(F,r)) for r in [('7.5','7.5'),('7.50000000001','7.50000000002'),('7.49999999998','7.49999999999'),('7.49999999999','7.50000000001')]]==['PASS','FAIL','PASS','UNAVAILABLE']
print(json.dumps(dict(cases=len(cases),counts=counts,reasons=reasons,maxOps=worst,maxBits=peak,elapsedMs=out['elapsedMs'],crossPolynomialChecks=len(rel)+2,dwellChecks=4,unresolvedExamples=fails[:12]),indent=2))
```

Extract this fenced block verbatim to a scratch file named `bench.mjs` (not a planned production file).

```javascript
import {solve} from './root.mjs';
const pi=Math.PI, P=pi/2, a=pi/180,b=5*pi/180;
const configs=[{m:.55,h:.6,g:[8.603785,5.046662,1.273265]},{m:.55,h:.6,g:[20.651848,22.450191,2.604845]},{m:.55,h:.6,g:[21.165997,13.359929,3.498490]},{m:.55,h:.6,g:[17.74,11.09,2.89]}]; // illustrative fixed gain triples, no approved artifact
function rk(x,w,dt,u,d,I,G){const f=(x,w)=>[w,(G*Math.sin(x)-.08*w+u+d)/I],k1=f(x,w),k2=f(x+dt*k1[0]/2,w+dt*k1[1]/2),k3=f(x+dt*k2[0]/2,w+dt*k2[1]/2),k4=f(x+dt*k3[0],w+dt*k3[1]),y=x+dt*(k1[0]+2*k2[0]+2*k3[0]+k4[0])/6,z=w+dt*(k1[1]+2*k2[1]+2*k3[1]+k4[1])/6;return [y,z,k1,f(y,z)]}
function coef(x,y,v,w,dt){let d=y-x,m0=dt*v,m1=dt*w;return [x,m0,3*d-2*m0-m1,-2*d+m0+m1]}
function run(hus){let counts={calls:0,exactCalls:0,unresolved:0,roots:0,steps:0,fall:0};let tm=performance.now();for(const {m,h,g} of configs){let x=8*pi/180,w=0,xi=0,prop=0,u=0,dt=hus/1e6,I=.12+m*h*h,G=9.81*(.3+m*h);for(let t=0;t<8000000;t+=hus){if(t%5000===0){xi=prop;let raw=-g[0]*x+xi-g[2]*w;u=Math.max(-12,Math.min(12,raw));let q=-g[1]*x;if(raw>12&&q>=0||raw< -12&&q<=0)q=0;prop=xi+.005*q}let d=t>=2500000&&t<2750000?1.5:0;let [y,z,f0,f1]=rk(x,w,dt,u,d,I,G),ct=coef(x,y,f0[0],f1[0],dt),cw=coef(w,z,f0[1],f1[1],dt);counts.steps++;let ask=(co,level,derivative=false,event=false)=>{let scale=Math.max(1,...co.map(Math.abs),Math.abs(level));let r=solve({co,level,derivative,dt,timeTol:event?1e-10:1e-9,resTol:event?1e-9:1e-10*scale});counts.calls++;counts.exactCalls+=r.ops>0;counts.unresolved+=r.kind==='UNRESOLVED';counts.roots+=r.roots.length;return r};let plus=ask(ct,P,false,true),minus=ask(ct,-P,false,true);ask(ct,0,true); // one shared derivative query; actual event tolerance may require refinement
if(plus.roots.length||minus.roots.length){counts.fall++;break}for(let l of [0,a,-a])ask(ct,l);for(let l of [0,b,-b])ask(cw,l);x=y;w=z;
}}return {...counts,elapsedMs:performance.now()-tm,hus}}
console.log(JSON.stringify([run(1000),run(250)],null,2));
```

Extract this fenced block verbatim to a scratch file named `events.py` (not a planned production file).

```python
import math,json,subprocess
from fractions import Fraction as F
import numpy as np
from scipy.integrate import solve_ivp
from scipy.optimize import brentq
P=math.pi/2; dt=.001; I=.318; G=6.1803

def f(x,u):return np.array([x[1],(G*math.sin(x[0])-.08*x[1]+u)/I])
def rk(x,h,u):
    a=f(x,u);b=f(x+h*a/2,u);c=f(x+h*b/2,u);d=f(x+h*c,u);return x+h*(a+2*b+2*c+d)/6

def co(x,y,f0,f1,h):
    d=y-x;a=h*f0;b=h*f1;return np.array([x,a,3*d-2*a-b,-2*d+a+b]).T

def qrat(x):return F.from_float(float(x))
def exact_val(c,q):
    r=F(0)
    for z in reversed(c):r=r*q+qrat(z)
    return r

def sg(x):return (x>0)-(x<0)
def interval_eval(c,l,r):
    v=(F(0),F(0))
    for z in reversed(c):
        a=[i*j for i in v for j in (l,r)];v=(min(a)+qrat(z),max(a)+qrat(z))
    return v

def reference(x,u):
    sol=solve_ivp(lambda t,x:f(x,u),(0,dt),x,method='DOP853',rtol=2.3e-14,atol=1e-15,dense_output=True,max_step=dt/32)
    w0,w1=x[1],sol.y[1,-1];t=brentq(lambda t:sol.sol(t)[1],0,dt,xtol=1e-16) if w0*w1<0 else (0 if w0<=0 else dt);return sol,t,float(sol.sol(t)[0])
# local physical near-grazing fixture: start at finite accepted state below P; negative actuator opposes motion.
w=.009; u=-12.
def initial(delta):
    p=brentq(lambda a:reference(np.array([a,w]),u)[2]-P-delta,P-1e-5,P-1e-8,xtol=5e-16);return np.array([p,w])
fixtures=[]; queries=[]
for s in (1,-1):
    for delta in (-1e-7,-2e-9,-1e-9,-2e-10,0,2e-10,1e-9,2e-9,1e-7):
        x0=initial(delta)*s; v=u*s; sol,tpeak,peak=reference(x0*s,u); oracle=peak-P
        paths=[]
        for n in (1,2,4):
            x=x0.copy();segs=[];h=dt/n
            for i in range(n):
                y=rk(x,h,v);c=co(x,y,f(x,v),f(y,v),h); idx=len(queries)
                queries.extend([dict(co=c[0].tolist(),level=s*P,dt=h,timeTol=1e-10,resTol=1e-9),dict(co=c[0].tolist(),derivative=True,dt=h,timeTol=1e-10,resTol=1e-10)])
                segs.append((i*h,h,x.copy(),y.copy(),c,idx));x=y
            paths.append(segs)
        fixtures.append((s,delta,oracle,sol,tpeak,paths))
results=json.loads(subprocess.run(['node','root.mjs'],input=json.dumps({'cases':queries}),text=True,capture_output=True,check=True).stdout)['result']
def path_eval(segs,s):
    lower_distance=math.inf;near=False
    for t,h,x,y,c,idx in segs:
        p=c[0];L=qrat(s*P)
        # Endpoint topology mismatch must not be accepted as a root or no-root proof.
        if any(sg(exact_val(p,F(j))-L)!=sg(qrat(z)-L) for j,z in [(0,x[0]),(1,y[0])]):return ('U',None,None,True)
        roots,stationary=results[idx:idx+2]
        if any(r['kind']=='UNRESOLVED' for r in (roots,stationary)):return ('U',None,None,True)
        if roots['kind']=='ALL':return ('U',None,None,True)
        if roots['roots']:
            r=roots['roots'][0];q=r['representativeQ'];om=float(np.polynomial.polynomial.polyval(q,c[1]));speed=float(np.polynomial.polynomial.polyval(q,[p[1],2*p[2],3*p[3]]))/h;return ('R',t+h*q,s,near or abs(om)<=.05 or abs(speed)<=.05)
        vals=[(qrat(x[0]),qrat(x[0])),(qrat(y[0]),qrat(y[0]))]
        for r in stationary['roots']:
            vals.append(interval_eval(p,qrat(r['loQ']),qrat(r['hiQ'])))
        # Signed interior side; include both endpoints, interval bounds and exact equality check.
        dist=min(float(L-hi if s==1 else lo-L) for lo,hi in vals)
        lower_distance=min(lower_distance,dist);near|=dist<=1e-9
        if dist<=0:return ('U',None,None,True)
    return ('N',lower_distance,None,near)

def decide(a,b,c):
    if any(x[0]=='U' for x in (a,b,c)):return 'AMBIGUOUS'
    if a[0]=='R' and b[0]==c[0]=='R' and a[2]==b[2]==c[2] and max(x[1] for x in (a,b,c))-min(x[1] for x in (a,b,c))<=1e-4:return 'EVENT_CONFIRMED'
    if a[0]==b[0]==c[0]=='N' and min(b[1],c[1])>1e-9:return 'NO_EVENT_CONFIRMED'
    return 'AMBIGUOUS'
from collections import Counter
stats=Counter();rows=[];maxerr=0
for s,delta,oracle,sol,tpeak,paths in fixtures:
    p=[path_eval(z,s) for z in paths];out=decide(*p) if p[0][3] else ('EVENT_CONFIRMED' if p[0][0]=='R' else 'NO_EVENT_CONFIRMED' if p[0][0]=='N' else 'AMBIGUOUS');stats[out]+=1
    # reference near equality is not a proof; check positive/negative separated by >1e-12.
    if out=='EVENT_CONFIRMED' and oracle>1e-12:
        ref=brentq(lambda t:sol.sol(t)[0]-P,0,tpeak,xtol=1e-16);err=abs(p[0][1]-ref);maxerr=max(maxerr,err);assert err<=1e-4
    if oracle < -1e-12:assert out!='EVENT_CONFIRMED'
    if oracle > 1e-12:assert out!='NO_EVENT_CONFIRMED'
    rows.append(dict(sign=s,delta=delta,refPeakMinusP=oracle,outcome=out,paths=p))
# exact endpoint discrepancy and synthetic refinement branch boundary.
assert sg(exact_val([P,-1e-12,0,0],F(1))-qrat(P))!=sg(qrat(P)-qrat(P))
assert decide(('N',2e-9,None,True),('N',1e-9,None,True),('N',3e-9,None,True))=='AMBIGUOUS'
assert decide(('R',.00045,1,True),('R',.00046,1,True),('R',.00044,1,True))=='EVENT_CONFIRMED'
assert decide(('R',.00045,1,True),('R',.00046,-1,True),('R',.00044,1,True))=='AMBIGUOUS'
assert decide(('R',.00045,1,True),('R',.00070,1,True),('R',.00044,1,True))=='AMBIGUOUS'
assert decide(('U',None,None,True),('N',2e-9,None,True),('N',3e-9,None,True))=='AMBIGUOUS'
print(json.dumps(dict(physicalFixtures=len(fixtures),rootQueries=len(queries),outcomes=stats,maxEventTimeError=maxerr,syntheticChecks=6,rows=rows),indent=2))
```

## 21. v0.9 integrated partition proof and scheduling amendment

Parent v0.8 archive SHA-256: `8fa9d44e2b6bc5d0306488de115a6f51d07d29b40cf892aee0bbd0f43fef9f74`. This section supersedes the *remaining-work* wording in §20, not its historical evidence. The existing bounded root and spectral algorithms, declared maximum budgets, physical event thresholds and refinement policies remain authoritative. The new 04 §17 contains actual integrated analysis feasibility probes; 07 §21 contains worker/resource/schema probes.

**Signed interval certificate.** A root-free fast-path result must retain the certified sign (+1 or -1) for downstream sign partitioning when a sign is proven. Return zero/unknown from this private fast-path helper when an enclosure includes zero or overflows; do not infer a sign by evaluating the rounded polynomial at an arbitrary sample after a root-free claim. ALL is an exact identically-zero case. Public RootSet and RootEnclosure schema do not change. The private proof handle must retain exact rational enclosure, root multiplicity-independent identity and the number of refinements already consumed; preserve these within a segment/window partition only. A proven shared root uses intersection of isolated certificates and exact gcd root count; intersecting approximate/outward intervals alone cannot prove equality. If two distinct outward enclosures touch, refine retained certificates, or return unavailable if unrepresentable or budget-limited. Preserve all source-inequality identities for a merged root. For endpoint classification, use stored physical state at actual accepted boundaries; if its inequality membership disagrees with the dense polynomial endpoint and changes topology, return unavailable for affected analysis. Do not infer endpoint identity from a rounded representative. The internal caller may request a tighter time enclosure than the existing maximum; 04 §17 mandates a deterministic aggregate-error allocation for band analysis. The root operation/residual/depth bounds are unchanged.

**Cooperative computation.** Keep the existing maximum 128 normal attempts/processed segments per macrotask chunk, and the cancellation checks at exact-operation checkpoints of at most 128 operations. For expensive exact calls use a resumable bounded continuation or explicitly yield between completed atomic bounded proof suboperations; if a loop checks a cancel flag, that is not proof that a newly queued message has been delivered. Never reset proof budgets on yield, retry, or continuation. Bound cumulative exact work between worker yields by counting work and yield at the next safe atomic proof checkpoint; the production implementation must measure the worst adversarial chunk, preserve the exact solver result and meet 07 R013. No SharedArrayBuffer required, no hidden new worker. A completed physical trace remains completed if analysis is cancelled: the run's physical terminal reason is unchanged, analysis result is INCOMPLETE if analysis started, NOT_RUN otherwise. The next wave must not reclassify completed physical traces as CANCELLED physical runs. A forced worker stop cannot invent unavailable accepted-prefix buffers. 07 §21 defines response correlation and cancellation fixtures.

Scope of executed v0.9 proof: four representative full-horizon lanes at 1 ms and 0.25 ms, private partition/refinement including two intentionally unavailable synthetic cases, and Node worker cancellation at analysis chunk boundaries. The scratch bench tests full-horizon dense metric kernels and checks threshold absence after constructing traces; it is not an integrated event-aware production solver, does not certify partially accepted terminal segments or every metric eligibility combination, and does not qualify device performance or exact-operation interruption inside all expensive proof paths. Remaining implementation acceptance checks stay NOT_RUN. No changes to existing test identifiers.

## 22. v0.10 exceptional overlap and proof acceptance binding

NUM-T19 and EXP-T08 require the original trial basis for positive partial-terminal and arbitrary off-grid window overlap. Explicitly test a window inside a partial accepted segment and one extending beyond its endpoint (only intersection processed), no-overlap, exact shared endpoints and a positive represented overlap with no distinct GL4 nodes. No fake extrapolation; a provably empty overlap contributes no integral; a collapsed positive interval is unavailable for dependent metrics unless a certified contribution bound meets the existing tolerance. NUM-T17 must inject cancellation at an expensive exact-operation continuation checkpoint: carry one shared remaining per-call budget through yields, do not restart the proof, preserve the last accepted state/command/analysis prefix, and assert no further committed record after observed cancellation. These acceptance subcases remain production NOT_RUN. 04 §18 provides selected overlap arithmetic evidence, not complete event-aware runtime or expensive exact-operation cancellation feasibility.
