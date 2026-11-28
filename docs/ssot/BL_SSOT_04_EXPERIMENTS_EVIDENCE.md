# BL-SSOT-04 — Experimental Methodology, Metrics and Evidence

**Issue:** v0.7.0 | 28 November 2026  
**Status:** v0.10 traceability candidate; G0 OPEN; not adopted; production qualification NOT_RUN
**Authority:** eight owners in Balance_Lab_SSOT_Traceability_v0.10.zip; SSOT-00 v0.8.0, SSOT-01–07 v0.7.0; exact identities in master checklist.
**Profile:** Phase 1 FDP; deterministic fixed-pivot model; no hardware measurements

**Integrated authority note:** Current candidate v0.10; previous revision records and source identities describe historical inputs. Current owner bindings and remaining G0 items are in this issue and the accompanying master checklist. No older owner overrides this suite.


**Exact input identities (SHA-256):**

- `Balance_Lab_SSOT_Lean_v0.6.zip`: `ab2d122a1a7e7c679dae696c3a2e2236ffbdd0d7a2c67e5cf2c4d51f4b6c87ed`
- Original SSOT-04 member: `a97117340449766deb4a9186d6aa63b6a35ec34ceb8338f37aa4705ab84319f0`
- `BL_SSOT_00_MASTER_GOVERNANCE.md` (staged hardened): `c1e1a524e6866909e16f613cdb789ea4cfc2d5dd9ef8159f15720632b6655077`
- `BL_SSOT_01_PHYSICAL_SYSTEM.md` (staged hardened): `4c40cb55a5d50623e1579e56966d758b299e8d780f8af8c48654a34381683025`
- `BL_SSOT_02_PID_CLASSICAL_CONTROL.md` (staged hardened): `ada30b580947179d32d82167f3deee4295ba6d36df7c789e3620d9674091b653`
- `BL_SSOT_03_SIMULATION_RUNTIME.md` (staged hardened): `aa3b93a817331b0fa892d5e538eaf8e72ecb8ac874dddd916566545d99c4c0a2`

## 0. Purpose and ownership

Owns experiment definitions, comparison protocol, metric mathematics, observation windows, scientific interpretation and logical evidence/export content. 01 owns physical quantities, 02 controller and gain design, 03 trace and numerical execution, 05 learned artifact, 06 presentation and 07 serialization, resource bounds and software interfaces. IF-04/05/06/07 are the controlling handoffs. The previous HTML and PID audit are historical evidence, not numerical targets: the old recovery metric, sample-average RMS, absolute incremental work and terminal phantom torque must not be copied. All results must come from the accepted trajectory. The NIST/SEMATECH handbook [E1] supports predeclared engineering experiment design; the exact experimental sets and thresholds below are project decisions, not standards prescribed by NIST.

## 1. Experiment identity and scope

**BL04-R001 — Experiment contract.** An experiment is an immutable configuration plus explicit controller gain-source list, experiment definition/version, and analysis version `BL.METRICS.DENSE.1` v1.0.0. A run is one lane of that experiment; run identity is separate from the comparison identity and reproducibility identity. Use 01 parameter envelope and 03 clocks, including H=8 s, pulse [2.5,2.75) s and seed=null. Validate all inputs before execution. Gain values and selected artifact IDs are frozen before the first sample. Changing settings creates a new configuration, never a new interpretation of an old trace. No unqualified physical model, online load change or stochastic runtime.

**BL04-R002 — Like-for-like comparison.** Default four lanes in fixed order NOMINAL, FIXED_MINIMAX, SCHEDULED, ML (source IDs from 02). All have the same plant, ideal observations, reference, pulse, initial state, cap, Ts, hmax, H and anti-windup. Fixed designs intentionally ignore actual payload for gain selection; scheduled and ML receive the same known mp,h, not estimated measurements. Gain source is the sole varying factor in this experiment. At Ts other than 5 ms require explicit classical-only selection before execution; unsupported ML never silently omitted. A manual gain or anti-windup study may instead vary the declared factor, with all others held fixed. For GAIN_SOURCE, all lane anti-windup modes match and distinct canonical source IDs are selected (one manual lane or one continuous-design lane may be included); for MANUAL_GAINS all lanes are manual with identical anti-windup and pairwise distinct gain triples; for ANTI_WINDUP all lane gain specifications are identical and modes are pairwise distinct. Single-lane requests use GAIN_SOURCE. Gain source equality and distinctness are checked on canonical specification, not coincident numerical output. Qualification-only comparisons follow the same shared-condition rule, with internal source IDs defined in 02; manual and anti-windup comparison may use fewer than four lanes. Maximum four simultaneous comparison lanes per request; the five-source qualification study runs as separate paired CI executions, never exceeding the runtime request bound.

**BL04-R003 — Guided registry.** All presets below use default Ts=.005 s, hmax=.001 s, cap=12 N·m and conditional integration unless explicitly overridden. Angles in degrees in this table are presentation inputs converted once to radians. mp,h are kg,m. Presets create drafts only; running commits the selected values. Each guided experiment exposes a question, independent variable, baseline, expected interpretation (not guaranteed result), and actual trace/metrics. No precomputed response used for live result.

| ID | Purpose | Default (mp,h,theta0,d,cap) | Lanes / controlled change |
|---|---|---|---|
| EXP-01 | P/PI/PD/PID contributions | 0,.6,8,0,12 | manual lanes (nominal design gains with omitted terms exactly zero); local stability separate |
| EXP-02 | payload variation | .55,.6,8,1.5,12 | four principal sources; repeat with mp=0 then .8 |
| EXP-03 | disturbance rejection | .55,.6,0,1.5,12 | four principal sources; signed pulse variation |
| EXP-04 | actuator constraint | .8,.6,25,5,2 | four sources; compare cap=12 in another run |
| EXP-05 | anti-windup | .55,.6,25,5,4 | same scheduled gains; NONE, CONDITIONAL, BACK_CALCULATION |
| EXP-06 | learned surrogate | .55,.6,8,1.5,12 | four sources; compare exact scheduler and ML predictions |
| EXP-07 | sampled stability | .8,.6,8,0,12 | nominal, minimax, scheduled; repeat Ts=5/10/25/50 ms separately |

EXP-01 lane order P, PI, PD, PID; compute nominal exact-discrete gains at the preset 5 ms once, set the omitted terms exactly zero; subsequent manual gain/sample edits do not silently retune. EXP-05 lane order NONE, CONDITIONAL, BACK_CALCULATION with one SCHEDULED gain specification. EXP-07 lane order NOMINAL, FIXED_MINIMAX, SCHEDULED. EXP-02 and EXP-06 deliberately use the same default for reproducibility. Instructor or learner may change valid inputs but preset identity then includes an override record. No claim of monotonic effect or AI superiority in a lesson. No research-campaign UI in Phase 1.

## 2. Outcomes and observation windows

**BL04-R004 — Outcome dimensions.** Retain independently: preflight decision, terminal reason (03), local continuous/discrete classification (02), observed time Tend, metric validity, initial settling and pulse recovery. A TILT_LIMIT is a valid threshold failure; HORIZON_REACHED is completion, not stability or recovery. CANCELLED, NUMERICAL_FAULT, EVENT_AMBIGUOUS, ENGINE_FAULT and RESOURCE_LIMIT are incomplete/unrankable. A rejected or never-executed run has no physical trajectory or physical metrics. An incomplete run may have an accepted prefix; expose observed-window quantities only as explicitly labeled diagnostics if finite and the prefix validates. Full, common and post-window metrics are unavailable for that lane; no ranking on its prefix. Never replace missing numeric values with zero, infinity or a fabricated H. A valid threshold failure has observed-window diagnostics, not full-horizon performance. Numerical/engine failures are not a physical fall. For deterministic zero state under zero d, completion with zero error may coexist with unstable local poles.

**BL04-R005 — Windows.** Observed window O=[0,Tend]; full window F=[0,H] available only for valid HORIZON_REACHED; common window C=[0,min(Tend across selected valid physical outcomes)] available only for two or more selected lanes when every selected lane has a valid physical outcome and positive duration. Incomplete/rejected lanes prevent a complete comparison; valid subset comparison only on explicitly named subset and separate identity. Full-horizon metrics null for failures. Common-window metrics are descriptive, not evidence that a failing lane is better. Store window ID, start/end, duration and status with each value. For a pulse-specific post-window use [2.75,H] only if valid completion and d != 0; otherwise unavailable. A zero-amplitude scheduled pulse is not disturbance exposure. No extrapolation past failure. Zero duration gives null time-normalized metrics; do not divide by zero.

**BL04-R006 — Settling and recovery.** Define band B as |theta| <= pi/180 rad AND |omega| <= 5*pi/180 rad/s. Inclusive threshold; dwell W=.5 s. On accepted dense segments find intervals satisfying both inequalities by splitting at every real root of theta±threshold and omega±threshold, including tangencies and endpoints. Merge adjoining valid intervals only when the shared boundary or duplicated root is proven identical; the 1e-9 s root-time tolerance is not a permission to bridge any real violation. See §9.3. If classification cannot be resolved under numerical tolerances, status ANALYSIS_UNAVAILABLE for affected metric; never substitute sampled-only results. Define sustained entry on window [a,b] as earliest t in [a,b-W] such that every point of [t,b] is in B. Initial settling window (ID INITIAL) is [0,2.5] for nonzero d, [0,H] for zero d, clipped by termination only for diagnostics; classification SETTLED only if the full intended window is covered by a valid physical outcome and the sustained-entry criterion is met; a later threshold does not censor an already covered INITIAL window. Otherwise CENSORED (threshold before window end) or UNAVAILABLE (incomplete). Report seconds from t=0, possibly zero. Disturbance recovery window (ID POST) is [2.75,H], time measured from pulse END, not beginning; d=0 gives NOT_APPLICABLE even if scheduled markers exist; valid threshold termination gives CENSORED; full-window completion with no sustained entry gives NOT_RECOVERED (null time). If continuously in band after pulse, recovery=0. A run may have entered the band earlier then left it: not recovery until final sustained entry. Initial settling and recovery are finite-horizon definitions, not asymptotic stability. All classifications use unrounded values.

## 3. Metric mathematics

**BL04-R007 — State/error metrics.** Use e=-theta and dense accepted trace from 03. Integrate over declared [a,b], D=b-a. Report SI radians (degree conversions presentation-only). Peak magnitude uses endpoints and stationary roots of the cubic theta interpolant, not just chart samples.

| Metric ID | Definition | Unit |
|---|---|---|
| peak_angle | supremum abs(theta(t)) over accepted observation window (equals maximum for continuous trace) | rad |
| final_angle | theta(b) | rad |
| final_rate | omega(b) | rad/s |
| iae | integral abs(theta) dt | rad·s |
| ise | integral theta² dt | rad²·s |
| itae | integral (t-a) abs(theta) dt | rad·s² |
| rms_angle | sqrt(ISE/D) | rad |
| rms_rate | sqrt(integral omega² dt / D) | rad/s |
| band_time_fraction | duration satisfying B / D | 1 |

Angular quantities expressed in degrees in plots/tables multiply by 180/pi (squared quantities by its square). ITAE uses time from window start, not simulation index. Peak extrema search handles constant/linear/quadratic degeneracy and boundary roots. No artificial overshoot percentage for zero setpoint.

**BL04-R008 — Command/effort metrics.** Commands are piecewise constant on positive executed intervals; intersect intervals with metric window. Integrals are duration weighted. Disturbance is not actuator output.

| Metric ID | Definition | Unit |
|---|---|---|
| peak_raw_torque | max abs(raw) on executed intervals | N·m |
| peak_applied_torque | max abs(tau) on executed intervals | N·m |
| torque_squared_integral | integral tau² dt | (N·m)²·s |
| torque_rms | sqrt(integral tau² dt / D) | N·m |
| clipped_duration | total duration with clipped=true | s |
| clipped_fraction | clipped_duration/D | 1 |
| at_limit_duration | duration atLimit=true per 01 | s |
| actuator_work_signed | integral tau*omega dt | J |
| actuator_work_absolute | integral abs(tau*omega) dt | J |
| disturbance_work_signed | integral d*omega dt | J |
| damping_loss | integral b_viscous*omega² dt | J |
| energy_balance_residual | E(b)-E(a)-actuator_work_signed-disturbance_work_signed+damping_loss | J |

Equality at cap is not clipping. At-limit duration and clipped duration are distinct. No phantom terminal command. Absolute mechanical work is not electrical energy, power draw, regenerative energy or motor efficiency. A negative signed work is legitimate. Display energy residual as numerical diagnostic not controller performance. Peak torque unavailable if no executed interval. D=0 integral quantities on a valid singleton are zero, normalized quantities null.

**BL04-R009 — Quadrature and root contract.** For each physics segment intersect its accepted q domain with window, respecting original dt and qEnd (03). Use 4-point Gauss–Legendre quadrature on each split subinterval: nodes ±0.8611363115940526, ±0.3399810435848563; weights respectively 0.34785484513745385 and 0.6521451548625461, affine map and multiply by dt. Squared cubic state is degree six, so this is exact for the dense polynomial in exact arithmetic; split at all interior real roots before absolute-value integrals; ITAE uses actual time multiplier (degree four on sign-constant interval). Use held d,tau per segment; do not average across command or pulse boundaries. Root finder isolates derivative extrema, brackets monotone pieces, includes certified exact tangencies and explicitly declines unresolved near-level extrema, handles identically zero polynomials without infinite roots; use bisection or equivalent qualified method with time tolerance <=1e-9 s, scaled value residual <=1e-10*max(1,coefficient magnitude) for polynomial fixtures. If ambiguous, return explicit analysis diagnostic, not a guessed root. Accumulate in deterministic chronological order with compensated summation; negative roundoff in theoretically nonnegative totals may be corrected only within 1e-12 absolute, else fault. Metric numerical error vs independent polynomial integrals <=1e-9 absolute or 1e-8 relative (larger); peak/root time <=1e-8 s on nonambiguous fixtures. Near band boundaries report classification ambiguity if independent reference cannot settle it. This defines accuracy against the dense approximation, not actual physical plant accuracy; 03 independently qualifies trajectory error. [E2]

## 4. Comparison and interpretation

**BL04-R010 — No artificial ranking.** Show side-by-side raw values with status and window. No scalar winner score, no synthetic percentage superiority, no penalized imputation. Only full-horizon valid values can be compared as full-horizon performance. For recovery compare times only when both recovered; otherwise report status. Threshold failure counts and non-recovery counts precede error/effort summaries. If both valid full-horizon runs, optional relative difference = (candidate-reference)/abs(reference)*100; null when reference=0; direction and metric identified. Error, settling and effort are separate tradeoffs. No confidence interval or statistical significance for deterministic grids; empirical count is not hardware reliability. Stable linear poles are not evidence of finite nonlinear recovery.

**BL04-R011 — Classical design/evaluation separation.** Freeze R011 minimax design search of 02 and hashes before nonlinear evaluation. Use primary held-out plant set mp={.1,.3,.5,.7} × h={.375,.525}; these are not the 15 design plant configurations. Full factorial theta0={-25,-8,0,8,25} deg × d={-5,0,5} N·m × cap={2,12,20}; 360 scenarios per Ts (1440 per source over four periods). hmax=.001, conditional integration. Compare NOMINAL, FIXED_MINIMAX, MIDPOINT_FIXED (R009 design .4,.6, scale 1, fixed per Ts), SCHEDULED. MIDPOINT_FIXED is a qualification-only comparator, not a new principal UI lane. Also evaluate an explicitly labeled coverage set mp,h=(0,.3),(0,.6),(.8,.3),(.8,.6),(.55,.6) × theta0={-8,0,8} × d={-1.5,0,1.5} × cap={2,12,20} (135 per Ts); may overlap design points; never call held-out. Include anti-windup modes and hmax refinement on the seven preset cases as separate diagnostic suites. Preserve exact rows and results including all faults.

**BL04-R012 — Classical acceptance.** For each period separately, all primary/coverage rows must resolve to valid physical outcomes; fault or ambiguous event blocks qualification. Minimax must have <= nominal threshold failures on primary set (02). On the primary set per period, to call minimax 'robust' within this specific finite test envelope require also <= midpoint threshold failures, <= midpoint non-settled count on complete zero-pulse cases, <= midpoint non-recovered count on complete nonzero-pulse cases; on common full-horizon paired survivor cases, median RMS ratio <=1.10 (zero baseline handling below) and report p95 ratio and effort tradeoffs. Non-settling counts are interpreted jointly with threshold failures. Ratio only on positive reference RMS>1e-9 rad; zero-reference cases require candidate RMS<=1e-9 rad, separately report violations. No pass from empty paired population. If criterion fails, keep exact 'minimax design' candidate label and block G1 strong-comparator acceptance pending owner review; new tuning requires revised independent evaluation set, not search on these results. Do not silently substitute midpoint or modify criterion after seeing results. This criterion is project-specific, not a global robustness theorem.

**BL04-R013 — AI closed-loop study.** SSOT-05 owns independent train/validation/test data and prediction gates. For final closed-loop evaluation use same primary and coverage sets at 5ms; compare ML with exact SCHEDULED, plus simple regression surrogate as separate diagnostic lane if admissible, and report fixed comparators under same conditions. Also use first 64 rows of frozen independent random test set of 05 (in generation order), crossed with (theta0,d,cap) tuples (8,1.5,12),(-8,-1.5,12),(25,5,2),(0,0,12); 256 cases, labeled held-out random conditions; none used for training or model selection. No duplicate rows silently dropped; duplicates due to zero-load equivalence identified. Require zero preflight ML rejections on valid release qualification rows, no engine faults, no additional threshold failure or non-recovery/non-settling relative to scheduled on matched case IDs (if the reference completes, ML must complete; if reference settles or recovers in an applicable window, ML must also settle or recover in that window; improvement is allowed), and for jointly full-horizon cases absolute RMS difference <= max(.002 rad, .05*RMS_ref), applicable recovery time difference <=.10 s when both recover, initial settling difference <=.10 s when both settle. Report effort and raw trajectories; no claim ML beats analytical schedule. Any prohibited outcome degradation or failed numerical acceptance threshold blocks G3 pending design revision/new independent test. Report all mismatches including improvements; an improved outcome alone is not a rejection. Qualification sets are CI only.

**BL04-R014 — Aggregate evidence.** Freeze dataset generator/version, sorted case IDs, axis values, exact input hashes, source design/artifact hashes and gate thresholds before execution. Record each planned case once per source (or explicit repeated attempt with reason, no replacement of failure). Summaries include denominator, completed, threshold, censored, recovered/not recovered/not applicable, initial settled/not settled, rejects and faults. Use paired case IDs; quantiles use sorted linear interpolation at index (n-1)p; median p=.5. Report min/max, median,p95 with valid denominator, missing counts, all outcome mismatches and raw per-case evidence. No rerun until success; numerical ambiguity requires resolution per 03. Deterministic experiment is repeatable, not independent random population inference.

## 5. Evidence and interfaces

**BL04-R015 — Export logical contract.** Each run evidence package includes immutable configuration and units, complete accepted trace (03), selected gains and design metadata, model artifact hash or null, local poles and classification, terminal/fault record, metric definitions version, values with status and window, software build/algorithm identities, environment, seed=null, case ID and reproducibility identity. Include distinct state CSV (time_s,theta_rad,omega_rad_s), command CSV (start_s,end_s, P/I/D/raw/applied/cap/clipped/atLimit, integral proposal/commit, source), segment data (original trial and accepted q range, held inputs), marker and terminal JSON; full machine-readable manifest references each member hash. Comparison summary CSV includes scenario/lane ID, outcome, metrics with window/status; CSV headers/sidecar declare units; RFC 4180-compatible escaping; user-generated strings escaped against spreadsheet formula injection, numeric negatives remain numeric. Use finite full-precision binary64 decimal roundtrip; null via blank CSV only with explicit status/JSON representation. No fabricated zero for unavailable. Exact replay uses stored accepted segments; reproduce recomputes with original compatible versions. SSOT-07 defines concrete field names, canonical JSON/hash algorithm, artifact limits and download format. Export partial incomplete runs only marked diagnostic; not eligible for ranked comparisons.

**BL04-R016 — Integration and validation.** Consume 03 trace via IF-05, not UI data; verify positive contiguous intervals, event/window consistency, provenance compatibility and finite values before deriving metrics. Output IF-06 with separate local stability, terminal and outcome status; 06 displays actual units/windows and accessible data. No second metric implementation in UI. 05 receives frozen evaluation protocol (IF-07 interaction), not access to test labels for fitting. 07 binds schemas and tests without changing metric definitions. Independent metric oracle must use analytic integrals or independent high-order quadrature, not production function.

## 6. Qualification definitions

**BL04-R017 — Required tests.** These are required acceptance tests, not evidence of execution. Selected arithmetic was checked in the embedded authoring evidence in §14; successor production tests are NOT_RUN.

| ID | Acceptance |
|---|---|
| EXP-T01 | immutable configuration and preset identity, overrides, exact SI conversion |
| EXP-T02 | like-for-like lane equality and unsupported ML period rejection; every valid factor mode and prohibited mixed-factor case, exact preset order and no automatic retuning |
| EXP-T03 | all status permutations; horizon completion not stable/recovered; zero d NOT_APPLICABLE |
| EXP-T04 | constant theta=2 rad, D=2: IAE=4, ISE=8, ITAE=4, RMS=2 (mathematical fixture outside physical release) |
| EXP-T05 | theta=t-.5 on [0,1]: IAE=.25, ISE=1/12, ITAE=.125, peak=.5 |
| EXP-T06 | cubic peak interior and repeated/endpoint roots, identically zero |
| EXP-T07 | omega=t-.5, tau=2: signed work=0, absolute=.5 J; reversal inside step |
| EXP-T08 | split partial qEnd and arbitrary window, compare analytic integral; no trial endpoint exposure |
| EXP-T09 | held torque discontinuity, clipped and atLimit durations distinct; no terminal command |
| EXP-T10 | energy residual analytic/independent quadrature and sign tests |
| EXP-T11 | band dwell boundary .5s, brief excursion, multiple crossings, exact tangency, never recovered |
| EXP-T12 | zero initial state with unstable poles, zero pulse, early termination; independent labels |
| EXP-T13 | null/censored and common-window semantics, invalid subset comparison |
| EXP-T14 | independent classical set generator counts/disjoint design plants; frozen minimax artifact |
| EXP-T15 | complete paired nonlinear benchmark across four Ts and acceptance R012 |
| EXP-T16 | AI paired cases and acceptance R013, explicit rejections and mismatch evidence; improvements not rejected merely because different; adverse outcomes rejected per case |
| EXP-T17 | aggregate counts/quantiles/zero denominator, no rank on missing or failed runs |
| EXP-T18 | structured export full precision, partial trace status, CSV escaping, hash roundtrip |
| EXP-T19 | deterministic rerun/replay, version mismatch and tamper rejection |
| EXP-T20 | UI/API render same metric values; changing draft does not alter old results |

## 7. Traceability and extension

R001–003 → BL00-R001/003/007/008, IF-04; R004–006 → R010/014, P02/P10; R007–009 → R006/012/014, P06/P10; R010–014 → R008/013/017, P01/A02; R015–016 → R014/016, P13; R017 → R017/P15. Phase 2 may add stochastic repetitions, uncertainty estimation, long horizons, richer plant metrics, research campaign UI and statistical analysis only with new versioned protocols. This document does not authorize hardware claims. Candidate decisions for G0: band/dwell, full/observed/common windows, quadrature, paired qualification sets and numeric acceptance thresholds. SSOT-06/07 define view/export bindings; the exact staged changes in §§8–15 require final cross-domain reconciliation and G0 adoption. No production implementation or adoption.

References: [E1] NIST/SEMATECH Engineering Statistics Handbook, https://www.nist.gov/programs-projects/nistsematech-engineering-statistics-handbook ; [E2] NIST DLMF §3.5 Quadrature, https://dlmf.nist.gov/3.5 (search excerpts verified 28 November 2026; four-node polynomial exactness basis).

## 8. Exact experimental input, identity and fairness contracts (R001–R003)

These sections are normative elaborations of R001–R017, not an alternative experiment profile. The technical owners remain SSOT-01 for quantities and units, 02 for controller algorithms, 03 for trace and root primitives, 05 for model data/training, 06 for presentation and 07 for wire encoding and execution infrastructure. Where the initial sections use abbreviated names or conditions, the detailed clauses below govern. All new decisions are staged pending suite reconciliation. No threshold in R012/R013 is relaxed by this revision.

### 8.1 Construction and ownership

`makePreset(experimentId)` returns a fresh immutable canonical configuration of schema `BL.RUN_CONFIG.1` v1.0.0; the editable draft is a separate copy. IDs EXP-01 through EXP-07, experimentVersion=1.0.0, runtime profile from 03, metricsId=`BL.METRICS.DENSE.1`, metricsVersion=1.0.0, HUs=8000000, seed=null. The final public field spelling is bound by 07 R006 (`horizonUs`, `tsUs`, `hmaxUs`). Physical inputs and exactly supported periods/steps come from owners, not duplicated UI constants. A degree-valued preset converts once with `degrees*(pi/180)`; compare actual binary64 canonical values thereafter, never round-trip through displayed degree strings. Normalize negative zero at canonical input boundaries under 07. No coercion from strings, rounding to sliders, missing-field defaults, or silent out-of-domain correction. User entry must be parsed and validated before creating a request. Lane IDs are `lane-1` through `lane-N` in declared order; they are display/record identity within the experiment, not a stable controller identity across reordered experiments.

Use exact 02 R010 gain source IDs, e.g. `BL.GAIN.NOMINAL.1`, `BL.GAIN.FIXED_MINIMAX.1`, `BL.GAIN.SCHEDULED.1`, `BL.GAIN.ML.1`, `BL.GAIN.MANUAL.1`, `BL.GAIN.CONTINUOUS.1`; aliases in prose are not wire enums. CI-only `BL.GAIN.MIDPOINT_FIXED.1` and `BL.GAIN.SIMPLE_REGRESSION.1` must be rejected at public ingress, even in imported participant config. For qualification use dedicated internal validated adapters, same physics and controller kernel. Do not include actual gain values in a scheduled or ML source spec; resolved gains are separate read-only data. The continuous design declares its design plant, not necessarily actual plant. The manual design explicitly carries finite gains, including exact zeros. Use 02 to validate each discriminated gain spec, period compatibility and anti-windup mode. No implicit ML removal on editing Ts. A draft with incompatible combinations may remain visible, but cannot become a runnable snapshot.

Validation order: validate external shape/identity and bounded sizes under 07; validate common physical inputs via 01, runtime via 03; validate each source spec via 02/05; validate factor invariants and canonical preset overrides; freeze configuration and compute request identity; preflight all lanes, resolve exact gain/stability/provenance once; if any preflight fails, no lane executes. Preserve evaluated lane reports and not-executed statuses; no automatic partial comparison. Only after successful whole-request preflight compute resolved reproduction identity and allocate/run lanes. The runtime executes the declared lane order. Qualification scripts may schedule independent requests externally but must not change this rule. Unexpected errors follow 03/07; do not label invalid ingress a threshold failure.

Three identities are distinct: session request/run IDs identify transactions, config/request hash identifies canonical requested settings and build/artifact binding, reproduction hash identifies frozen resolved inputs and build identity. Neither wall time nor GUI tab state enters scientific identity. 07 owns canonical serialization and hash payload, including separation of request vs resolved identity; do not hash UI strings or rerun a current model when replaying old data. For a subset comparison derive separate identity from original reproduction hash and ordered selected lane IDs, canonicalize via 07. Subset selection may only refer to existing valid positive-duration lanes, must be explicit, must not modify originals or imply original comparison complete. For one selected lane use its observed and eligible full/post metrics; no comparative C series is emitted (see §9.2). Reject empty or duplicate subset members, or stale selection against other experiment identity.

### 8.2 Canonical comparison predicates

All lanes share immutable plant, theta0, reference, damping, cap, pulse, Ts, hmax, H, sensor/actuator profile and runtime/analysis version. Only factor below may vary. Same known configuration is available before run to scheduled and ML; nominal/minimax intentionally select gains independently of actual payload, then may compute local stability of actual plant for analysis. No controller may access true future disturbance/trace, other lanes or continuous trial states. Local stability analysis does not count as feedback. Same gain-source selection does not imply same numerical gain across different experiments; within one run gains never change.

| Factor | Lane count | Canonical predicate |
|---|---:|---|
| GAIN_SOURCE | 1–4 | Pairwise distinct canonical sourceId; all antiWindup identical. If N=1 this rule applies even for manual or continuous source. |
| MANUAL_GAINS | 2–4 | All sourceId MANUAL, same antiWindup, pairwise distinct exact canonical (kp,ki,kd). |
| ANTI_WINDUP | 2–3 | Canonical gain specs exactly equal (including design plant/manual values); pairwise distinct mode from NONE/CONDITIONAL/BACK_CALCULATION. |

Use equality on validated typed fields, not approximate gain equality. Coincident resolved gains from different sources are legitimate and shall be reported as such; do not merge their lane identities. For ANTI_WINDUP, same resolved gains and target/artifact provenance are also required after preflight; a mismatch is internal contract failure, not a valid experiment. A single-lane request must use GAIN_SOURCE; more than three anti-windup lanes cannot be distinct. Qualification-only comparisons use GAIN_SOURCE with the same exact invariants and CI IDs. If a model cannot be admitted for one case, its comparison is rejected atomically; reference-alone measurements can be collected by explicitly separate CI requests and paired by case ID. Do not run more than four lanes in one request. Rejection itself counts in qualification even if a separate reference run succeeds.

Positive fixtures: GAIN_SOURCE NOMINAL vs SCHEDULED at mp=0 where gains coincide; MANUAL_GAINS (10,0,1) vs (10,0,2); ANTI_WINDUP same (10,5,1) all three modes. Negative fixtures: duplicate source with different manual parameters in GAIN_SOURCE; different anti-windup in MANUAL_GAINS; one different gain bit in ANTI_WINDUP; duplicate mode; one-lane MANUAL_GAINS; ML at 10000 us; CI source at participant ingress. Verify preflight rejection retains prior committed application evidence and launches zero physics steps (06/07). Cross-field validation errors are deterministic; 07 owns exact error shape/precedence.

### 8.3 Guided experiments and pedagogical acceptance

Preset values and lane order in R003 remain authoritative. For EXP-01 derive nominal design using 02 at mp=0,h=.6,Ts=5000us,scale=1; construct P=(Kp,0,0), PI=(Kp,Ki,0), PD=(Kp,0,Kd), PID=(Kp,Ki,Kd) as frozen manual specs, factor MANUAL_GAINS. The unrounded 02 reference design is required, not a table-rounded gain triple. No recalculation when Ts or payload is changed in this manual experiment. EXP-05 uses ANTI_WINDUP with three scheduled gain specs and mode order as R003; all other presets use GAIN_SOURCE. Every preset uses initial omega=0, disturbance interval owned by 01 and controller reference zero. Do not infer a pulse from the experiment name: EXP-01/07 have d=0. EXP-02 and EXP-06 are intentionally identical in physical and gain-source defaults but distinct experiment identities and learning questions. Overrides are recomputed from the canonical originating preset per 07 R006; changed scalar leaves identified by sorted JSON Pointer, `/lanes` once for any lane array change; a restored exact preset field removes its override. No extra undocumented free-form workbench preset ID.

| Preset | Question and controlled follow-up | What the learner must inspect | Misinterpretation to prevent |
|---|---|---|---|
| EXP-01 | How do the omitted P/I/D terms affect response? Same nominal manual gains and same plant; compare four structures. | Individual P/I/D contributions, poles, error trajectory, terminal status. | A gain designed for PID is not necessarily tuned for P/PI/PD; no universal ranking. |
| EXP-02 | How does changing known mass affect fixed and scheduled gains? Repeat at 0 and .8 kg, hold h and other settings. | Inertia, gravity coefficient, actual frozen gains, paired status/RMS/effort. | Payload alone does not determine instability growth; source identity does not imply online learning. |
| EXP-03 | How does a balanced plant respond to a signed disturbance? Change d only. | Reached pulse edges, actual torque/rate, recovery relative to pulse end. | A zero-amplitude pulse is not disturbance exposure. |
| EXP-04 | How does saturation affect a loaded plant? Repeat at cap=12 with everything else identical. | Requested vs applied torque, clipped vs at-limit duration and threshold status. | More available torque is not a guarantee of global recovery. |
| EXP-05 | What does anti-windup change? Same resolved gains/cap, vary only update method. | Integral state, branch, actual executed intervals, error and recovery. | Clipping is not eliminated by anti-windup; no phantom terminal integral update. |
| EXP-06 | How closely does learned gain selection approximate exact design? Same configured plant and kernel. | Actual gain predictions, validated domain, local stability, matched nonlinear response. | Neural surrogate is not online adaptation, and a favorable example is not proof of superiority. |
| EXP-07 | How does digital sample time affect local and nonlinear response? Repeat at 5/10/25/50 ms. | Exact discrete poles, sample period, per-period design and actual trace. | Automatic sources retune for Ts; this is not a fixed-gain sample-time-only causal study. For that study copy a chosen gain triple to MANUAL and explicitly keep it fixed. |

Cross-experiment follow-ups are separate configurations; no promise of retained campaign histories or multi-run batch UI. 06 shall guide users to record/export each committed result before running the next. Guided expected interpretations are qualitative hypotheses/questions, never fabricated numeric results. An experiment which validly falls or does not recover is a successful *execution of the lesson*, not necessarily successful control. A reject/fault is not a successful numerical run. 06 owns screen interactions and evidence selection; 04 owns the meaning of these lesson outcomes.

## 9. Outcome, window and metric result contracts (R004–R006, R016)

### 9.1 Separate axes; classification precedence

Use 03 terminal reasons and 07 execution enums; never invent a catch-all `FAILED` physical reason. A preflight rejected request has all executionStatus NOT_EXECUTED, no trace, terminalReason null, no physical metric array entries or timing outcomes (explicit null). Accepted-but-not-started lanes after cancellation/fault also have no trace or physical metrics; distinguish from rejected preflight. A forced worker failure with no committed trace has INCOMPLETE/ENGINE_FAULT and empty metrics/timing null. A valid trace may consist of the initial sample only; not the same as absent trace. Incomplete with validated trace uses O diagnostics only. If trace validation fails, no physical calculations; preserve failure diagnostic, never use invalid prefix. Valid threshold termination is TERMINATED with TILT_LIMIT; HORIZON_REACHED is TERMINATED only if accepted end exactly H and no threshold precedence. A TILT_LIMIT at H remains a threshold failure, not eligible F. Local continuous/discrete statuses are independent of all these axes. Postprocessing failure does not rewrite a physical terminal reason, nor change trajectory; required metric analysis failure blocks qualification. If root analysis unavailable, retain unaffected numeric metrics and trace, mark affected values individually. An unexpected analysis exception is an analysis/worker fault under 07, not a tilt event. Concrete result shape must distinguish diagnostic/incomplete result even if all trajectories physically completed but required analysis failed; do not imply analysis success from `comparisonStatus=COMPLETE` alone.

| Trace/outcome | O numeric | F numeric | C numeric | POST numeric (d!=0) | Timing |
|---|---|---|---|---|---|
| No accepted trace | none | none | none | none | null |
| Valid HORIZON_REACHED | eligible | eligible | eligible subject to comparison | eligible | per full intended windows |
| Valid TILT_LIMIT (including H) | eligible | CENSORED | eligible if all selected valid positive duration | CENSORED | INITIAL per coverage below; POST CENSORED |
| Valid incomplete prefix, incl zero duration | diagnostic eligible | UNAVAILABLE | UNAVAILABLE | UNAVAILABLE | UNAVAILABLE except d=0 recovery NOT_APPLICABLE |
| Invalid trace/prefix | no numeric | no numeric | no numeric | no numeric | unavailable if trace envelope exists; otherwise null |

For nonzero d the intended initial window ends at 2.5 s; if a valid threshold occurs at/after that time, the full INITIAL window exists, so assess initial settling on [0,2.5] (not retroactively censored by later failure). If it occurs before that time, CENSORED. For zero d INITIAL=[0,H]; TILT_LIMIT at exactly H covers INITIAL, so evaluate that band condition (will not settle if terminal outside band); F remains censored by terminal reason. POST recovery is censored for *any* TILT_LIMIT by explicit release policy, even at H, because recovery qualification requires full valid completion. A prefix of an incomplete run does not produce a qualified settling/recovery result even if intended window elapsed. d=0 NOT_APPLICABLE takes precedence for recovery whenever validated trace exists. A marker reached is not evidence of nonzero pulse exposure; actual exposure length is intersection of accepted physics intervals with [2.5,2.75) where d!=0. No metric inferred from future trial or proposed command. These policies specify finite observation outcomes, not survival-analysis estimation or asymptotic guarantees.

### 9.2 Canonical numeric window selection and nullability

O: [0,Tend] if accepted trace valid; D>=0. F: intended [0,8] even when censored/unavailable, numeric only on valid completion. C: common [0,min(Tend)] for explicit selected N>=2, all valid physical outcomes with Tend>0; otherwise unavailable window null, not zero. This explicit N>=2 rule avoids redundant single-lane comparative metrics; single-lane result does not have a C row family (07 reconcile). For incomplete/rejected comparison with at least two selected lanes, no implicit valid-subset common window, even if some complete; use UNAVAILABLE for C on existing trace lanes. POST: intended [2.75,8] for d!=0; numeric only valid completion; for d=0 status NOT_APPLICABLE, window null. For subset view derive C from selected lanes only, never overwrite original C records; separately identified result view/export under 07. Full/post windows do not use truncated durations for censored results. Use exact scheduled times in seconds converted once; end equals stored Tend for fractional terminal. Window duration `end-start` in binary64. No arbitrary zero-width/negative domain generated by rounding. General metric engine accepts a validated closed window [a,b] contained in accepted trajectory for fixture/internal use only; do not expose arbitrary custom window UI in Phase 1. O/F/C/POST are the only numeric window IDs; INITIAL is timing only. On valid singleton, O state point metrics valid; positive-duration-only metrics unavailable, integrals exactly zero as below.

Logical MetricValue fields: id, unit, value, status, windowId, window, diagnostic per 07 R008; windowId is always present even for null window and equals window.id whenever window exists; `VALID` iff a finite defined numeric value exists. Other statuses have null value; no NaN/infinity/undefined. VALID O on incomplete prefix means numeric definition valid for that prefix, **not rankable**; parent lane executionStatus INCOMPLETE plus explicit diagnostic label retained in UI/CSV/JSON. Require a nonempty bounded diagnostic reason for analysis unavailable, unexpected invalid trace or incomplete prefix. CENSORED for unavailable F/POST due to threshold; NOT_APPLICABLE for POST when d=0; UNAVAILABLE for incomplete, zero denominator, absent executed command, or missing C; ANALYSIS_UNAVAILABLE for numerical root/evaluation ambiguity on otherwise eligible window. On eligible D=0, use: peak_angle=abs(theta(a)), final_angle=theta(a), final_rate=omega(a), all integrated metrics (IAE, ISE, ITAE, squared torque integral, clipped/at-limit durations, signed/absolute work, disturbance work, damping loss, energy residual) zero; RMS angle/rate, torque RMS, fractions and peak torques null/UNAVAILABLE. No event counts generated by an isolated point. If no accepted trace exists, do not generate a singleton by using config initial state. Rows in numeric registry order R007 then R008; window group order O,F,C (if N>=2),POST; status row only for absent trace as per 07. 07 to bind canonical unit strings exactly (use table units, including squared units, not display conversions). Same metric ID per window only once. Timing fields initialSettling/recovery are separate records, not duplicates in numeric array.

### 9.3 Exact sustained-entry algorithm

Define closed band with alpha=pi/180, beta=5*pi/180 and W=0.5; use values in SI binary64 from same constants as 01/02/03. Test theta and omega separately; use the interpolated omega state, **not derivative of theta interpolant**. A value at exact band equality is inside. Candidate membership is intersection of two closed inequalities. Split each accepted polynomial piece restricted to the window at roots of theta-alpha, theta+alpha, omega-beta, omega+beta. Handle `ALL` as equality throughout, not an infinite set of breakpoints. For each shifted polynomial, topology and sign must be established by 03 §13.2 helper and 07 §10.3; sign at a midpoint of an open cell determines membership throughout that cell. Separately classify partition endpoints using closed-band inequality, and the actual stored states at shared physical boundaries. For roots returned by bisection, treat the root as equality for that shifted polynomial only if its certified bracket/residual satisfies the owner tolerances; evaluate other inequalities independently. For multiple close roots, preserve every nonidentical breakpoint unless the same physical boundary/root is proven, do not round coordinates to merge. When root brackets overlap and membership cannot be established, return ANALYSIS_UNAVAILABLE for band duration and timing. Isolated in-band points have zero measure, but must be considered for closed interval continuity. An isolated out-of-band point from contradictory endpoint convention is not bridged; root topology unresolved. Exact adjacent shared boundaries reuse stored state identity, not rounded equality. No epsilon inflation of band.

For `band_time_fraction` sum lengths of in-band open cells; endpoint inclusion does not affect measure. Bound the result using the enclosure endpoint times and the verified in/out topology; use the sum of widths of uncertain breakpoints as a conservative duration error bound, normalized by the positive window duration. If the bound cannot meet §10.4 numerical tolerance for the metric, refine within 03 shared bounds or return ANALYSIS_UNAVAILABLE. For absolute-value quadrature split at representative roots only after certified topology; bound uncertainty contribution conservatively by twice the enclosed time width times a certified upper bound of absolute integrand there, accumulating this bound for the window. Do not alter ISE/signed-work availability for unrelated root ambiguity. For timing, work backwards from intended end b through contiguous in-band closed cells and points. If b outside band, NOT_SETTLED/NOT_RECOVERED. If b inside but no terminal contiguous component of length >=W, same negative status. Otherwise return earliest start L of that final contiguous component (clipped to a), elapsed L-a; use unrounded arithmetic. Earlier dwell episodes do not count if later exit. An isolated final in-band point has length zero. Need not allocate all intervals over the entire trace: chronological streaming can track total band length and current final contiguous suffix; on verified out-of-band open interval reset suffix, even when duration tiny. Endpoint root uncertainty near dwell boundary: map rational enclosure endpoints to absolute time with exact rational t0+trialDt*q; do not subtract rounded seconds for the decisive inequality. For exact equality at W, prove the relevant unique root equals the rational candidate q=(b−W−t0)/trialDt using exact polynomial evaluation, with certified band membership through the intended end. An isolated root whose representative coincides with a stored boundary is not proof of that equality. Use root brackets to bound L; if all admissible L satisfy b-L>=W classify positive; if all fail classify negative; otherwise ANALYSIS_UNAVAILABLE unless exact equality is independently established. A mathematically exact dwell W passes; a root returned approximately at W boundary is not proof of exact equality. Do not use the 1e-9 s root-time tolerance as added dwell or to fill a real gap. For time values return root representative as in 03 within tolerance, not start of bisection bracket unless exact; diagnostic must state ambiguity if classification cannot be resolved. On full in-band intended window entry=0 (relative), not pulse start or actual absolute time.

Example fixtures (units SI, synthetic, not physical simulation): band valid on [0,.75], invalid (.75,.76), valid [.76,1.26] with exact endpoints: sustained suffix entry=.76, W=.5 passes; same suffix ending 1.259999 fails; early long dwell with final out-of-band instant fails. For POST [2.75,8] with in-band suffix [3.25,8], recovery=.5 s, not 3.25 or .75 s. A full run at constant theta=2alpha, omega=0 never settles; constant theta=alpha, omega=beta passes inclusive boundary (fixture independent of kinematic consistency). For a true physical trace, validate state/segment consistency first. Do not compute metrics from these synthetic fixtures through public imported trace ingress; pure metric test adapter only.

## 10. Deterministic dense metric implementation (R007–R009)

### 10.1 Accepted overlap and component evaluation

Given 03 segment S with t0S,t1S,trialDtS,qEnd, endpoints/derivatives and commandIndex,dNm, compute left=max(a,t0S), right=min(b,t1S). If right<=left skip positive integration. For exact stored boundaries use q=0 or qEnd rather than reconstructing division; otherwise `(t-t0S)/trialDtS`, validate in [0,qEnd]. A representational discrepancy beyond 03's validated domain is analysis fault, not a clamp to arbitrary valid value. For positive overlap require qR>qL; time transform from original trial basis, never from truncated accepted duration. Evaluate each component via 03 canonical Hermite/Horner; endpoints return stored state. Interior interpolation of omega is used in physical work, RMS rate and damping loss; dtheta/dt from polynomial only for theta extrema. Use the held command attached to S; no extra actuator call, no evaluating raw/app at end as though command persisted into next interval. Command values belong to positive-duration intervals, right-hand at shared boundary for queries only. Integration ignores zero-measure changes at boundary. `final_angle`/`final_rate` use actual dense state at b; peak_angle uses actual stored endpoint values, one-sided polynomial limits at full/partial overlap endpoints, and certified stationary extrema; take the supremum of absolute theta with no display rounding. The one-sided limit can differ by binary64 reconstruction roundoff; if a limit determines the supremum but is not attained, do not report an exact argmax cursor. Use the same numeric tolerance and flag unavailable when a certified bound cannot support it. For D=0 bypass root/quadrature and use §9.2. No peak time field in metric registry; if UI displays an exact argmax use earliest equal maximum and label derived cursor, not extra scientific metric.

### 10.2 Four-node quadrature, summation and dependency graph

Use ascending nodes [-.8611363115940526,-.3399810435848563,.3399810435848563,.8611363115940526] and weights [.34785484513745385,.6521451548625461,.6521451548625461,.34785484513745385]. For a split q interval [l,r], half=(r-l)/2, mid=l+half, evaluate q=mid+half*node[i] in ascending order. Integral=`trialDtS*half*sum(weights[i]*f(q))`. Require finite terms and strictly interior nodes on positive representable intervals; if arithmetic collapses domain and contribution cannot be bounded within tolerance, analysis unavailable. Use Neumaier compensated summation per accumulated total in chronological order: t=s+x; if abs(s)>=abs(x), c+=(s-t)+x else c+=(x-t)+s; s=t; result=s+c. All intermediates finite. Apply to weighted nodes and to per-window segment/command totals. No parallel/reordered reductions changing deterministic results. For mathematically nonnegative total in [-1e-12,0) normalize to zero; more negative is invalid. Normalize negative zero for export. Fractions computed with D from window not accumulated interval duration; do not clamp out-of-range results arbitrarily. A fraction may normalize to 0 or 1 only for a representational overshoot <=1e-12 after verified correct coverage; otherwise analysis unavailable. No normalization of signed work or signed energy residual.

| Metric group | Inputs and exact algorithm | Failure dependency |
|---|---|---|
| final angle/rate | state query at b | query/trace only |
| peak angle | stored endpoints, one-sided dense limits and theta stationary roots | extrema ambiguity only |
| ISE and RMS angle | Gauss on theta² over full overlap, RMS=sqrt(ISE/D) | quadrature/denominator |
| IAE/ITAE | split theta=0 roots, integrate abs(theta), (t0+dt*q-a)*abs(theta) | theta zero topology; ISE remains independent |
| RMS rate | Gauss omega², sqrt(total/D) | quadrature/denominator |
| band fraction | §9.3 closed-band partition measure/D | band root ambiguity |
| peak raw/applied | max abs command value over positive command intersection | command coverage |
| squared torque, clipped/at-limit durations | command intersection duration times tau² or exact flag 0/1 | command coverage |
| torque RMS, clipped fraction | above totals divided by D, sqrt for RMS | same plus denominator |
| signed actuator/disturbance work | Gauss of tau*omega or d*omega | held input and quadrature |
| absolute actuator work | split omega=0 roots, Gauss abs(tau*omega); tau==0 short-circuit zero | omega zero topology only if nonzero tau |
| damping loss | b*Gauss omega² | quadrature, independent of root topology |
| energy residual | exact endpoint E from 01 and three signed/integrated terms, grouping `((Eend-Estart)-Wa)-Wd+Dloss` | endpoint energy, signed work and loss only |

ITAE time factor may compute `(t0S-a)+trialDtS*q` to avoid subtracting large absolute times after summation; for nodes it must be nonnegative within numerical tolerance of valid window. Use this grouping consistently. ISE/omega² degree <=6; signed work degree <=3; sign-constant abs piece degree <=3; ITAE <=4. Four-node Gauss–Legendre exact through degree 7 in exact arithmetic. This is an integration rule for *the dense approximation*, not exact dynamics. Do not derive signed mechanical work as tau*delta theta: interpolated omega and theta derivative differ. This is important for energy diagnostic consistency. Use tau in applied torque fields, not raw. Peak torque at a command boundary counts only intervals with positive measure inside window. For command overlaps use same a,b and exact interval times; squared/flag sums across full command interval, no per-segment duplicate accumulation. Check commanded/physics durations against window and actual trace coverage to <=1e-9 s with exact boundary topology; a real gap/overlap is invalid even if shorter than tolerance. Use raw finite SI values for all thresholds. Display degree conversions only at UI boundary, no conversion before computation. Units of ITAE rad·s² and torque squared integral (N·m)²·s are not interchangeable with energy. Absolute actuator work may increase even with zero net work. Energy residual not a performance score; independent solver tolerance owned by 03 R017 for designated reference cases, not a universal bound on every experiment.

### 10.3 Root guard and bounded workload

Use the single 03 §13.2 `roots.ts` bounded exact-rational topology/enclosure provider. Canonical wire kinds are NONE, ALL, FINITE; unresolved is the Result error ANALYSIS_UNAVAILABLE. Never implement a separate approximate root solver. Preserve exact proof and caller-specific residual/time tolerances. Shift a0 before evaluation and use actual stored endpoint value minus level at stored state boundaries. Root residual tolerance =1e-10*max(1,max abs shifted coefficients), time bracket <=1e-9 s; both required for approximate simple roots; exact root allowed. Stationary-point sign close to zero is not automatically tangency: residual tolerance tests root accuracy, not existence. Apply a conservative sign guard at rounded extrema: let scale=max(1,sum abs shifted coefficients), E=64*2^-52*scale plus bound on polynomial variation over the certified stationary-root uncertainty interval. For q in [0,1], variation bound `(|a1|+2|a2|+3|a3|)*max distance to certified interval endpoints`; if no reliable interval/derivative topology is available and near-level sign matters, return unresolved. An exact represented rational evaluation may prove sign at exact q (binary64 q/coeffs can be converted to exact dyadic rationals with bounded BigInt); exact tangency requires established stationary point and zero, not merely small residual. A nonzero value whose sign is not certified under the guard yields ANALYSIS_UNAVAILABLE for dependent metric; do not relabel as zero or silently drop an extremum. Certified bracket metadata is bound by 03 §13.2 and 07 §10.3; transient exact proof handles belong to that provider and do not change public wire fields. At a certified isolated root, split at its representative; near-coincident different roots retain separate topology or decline analysis. For sign-changing roots the quadrature tolerance is independently checked; if root uncertainty makes an error-bound or band classification unresolved, no approximate sampled replacement. Identically zero polynomial has zero integral and no split; equality-shift identically zero means entire cell inside that inequality. Constant nonzero and exact linear cases use 03's degree handling; no epsilon trimming.

Process at most 32,000 accepted segments and 1,600 command intervals per lane. For each numeric window overlap at most 6 shifted cubic root searches (theta=0,omega=0,theta=±alpha,omega=±beta), one stationary query for theta peak; reuse band split for timing when same interval, otherwise two intended timing windows each at most four shifted searches per segment. Safe ceiling (four numeric windows plus two timing windows, including one stationary query per numeric overlap) =32,000*(4*7+2*4)=1,152,000 initial root calls/lane. The separate root-isolation, cross-polynomial refinement/ordering and interval-sign budgets in 03 §13.2 apply; refinements operate on the existing bounded certificate and do not restart a root call. Reuse identical windows and exact same per-segment queries, never reuse across unequal domains or tolerance profiles. This is a worst-case guard not expected cost. Root-free fast path may use proven extrema range; if certified no root no bisection. Identically zero and constant polynomials short-circuit. Do not materialize per-window all dense points, root arrays or duplicate traces: bounded per-segment roots (at most 12 band roots, plus endpoints) and streaming accumulators. Cache scalar totals only for exactly identical numerical window and identical trace, never share across different lanes/configurations. F and O identical on completion can reuse same analysis values with distinct IDs; C likewise if same endpoints. POST may reuse band partition with recovery timing. Validate budget before processing; cancellation must be cooperatively observed in analysis as well as runtime using 07 protocol, no unbounded synchronous main-thread work. If resource/cancel interrupts analysis, do not commit partially filled metric arrays as complete; retain valid trace only as explicitly incomplete diagnostic per 06/07. Separate analysis status from physical termination required at G0. Meet actual latency/memory targets of 07; optimization may not change equations, thresholds or skip required analysis.

### 10.4 Independent reference policy and tolerances

Analytic polynomial integration (antiderivatives with exact rational arithmetic where possible) or independent high-order quadrature on independently identified sign intervals is the oracle. Use independent root methods (symbolic roots/high precision or well-conditioned analytic fixtures), not `roots.ts` output as truth. Analytic fixture expectations outside physical parameter domain are pure mathematical tests, not examples of valid experiment inputs. Compare candidate numeric values using abs(error)<=max(1e-9,1e-8*abs(reference)) in the metric's SI unit, peak/root time <=1e-8 s for nonambiguous fixtures, status equality exact. Never pass a status mismatch on numeric closeness. For D=0 and flags, exact specified zero/null and labels required. Reference dense polynomial and reference actual physical trajectory are two distinct oracles. The former tests analysis implementation; 03 tests trajectory convergence and physical energy identity. Imported evidence requires re-analysis with the compatible engine and the declared metric algorithm; self-consistent altered trace is not proof of original simulation or hardware, reproduce separately. Full nonlinear study may be computationally costly, execute in CI not participant browser. No changes to acceptance tolerance on seeing a failure without versioned owner decision.

## 11. Preregistered benchmark generation, pairing and acceptance (R010–R014)

### 11.1 Case generator and frozen protocol

Use immutable generator ID `BL.EXPERIMENT.BENCHMARK.1`, candidate version 1.0.0. Store exact axis arrays, loop order, dataset purpose, physical/profile IDs, seed=null for deterministic grids, criterion version, resolved source/design identities and case-list hash before execution. SSOT-05 owns seeded random parameter generation; this owner only selects rows by frozen generation index. Never use evaluated outputs to choose cases, omit failed cases, change caps, alter time windows or choose a different comparator. Distinguish a design point from a nonlinear evaluated case: the primary plant points are held out from the minimax design grid, not a guarantee of independent population sampling. Coverage cases can coincide with design points. The earlier screening evidence was seen before this hardening and cannot be represented as a newly blind experiment. The existing prescribed evaluation protocol is retained, no gain/threshold adjustments based on that screening.

Primary generation: outer TsUs in [5000,10000,25000,50000]; then mp in [.1,.3,.5,.7], h in [.375,.525], thetaDeg in [-25,-8,0,8,25], d in [-5,0,5], cap in [2,12,20], cap fastest. 4*4*2*5*3*3=1440 cases (360 per Ts). Coverage: outer same Ts; plant pairs in [(0,.3),(0,.6),(.8,.3),(.8,.6),(.55,.6)] in that order; thetaDeg in [-8,0,8], d in [-1.5,0,1.5], cap in [2,12,20], cap fastest. 4*5*3*3*3=540 cases (135 per Ts). All hmaxUs=1000, HUs=8000000, conditional integration, omega0=0. Assign stable case ID `PRIMARY-T05000-0001` through ordinal 0360 for each Ts (5 digit zero-padded TsUs, 4 digit one-based ordinal within period); `COVERAGE-T05000-0001` etc. Do not use localized decimal strings as IDs. Compare each case on four classical sources order NOMINAL,FIXED_MINIMAX,MIDPOINT_FIXED,SCHEDULED (qualification-only midpoint from 02 R009 at .4,.6,scale=1 per Ts). Total primary 5,760 lane executions, coverage 2,160, combined 7,920, before supplementary tests; each source 1,980 cases. Pair by dataset version+case ID, never positional row coincidence or sorted metric order. Record source ID and actual resolved gain hash separately. Every combination including d=0, theta=0 remains in denominator. Zero mass with different h is deliberately two configuration rows, physically equivalent plant features; label equivalence, do not deduplicate. Preserve original row order; sorted hash input uses ASCII case IDs under 07, with stable source order separately specified.

Supplementary diagnostics: for each of the seven exact presets, classical lanes only (omit ML explicitly in the preregistered qualification request, not through runtime fallback); hold all physical settings and gain specs, evaluate three hmax profiles [1000,500,250] at preset Ts. For anti-windup tests evaluate each distinct classical gain spec of each preset separately at each of the three modes, same physical settings and hmax=1000. For EXP-05 its three modes already exist; use exactly one SCHEDULED spec and three mode cases rather than a meaningless 3x3 duplication; refinement suite retains its original three modes. Use explicit diagnostic case IDs with experiment ID, source/lane position, mode and hmax. These are additional to main paired matrix and 03 reference cases, not extra training examples or data to select the minimax gains. Require valid physical outcomes or explicit qualification blocker on invalid execution/analysis; no performance improvement threshold is imposed here beyond existing 03/04 correctness tests. 07 and final manifest shall bind exact command and test scheduling. All runs synthetic. No user-facing campaign execution in Phase 1.

AI final study: use 360 primary+135 coverage at Ts=5000us; plus first 64 rows of 05 locked independent random test set in generation order crossed with four tuples in R013 order. ID `AI-RANDOM-T05000-rrrr-k` (rrrr=one-based original row index, k=1..4). 256 random cases, 751 total per evaluated source. These are not 751 independent plant draws. Pair ML and SCHEDULED on exactly same case ID and all common physical/algorithm settings. For fixed baselines use already executed 5ms primary/coverage if exact build/design/trace/metric identity matches; otherwise rerun under frozen protocol. For random cases run fixed nominal and minimax too. Regression surrogate diagnostic uses same valid cases and same admissibility rules, report all rejections and unavailable values; it must not replace ML or exact reference. Five-source studies split into explicit requests (e.g. four principal, separate regression/reference pair); repeated scheduled reference must agree under deterministic tolerance, record any repeat rather than selecting favorable output. No need to claim a fixed total for repeats or diagnostics; minimum matched ML/reference population is 751 each (1,502 lane results). For closed-loop evaluation use only frozen network and artifact identity after 05 test lifecycle authorization; no actual locked dataset generation or reading in this authoring wave.

### 11.2 Per-case data and independent statuses

The qualification record shall retain planned case ID, source ID, attempt ordinal, frozen input/implementation/artifact identifiers, exact config and resolved gains, reference pairing key, preflight and execution status, physical terminal/outcome and Tend, both timing outcomes (including availability), full O/F/C/POST eligible values and statuses, reason codes, and references to complete raw trace/evidence. Preserve test status and raw numerical disagreements, not only summary table. Use existing test/release evidence locations, no new report-only files in specification package. All rows planned must be accounted for; missing or duplicated rows are failures of accounting. Retry allowed for documented infrastructure failure only under owner protocol with original attempt retained and requalification decision recorded; no retry-until-pass or replacement of adverse physical outcome. Use same source/build/artifact identity across paired dataset; mismatched versions cannot be combined as paired results. A deliberate fixture rejection is a test outcome, not valid nonlinear benchmark response. For diagnostic simple regression, rejection remains in denominator with no trajectory; does not authorize omission from report.

Status counting per source/period/dataset: Nplanned, Nmissing, Nduplicate-attempts, NnotExecuted, NpreflightRejected, Nfault (incomplete split by reason), NvalidPhysical=Ncompleted+Ntilt; completed and threshold mutually exclusive even at H. For each timing status report all enumerated counts incl not applicable, unavailable, analysis unavailable, censored; timing may be defined for a threshold case if INITIAL window covered. Report count of lanes with any required analysis unavailable separately. For each metric/window report Neligible, Nvalid, Ncensored, Nunavailable, NnotApplicable, NanalysisUnavailable; absent trace separately; distinguish not eligible vs missing data. Sum status counts to actual applicable denominator, and report planned denominator. Threshold and nonrecovery counts precede numerical summary; no normalized error ranking when mandatory data missing. A valid zero-error equilibrium remains zero in summaries, even with unstable poles. Do not impute any nonnumeric quantity or convert fault to tilt. All required physical outcome and eligible metrics for gate comparisons must be determinate; diagnostics for intentionally censored/unavailable windows not failures merely due to null. Any required numeric analysis failure or missing expected row blocks relevant gate.

### 11.3 Exact classical acceptance predicates

For each Ts separately first require complete accounting for every primary and coverage row for all four sources, valid physical outcomes, and all eligible metrics/timing analyses resolved. TILT_LIMIT is a valid outcome and not by itself a test execution fault. Apply comparative performance thresholds on **primary dataset per period** (coverage is mandatory correctness/stress evidence and report separately; do not pool coverage to offset primary result). This resolves earlier ambiguous denominator wording, retaining R012 criteria. Record coverage differences including failures, even if primary passes. The strong comparator label is conditional on all periods satisfying gates, not only 5ms or a favorable subset. Let M=minimax, N=nominal, B=midpoint fixed. Use counts `tilt(M)<=tilt(N)` and `tilt(M)<=tilt(B)`. On each source's own completed zero-pulse primary cases count NOT_SETTLED; M<=B. On each source's own completed nonzero-pulse primary cases count NOT_RECOVERED; M<=B. These counts have possibly different denominators, so report completed and failure counts jointly; never reinterpret as a matched survival probability. For these comparisons require timing status SETTLED/NOT_SETTLED or RECOVERED/NOT_RECOVERED respectively; other status blocks. Other completion metrics remain available; report nonzero-pulse initial settling too but no additional gate threshold. Do not choose a comparator based on favorable survivor subset.

For RMS comparison form matched primary case IDs where both M and B completed. For baseline RMS>1e-9 rad, ratio=M.rms_angle/B.rms_angle, finite. For baseline <=1e-9 rad require M.rms_angle<=1e-9; separately count zero-baseline successes/violations; don't put a fabricated ratio 1 or 0 in population. Require at least one positive-baseline matched survivor; empty ratio set cannot pass. Median ratio <=1.10 inclusive. Report p95, min, max, Nmatched, excluded zero cases and all violations. Report paired torque RMS, clipped fraction, absolute/signed mechanical work and recovery time where defined; no unstated effort threshold or aggregate winner. Classical local linear eligibility/held-out tests remain 02's independent gate. A failed criterion blocks G1 strong-comparator acceptance after dependent runtime/metrics exist. Keep original design and report why; retuning requires new registered evaluation set and approved revision, not editing threshold, rerunning same set until pass or silently swapping midpoint.

### 11.4 Exact AI acceptance predicates and interpretation

For every one of 751 paired cases, require ML and SCHEDULED complete accounting, accepted preflight, valid physical outcomes, no required numerical/analysis fault, same runtime/metric/physical profile and approved candidate weight identity under 05 qualification procedure. Preflight test with candidate weights permitted only in CI qualification adapter, not as participant-approved artifact. 05 will bind candidate-vs-approved gate lifecycle without circular approval. Reference completion implies ML completion; reference SETTLED implies ML SETTLED in its applicable INITIAL window; reference RECOVERED implies ML RECOVERED; if reference does not settle/recover or falls, ML improvement allowed, record actual status changes. Never compute time difference when either outcome lacks a numeric time. If both complete, require `abs(RMS_ML-RMS_S)<=max(.002,.05*RMS_S)` rad (absolute fidelity to exact target, not only degradation). If both RECOVERED require absolute difference <=.10s; if both SETTLED require absolute difference <=.10s (even when later threshold if both had covered INITIAL). These are symmetric approximation-fidelity tolerances; an improvement in status is not automatically rejected, but a numerically better value may still violate the symmetric fidelity bound when both comparable. This is distinct from rejecting an improved outcome solely for different status; do not weaken the original threshold to a one-sided performance criterion. Report each failure with predicate and numeric evidence, and record improvements separately. No additional threshold on effort; report actual matched differences and unavailable counts. Gain accuracy/admissibility 05 independent gates, 03 runtime correctness and 04 scientific evidence all required. Fixed and regression comparators retained for interpretation even when stronger; a diagnostic regression rejection is reported, not grounds to delete the case. No claim ML beats analytical schedule, or of hardware efficiency. Failed fidelity or outcome predicate blocks G3; 05's locked test rules control any new training/evaluation revision.

### 11.5 Aggregate statistics and presentation

Use sorted finite raw values; p in [0,1]; n=0 returns null/unavailable, n=1 sole value, otherwise index=(n-1)*p, lo=floor, hi=ceil, interpolate `v[lo]+(index-lo)*(v[hi]-v[lo])`. Exact p=.5 and .95; do not use library default percentile with differing rule. For signed large values ensure finite intermediate or mark unavailable; physically bounded metrics. Report actual min/max and valid count. Compute ratio statistic over paired ratios (not ratio of group medians). For optional relative percent on two comparable full-horizon valid values use original R010 formula, reference explicitly identified, null when reference exactly zero; no hidden epsilon denominator and no display of "percentage superiority". Timing values only compare when both positive timing statuses on same intended window, not compare censored null to zero. Common-window summaries describe shared duration only; failure lanes cannot be declared winner or more efficient from O/C. Separate error, effort and status, no weighted score. Descriptive counts from deterministic grids are not confidence intervals, probability of recovery, statistical significance or sample of field reliability. Any illustrative anecdote is labeled as particular run. Preserve unrounded SI data in export; 06 determines accessible presentation and precision. Same values appear in summary/chart/table/CSV; no chart resampling used for metric or scientific interpretation.

## 12. Evidence lifecycle and interoperability (R015–R016)

### 12.1 Logical evidence is immutable, complete and reproducible

Evidence package is selected committed result (06), not current draft. Distinguish trace replay (read stored accepted segments, no new control/AI calculation), reproduction (rerun compatible resolved settings and compare under qualified algorithm), and independent validation (separate oracle); none is a hardware measurement. No local stability recalculation or metric substitution using incompatible current version. Use 07 concrete ZIP/member layout, exact JSON and CSV headers and resource/security rules. The logical quantities in this owner are authoritative; wire spellings, schema versions and hash canonicalization are 07. Include complete trace, qEnd and original trial basis, held inputs, command proposal vs committed flag, actual reached markers, diagnostic/terminal metadata, resolved gain provenance, profile IDs, immutable request/reproduction IDs, metric registry values/status/window, timing, case ID if qualification, software/build and environment identity. No trial-only state promoted to accepted sample; no pending command in CSV. Keep trace-level and metric-level status independent. No-trace lane has header and explicit status summary, empty metric collection and null timing; do not synthesize empty numerical trajectory or row of zeros. A valid singleton has one states row, zero command/segment rows (headers retained) and valid terminal metadata. Incomplete prefix has actual accepted records and diagnostic O only; exact availability rows per §9.2. Include selected-subset provenance if supported (07 must reconcile exact representation); original evidence immutable. Summary metric row must retain lane, source, status, window and SI unit; timing row uses elapsed seconds and INITIAL/POST. Keep prior result on failed import or failed preflight. Do not export a partially calculated metric array as final; cancellation of export no partial successful file claim.

CSV serialization per 07: UTF-8 RFC4180 CRLF, full roundtrip finite number string (no presentation rounding), actual numeric negatives not escaped, string fields formula-injection escaped per 07. Null blank only with typed status and corresponding JSON record. Hash exact raw member bytes, not parsed/reformatted content. A correct hash establishes integrity, not authenticity, validity or physical truth; hostile import still validate exact schema, identities, row bounds, chronology, trace cross-record invariants and metric recomputation. Recompute metric status exactly, numeric equivalence per §10.4, exact window identities and endpoints from trace/config; do not accept inconsistent durations or missing status even if value rounds identically. Reproduction of trace is separate requirement; recomputation of metrics from a forged but internally consistent trace is not proof of source. Import validation is not a second alternative metric engine; use production owner metric engine, independent verification during tests. No unsupported archive compatibility or automatic schema migration in Phase 1; 07 handles error code and resource limits. User export evidence is not the same as development documentation or audit ledger; must retain reproducibility evidence without redundant files.

### 12.2 Pure analysis API and transaction boundary

Logical functions: `deriveWindows(validatedTrace,terminal,config,comparisonContext)`; `integrateWindow(validatedTrace,window)`; `deriveTiming(validatedTrace,terminal,config)`; `compare(validatedLaneResults,selectedIds)`; `assembleEvidence(committedResult)`. Concrete types in 07. Validation must happen before analysis; functions consume readonly accepted trace views, no GUI values and no new simulation. `integrateWindow` emits registry entries in order, every eligible metric has explicit status; root uncertainty propagated only to dependent values. `deriveTiming` never uses rounded chart values, uses exact intended windows. `compare` verifies common conditions and comparison identity, computes C only after all selected trace outcomes known. No mutation of previous results or individual lane physical trace. Worker analysis may be cancellable; result identity and analysis completeness separate from trace terminal outcome. 07 shall specify error handling and no late commit; 06 shall label diagnostic values and unavailable analyses in accessible form. Run phase and analysis phase must be traceable in progress without fabricating percentage from unknown work. Do not use a partial C calculated before another lane fails. No hidden metric recomputation in UI, only presentation unit conversion/formatting. A user-facing interpretation of same source as another lane must refer to canonical source and actual gain triple, not inferred from color or index. Concrete import and serialization contract reconciled after 05–07 hardening.

## 13. Expanded executable acceptance definitions (preserve EXP-T01–T20)

The table below specifies mandatory subcases under existing IDs. Independent expectations are analytic where possible; references to §10.4 mean independent numerical comparison under declared tolerance. Exact labels and identity checks have zero tolerance. All production tests NOT_RUN at authoring. Do not confuse selected authoring fixtures in §14 with executed acceptance.

| ID | Required detailed subcases / acceptance |
|---|---|
| EXP-T01 | All seven presets exact canonical inputs, lane order and factor; mutation of draft cannot alter resolved snapshot; degree conversion one time, negative zero canonical; exact override paths and restore removal; wrong version/unknown key rejected. |
| EXP-T02 | All positive/negative combinations §8.2, unsupported ML sample period, CI-only ID at ingress, canonical equality despite identical resolved gains, ANTI_WINDUP resolved mismatch fault; preflight rejection causes zero physics steps. |
| EXP-T03 | §9.1 truth table incl absent trace, initial singleton, valid fall at H, cancellation before start, partial prefix, fault after valid run, horizon+unstable poles, no-d recovery NOT_APPLICABLE. Analysis failure does not rewrite physical outcome. |
| EXP-T04 | Constant theta=2 rad on [0,2] -> IAE=4, ISE=8, ITAE=4, RMS=2; zero state all zero; analytic constant omega and D=0 rules. Synthetic fixture only. |
| EXP-T05 | theta=t-.5 on [0,1] -> IAE=.25, ISE=1/12, ITAE=.125, peak=.5, signed final .5; restrict to [.25,.75] and use local time ITAE; exact split at zero. |
| EXP-T06 | Cubic with interior extremum (e.g. theta=q-q² with peak .25 at q=.5), exact endpoint/root, constant zero, exact repeated root, guarded ill-conditioned roots; peak independent of chart. |
| EXP-T07 | omega=t-.5 and tau=2 on [0,1] -> signed=0, abs=.5J; negative tau signed reversal, zero torque short-circuit, partial qEnd; absolute work uses omega not theta derivative. |
| EXP-T08 | Partial segment original trial dt, qEnd=.4; metric window inside partial segment, independent polynomial antiderivative, exact shared-state endpoints; reject outside accepted range; no extrapolation from trial end. |
| EXP-T09 | Two held commands of durations .25,.75 with raw/applied (4,4),(6,4) cap=4 -> clipped=.75s, atLimit=1s, peak raw=6, peak applied=4, squared integral=16, RMS=4; boundary command outside window excluded; singleton peak null; no terminal command. |
| EXP-T10 | Energy identity with independently integrated free/damped/forced physical reference per 03; signed work negative valid; residual computed from actual endpoint energies and separate dense omega; pure analytic constant-polynomial quadrature checks. |
| EXP-T11 | Closed band equality, exact W=.5, just shorter/longer, later brief excursion despite earlier dwell, endpoint/tangent equality, constant shifted zero, overlapping ambiguous roots, d=0, all-in-band elapsed zero, distinct theta vs omega; suffix classification and timing from window start. |
| EXP-T12 | Zero equilibrium with unstable valid manual gains, zero pulse, completed zero errors; threshold before and after 2.5, at H and zero-duration fixture; INITIAL vs POST censoring, incomplete prefix no positive timing qualification. |
| EXP-T13 | O/F/C/POST availability and singleton §9.2; 4-lane mixed valid/incomplete/rejected, explicit subset identity and no mutation, no implicit subset, no C single lane; status/null/diagnostic propagation. |
| EXP-T14 | Exact primary/coverage count, ID/order/unique case keys, design plant disjoint primary, zero-load duplicate physical equivalence retained, frozen gain/design hash and period; check no random test access during authoring. |
| EXP-T15 | Execute 7,920 main classical lanes plus preregistered diagnostics, account all rows, four separate Ts predicates and coverage, zero-baseline/no-survivor cases, fault blocks; independent reference/metrics per 03/04. |
| EXP-T16 | Frozen 751 matched cases per ML/reference, no rejections/faults, each R013 predicate and adversarial acceptance examples (reference falls/ML completes, reference completes/ML falls, both complete but improved RMS outside fidelity threshold, timing censored, gain fidelity vs performance); all fixed/regression evidence and mismatches. |
| EXP-T17 | Exact aggregation denominators, missing/duplicate/invalid case handling, p50/p95 interpolation n=0/1/2, paired ratio not ratio of medians, <=1e-9 reference cases and empty population blocks; no numeric ranking on prefix. |
| EXP-T18 | Full schema CSV/JSON roundtrip SI precision, negative number vs formula-like string, no trace status row, singleton/prefix, partial qEnd/command flags/marker/terminal integrity, required null/status, recompute metrics and reject tamper even if rehashed. |
| EXP-T19 | Compatible deterministic rerun and stored replay, exact source/identity binding; distinct request IDs same reproduction hash; mismatched build or model reject; cancellation and previous evidence unchanged. |
| EXP-T20 | Browser UI/table/export same actual numbers/status and units; rounded display does not change scientific classification; invalid/new draft does not alter selected committed evidence; analysis unavailable visible, no inferred sampled metric. |

## 14. Executed authoring checks and reproducibility scope

The embedded Python harness below tests selected metric mathematics and deterministic benchmark generation independently of production code. It is not a full implementation of the guarded root primitive, trace validator, qualification runner or evidence schema. Candidate arithmetic is four-node Gaussian integration with split points, reference is independent analytic polynomial antiderivative evaluated using exact rational coefficients and roots chosen from well-conditioned known factors. Random fixtures use only rational constructed polynomials with known roots, not the locked AI test partition. Verify partial-domain intervals and signed/absolute integration, exact cardinalities and status/decision examples. No live benchmark rerun, model fitting or browser tests occur here. These checks establish selected feasibility only. The full test registry remains mandatory.

```python
import itertools as it
from fractions import Fraction as F
import math, random, sys
import numpy as np

nodes=(-.8611363115940526,-.3399810435848563,.3399810435848563,.8611363115940526)
weights=(.34785484513745385,.6521451548625461,.6521451548625461,.34785484513745385)
def mul(a,b):
    r=[F(0)]*(len(a)+len(b)-1)
    for i,x in enumerate(a):
        for j,y in enumerate(b):r[i+j]+=x*y
    return r
def exact(a,l,r):
    return sum(x*(r**(i+1)-l**(i+1))/(i+1) for i,x in enumerate(a))
def horner(a,q):
    z=0.
    for v in reversed(a):z=z*q+float(v)
    return z
def gauss(a,l,r,dt,fn=lambda x,q:x):
    l,r=float(l),float(r);h=(r-l)/2;m=l+h
    return float(dt)*h*math.fsum(w*fn(horner(a,m+h*n),m+h*n) for n,w in zip(nodes,weights))
def split(l,r,roots):return [l]+sorted(set(x for x in roots if l<x<r))+[r]
def compare(x,y):
    e=abs(x-float(y));assert e<=max(1e-9,1e-8*abs(float(y)));return e
rng=random.Random(4104);err=[0.]*5
for k in range(300):
    # Rational roots separated by construction, possibly repeated or outside overlap.
    roots=[F(rng.randint(-4,12),8) for _ in range(k%4)]
    a=[F(rng.choice([-5,-2,1,3]),4)]
    for root in roots:a=mul(a,[-root,F(1)])
    l=F(rng.randrange(0,4),16);r=F(rng.randrange(5,17),16)
    dt=F(rng.choice([1,2,4,10]),1000);a0=l*dt
    # Independent NumPy roots for candidate split; exact factors for analytic reference.
    nr=np.polynomial.polynomial.polyroots([float(z) for z in a]) if len(a)>1 else []
    # Repeated roots use exact constructed breakpoints: these fixtures test quadrature,
    # not guarded production root isolation. For distinct roots use numerical split.
    cr=roots if len(set(roots))<len(roots) else [F(float(z.real)) for z in nr if abs(z.imag)<1e-10]
    refcuts=split(l,r,roots);cuts=split(l,r,cr)
    sq=mul(a,a);timepoly=[-a0,dt];ta=mul(a,timepoly)
    actual=[gauss(a,l,r,dt),gauss(a,l,r,dt,lambda x,q:x*x),
        math.fsum(gauss(a,u,v,dt,lambda x,q:abs(x)) for u,v in zip(cuts,cuts[1:])),
        math.fsum(gauss(a,u,v,dt,lambda x,q:abs(x)*(float(dt)*q-float(a0))) for u,v in zip(cuts,cuts[1:])),
        gauss(a,l,r,dt,lambda x,q:2*x)]
    ref=[dt*exact(a,l,r),dt*exact(sq,l,r),
        dt*sum(abs(exact(a,u,v)) for u,v in zip(refcuts,refcuts[1:])),
        dt*sum(abs(exact(ta,u,v)) for u,v in zip(refcuts,refcuts[1:])),2*dt*exact(a,l,r)]
    err=[max(old,compare(x,y)) for old,x,y in zip(err,actual,ref)]
assert compare(gauss([F(2)],0,2,1,lambda x,q:abs(x)),4)==0
assert compare(gauss([F(2)],0,2,1,lambda x,q:x*x),8)==0
p=[F(-1,2),F(1)]
assert compare(sum(gauss(p,u,v,1,lambda x,q:abs(x)) for u,v in [(0,.5),(.5,1)]),F(1,4))<1e-12
assert compare(gauss(p,0,1,1,lambda x,q:x*x),F(1,12))<1e-12
assert compare(sum(gauss(p,u,v,1,lambda x,q:abs(x)*q) for u,v in [(0,.5),(.5,1)]),F(1,8))<1e-12
assert compare(gauss(p,0,1,1,lambda x,q:2*x),0)<1e-12
assert compare(sum(gauss(p,u,v,1,lambda x,q:abs(2*x)) for u,v in [(0,.5),(.5,1)]),F(1,2))<1e-12
periods=(5000,10000,25000,50000)
primary=list(it.product(periods,(.1,.3,.5,.7),(.375,.525),(-25,-8,0,8,25),(-5,0,5),(2,12,20)))
coverage=list(it.product(periods,((0,.3),(0,.6),(.8,.3),(.8,.6),(.55,.6)),(-8,0,8),(-1.5,0,1.5),(2,12,20)))
assert len(primary)==len(set(primary))==1440 and len(coverage)==len(set(coverage))==540
assert all(sum(x[0]==s for x in primary)==360 and sum(x[0]==s for x in coverage)==135 for s in periods)
design=set(it.product((0,.2,.4,.6,.8),(.30,.45,.60)))
assert len(design)==15 and not ({(x[1],x[2]) for x in primary}&design)
assert (len(primary)+len(coverage))*4==7920
assert 360+135+64*4==751
# Independent rational fixtures for final-suffix definition, not full band root finder.
def timing(a,b,suffix):
    return suffix-a if suffix is not None and b-suffix>=F(1,2) else None
assert timing(F(0),F(126,100),F(76,100))==F(76,100)
assert timing(F(0),F(1259999,1000000),F(76,100)) is None
assert timing(F(11,4),F(8),F(13,4))==F(1,2)
assert timing(F(0),F(8),F(0))==0
# Paired RMS fidelity test: improvement is not exempt from symmetric bound.
assert abs(.007-.01) > max(.002,.05*.01)
assert abs(.009-.01) <= max(.002,.05*.01)
print('Python',sys.version.split()[0],'NumPy',np.__version__)
print('300 polynomial cases / 1500 comparisons; max absolute errors',err)
print('7 scalar integral fixtures; 4 rational suffix fixtures; 2 fidelity fixtures passed')
print('primary',len(primary),'coverage',len(coverage),'classical lanes',7920,'AI cases/source',751)
```

Actual executed output:

```text
Python 3.13.5 NumPy 2.3.5
300 polynomial cases / 1500 comparisons; max absolute errors [8.673617379884035e-19, 3.469446951953614e-18, 8.673617379884035e-19, 6.776263578034403e-21, 1.734723475976807e-18]
7 scalar integral fixtures; 4 rational suffix fixtures; 2 fidelity fixtures passed
primary 1440 coverage 540 classical lanes 7920 AI cases/source 751
```

## 15. File ownership, change impact and remaining adoption conditions

No additional maintained source file or standalone audit document is requested. Preserve the planned owner modules and refine their boundaries at final inventory reconciliation.

| Existing file ID and path | Authoritative implementation duty |
|---|---|
| F065 `src/experiments/presets.ts` | Seven canonical preset definitions, exact lane order and questions; reference 02 nominal gain design for EXP-01. |
| F066 `src/experiments/config.ts` | Validate common input, factor and overrides; immutable request; no automatic source substitution. |
| F067 `src/analysis/windows.ts` | Outcome and window selection, positive/zero duration and null/status policy. |
| F068 `src/analysis/timing.ts` | Closed band topology, root-certification and final sustained suffix; INITIAL/POST classification. |
| F069 `src/analysis/quadrature.ts` | Fixed four-node rule, bounded split integration and compensated sums. |
| F070 `src/analysis/metrics.ts` | Registry, dependency-specific diagnostics, numeric results, full-precision SI and energy residual. |
| F071 `src/analysis/comparison.ts` | Valid selected lanes, common window, explicit subset and paired interpretation. |
| F072–F074 `src/evidence/{csv,schema,package}.ts` | 04 evidence meaning and 07 exact encoding, limits, validation and compatible replay. |
| F075–F077 `src/qualification/{scenarios,classical,report}.ts` | Frozen case generation, paired criteria, all attempt/status accounting; CI only. |
| F078–F079 `research/reference_metrics.py`, `research/tests/test_metrics.py` | Independent analytic/high-order integration and status fixture oracle; do not import production algorithm. |
| F080–F083 experiment/metric/evidence/classical tests | EXP-T01–T15, T17–T20 and reference fixtures per §13, actual results required. |
| F095 `src/qualification/ai.ts` | R013 paired frozen candidate evaluation, EXP-T16, 05 test gate; CI only. |

These are owner duties, not a substitute for the final direct dependency graph. Pure metric functions may depend on 01 physical energy, 03 trace/dense/root helpers, shared numeric/contract utilities; they shall not depend on GUI, ECharts, AI model training or CI reporting. Quadrature should be independent of runtime orchestration; timing depends on shared roots not metric aggregate UI; comparison consumes trace/metric records. CI qualification imports engine and analysis, never reverse. Export consumes committed result; no network or evaluation of imported executable content. 07 to reconcile exact type signatures and file ordering.

| Staged change / affected IDs | Downstream reconciliation and qualification consequence |
|---|---|
| R001–003 precise factor, preset and subset identity | 06/07 config validation, UI and evidence; EXP-T01/02/13; 00 comparison lifecycle. |
| R004–006 initial window coverage, POST censoring, no C for single lane, diagnostic O, singleton | 06/07 IF-06 availability, status labels and row registry; EXP-T03/11–13/18/20. |
| R006–009 exact dense overlap, root-certification, band suffix, deterministic integration | 03 roots.ts needs certified stationary-root uncertainty/sign interface; 07 analysis budget/status/worker protocol; EXP-T04–11, NUM-T19. |
| R011–014 exact generator order, primary-vs-coverage predicates, symmetric fidelity and accounting | 02/05 qualification, 07 CI paths and run records; EXP-T14–17; G1/G3. |
| R015–016 evidence validation, no-trace vs singleton, analysis transaction completeness | 06 result retention, 07 exact schema and worker state, compatibility/reproduction; EXP-T18–20. |

03 §13.2 now specifies the shared bounded exact rational root-enclosure/sign algorithm and 07 §10.3 binds the wire result. The selected topology fixtures passed; cross-polynomial sign, dwell equality, event consistency and workload feasibility are still G0-d checks. No approximation may silently turn a near-level extremum into a root or bridge a genuine band violation. This is a specific remaining technical blocker, not a claim that the helper is already qualified. Similarly the current 07 result type must explicitly carry analysis completion separately from physical completion, retain eligibility statuses and identify subset views. Candidate model qualification versus approved artifact admission must be separated in 05/07. Final wire version compatibility, cancellation while analysis is running, measured performance, field-level schema and file graph remain open. No change to physical equations, controller realization, gain target, horizon, sample periods, metrics thresholds or primary/coverage grids; new status/null rules, deterministic generator/order, sign guard, summation grouping and resource budgets are staged decisions. All 17 requirement IDs and 20 acceptance IDs retained. No successor implementation, full 7,920-lane study, locked AI random partition, complete independent root/metric qualification, import/browser test or OEM certification claimed. Retain this single replacement owner alongside the hardened 00–03 and exact v0.6 parent. Proceed next to SSOT-05; consolidate only after all owners are reconciled.

## 16. Integrated metric and evidence binding (v0.4.0)

Every numeric record has mandatory `windowId` O/F/C/POST even if window=null; when nonnull window.id must equal windowId. Timing record windowId INITIAL or POST is always present; the summary row ID is `initial_settling` or `disturbance_recovery`, unit s, and elapsed valueS only for positive timing status SETTLED/RECOVERED respectively. Summary window_id is never inferred from array position and remains nonempty for an applicable numeric/timing row with null window. No-trace lanes have empty metric array, null timing and one status-only CSV row with blank metric/window IDs. Use exact R007/R008 metric IDs and unit strings in registry order. A singleton comparison means one lane, so no C rows; a singleton *trace* means zero-duration accepted state, distinct concept. An incomplete prefix may have COMPLETE analysis of that prefix with unrankable execution; a physically completed valid outcome with required metric unavailable is INCOMPLETE analysis and cannot auto-commit. Postprocessing exception must emit expected rows as ANALYSIS_UNAVAILABLE when their eligible computation was interrupted, preserve legitimate CENSORED/NOT_APPLICABLE/UNAVAILABLE rows and already validated values; never manufacture missing metrics. If no analysis started, retain empty metric array and NOT_RUN, not a fabricated complete registry. Original subset/view and original C remain separate, exact 07 §10.2/§14/§19. All current settling/recovery/benchmark acceptance thresholds retained. Certified roots consume 03 exact result and enclosure proof; return unavailable for unresolved overlapping nonidentical roots, exact stored endpoint disagreement or dwell boundary. Do not reinterpret physical completion as scientific or model qualification. Full 7,920 classical and matched 751/source AI study remain NOT_RUN.

## 17. v0.9 integrated numerical-analysis feasibility and aggregate uncertainty amendment

### 17.1 Normative corrections (R007–R009 and R016; all earlier IDs and acceptance tolerances retained)

The earlier per-root maximum time tolerance of 1e-9 s, even when every root satisfies it, does not establish an aggregate window-level band-time-fraction error bound. The representative first lane's initial-window root-width sum, normalized by duration, exceeded 2.6e-9 in the initial scratch run. Use a deterministic tighter band query allocation on **each positive segment/window overlap**: `bandRootTimeToleranceS = min(1e-9, exactOverlapDurationS * 2^-35)`, rounded downward if necessary to a positive representable tolerance; if not representable use an exact root proof or mark dependent analysis unavailable. Here exactOverlapDurationS is the rational product of original trialDt and the accepted overlap's q width, subject to owner 03's actual stored window endpoint consistency checks. This is an internal proof allocation, not a new public profile, not a relaxed metric criterion. At most 12 distinct band roots per overlap, so the sum of maximum root-width contributions is at most 12 * 2^-35 times covered integration duration (~3.49e-10 of that duration). Check actual coverage, actual uncertainty and numerical arithmetic bounds; the estimate is not a substitute for checking the final reported metric tolerance. Use outward-rounded positive accumulation of root-width contributions, including subtraction/multiplication/division bounds. No global array of all certificates or restart with new proof budgets. An unavailable band partition must not discard independently valid ISE, signed work or other metrics. For absolute integrals use certified sign-interval splitting, positive outward uncertainty sums and existing metric tolerances; for extrema use certified interval bounds and actual endpoints, not just representative values. Existing per-root residual and operation limits remain. Do not change the time-step profile or bypass checks for performance.

**Sustained suffix.** A partition root is not a physical endpoint merely because its rounded q representative is 0 or qEnd. Preserve the suffix-start identity (stored shared state/window edge, or the exact certificate of a specific interior root and all proven equivalent inequality sources). For exact dwell equality, prove the cutoff rational is the same isolated root of that suffix-start constraint, in its certified unique-root enclosure; do not test arbitrary other inequality roots and assume equality. For stored physical boundary use its exact represented absolute timestamp. For interior root use exact rational t0 + trialDt*q from the retained proof. If endpoint/certificate/sign ambiguity remains or the cutoff lies within uncertainty and equality cannot be proven, return ANALYSIS_UNAVAILABLE for timing, not an approximate negative/positive classification. Numeric elapsed time is a representative after proof, not the proof itself. A rounded representative may differ from the mathematical dwell cutoff by a last-place rounding difference. Shape validation alone shall not reclassify timing status from `valueS <= durationS - 0.5`; independently recompute exact certified outcome, require exact status agreement and the declared timing-value tolerance. This does not inflate dwell length or permit a false positive. A zero-pulse POST remains NOT_APPLICABLE, and INITIAL/POST timing status families are not interchangeable. All existing root query ceilings, metric tolerances, censoring and comparison rules remain unchanged.

### 17.2 Executed authoring-level probes, not production qualification

The exact v0.8 parent was reopened and verified. The proof extends the existing 03 §20 scratch root helper with signed fast-path output and transient retained certificates. It does not create any maintained production file or approve an AI artifact. The partition fixture uses independent SymPy symbolic real roots and sign samples; the actual full-horizon metric oracle independently integrates represented polynomials using NumPy polynomial antiderivatives and separately identified numerical roots on the selected well-conditioned actual traces. This is not an independent physical ODE oracle, nor a universal proof of all metric integrals. The two intentionally unresolved partition fixtures are an indistinguishable pair of roots and a deliberately insufficient exact-operation budget.

| Probe | Actual result |
|---|---|
| Constructed band partitions | 174; 172 resolved, 2 intentionally unavailable |
| Symbolic-reference maximum duration discrepancy (s) | 1.59476e-10 |
| Retained-certificate refinement steps / cross-root pair checks | 30 / 88 |
| Maximum counted exact operations summed across a fixture’s initial queries and partition | 31788 |
| Exact cutoff/dwell predicate fixtures | 6 checked; results YES, NOT, YES, YES, UNAVAILABLE, NOT |
| Independent actual-trace metric comparisons | 126 across first lane at both profiles and three windows |
| Maximum absolute observed discrepancy in the compared SI quantities | 4.996e-16 |
| Independent actual-trace timing classifications | 6 agreed |

| Step profile | Four-lane steps | Root queries | Base trace bytes | Node elapsed (s) | Longest measured chunk (ms) | Max band fraction uncertainty |
|---|---:|---:|---:|---:|---:|---:|
| 1 ms | 32,000 | 288,000 | 5,305,696 | 1.136 | 23.498 | 9.31323e-14 |
| 0.25 ms | 128,000 | 1,152,000 | 18,361,696 | 2.518 | 8.370 | 2.32831e-14 |

Node v22.16.0; illustrative manually specified gain triples, same fixed plant and held pulse; all selected trajectories reached the horizon. One run per profile, not p95. Full metrics, including absolute/signed work and energy residual, were computed in scratch; O/F/C identical numeric domains reused, and the initial timing window is also calculated as a numerical test window, not an extra public metric group. All tested final uncertainty estimates were below 1e-9; max overall bound per profile 2.27458e-11, 5.85879e-12. The scratch helper calculates extrema variation estimates; formal proof of all floating-point contributions, partially accepted event segments, non-aligned windows, all controller/physical outcome eligibility, adversarial exact-work interruption, and actual browser/device timings remain production qualification obligations, not established by this bench. No AI rows generated or opened. No benchmark case count or acceptance threshold changed.

### 17.3 Reproduction (scratch only; no additional repository paths)
Run the extraction helper below in an empty temporary directory, with the absolute path of this package’s extracted SSOT directory as argument. It recovers the old exact root block from 03 and applies the private scratch extension, then extracts the new scripts from 04 and 07. Run `python partition_test.py`, `node analysis.mjs bench > analysis_results.json`, `python oracle.py`, `node worker_test.mjs`, `python schema_probe.py`. Requires Node and Python NumPy/SymPy as used in authoring; no user-local installation requested. Outputs including trace binary files remain scratch evidence, not actual product files. Runtime-dependent timing is descriptive. Do not execute the historical harness as a substitute for any successor acceptance test.

```python
import pathlib,re,sys
source=pathlib.Path(sys.argv[1]).resolve()
s=next(source.glob('BL_SSOT_03_*.md')).read_text()
r=next(x for x in re.findall(r'```javascript\n(.*?)\n```',s,re.S) if 'export class Budget' in x and 'retain=false' not in x)
assert r.count('return v[0]>0||v[1]<0}catch{return false}}')==1
r=r.replace('return v[0]>0||v[1]<0}catch{return false}}','return v[0]>0?1:v[1]<0?-1:0}catch{return 0}}')
assert r.count('disableFast=false}=f')==1
r=r.replace('disableFast=false}=f','disableFast=false,retain=false}=f')
assert r.count("return r?done('FINITE',[r]):done('UNRESOLVED',[],'ROUND_RESIDUAL')")==1
r=r.replace("return r?done('FINITE',[r]):done('UNRESOLVED',[],'ROUND_RESIDUAL')","return r?{...done('FINITE',[r]),...(retain?{certs:[{l:q,r:q,ref:0}]}:{})}:done('UNRESOLVED',[],'ROUND_RESIDUAL')")
assert r.count("return done(roots.length?'FINITE':'NONE',roots)")==1
r=r.replace("return done(roots.length?'FINITE':'NONE',roots)","return {...done(roots.length?'FINITE':'NONE',roots),...(retain?{certs:candidates}:{})}")
r+='\nexport {context,fast,zero,one,two,up,down};\n'
pathlib.Path("root.mjs").write_text(r)
for n in [4,7]:
    doc=next(source.glob(f"BL_SSOT_{n:02d}_*.md")).read_text()
    for name,body in re.findall(r"<!-- V09_SCRATCH: ([a-z_.]+) -->\n```(?:javascript|python)\n(.*?)\n```",doc,re.S):
        pathlib.Path(name).write_text(body+"\n")
```

<!-- V09_SCRATCH: partition.mjs -->
```javascript
import {solve,Budget,context,fast,zero,two,up} from './root.mjs';
// Scratch proof, not production. Exact dyadic shift; finite root-free fast path.
const A=Math.PI/180,BETA=5*Math.PI/180;
const polyval=(p,q)=>p.reduceRight((v,c)=>v*q+c,0);
export function partition(ct,cw,dt,lo=0,hi=1,alpha=A,beta=BETA,opt={}){
 const f=[{co:ct,level:-alpha,want:1},{co:ct,level:alpha,want:-1},{co:cw,level:-beta,want:1},{co:cw,level:beta,want:-1}];
 const B=new Budget(opt.maxOps??65536,opt.maxBits??8192), C=context(B);let comparisons=0,work=0; const roots=[], sets=[];
 const cmp=(a,b)=>B.cmp(a,b), min=(a,b)=>cmp(a,b)<=0?a:b,max=(a,b)=>cmp(a,b)>=0?a:b;
 let queries=0, exactCalls=0, initialOps=0;const fail=e=>({kind:'UNAVAILABLE',reason:e.message,queries,exactCalls,ops:B.n+initialOps,comparisons,work});
 try{
  for(let i=0;i<4;i++){
   const v=f[i], scale=Math.max(1,...v.co.map(Math.abs),Math.abs(v.level));
   const r=solve({co:v.co,level:v.level,dt,lo,hi,timeTol:opt.tight?Math.min(1e-9,dt*(hi-lo)*2**-35):1e-9,resTol:1e-10*scale,retain:true});queries++;exactCalls+=r.ops>0;initialOps+=r.ops;
   if(!['ALL','NONE','FINITE'].includes(r.kind))throw Error('ROOT_'+r.reason);
   sets.push(r);if(r.kind==='FINITE')for(let j=0;j<r.roots.length;j++)roots.push({i,cert:r.certs?.[j],pub:r.roots[j],ids:[i]});
  }
  // Constant sign without exact arithmetic when outward interval test succeeds for all shifts.
  if(!roots.length&&sets.every((r,i)=>r.kind==='ALL'||fast(f[i].co,f[i].level,lo,hi,false))){let inside=f.every((v,i)=>sets[i].kind==='ALL'||fast(v.co,v.level,lo,hi,false)*v.want>0);return {kind:'VALID',duration:inside?(hi-lo)*dt:0,error:0,cells:[{inside,l:lo,r:hi}],points:[inside,inside],suffix:inside?lo:hi,suffixBounds:[inside?lo:hi,inside?lo:hi],suffixIds:[],suffixAtEdge:true,endInside:inside,queries,exactCalls,ops:initialOps,comparisons,work};}
  const p=f.map(v=>{let p=v.co.map(x=>B.from(x));p[0]=B.sub(p[0],B.from(v.level));return C.trim(p)}), qL=B.from(lo),qR=B.from(hi);
  const sign=(i,q)=>{let z=C.ev(p[i],q)[0];return z>0n?1:z<0n?-1:0};
  const seq=p.map(v=>v.length>1?C.signTable(C.sturm(v)):null);
  const contains=(poly,l,r)=>poly.length>1&&(!C.ev(poly,l)[0]||!C.ev(poly,r)[0]||C.count(C.signTable(C.sturm(poly)),l,r)>0);
  for(let x of roots){if(!x.cert){let q=B.from(x.pub.representativeQ);x.cert={l:q,r:q,ref:0}}}
  const refine=x=>{let c=x.cert;if(cmp(c.l,c.r)===0)return false;if(++work>512||c.ref>=80)throw Error('PARTITION_LIMIT');c.ref++;let m=B.over(B.plus(c.l,c.r),two);if(!C.ev(p[x.i],m)[0])c.l=c.r=m;else {let n=C.count(seq[x.i],c.l,m);if(n===1)c.r=m;else if(n===0)c.l=m;else throw Error('COUNT')};x.pub={loQ:B.outward(c.l,false),hiQ:B.outward(c.r,true),representativeQ:B.nearest(B.over(B.plus(c.l,c.r),two))};return true};
  // Fixed-order all-pairs comparison, exact gcd for common roots; at most 66 pairs.
  for(let i=0;i<roots.length;i++)for(let j=i+1;j<roots.length;j++){
   let x=roots[i],y=roots[j];if(!x||!y)continue;if(++comparisons>66)throw Error('PAIR_LIMIT');
   if(x.pub.hiQ<y.pub.loQ||y.pub.hiQ<x.pub.loQ)continue;
   let l=max(x.cert.l,y.cert.l),r=min(x.cert.r,y.cert.r),g=C.gcd(p[x.i],p[y.i]);
   if(cmp(l,r)<=0&&contains(g,l,r)){x.cert.l=l;x.cert.r=r;x.ids.push(...y.ids);x.pub={loQ:B.outward(l,false),hiQ:B.outward(r,true),representativeQ:B.nearest(B.over(B.plus(l,r),two))};roots[j]=null;continue}
   while(x.pub.hiQ>=y.pub.loQ&&y.pub.hiQ>=x.pub.loQ){let a=refine(x),b=refine(y);if(!a&&!b)throw Error('INDISTINGUISHABLE');}
  }
  let rs=roots.filter(Boolean).sort((x,y)=>cmp(x.cert.l,y.cert.l));
  // Exact endpoint identity only. Nonrepresentable interior roots touching endpoint are unavailable.
  for(let x of rs)for(let q of [qL,qR])if(cmp(x.cert.l,q)<=0&&cmp(x.cert.r,q)>=0&&C.ev(p[x.i],q)[0])throw Error('ENDPOINT_UNCERTAIN');
  let inner=rs.filter(x=>cmp(x.cert.r,qL)>0&&cmp(x.cert.l,qR)<0);
  const ends=[{cert:{l:qL,r:qL},pub:{loQ:lo,hiQ:lo,representativeQ:lo},ids:[]},...inner,{cert:{l:qR,r:qR},pub:{loQ:hi,hiQ:hi,representativeQ:hi},ids:[]}];
  const insideAt=q=>f.every((v,i)=>sign(i,q)*v.want>=0);
  let points=[insideAt(qL)],cells=[],duration=0,error=0,suffix=null,suffixBounds=null,suffixIds=[],suffixAtEdge=false;
  for(let j=0;j+1<ends.length;j++){
   let x=ends[j],y=ends[j+1];if(cmp(x.cert.r,y.cert.l)>=0)throw Error('NO_OPEN_SAMPLE');let q=B.over(B.plus(x.cert.r,y.cert.l),two),signs=f.map((v,i)=>sign(i,q)),inside=f.every((v,i)=>signs[i]*v.want>=0);
   // For other inequalities at a root, sign is constant across its certified interval because other roots are separated.
   const at=j+1===ends.length-1?insideAt(qR):f.every((v,i)=>y.ids.includes(i)||signs[i]*v.want>=0);points.push(at);
   let l=x.pub.representativeQ,r=y.pub.representativeQ;cells.push({inside,l,r});if(inside){duration+=(r-l)*dt;if(suffix===null&&points[j]){suffix=l;suffixBounds=[x.pub.loQ,x.pub.hiQ];suffixIds=x.ids;suffixAtEdge=j===0}}else{suffix=null;suffixBounds=null;}if(!at){suffix=null;suffixBounds=null;}
  }
  for(let x of inner){let width=x.pub.hiQ-x.pub.loQ;if(width>0)error=up(error+up(up(width)*dt));}
  const endInside=points.at(-1);if(suffix===null){suffix=hi;suffixBounds=[hi,hi];suffixIds=[];suffixAtEdge=true}
  return {kind:'VALID',duration,error,cells,points,suffix,suffixBounds,suffixIds,suffixAtEdge,endInside,queries,exactCalls,ops:B.n+initialOps,comparisons,work};
 }catch(e){return fail(e)}
}
```

<!-- V09_SCRATCH: partition_test.py -->
```python
import json, subprocess, random, sympy as s, math
from collections import Counter
x=s.symbols('x'); rng=random.Random(3911); cases=[]
def add(t,w,alpha=.5,beta=.5,lo=0.,hi=1.,dt=1.,**opt):cases.append(dict(ct=t,cw=w,alpha=alpha,beta=beta,lo=lo,hi=hi,dt=dt,opt=opt))
add([0,1],[0,1]);add([0,1],[0,3]);add([0,0],[0,0]);add([.5],[.5]);add([.75,-1,1],[0]);add([.25,1,-1],[0]);add([.75,-1,1],[.75,-1,1]);add([1,-1],[1,-1]);add([1,-1],[1,-1],lo=.5);add([0,3],[0,math.nextafter(3,math.inf)],alpha=1,beta=1);add([0,3],[0,3+2**-20],alpha=1,beta=1);add([1,-1],[1,-1],maxOps=5)
add([0,0,1],[0,0,1+2**-34],dt=.001);add([0,0,1],[0,0,1-2**-34],dt=.001)
for i in range(140):add([rng.randrange(-8,9)/8 for _ in range(rng.randrange(1,5))],[rng.randrange(-8,9)/8 for _ in range(rng.randrange(1,5))],lo=rng.choice([0.,.125,.25]),hi=rng.choice([.75,.875,1.]))
for i in range(20):
    a,b,c=[s.Rational(rng.randrange(1,15),16) for _ in range(3)];p=s.Poly((x-a)*(x-b)*(x-c)+s.Rational(1,2),x);add([float(z) for z in reversed(p.all_coeffs())],[0])
script="import {partition} from './partition.mjs';import fs from 'node:fs';console.log(JSON.stringify(JSON.parse(fs.readFileSync(0,'utf8')).map(f=>partition(f.ct,f.cw,f.dt,f.lo,f.hi,f.alpha,f.beta,f.opt))))"
r=json.loads(subprocess.check_output(['node','--input-type=module','-e',script],input=json.dumps(cases).encode()))
counts=Counter(); maxerr=0; refinements=0; pairs=0; peak=0; examples=[]
for i,(f,g) in enumerate(zip(cases,r)):
 counts[g['kind']]+=1;refinements+=g['work'];pairs+=g['comparisons'];peak=max(peak,g['ops'])
 if g['kind']!='VALID':examples.append((i,g['reason']));continue
 ps=[sum(s.Rational(c)*x**j for j,c in enumerate(f[k])) for k in ('ct','cw')];a,b=map(s.Rational,(f['alpha'],f['beta']));lo,hi=map(s.Rational,(f['lo'],f['hi']));levels=[ps[0]-a,ps[0]+a,ps[1]-b,ps[1]+b]
 # Independent high-precision symbolic real roots; exact arithmetic for sign samples and endpoints.
 roots=[lo,hi]
 for z in levels:
  if z==0:continue
  roots+= [v for v in s.Poly(z,x).real_roots() if lo<v<hi]
 roots=sorted(set(roots),key=lambda v:float(v.evalf(40)))
 # collapse exact duplicates using symbolic equality, not numeric closeness
 unique=[]
 for z in roots:
  if not unique or not bool(z.equals(unique[-1])):unique.append(z)
 roots=unique
 inside=lambda q: all(bool(abs(z.subs(x,q))<=cap) for z,cap in zip(ps,(a,b)))
 # algebraic midpoint signs may be expensive; choose exact rational strictly between roots using high precision.
 dur=s.S(0); refcells=[]
 for l,h in zip(roots,roots[1:]):
  q=s.Rational(str(((l+h)/2).evalf(40))); ins=inside(q);refcells.append(ins)
  if ins:dur+=h-l
 ref=float(dur.evalf(40))*f['dt'];err=abs(g['duration']-ref);maxerr=max(maxerr,err)
 assert err<=g['error']+1e-14,(i,g,ref)
 assert g['endInside']==inside(hi),(i,g,ref)
 assert [z['inside'] for z in g['cells']]==refcells,(i,g,refcells)
print(json.dumps(dict(cases=len(cases),counts=counts,examples=examples,maxDurationError=maxerr,refinementSteps=refinements,pairs=pairs,maxTotalExactOps=peak)))
```

<!-- V09_SCRATCH: analysis.mjs -->
```javascript
import {solve,Budget,context,up} from './root.mjs';
import {partition} from './partition.mjs';
import {setImmediate as yieldTask} from 'node:timers/promises';
import {parentPort,workerData,isMainThread} from 'node:worker_threads';
import fs from 'node:fs';
const pi=Math.PI,A=pi/180,B=5*pi/180,P=pi/2;
const confs=[[8.603785,5.046662,1.273265],[20.651848,22.450191,2.604845],[21.165997,13.359929,3.498490],[17.74,11.09,2.89]]; // illustrative manual gains, not approved sources
const nodes=[-.8611363115940526,-.3399810435848563,.3399810435848563,.8611363115940526],weights=[.34785484513745385,.6521451548625461,.6521451548625461,.34785484513745385];
const ev=(p,q)=>p.reduceRight((a,c)=>a*q+c,0),coef=(x,y,v,w,h)=>[x,h*v,3*(y-x)-2*h*v-h*w,-2*(y-x)+h*v+h*w];
class Sum{constructor(){this.s=0;this.c=0}add(x){if(!Number.isFinite(x))throw Error('NONFINITE');let t=this.s+x;this.c+=Math.abs(this.s)>=Math.abs(x)?(this.s-t)+x:(x-t)+this.s;this.s=t}get v(){return this.s+this.c}}
function gl(f,l,r,h){let s=new Sum,half=(r-l)/2,mid=l+half;if(r===l)return 0;for(let i=0;i<4;i++){let q=mid+half*nodes[i];if(!(q>l&&q<r))throw Error('COLLAPSED_NODE');s.add(weights[i]*f(q))}return h*half*s.v}
function roots(p,h,derivative=false,level=0,event=false){let z=solve({co:p,dt:h,timeTol:event?1e-10:1e-9,resTol:event?1e-9:1e-10*Math.max(1,...p.map(Math.abs)),derivative,level});if(!['ALL','NONE','FINITE'].includes(z.kind))throw Error(z.reason);return z.roots}
function absint(p,h,w,rr){let pts=[0,...rr.map(x=>x.representativeQ).filter(q=>q>0&&q<1),1],s=new Sum;for(let i=0;i+1<pts.length;i++)s.add(gl(q=>Math.abs(ev(p,q))*w(q),pts[i],pts[i+1],h));let maxval=p.reduce((s,x)=>up(s+Math.abs(x)),0),err=rr.reduce((s,x)=>x.hiQ>x.loQ?up(s+up(up(up(2*up(x.hiQ-x.loQ))*h)*maxval)):s,0);return [s.v,err]}
function dwell(end,start,suf){if(!suf)return {status:'NOT',elapsed:null};let b=new Budget,C=context(b),D=b.sub(b.from(end),b.from(.5)),l,h;if(suf.edge!==undefined){l=h=b.from(suf.edge)}else{let t=b.from(suf.t),dt=b.from(suf.dt);l=b.plus(t,b.times(dt,b.from(suf.lo)));h=b.plus(t,b.times(dt,b.from(suf.hi)));if(b.cmp(l,D)<=0&&b.cmp(h,D)>0){let q=b.over(b.sub(D,t),dt);let equal=suf.polys?.some(([co,level])=>{let p=co.map(x=>b.from(x));p[0]=b.sub(p[0],b.from(level));p=C.trim(p);return p.length>0&&!C.ev(p,q)[0]});if(equal)l=h=D;}}
 if(b.cmp(h,D)<=0)return {status:'YES',elapsed:(suf.edge??(suf.t+suf.dt*suf.rep))-start};if(b.cmp(l,D)>0)return {status:'NOT',elapsed:null};return {status:'UNAVAILABLE',elapsed:null}}
function dwellChecks(){let x=[dwell(8,2.75,{edge:7.5}),dwell(8,2.75,{edge:7.500000000000001}),dwell(8,2.75,{edge:7.499999999999999}),dwell(8,2.75,{t:7,dt:1.5,lo:.3333333333333333,hi:.33333333333333337,rep:1/3,polys:[[[-1,3],0]]}),dwell(8,2.75,{t:7,dt:1.5,lo:.3333333333333333,hi:.33333333333333337,rep:1/3,polys:[[[-1,3.000000000000001],0]]}),dwell(8,2.75,null)];let e=['YES','NOT','YES','YES','UNAVAILABLE','NOT'];if(x.some((v,i)=>v.status!==e[i]))throw Error(JSON.stringify(x));return x.map(v=>v.status)}
const rk=(x,w,h,u,d,I,G)=>{let f=(x,w)=>[w,(G*Math.sin(x)-.08*w+u+d)/I],k1=f(x,w),k2=f(x+h*k1[0]/2,w+h*k1[1]/2),k3=f(x+h*k2[0]/2,w+h*k2[1]/2),k4=f(x+h*k3[0],w+h*k3[1]),y=x+h*(k1[0]+2*k2[0]+2*k3[0]+k4[0])/6,z=w+h*(k1[1]+2*k2[1]+2*k3[1]+k4[1])/6;return [y,z,k1,f(y,z)]};
class Window{constructor(a,b){this.a=a;this.b=b;this.s=Object.fromEntries(['iae','ise','itae','w2','band','torque2','clip','limit','wa','wabs','wd','loss','bandError','iaeError','itaeError','workError'].map(k=>[k,new Sum]));this.peak=0;this.raw=0;this.app=0;this.suffix=null;this.count=0;this.bandOK=true;this.start=null;this.end=null;this.maxPeakError=0;this.previousInside=null}
 add(t,te,h,ct,cw,x0,x1,u,raw,d,band,rt,rw,rs){if(t<this.a||te>this.b)return;this.count++;let S=this.s;this.start??=x0;this.end=x1;let delta=te-t;let [ia,eia]=absint(ct,h,()=>1,rt),[it,eit]=absint(ct,h,q=>t-this.a+h*q,rt),[wa,eaw]=absint(cw,h,()=>Math.abs(u),rw);S.iae.add(ia);if(eia>0)S.iaeError.s=up(S.iaeError.s+eia);S.itae.add(it);if(eit>0)S.itaeError.s=up(S.itaeError.s+up(eit*(this.b-this.a)));S.ise.add(gl(q=>ev(ct,q)**2,0,1,h));let w2=gl(q=>ev(cw,q)**2,0,1,h);S.w2.add(w2);S.loss.add(.08*w2);let wi=gl(q=>ev(cw,q),0,1,h);S.wa.add(u*wi);S.wabs.add(wa);if(eaw>0)S.workError.s=up(S.workError.s+up(eaw*Math.abs(u)));S.wd.add(d*wi);this.peak=Math.max(this.peak,Math.abs(x0[0]),Math.abs(x1[0]),Math.abs(ev(ct,1)),...rs.map(r=>Math.abs(ev(ct,r.representativeQ))));this.maxPeakError=Math.max(this.maxPeakError,...rs.map(r=>(Math.abs(ct[1])+2*Math.abs(ct[2])+3*Math.abs(ct[3]))*(r.hiQ-r.loQ)));let inband=x=>Math.abs(x[0])<=A&&Math.abs(x[1])<=B;
 if(band.kind!=='VALID'||band.points[0]!==inband(x0)||band.endInside!==inband(x1)||this.previousInside!==null&&this.previousInside!==band.points[0]){this.bandOK=false;this.suffix=null;this.previousInside=null;return}this.previousInside=band.endInside;S.band.add(band.duration);if(band.error>0)S.bandError.s=up(S.bandError.s+band.error);if(!band.endInside){this.suffix=null;return}if(band.suffixAtEdge&&band.suffix===0&&band.points[0]){this.suffix??={edge:t};return}if(band.suffixAtEdge&&band.suffix===1){this.suffix={edge:te};return}this.suffix={t,dt:h,lo:band.suffixBounds[0],hi:band.suffixBounds[1],rep:band.suffix,polys:band.suffixIds.map(i=>[[ct,-A],[ct,A],[cw,-B],[cw,B]][i])}}
 commands(cn,cf){for(let i=0;i<cn.length/18;i++){let r=cn.subarray(i*18,i*18+18),l=Math.max(this.a,r[0]),h=Math.min(this.b,r[1]);if(h<=l)continue;let dt=h-l;this.s.torque2.add(dt*r[13]**2);this.s.clip.add(dt*cf[i*5]);this.s.limit.add(dt*cf[i*5+1]);this.raw=Math.max(this.raw,Math.abs(r[12]));this.app=Math.max(this.app,Math.abs(r[13]))}}
 result(I,G){let v=Object.fromEntries(Object.entries(this.s).map(([k,s])=>[k,s.v])),D=this.b-this.a;let E=x=>I*x[1]**2/2+G*Math.cos(x[0]);let metrics={peak_angle:this.peak,final_angle:this.end[0],final_rate:this.end[1],iae:v.iae,ise:v.ise,itae:v.itae,rms_angle:Math.sqrt(v.ise/D),rms_rate:Math.sqrt(v.w2/D),band_time_fraction:this.bandOK?v.band/D:null,peak_raw_torque:this.raw,peak_applied_torque:this.app,torque_squared_integral:v.torque2,torque_rms:Math.sqrt(v.torque2/D),clipped_duration:v.clip,clipped_fraction:v.clip/D,at_limit_duration:v.limit,actuator_work_signed:v.wa,actuator_work_absolute:v.wabs,disturbance_work_signed:v.wd,damping_loss:v.loss,energy_balance_residual:((E(this.end)-E(this.start))-v.wa)-v.wd+v.loss};if(!Object.values(metrics).every(x=>x===null||Number.isFinite(x)))throw Error('METRIC');let timing=this.bandOK?dwell(this.b,this.a,this.suffix):{status:'UNAVAILABLE',elapsed:null};return {metrics,timing,bounds:{band:v.bandError>0?up(v.bandError/D):0,iae:v.iaeError,itae:v.itaeError,work:v.workError,peak:this.maxPeakError},steps:this.count,bandOK:this.bandOK}}}
let cancelled=false;if(!isMainThread)parentPort.on('message',m=>{if(m==='CANCEL')cancelled=true});
export async function run(hus,{cancelProbe=false,save=false}={}){let start=performance.now(),dt=hus/1e6,N=8000000/hus,I=.318,G=6.1803,lanes=[],retained=[],queries=0,segments=0,simMs=0,analysisMs=0,maxChunkMs=0,bufferBytes=0;for(let j=0;j<4;j++){let g=confs[j],x=8*pi/180,w=0,xi=0,prop=0,u=0,raw=0,arr=new Float64Array(N*14),states=new Float64Array((N+1)*3),cn=new Float64Array(1600*18),cf=new Uint8Array(1600*5);bufferBytes+=arr.byteLength+states.byteLength+cn.byteLength+cf.byteLength;retained.push([arr,states,cn,cf]);if(bufferBytes>32*1048576)throw Error('RESOURCE_LIMIT');let tm=performance.now(),tick=tm;states.set([0,x,w]);for(let k=0;k<N;k++){let t=k*hus,ts=t/1e6,te=(t+hus)/1e6;if(t%5000===0){xi=prop;let p=-g[0]*x,dterm=-g[2]*w;raw=p+xi+dterm;u=Math.max(-12,Math.min(12,raw));let q=-g[1]*x,hold=(raw>12&&q>=0)||(raw< -12&&q<=0);if(hold)q=0;prop=xi+.005*q;let c=t/5000;cn.set([ts,(t+5000)/1e6,5000,x,w,-x,...g,p,xi,dterm,raw,u,12,xi,.005*q,prop],c*18);cf.set([Number(Math.abs(raw)>12),Number(Math.abs(u)===12),Number(c!==1599),hold?2:1,1],c*5)}let d=t>=2500000&&t<2750000?1.5:0,[y,z,f0,f1]=rk(x,w,dt,u,d,I,G);arr.set([ts,te,dt,1,x,w,y,z,...f0,...f1,Math.floor(t/5000),d],k*14);states.set([te,y,z],(k+1)*3);x=y;w=z;if((k+1)%128===0){maxChunkMs=Math.max(maxChunkMs,performance.now()-tick);await yieldTask();tick=performance.now();if(cancelled)return {cancelled:true,phase:'SIMULATE',segments:k+1,completedLanes:lanes.length}}}simMs+=performance.now()-tm;
 if(cancelProbe&&j===0){parentPort.postMessage({type:'ANALYZE_READY'});await yieldTask()}
 let windows=[new Window(0,8),new Window(0,2.5),new Window(2.75,8)];tm=performance.now();tick=tm;for(let k=0;k<N;k++){let [t,te,h,q,x,w,y,z,v0,a0,v1,a1,ci,d]=arr.subarray(k*14,k*14+14),ct=coef(x,y,v0,v1,h),cw=coef(w,z,a0,a1,h),raw=cn[ci*18+12],u=cn[ci*18+13];if(roots(ct,h,false,P,true).length||roots(ct,h,false,-P,true).length)throw Error('EVENT_FIXTURE_NOT_FULL_HORIZON');let part=partition(ct,cw,h,0,1,A,B,{tight:true}),rt=roots(ct,h),rw=roots(cw,h),rs=roots(ct,h,true);queries+=9;segments++;for(let W of windows)W.add(t,te,h,ct,cw,[x,w],[y,z],u,raw,d,part,rt,rw,rs);if((k+1)%128===0){maxChunkMs=Math.max(maxChunkMs,performance.now()-tick);await yieldTask();tick=performance.now();if(cancelled)return {cancelled:true,phase:'ANALYZE',acceptedPhysicalSteps:N,physicalReason:'HORIZON_REACHED',analysisStatus:'INCOMPLETE',analyzedSegments:k+1,completedLanes:lanes.length}}}analysisMs+=performance.now()-tm;let out=windows.map(W=>{W.commands(cn,cf);return W.result(I,G)});if(out.some(z=>!z.bandOK||z.timing.status==='UNAVAILABLE'||Object.values(z.bounds).some(x=>x>1e-9)))throw Error('BOUND_OR_ANALYSIS '+JSON.stringify(out.map(z=>({bandOK:z.bandOK,timing:z.timing,bounds:z.bounds}))));lanes.push(out);if(save&&j===0){fs.writeFileSync(`trace-${hus}.bin`,Buffer.from(arr.buffer));fs.writeFileSync(`commands-${hus}.bin`,Buffer.from(cn.buffer))}}
 return {hus,lanes,queries,segments,bufferBytes,simMs,analysisMs,elapsedMs:performance.now()-start,maxChunkMs}}
if(!isMainThread){let r=await run(workerData.hus,{cancelProbe:workerData.cancelProbe});parentPort.postMessage({type:'TERMINAL',result:r});parentPort.close()}
else if(process.argv[2]==='bench'){let result={node:process.version,dwell:dwellChecks(),runs:[]};for(let h of [1000,250])result.runs.push(await run(h,{save:true}));console.log(JSON.stringify(result,null,2))}
```

<!-- V09_SCRATCH: oracle.py -->
```python
import numpy as np,json,math
from numpy.polynomial.polynomial import polyroots,polyval,polyint,polyder
from math import fsum
A=math.pi/180;B=5*math.pi/180
r=json.load(open('analysis_results.json')); errors={}; timingChecks=0
for run in r['runs']:
 h=run['hus']; s=np.fromfile(f'trace-{h}.bin',dtype='<f8').reshape(-1,14);cmd=np.fromfile(f'commands-{h}.bin',dtype='<f8').reshape(-1,18)
 def coeff(x,y,v,w,dt):return np.column_stack([x,dt*v,3*(y-x)-2*dt*v-dt*w,-2*(y-x)+dt*v+dt*w])
 ct=coeff(s[:,4],s[:,6],s[:,8],s[:,10],s[:,2]);cw=coeff(s[:,5],s[:,7],s[:,9],s[:,11],s[:,2]);u=cmd[s[:,12].astype(int),13];d=s[:,13];dt=s[:,2]
 def roots(p,level=0):
  q=p.copy();q[0]-=level
  if abs(q[0])>sum(abs(q[1:])):return []
  q=np.trim_zeros(q,'b')
  if len(q)<2:return []
  return sorted(float(z.real) for z in polyroots(q) if abs(z.imag)<1e-10 and 0<z.real<1)
 def integral(c):return sum(c[:,j]/(j+1) for j in range(c.shape[1]))
 def square(c):return sum(c[:,i]*c[:,j]/(i+j+1) for i in range(4) for j in range(4))
 def piece(p,t,hh):
  rs=roots(p); v=polyint(p);vq=polyint(np.r_[0,p]); vals=[0,*rs,1];a=b=0.
  for l,q in zip(vals,vals[1:]):
   sign=1 if polyval((l+q)/2,p)>=0 else -1
   aa=sign*(polyval(q,v)-polyval(l,v));bb=sign*(polyval(q,vq)-polyval(l,vq));a+=aa;b+=t*aa+hh*bb
  return a*hh,b*hh
 ia=np.zeros(len(s));it=np.zeros(len(s));aw=np.zeros(len(s));band=np.zeros(len(s));entry=np.full(len(s),np.nan);peak=np.maximum(np.abs(s[:,4]),np.abs(s[:,6]));peak=np.maximum(peak,np.abs(np.sum(ct,axis=1)))
 for k in range(len(s)):
  ia[k],it[k]=piece(ct[k],s[k,0],dt[k]);aw[k]=abs(u[k])*piece(cw[k],0,dt[k])[0]
  for q in roots(polyder(ct[k])):peak[k]=max(peak[k],abs(polyval(q,ct[k])))
  rs=sorted(set([0.,1.,*roots(ct[k],A),*roots(ct[k],-A),*roots(cw[k],B),*roots(cw[k],-B)]));inside=lambda q:abs(polyval(q,ct[k]))<=A and abs(polyval(q,cw[k]))<=B
  suffix=None
  for l,q in zip(rs,rs[1:]):
   if inside((l+q)/2):
    band[k]+=(q-l)*dt[k]
    if suffix is None:suffix=l
   else:suffix=None
  if abs(s[k,6])<=A and abs(s[k,7])<=B:entry[k]=1 if suffix is None else suffix
 wi=integral(cw)*dt;ise=square(ct)*dt;ws=square(cw)*dt
 for ix,(a,b) in enumerate([(0,8),(0,2.5),(2.75,8)]):
  use=(s[:,0]>=a)&(s[:,1]<=b);p=s[use];D=b-a;f=lambda v:fsum(v[use]);c=cmd[(cmd[:,0]<b)&(cmd[:,1]>a)];dur=np.minimum(c[:,1],b)-np.maximum(c[:,0],a);sq=fsum(dur*c[:,13]**2);clip=fsum(dur*(abs(c[:,12])>12));limit=fsum(dur*(abs(c[:,13])==12));wa=f(u*wi);wd=f(d*wi);loss=.08*f(ws);E=lambda x,w:.318*w*w/2+6.1803*math.cos(x)
  ref=dict(peak_angle=max(peak[use]),final_angle=p[-1,6],final_rate=p[-1,7],iae=f(ia),ise=f(ise),itae=f(it-a*ia),rms_angle=math.sqrt(f(ise)/D),rms_rate=math.sqrt(f(ws)/D),band_time_fraction=f(band)/D,peak_raw_torque=max(abs(c[:,12])),peak_applied_torque=max(abs(c[:,13])),torque_squared_integral=sq,torque_rms=math.sqrt(sq/D),clipped_duration=clip,clipped_fraction=clip/D,at_limit_duration=limit,actuator_work_signed=wa,actuator_work_absolute=f(aw),disturbance_work_signed=wd,damping_loss=loss,energy_balance_residual=((E(p[-1,6],p[-1,7])-E(p[0,4],p[0,5]))-wa)-wd+loss)
  cand=run['lanes'][0][ix];
  for k,v in ref.items():
   err=abs(cand['metrics'][k]-v);errors[k]=max(errors.get(k,0),err);assert err<=max(1e-9,1e-8*abs(v)),(h,ix,k,err)
  indices=np.where(use)[0];L=None
  for k in indices[::-1]:
   if np.isnan(entry[k]):break
   L=s[k,0]+entry[k]*dt[k]
   if entry[k]>0:break
  expect='YES' if L is not None and b-L>=.5 else 'NOT';assert cand['timing']['status']==expect;timingChecks+=1
print(json.dumps(dict(metricsCompared=2*3*21,timingChecks=timingChecks,maxAbsByMetric=errors,maxAbs=max(errors.values())),indent=2))
```

## 18. v0.10 partial-terminal/off-grid overlap feasibility and test binding

Use §10.1–10.3 and §17 unchanged. EXP-T08 additionally tests no overlap, partial qEnd and both interior window endpoints, exact shared boundaries, and positive interval with collapsed quadrature nodes. In a dependency-specific failure, leave independently resolved metrics intact. EXP-T11/T17 require accumulated uncertainty checked against the actual declared metric tolerance, even for a partial final overlap; test exact membership and no false dwell at a cutoff. Existing thresholds retained.

Executed scratch checks: 120 synthetic dyadic dense-polynomial overlaps, 1,320 independent exact rational antiderivative comparisons (11 quantities per fixture), maximum absolute discrepancy 1.0842021724855044e-19 in tested SI quantities; 120 partition calls returned VALID (not independently checked for band measure here). One zero-overlap skipped; one positive one-ULP interval returned unavailable because GL4 nodes collapsed. Synthetic polynomials are not physically qualified pendulum trajectories. The candidate uses prior bounded root/partition helpers and a small independent overlap kernel; it is not the production metric engine and does not yet prove stored endpoint membership, exact aggregate uncertainty or real physical partial-event acceptance.

Reproduce: extract v0.9 root.mjs and partition.mjs with the §17.3 helper, then save the following two blocks as `partial.mjs` and `partial.py` in the same temporary directory; run `python partial.py`. No new maintained repository paths.

<!-- V010_SCRATCH: partial.mjs -->
```javascript
import fs from 'node:fs';
import {partition} from './partition.mjs';
import {solve} from './root.mjs';
const n=[-.8611363115940526,-.3399810435848563,.3399810435848563,.8611363115940526], w=[.34785484513745385,.6521451548625461,.6521451548625461,.34785484513745385];
const ev=(p,q)=>p.reduceRight((a,b)=>a*q+b,0);
function gl(f,l,r,h){if(l===r)return 0;const d=(r-l)/2,m=l+d;let s=0,c=0;for(let i=0;i<4;i++){let q=m+d*n[i];if(!(q>l&&q<r))throw Error('COLLAPSED_NODE');let x=w[i]*f(q),t=s+x;c+=Math.abs(s)>=Math.abs(x)?(s-t)+x:(x-t)+s;s=t}return h*d*(s+c)}
function split(p,lo,hi,h){let r=solve({co:p,lo,hi,dt:h,timeTol:1e-9,resTol:1e-10});if(!['ALL','NONE','FINITE'].includes(r.kind))throw Error('ROOT_UNAVAILABLE');return [lo,...r.roots.map(x=>x.representativeQ).filter(q=>q>lo&&q<hi),hi]}
function abs(p,lo,hi,h,f){const s=split(p,lo,hi,h);return s.slice(1).reduce((v,r,i)=>v+gl(q=>Math.abs(ev(p,q))*f(q),s[i],r,h),0)}
function calc(x){let {t,h,qEnd,a,b,ct,cw,u,d,alpha,beta}=x,te=t+h*qEnd,l=Math.max(t,a),r=Math.min(te,b);if(r<=l)return {kind:'EMPTY'};let lo=l===t?0:(l-t)/h,hi=r===te?qEnd:(r-t)/h;if(!(lo>=0&&hi<=qEnd&&hi>lo))return {kind:'UNAVAILABLE'};try{let p=partition(ct,cw,h,lo,hi,alpha,beta,{tight:true}),v=gl(q=>ev(cw,q),lo,hi,h),w2=gl(q=>ev(cw,q)**2,lo,hi,h);return {kind:'VALID',lo,hi,band:p.kind==='VALID'?p.duration:null,iae:abs(ct,lo,hi,h,()=>1),ise:gl(q=>ev(ct,q)**2,lo,hi,h),itae:abs(ct,lo,hi,h,q=>t-a+h*q),w2,wa:u*v,abswork:u===0?0:abs(cw,lo,hi,h,()=>Math.abs(u)),wd:d*v,loss:.08*w2,torque2:(r-l)*u*u,final:ev(ct,hi),rate:ev(cw,hi)} }catch(e){return {kind:'UNAVAILABLE',reason:e.message}}}
let data=JSON.parse(fs.readFileSync(0,'utf8'));console.log(JSON.stringify(data.map(calc)))
```

<!-- V010_SCRATCH: partial.py -->
```python
import json,subprocess,random,math
from fractions import Fraction as F
from pathlib import Path
rng=random.Random(10311)
# Synthetic dense polynomials with dyadic roots: independent exact rational antiderivatives.
def mult(a,b):
    c=[F(0)]*(len(a)+len(b)-1)
    for i,x in enumerate(a):
        for j,y in enumerate(b):c[i+j]+=x*y
    return c
def ev(p,q):
    r=F(0)
    for v in p[::-1]:r=r*q+v
    return r
def integ(p,l,r):return sum(v*(r**(i+1)-l**(i+1))/(i+1) for i,v in enumerate(p))
def absint(p,rr,l,r,w):
    s=[l]+sorted(set(x for x in rr if l<x<r))+[r]
    return sum((1 if ev(p,(a+b)/2)>=0 else -1)*integ(mult(p,w),a,b) for a,b in zip(s,s[1:]))
def poly(rr):
    a=[F(1)]
    for r in rr:a=mult(a,[-r,F(1)])
    return a
cases=[]; expected=[]
for i in range(120):
    t=F(5,2);h=F(1,1024);qe=rng.choice([F(3,8),F(5,8),F(7,8),F(1)])
    lo=rng.choice([F(0),qe/4,qe/2]);hi=rng.choice([qe,(lo+qe)/2]); a=t+h*lo;b=t+h*hi
    r1=[F(rng.randrange(0,9),8) for _ in range(1+i%3)];r2=[F(rng.randrange(0,9),8) for _ in range(1+(i+1)%3)]
    ct=poly(r1);cw=poly(r2);u=F(rng.randrange(-4,5));d=F(rng.randrange(-3,4));alpha=F(1,2);beta=F(1,2)
    x=dict(t=t,h=h,qEnd=qe,a=a,b=b,ct=ct,cw=cw,u=u,d=d,alpha=alpha,beta=beta);cases.append({k:list(map(float,v)) if isinstance(v,list) else float(v) for k,v in x.items()})
    v=integ(cw,lo,hi)*h;w2=integ(mult(cw,cw),lo,hi)*h
    expected.append(dict(iae=h*absint(ct,r1,lo,hi,[F(1)]),ise=h*integ(mult(ct,ct),lo,hi),itae=h*absint(ct,r1,lo,hi,[t-a,h]),w2=w2,wa=u*v,abswork=h*abs(u)*absint(cw,r2,lo,hi,[F(1)]),wd=d*v,loss=F.from_float(.08)*w2,torque2=h*(hi-lo)*u*u,final=ev(ct,hi),rate=ev(cw,hi)))
# No overlap and collapsed binary64 interior quadrature nodes (positive but one ULP wide).
cases += [dict(t=0,h=1,qEnd=.5,a=.5,b=.75,ct=[1],cw=[1],u=1,d=0,alpha=.5,beta=.5),dict(t=0,h=1,qEnd=1,a=.5,b=math.nextafter(.5,1),ct=[1],cw=[1],u=1,d=0,alpha=.5,beta=.5)]
out=json.loads(subprocess.check_output(['node',str(Path(__file__).with_name('partial.mjs'))],input=json.dumps(cases).encode()))
maxerr=0
for i,(r,e) in enumerate(zip(out,expected)):
    assert r['kind']=='VALID',(i,r)
    for k,v in e.items():
        z=abs(r[k]-float(v));maxerr=max(maxerr,z);assert z<=1e-10,(i,k,r[k],float(v))
assert out[-2]['kind']=='EMPTY' and out[-1]['kind']=='UNAVAILABLE',out[-2:]
print(json.dumps({'positive_overlaps':len(expected),'scalar_comparisons':len(expected)*len(expected[0]),'max_absolute_difference':maxerr,'empty_and_collapsed':2,'band_valid':sum(r.get('band') is not None for r in out[:-2])},indent=2))
```

