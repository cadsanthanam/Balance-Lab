# BL-SSOT-00 — Master Governance and Product Definition

**Product:** Balance Lab — Intelligent Control Engineering Virtual Laboratory  
**Issue:** v0.9.0 | 29 November 2026  
**Status:** v0.11 pre-adoption candidate; G0 OPEN; not adopted; production qualification NOT_RUN
**Owner:** product and engineering governance  
**Scope:** browser-based simulation and educational/research experimentation; no physical actuation authorization

**Integrated authority note:** Current candidate v0.11; exact member identities in the master checklist govern the set. SSOT-01–06 remain byte-identical to v0.10, and their package-level header references describe that retained lineage. Previous revision records and source identities describe historical inputs. Current owner bindings and remaining G0 items are in this issue and the accompanying master checklist. No older owner overrides this suite.

## 0. How this document is used

This document defines the product boundary, responsibility allocation, cross-domain invariants, evidence rules and qualification gates. It is the governing document for BL-SSOT-01 through BL-SSOT-07. The companion `BL_MASTER_BUILD_CHECKLIST.md` is the sole derived execution/traceability/acceptance ledger; `BL_FILE_BUILD_MANIFEST.csv` is its machine-readable repository inventory. Neither creates requirements. The v0.6 lean package and eight individually hardened owner files are immutable historical parents. The current v0.11 package is the single integrated candidate, not an adopted baseline. Use the eight files and two derived planning artifacts together; do not mix any earlier revisions. Original archives remain privately archived, not required implementation inputs. Requirements with `BL00-Rnnn` identifiers are proposed normative obligations, effective upon adoption. SHALL is mandatory, SHOULD is recommended and MAY is optional. The owner specifications must make all implementation-critical decisions explicit before implementation authorization. A proposed approach, an audit recommendation and a passed test are three different things.

This issue does not adopt the accompanying specifications, authorize production coding, certify an OEM product or qualify a physical model or AI system. It defines the gates by which those claims may later be evaluated. Nothing in it changes the delivered prototype. Sections 2–7 and 10–14 define governance requirements and their operational interpretation; historical results, source records and change summaries are informative. When a domain owner defines an exact equation, field, range, threshold or test, that definition remains authoritative within its domain subject to the master invariants. Conflicts are blockers, not instructions to guess which value to use.

## 1. Source basis and current baseline

The following exact archives were reopened during v0.1.0 authoring and their archive/member integrity was rechecked for v0.2.0. Both pass ZIP CRC checks. The deployment SHA-256 matches the value in the PID audit. The deployment's HTML, README, training script and model metadata, together with the audit report, independent qualification script and execution log, were examined. The master is grounded in these records; the old experiments were not rerun for v0.2.0 or v0.4.0. For v0.4.0 the exact v0.6 ZIP was reopened, its CRC and published SHA-256 verified, and the two historical archive hashes independently recomputed. These checks establish source identity, not scientific validity. Results in this section are historical evidence of the baseline, not results for a successor.

| Source | SHA-256 | Authority |
|---|---|---|
| Balance_Lab_Deploy.zip | `8a73b1876f1363f6d85a79c884cd252fd42e7d3606428d7dc25bddfd0951483a` | Historical implementation; not normative |
| Balance_Lab_PID_Audit.zip | `36afd287d361e8f9f7bf6f1372fdfc3738f1f8f890d47b7ad56973b374b8522a` | Historical audit evidence and proposed repairs; not successor qualification |

Deployment contents: `index.html`, `README.md`, `train.py`, `model.json`. Audit contents: `PID_Audit.md`, `qualify.py`, `results.json`, `run.log`. Preserve both archives unchanged. Individual file hashes are in the archived v0.5 source manifest (source archive hashes in SSOT-00; not an implementation dependency).

### 1.1 What exists

- A self-contained static browser experiment with three PID comparators, nonlinear RK4 simulation, animation/replay, plots and CSV export.
- An ideal, torque-actuated, fixed-pivot uniform rigid rod plus point payload. This is not the full dynamics of a wheeled vehicle.
- Baseline parameters: rod mass 1 kg, length 0.6 m, gravity 9.81 m/s², viscous coefficient 0.08 N·m·s/rad; payload range 0–0.8 kg, position 0.3–0.6 m; tilt input 0–25 degrees; disturbance magnitude 0–5 N·m; torque cap 2–20 N·m. Eight-second horizon, 5 ms control and integration step, pulse 2.50–2.75 s, termination at sampled absolute tilt ≥ 90 degrees. These are teaching choices, not measured hardware properties. Successor limits and additional options belong to SSOT-01/03/04.
- Continuous pole-placement gains used in a sampled PID controller, conditional integration, ideal angular velocity measurement and torque clipping. Three gain sources: nominal fixed, analytical per-run scheduler and pretrained MLP per-run scheduler.
- Synthetic gain target network: 2–16–16–3, tanh hidden layers, L-BFGS training, standardized inputs/outputs, 2,000 training and 500 held-out random samples; seed 73. This is supervised regression, not online learning or reinforcement learning. Model-reported held-out MAE in respective gain units is approximately (0.00655, 0.00427, 0.00112). No independent AI qualification is inferred from these values.

### 1.2 Historical evidence that must not be lost

| Observation | Recorded baseline result | Interpretation |
|---|---|---|
| Nominal gains | 8.7318, 5.1840, 1.2880 in corresponding SI units | Correct continuous design for nominal plant |
| Nonlinear grid | 3,213 scenarios per classical controller | Deterministic grid, not a reliability probability |
| Fixed nominal | 479 threshold failures; 226 completed but unrecovered | Weak sole comparator |
| Analytical scheduled | 465 threshold failures; 0 completed but unrecovered | Not universally successful |
| Midpoint fixed candidate | 465 threshold failures; 0 completed but unrecovered | Stronger simple baseline; not a proven optimum |
| Fixed nominal local stability | boundary near 0.730597 kg at h=0.6 m and Ts=5 ms | Local sampled, unsaturated model only |
| Reference integration | 8 traces; max angle difference 4.12e-6 degrees, max rate difference 1.10e-5 degrees/s | Numerical agreement for those baseline trajectories only |
| Invalid input | negative torque cap accepted by original kernel | Defect, irrespective of GUI slider constraints |

At the recorded 0.55 kg case, recovery times were 4.67 s (nominal), 0.58 s (midpoint fixed), 0.49 s (scheduled) and 0.485 s (ML, historical example). The midpoint comparison is essential evidence against a misleading AI-superiority narrative. The old recovery definition and sampled event/metric semantics must not be silently carried forward. Recompute successor results rather than presenting these numbers as current results.

## 2. Product intent and release boundaries

**BL00-R001 — Product purpose.** The platform SHALL let learners and engineers configure, simulate, analyze, compare and reproduce control experiments. It SHALL explain physical constraints and the difference between controller design, simulation verification and hardware validation. It SHALL not be designed to force AI to win.

**BL00-R002 — Model boundary.** The first release family SHALL retain the ideal fixed-pivot pendulum as its foundational model. The first integrated release shall contain a qualified ideal-state profile and a fair classical/ML comparison. A complete two-wheel robot model, sensor/drive realism, online learning, physical robot connection, multi-body contact and reinforcement-learning control are separately gated extensions, not implicit capabilities. Phase 1 SHALL use ideal sampled angle/rate and instantaneous torque saturation only, as specified by SSOT-01. Nonideal profiles are Phase 2 and remain unavailable until qualified. A later wheeled model must have a new model ID, independent derivation and qualification; it may not simply rename the rod simulation.

**BL00-R003 — User workflows.** Phase 1 SHALL support guided experiments, manual controller workbench, four-controller comparison/analysis and reproducible export. Bounded automated research campaigns are Phase 2; qualification grids run in cloud CI, not the Phase 1 participant UI. The guided flow SHALL remain understandable without knowledge of code or ML training. The advanced flow SHALL expose design settings, validity limits, model assumptions, performance definitions and numerical configuration. Neither flow may alter engineering semantics.

**BL00-R004 — Hosting boundary.** First release SHALL be a static, client-side website, suitable for GitHub Pages or equivalent static hosting. Runtime computation and inference SHALL not require a server, credentials, a paid AI API, external CDN or network after local assets load. A downloadable offline-capable distribution SHALL be provided; SSOT-07 shall define the launch method and test it. No account, multi-tenant SaaS, external telemetry or physical hardware command path is required. Static hosting is a deployment choice, not a claim of enterprise tenancy/security certification.

**BL00-R005 — Research-grade is evidence-based.** Public claims SHALL be restricted to tested model profiles, versions, configurations and stated tolerances. Simulation verification does not establish experimental hardware validity, global nonlinear stability, safety integrity, suitability for physical deployment, peer-reviewed novelty or OEM certification. Those claims require independent appropriate evidence. OEM-grade here means disciplined engineering quality and professional experience; no named OEM or regulatory certification is asserted.

## 2.1 Two-phase release profile (v0.2.0)

The product owner approved proceeding with the two-phase, cloud-only development direction in the conversation on 28 November 2026. This records direction, not adoption of the precise document hash or authorization to code. Requirements below refine the Phase 1 scope while preserving BL00-R001–R018. All other master obligations continue to apply. Phase 2 is a planned extension, not a fully specified or delivered product.

| Capability | Phase 1 — FDP edition (mandatory unless stated) | Phase 2 — research edition (planned) |
|---|---|---|
| Plant | fixed-pivot nonlinear rigid rod and static point payload | separately qualified wheeled robot, cart-pole, DC motor, other plants |
| Control | nominal fixed PID, independently evaluated strong fixed PID, analytical gain scheduling, supervised ML gain prediction; manual tuning; conditional integration and back-calculation | additional classical, adaptive, optimal and learned control |
| Analysis | actual sampled local stability, continuous local analysis where applicable, finite-horizon nonlinear outcome | expanded uncertainty, frequency and nonlinear analysis |
| Experiments | guided PID, variable payload, disturbance, saturation, anti-windup, stability and AI comparison; per-run reproducible exports | interactive parameter campaigns, Monte Carlo, optimisation and system identification |
| Sensors and drives | ideal sampled angle/rate; applied torque limited instantaneously; fixed parameters per run | identified sensor, actuator and friction profiles; changing payload requires new model |
| AI | offline supervised gain surrogate; per-run inference only | independently qualified estimation, RL and other learning |
| UX | guided lab, workbench, theory and comparative results; keyboard/mobile support | advanced research workspace, collaboration if needed |
| Infrastructure | static public website and offline distribution, no account/backend/database | optional services only against explicit requirements |

**BL00-R019 — Phase isolation.** A Phase 1 capability SHALL NOT depend on Phase 2 implementation. Phase 2 extension contracts shall preserve model identity, version and comparability; no speculative feature shall be advertised as implemented. Research campaigns in Phase 1 are qualification tests executed by the build system, not user-facing campaign tooling. The strong fixed comparator must meet predeclared SSOT-02/04 evaluation criteria before its label may say robust. If it does not, the release gate remains open or an explicitly approved scope revision is required.

**BL00-R020 — Cloud-only development.** No local development tools shall be required of the product owner. ChatGPT-generated cumulative packages and/or an authorized GitHub repository are the handoff medium. GitHub Actions (or an approved cloud equivalent) shall execute clean pinned builds and verification; actual hosted URL acceptance is separate. Repository creation, permissions and Pages configuration may require the owner in a web browser. Do not assume connector write permission or claim publication without a verified URL. Keep the archival prototype as fallback, not a qualified successor. The 30 November FDP is a target, not grounds for waiving gates.

**BL00-R021 — Provisional stack.** TypeScript, React, Vite, CSS design tokens, SVG, ECharts, Zod, Web Workers, Node/Vitest/fast-check, Python/NumPy/SciPy/scikit-learn/pytest, Playwright/axe-core, ESLint and GitHub Actions/Pages are the proposed Phase 1 baseline. SSOT-07 selects React useReducer/context; Zustand is not a Phase 1 dependency. Exact versions, compatibility, licensing, lockfile and dependency necessity belong to SSOT-07. No runtime AI API or CDN. Phase 2 may adopt additional packages or services only through scope/change control.

## 3. SSOT ownership map

There are eight owning specifications. Do not create shadow SSOTs. Derived schemas, test plans, fixtures, code and release reports may exist; they must identify their governing requirement IDs and version. No second document shall redefine an owned equation, parameter or metric.

| ID / canonical filename | Owns | Consumes | Required closure artifact within document |
|---|---|---|---|
| 00 `BL_SSOT_00_MASTER_GOVERNANCE.md` | product, scope, invariants, ownership, change control, gates | source records and user direction | approved scope and ownership matrix |
| 01 `BL_SSOT_01_PHYSICAL_SYSTEM.md` | frames, mechanics, physical parameters, units, state, plant equations, sensors, actuators, disturbance meaning, model validity | 00 | independent derivation, model profiles and parameter/invariant tables |
| 02 `BL_SSOT_02_PID_CLASSICAL_CONTROL.md` | control law, exact sampled realization, PID state, tuning, stability, anti-windup, robust fixed benchmark, scheduler | 00, 01 | design equations, controller contracts, numerical reference cases and acceptance tests |
| 03 `BL_SSOT_03_SIMULATION_RUNTIME.md` | numerical integration, discrete scheduling, hold, event localization, faults, deterministic replay, worker execution semantics | 00–02 | step/event order, trace contract and convergence/reference qualification matrix |
| 04 `BL_SSOT_04_EXPERIMENTS_EVIDENCE.md` | protocol, scenarios, comparator fairness, metrics, observation windows, campaign design, export semantics | 00–03 | experiment/metric registry, baseline protocol, golden metric cases and export data dictionary |
| 05 `BL_SSOT_05_AI_LEARNING_CONTROL.md` | dataset design, learning targets, training, inference, domain/uncertainty checks, evaluation, model provenance | 00–04 | model/data card requirements, training protocol, admissibility and closed-loop validation gates |
| 06 `BL_SSOT_06_GUI_UX_PEDAGOGY.md` | user journeys, information hierarchy, screen states, controls, plots, replay, accessibility, lesson content | 00–05 | screen/interaction contracts, design system, accessibility and usability acceptance cases |
| 07 `BL_SSOT_07_ARCHITECTURE_RELEASE.md` | file/module boundaries, schema realization, build stack, dependencies, security/privacy, CI, release/deployment | 00–06 | final file-level build manifest, traceability matrix, test commands, release acceptance protocol |

SSOT-01 and SSOT-02 shall agree on plant/control ports before either is adopted. SSOT-03 and SSOT-04 shall agree on interval/state/metric semantics before integration. SSOT-05 shall use the exact adopted gain-target contract of SSOT-02 and the observation/benchmark contracts of SSOT-01/04. SSOT-07 shall realize, not supersede, the scientific and UX contracts. A cross-domain conflict blocks adoption of the affected requirements until resolved in their owning documents.

### 3.1 Mandatory cross-domain interface inventory

These are logical boundaries, not frozen TypeScript schemas. SSOT-07 assigns concrete names and types after the owning documents close semantics.

| Interface | Semantic owner | Producer → consumer | Required content |
|---|---|---|---|
| IF-01 plant definition | 01 | physical model → control/runtime/AI | model ID/version, physical parameters, state order, units, validity domain |
| IF-02 measurement and actuation | 01 (physical); 02 (controller usage) | sensors/actuator ↔ controller/runtime | timestamps, observation vs truth, available signals, command vs applied torque, limits, validity |
| IF-03 gain design and execution | 02 | gain source → controller/runtime/AI | controller ID, realized state and sample period, gain ordering/units, target design ID, rejection conditions |
| IF-04 run configuration and timing | 03 (execution); 04 (experiment meaning) | experiment → runtime | immutable configuration, seed, initial state, pulse/event schedule, sample/solver parameters, horizon |
| IF-05 trace | 03 | runtime → metrics/UI/export | state samples, held-command intervals, event markers, terminal record, finite/fault semantics |
| IF-06 result/evidence | 04 | metrics/campaign → UI/export | metric IDs, units, windows, status, comparability, run provenance |
| IF-07 learned gain artifact | 05 | training → inference/control | feature schema/order, normalizers, architecture, target/version, weights/hash, bounds, validation and fallback/rejection |
| IF-08 view state | 06 | UI ↔ experiment/replay | draft vs committed config, run identity, cancellation/progress, result focus, accessible representation |

## 4. Engineering invariants

**BL00-R006 — Units and frames.** Internal engineering calculations SHALL use explicitly declared SI units, including radians for angular calculations. UI conversions are presentation-only and must be reversible within declared tolerance. One authoritative coordinate/sign convention shall be owned by SSOT-01. Every field, metric and exported numeric column must carry a defined unit or documented dimensionless meaning. Missing/invalid/non-finite values shall never be silently interpreted as zero.

**BL00-R007 — Truth and measurement.** Plant state, sensor observation, estimated state, requested command and applied actuation SHALL be distinct. Access to exact simulated payload/velocity must be explicitly declared as ideal information. Comparative methods must receive equal observation and actuation information unless the experiment explicitly studies information asymmetry; disclose it in configuration and interpretation. Under the Phase 1 gain-source experiment, the actual plant configuration is known to the experiment assembler, the fixed design sources intentionally do not use the actual payload to select gains, and SCHEDULED and ML receive the same known payload features. This is a declared distinction in gain-selection policy, not an AI-estimated measurement or hidden difference in the physical plant.

**BL00-R008 — Fair comparison.** The nominal fixed controller SHALL remain a teaching comparator, not the sole conventional benchmark. Include a separately designed strong fixed-gain comparator and analytical gain scheduler. All PID gain sources shall use a common execution kernel and common actuator/anti-windup/sensor configuration for like-for-like gain-source comparisons. In the explicit ANTI_WINDUP experiment defined by SSOT-04, only the anti-windup method varies and gain specifications remain identical. In MANUAL_GAINS, only the manual gain triple varies. The comparison-factor contract of SSOT-04 governs permissible variation; no other undeclared exception is allowed. Benchmark design data and evaluation data must be separated before tuning. Do not relabel midpoint design as robust optimization. Declare objective, constraints, parameter envelope and evaluation protocol before results. No claim of AI superiority shall be made solely from surrogate gain error or one nominal/heavy preset.

**BL00-R009 — Dynamics and causality.** The simulation SHALL integrate the declared physical equations, not interpolated or prerecorded responses. Controller sampling, solver steps, disturbance events and rendering clocks must be explicitly separated. Commands held over an interval shall be associated with that interval, not an unexecuted terminal sample. No UI animation may determine numerical time or physics. A run shall use an immutable configuration snapshot and model/controller version.

**BL00-R010 — Stability and outcomes.** Local linear continuous-time, local sampled-data, nonlinear finite-horizon outcome and numerical validity are independent results. A completed horizon shall not mean stable or recovered. A stationary unstable equilibrium with exact zero deviation shall still be classified correctly by stability analysis. A tilt threshold is an experimental termination condition, not necessarily a physical impact or collision. Non-applicable recovery, insufficient observation, not recovered and threshold failure shall be distinguishable; SSOT-03/04 shall specify the exact enums and precedence.

**BL00-R011 — Input and fault handling.** Every computational entry point SHALL validate data types, finiteness, units, domain, bounds and structural compatibility appropriate to its input contract. External, worker, artifact, import and public numerical boundaries enforce the complete applicable validation before accepting inputs. Internal numerical helpers may consume already validated, immutable inputs where their preconditions are explicit and enforced by the caller; each helper shall nevertheless check the intermediate invariants it owns, and propagate failures. An internal helper is not an unvalidated alternative public entry point. Invalid input shall be rejected with an actionable reason before computation. Invariant violations or non-finite values during execution shall terminate as a numerical/engine fault; such results shall not be ranked as physical performance. Resource budgets shall be enforced independently of HTML controls. No silent clamping of invalid configuration, extrapolation or fabricated result; intentional actuator saturation is a physical operation, not input validation.

**BL00-R012 — Numerical integrity.** Solver and reference test selection SHALL be justified by physical equations, discontinuities and the claimed accuracy envelope. RK4 is a valid candidate for the smooth baseline plant; use independent reference integration, step refinement at fixed control period, event tests and conservation/dissipation checks as applicable. A later model that is stiff or has impacts requires separate qualification. Tolerances shall be defined before acceptance tests in the owning SSOT; baseline observed errors are evidence, not automatic successor tolerances.

**BL00-R013 — AI integrity.** Every learned method SHALL have explicit inputs, outputs, training objective, target source, split strategy, domain, inference timing, artifact version and admissibility decision. The existing MLP is a surrogate of continuous pole-placement gains; any change in target, feature schema or physical profile requires compatibility review and retraining or disabling. No hidden gain clipping or fallback without disclosure; use a documented rejection/fallback policy and trace it. Do not label per-run gain selection as continuous online learning. More complex ML, RL or adaptive estimation must be supported by testable research objectives rather than added for branding.

**BL00-R014 — Experimental evidence.** Store enough information to reproduce every run: complete input snapshot, model/controller/algorithm and artifact identifiers, numerical settings, seed where used, execution and metric versions, observation interval and termination reason. Preserve raw state and interval commands, and compute derived metrics from defined data. Export structured, versioned metadata and full precision numeric evidence; display rounding must not alter exports. Failed/censored runs shall not be declared more efficient merely because they ended early. Cross-platform replay equivalence shall be defined using tolerances rather than assumed bitwise identity.

**BL00-R015 — User experience.** The interface SHALL use professional engineering terminology, clear units, explicit model status, accessible legends and data alternatives, keyboard operation, responsive layouts and predictable run/replay/reset/cancel behavior. Separate editable settings from committed results; changes must never silently reinterpret old traces. Avoid purely decorative instrument gauges, fabricated readings and ambiguous status badges. Guided mode and the Phase 1 engineering workbench shall use the same kernels. Phase 2 research workspace functionality is not implied. Target WCAG 2.2 AA for applicable web content, with automated and manual evidence; do not claim conformance from a scan alone.

**BL00-R016 — Architecture.** Physics, controller execution, gain design, inference, integration, metrics, experiments, export and presentation SHALL be independently testable modules with explicit interfaces. No duplicate governing formula in visualisation or training scripts unless generated from the owning definition or cross-checked by a dedicated independent reference. Computational workload must not block interactive controls; SSOT-07 shall define worker/batching strategy and bounded resources. Dependency and toolchain versions must be pinned for reproducible builds. No secrets or tracking in public assets.

**BL00-R017 — Reproducible verification.** Acceptance SHALL require executable tests and evidence, not screenshots or prose alone. Tests must include positive, negative, boundary and adversarial cases, independent reference implementations and full failure counts for planned grids. Expected outcomes must not be derived solely from the implementation under test. A missing required test, unresolved correctness defect or unmet tolerance blocks the affected release capability. All mandatory Phase 1 capabilities remain release requirements even if disabled; disabling one does not permit G4 to pass. A reduction of mandatory scope requires a separately approved scope revision and corresponding requalification. A disabled capability may not be represented as available. Historical reports shall remain immutable.

**BL00-R018 — Change governance.** An adopted requirement shall not be silently weakened, deleted or moved. Each change must record requirement ID, reason, affected interfaces, downstream files/tests, migration/retraining implications and owner decision. The user must explicitly approve any material change of product boundary, benchmark fairness or release quality gate. Build handoffs shall carry one exact cumulative baseline with archive/source hashes and test evidence.

## 5. Scope by qualification stage

Stages are qualification gates, not file-generation dependencies or calendar estimates. G0=S0, G1=S1, G2=S2, G3=S3 and G4=S4; G5/S5 is out of scope. All eight SSOTs must be adopted before generating production files. A dependency-only cloud preflight may resolve toolchain, lock and action pins without application code before G0. After G0, generate and test modules in manifest wave order; an unfinished later-dependent test is BLOCKED, not PASS. G1 local engineering evidence permits runtime implementation, but final G1 strong-comparator acceptance needs the classical campaign in wave 5. G2 core numerical/metric acceptance needs wave 5 and the applicable independent reference tests; G3 adds learned evaluation; G4 adds browser/manual/deployment checks. Cross-gate test definitions are partitioned into subchecks, and a whole test is PASS only after every applicable subcheck passes. No gate requires a later gate to have already passed as a condition for implementing its prerequisites; final release requires all gates PASS against the exact release identity. Section 12 defines the operational lifecycle and invalidation rules. Research derivations and isolated reference calculations may be used during SSOT authoring without treating them as production implementation.

| Stage | Required capability | Excluded claim |
|---|---|---|
| S0 — Specifications | 8 adopted, mutually consistent SSOTs; approved checklist and final file manifest | no production release |
| S1 — Physical and classical kernel | qualified ideal plant, sampled PID, gain design, stability and independent tests | no AI or hardware validation |
| S2 — Numerical and experiment engine | deterministic runs, event handling, metrics, strong fixed/scheduled comparators, replay evidence | no general reliability inference |
| S3 — AI integration | compatible retrained or revalidated surrogate, held-out gain and closed-loop evaluation, clear domain handling | no online learning or guaranteed superiority |
| S4 — Integrated public lab | complete guided/advanced UI, exports, offline distribution, static deployment and regression evidence | no OEM hardware certification |
| S5 — Phase 2 expanded research profiles | separately qualified nonideal sensing/actuation, uncertain-state methods or separate wheeled dynamics | no automatic qualification transfer from ideal model |

The original demonstration may remain an archival artifact; do not publish it as a new qualified version. Public release of the new lab is gated by S4. Optional future work shall not be used to excuse a missing S4 obligation.

## 6. Acceptance criteria for authoring each SSOT

Each domain document SHALL include: identity/version/status and authority; exact source basis and limitations; scope/exclusions; glossary and definitions; requirement IDs with one owner; mathematical derivations or interaction semantics as appropriate; valid parameter/operational domains; interfaces with producer/consumer semantics; failure behavior; validation methodology and acceptance thresholds; reproducible test fixtures or specified independently calculable cases; reference register; open decisions; traceability back to BL00 requirements and historical findings. References must support the precise claim; manufacturer claims and illustrative examples are not peer-reviewed validation. A document is not ready for adoption if an implementation-critical default, units, formula, event order, threshold, dataset split or failure policy is unspecified.

### Gate states

- DRAFT: content may be incomplete, not authoritative.
- REVIEWED: internal contradictions and reference/derivation checks recorded, remaining decisions explicit.
- ADOPTED: the product owner explicitly approves the complete set of eight version/hash identities, with derived planning artifacts, resolved cross-domain contracts and no implementation-blocking unknowns within approved release scope. Individual staged revisions may be REVIEWED candidates but cannot be combined informally with an adopted baseline.
- SUPERSEDED: immutable historical version with successor and reason.

Adoption is not executable verification. Test status is separately recorded as NOT_RUN, PASS, FAIL, BLOCKED or NOT_APPLICABLE (with justified scope). Gate status is OPEN or PASS; a gate remains OPEN if any required constituent check is not PASS, except a predeclared and justified nonapplicable branch of a test. A test that requires a future implementation prerequisite is BLOCKED, not NOT_APPLICABLE. An unrun test is never a pass. Release status is separately governed by SSOT-07 and the build checklist.

## 7. Implementation authority

The eight owner documents in the eventual adopted package specify Phase 1 behavior. The exact integrated v0.11 package is the current reference candidate. It remains unadopted until §12.2 closes and the owner explicitly authorizes the exact identity. The earlier authoring assignments are superseded by the actual owner contracts in SSOT-01–07. The master checklist defines file generation and test execution; it cannot override an owner equation or quality gate. Use the historical prototype and audit only as context; their outputs are never successor acceptance values. Resolve implementation-critical gaps in the owning SSOT before generating the affected file. Phase 2 is outside this release.

## 8. Source and reference policy

The source archives are the historical implementation and audit authority used in this issue. Public references below are inherited from the parent; this governance-only hardening did not reverify their current editions or contents. Technical owners shall complete source-specific verification as part of their revisions. The following public engineering references are starting points for domain research, not blanket compliance evidence:

- Åström, K. J., and Murray, R. M., *Feedback Systems: An Introduction for Scientists and Engineers*, second edition, Princeton University Press: https://press.princeton.edu/books/hardcover/9780691193984/feedback-systems ; companion https://fbswiki.org/ .
- SciPy `place_poles` and `solve_ivp` reference documentation: https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.place_poles.html and https://docs.scipy.org/doc/scipy/reference/generated/scipy.integrate.solve_ivp.html . Pin exact versions when creating reference tools.
- W3C, Web Content Accessibility Guidelines (WCAG) 2.2: https://www.w3.org/TR/WCAG22/ .

Domain authors shall verify primary references and cite relevant sections/equations, distinguish research papers from vendor materials, and preserve source access date and edition. No standards compliance is claimed merely because a standard is cited.

## 9. Decisions recorded for review

| ID | Decision | Reason / status |
|---|---|---|
| D00-01 | Eight owner specifications plus derived build checklist | Proposed; avoids duplication for a focused lab |
| D00-02 | Fixed-pivot model first; separate future wheeled model | Proposed; prevents invalid model substitution |
| D00-03 | Static browser execution and offline distribution | Proposed; consistent with requested public hosting and current prototype |
| D00-04 | Strong classical comparator plus AI and model-based scheduler | Proposed; required by historical benchmark findings |
| D00-05 | Author all SSOTs before production code generation | Explicit user direction; implementation gate not yet open |
| D00-06 | Classical and numerical baseline qualified before AI integration | Proposed; gain targets and evidence must remain consistent |
| D00-07 | No full SimRobot integration in first release | Proposed; separate lab can later integrate through explicitly qualified contracts |
| D00-08 | WCAG 2.2 AA target, no conformance claim until evidence | Proposed; accessibility quality requirement |

Owner specifications now define the physical profile, control realization, target and comparison design, runtime timing, metric definitions, AI protocol, UX and software contracts. Remaining G0 conditions are listed once in the consolidated checklist; a proposal or a document-level check is not adoption. Actual lock resolution and numerical feasibility of the selected production algorithms remain unverified. No decision is implicitly adopted by this master.

### v0.2.0 change record

| Change | Affected IDs | Disposition |
|---|---|---|
| Two release profiles, no participant campaign UI in Phase 1 | R002, R003, R019; S4/S5 | revised scope; no reduction in qualification tests |
| Cloud-only handoff and deployment | R004, R016, R018, R020 | direction approved; permissions and URL unverified |
| Provisional stack | R021 | versions pending SSOT-07 |
| Physical profile narrowed to ideal-state/saturation | R002, IF-01/02 | SSOT-01 candidate; cross-review pending |

All 18 historical requirement IDs retained; R019–R021 added. No historic archive modified. Final adoption still requires exact version/hash and G0 cross-domain closure.

## 10. Current continuation baseline and staged revision authority

Exact parent archive: `Balance_Lab_SSOT_Lean_v0.6.zip`, SHA-256 `ab2d122a1a7e7c679dae696c3a2e2236ffbdd0d7a2c67e5cf2c4d51f4b6c87ed`. Parent SSOT-00 member SHA-256 `ce81ffa93b8ae4f7e92dffa0b4d972f13fa57b30fdbf174965e71a1dafdbf88f`; issue v0.3.0. The parent contains SSOT-01–07 v0.2.0, checklist v0.6.0 and the derived 150-path file inventory. Parent CRC, published archive hash and member identity were verified. The historical v0.4.0 document was an individually staged replacement. The current v0.5.0 owner is part of the integrated v0.7 candidate; exact current identities in the master checklist. The older v0.5 archive remains historical; no predecessor is rewritten.

The earlier two-phase and web/cloud-only direction remains in force as product direction. This revision introduces no new physical system, controller, research campaign UI, infrastructure dependency or qualification waiver. The procedural clarifications below implement existing R001–R021 obligations. They are proposed decisions subject to cross-domain review and owner adoption. A material change requires explicit approval under R018. The Phase 1 definition remains the fixed-pivot laboratory including all mandatory capabilities, not a reduced FDP mock-up.

### 10.1 Hardening workflow and stop conditions (R017, R018)

1. Open and verify the parent archive; record its exact hash. Read the selected owner document in full and inspect applicable producer/consumer clauses and derived inventory/checklist entries. Identify version drift, contradictions, missing numerical or interface definitions, ambiguous failure handling and untestable acceptance. Do not claim a document outside the actual reviewed scope has been qualified.
2. Preserve stable requirement and test identifiers and every valid obligation. Revise the owning clauses directly. Keep mathematical details in the proper owner; if an ambiguity has a downstream effect, record the exact affected owner and decision to reconcile. Do not invent a competing formula in the master.
3. Each hardened document carries an issue, parent identity, scope, limitations and a compact integrated change record. Existing historical assertions remain explicitly historical; no unsupported verification claim is upgraded by editing prose.
4. Use independently derived numerical checks where the owner concerns physics, control, runtime, metrics or AI; use explicit interaction/state and contract checks for UX/architecture. Identify input cases, tolerances and results. If a check is not executed, say NOT_RUN. The review cannot generate an adopted production lock or train a successor merely to create evidence of document completion.
5. The individual hardening series is complete. Deliver any necessary further repair as one cumulative ten-file candidate, not a mixture of owner versions. Keep previous revisions privately archived.
6. At suite closure, update downstream authority headers, references, requirement/test mappings and generation order. Create one lean package of eight owners, one consolidated checklist and one file inventory. An external archive checksum is transport metadata, not an additional authority. Do not add separate audit reports merely to repeat the changes already recorded in owners.
7. G0 remains OPEN until §12.2 is satisfied. File generation is not authorized merely by delivery of the eighth hardened document.

## 11. Normative governance elaboration: product contract and interfaces

The following elaborations belong to SSOT-00. Detailed numerical defaults, field names, controller gains, exact algorithm choices, tolerances and UI layouts remain in their named technical owners. They are not independently redefined here.

### 11.1 Terminology and claim boundaries (R001–R005, R010, R013–R014, R019)

| Term | Required meaning in this product | Prohibited inference |
|---|---|---|
| Model profile | Named mathematical plant plus parameter domain, measurement/actuation assumptions and failure boundary (01) | An animation or visual similarity establishes hardware equivalence |
| Controller realization | Sampled control law, state update, gain interpretation and anti-windup (02) | Every controller using the name PID has identical dynamics |
| Gain source | Method selecting a frozen gain triple for a run (02, 05) | Learned per-run regression is online adaptation |
| Experiment | Immutable shared conditions, declared comparison factor, ordered lanes and versioned analysis definition (04) | A draft edit changes previously computed evidence |
| Lane/run | Independent realization of a controller under one experiment's configuration (03, 04) | A failed lane can be silently dropped from a comparison |
| Local stability | Property of the specified equilibrium, linearization and controller realization with stated assumptions (02) | A finite simulated response establishes asymptotic or global stability |
| Physical outcome | Defined threshold termination or full-horizon completion of a numerically valid simulated trajectory (03, 04) | A threshold event is a hardware collision or a software fault is a physical failure |
| Metric | Defined functional of an accepted trajectory with units, observation window and availability status (04) | A missing quantity equals zero or a censored value is comparable to a full run |
| Verification | Evidence that an implementation or mathematical contract meets specified requirements | Proof that the plant accurately represents a particular physical machine |
| Validation | Evidence of fitness against a declared intended use and reference; hardware validation requires appropriate hardware evidence | Simulation agreement alone establishes physical-world performance |
| Qualification | Recorded satisfaction of specified acceptance criteria for an exact profile and release identity | Broad OEM, regulatory, hardware safety or research novelty certification |
| Release | Owner-approved exact integrated build and associated model, passed applicable gates and verified delivery endpoints | An uploaded ZIP, preview URL, or document approval is a production release |

Application copy, guided theory, plots, exports, README, presentation and deployment descriptions shall use these distinctions consistently. A quantitative claim must name or resolve to the experiment, population/denominator where applicable, units, analysis version, result status and assumptions; for a model comparison identify the actual gain sources and test domain. Illustrations may exist in theory but shall not be labeled or exported as live output. No claim shall transfer from a prior model or profile without an explicit evidence applicability decision. If independent tests disagree with a narrative or expected learning outcome, present the actual result and record the discrepancy rather than altering the numerical output.

### 11.2 Phase 1 workflow acceptance boundaries (R001–R004, R015, R019–R021)

| Mandatory user objective | Observable completion condition | Owning authority | Failure that must remain visible |
|---|---|---|---|
| Enter the lab | Hosted or offline entry opens without account, remote inference or external runtime assets; actual release tests per 07 | 06, 07 | Unsupported browser or startup failure; no false ready indication |
| Understand the experiment | User sees model assumptions, question, controlled and varied variables, units and relevant theory before interpreting the output | 04, 06 | Missing or misleading model/experiment description |
| Configure a run | User selects a supported preset or workbench configuration; exact committed settings are accessible; validation occurs independently of widgets | 01–04, 06, 07 | Invalid or incompatible request with actionable reason; no silent coercion |
| Compare controllers | User can select the prescribed gain-source, manual-gain and anti-windup comparisons under their respective shared conditions | 02, 04, 05, 06 | Unsupported ML profile, invalid gain specification or rejected comparison; no silent lane omission |
| Execute and inspect | Actual numerical traces, stable lane identity, distinct execution/stability/outcome statuses, engineering plots and replay based on accepted states | 02–04, 06 | Numerical fault, cancellation, threshold or unrecovered outcome with the defined diagnostic semantics |
| Interpret the learned method | User can inspect the actual qualified model provenance, known features, predicted gains and limitations; no hidden runtime learning | 02, 05, 06 | Rejected or unqualified artifact cannot masquerade as the analytical controller |
| Recover prior evidence | Draft editing, rejected request or incomplete run cannot silently replace or re-label committed results | 04, 06, 07 | Explicit prior/current/diagnostic state and choice per 06 |
| Export and reproduce | Selected committed data, trace and provenance are exportable and compatible evidence can be validated/replayed per owners | 03, 04, 07 | Invalid/incompatible import, unavailable metric or incomplete evidence clearly identified |
| Use assistive/mobile interaction | Required workflows meet applicable accessibility and device/usability gates, not merely desktop screenshot appearance | 06, 07 | A failed mandatory task or unsupported claimed device remains a release blocker |

Every workflow above is mandatory; this table is an acceptance interpretation of the existing scope, not a new feature inventory. The seven guided experiments, four workspaces, controller modes, lane bounds, numerical profiles, export formats and acceptance thresholds are defined by the owners. No partial phase may claim that the full workflow passed by implementing a static screenshot or mock data. No anonymous participant data, external telemetry or accounts are added in Phase 1. A user's browser may be used for hosting administration; that is not local development.

### 11.3 Authority, interface and identity rules (R006–R016, R018)

Ownership is based on meaning, not file location. SSOT-07 owns wire encoding and software representation; it cannot change an equation or semantic enum assigned elsewhere. SSOT-06 owns presentation and interaction; it cannot redefine physical quantities or perform an alternate simulation. The master owns the following decision rules for all IF-01–08.

| Interface | Producer must establish | Consumer must establish | Cross-review refusal condition |
|---|---|---|---|
| IF-01 | Model profile and version, valid parameters, state ordering, SI units and invariant definitions | Compatibility with exact profile before using equations or gain targets | Unit/frame/state-order or parameter-domain mismatch |
| IF-02 | Timestamped observation and separate requested/applied actuation semantics; availability and limits | Correct observation source, timing and actuator interaction; no truth leakage beyond declared ideal profile | Conflicting sign, saturation owner, measurement time or information access |
| IF-03 | Source identity, realized PID state, gain order/units, sample profile, target and validity | Frozen gains and compatible realization; distinguish rejection from deliberate unstable classical experiment | Incompatible gain design, hidden fallback, or conflation of design failure with physical failure |
| IF-04 | Shared immutable experiment conditions, declared varied factor and timing inputs | Validate the complete request and enforce clock/variation rules before state advances | Inconsistent lane configuration, unsupported profile or ambiguous event schedule |
| IF-05 | Accepted state segments, applied command intervals, markers, termination and diagnostic semantics | Compute/read only accepted trace within its observed domain; no fabricated terminal command | Gap, overlap, invalid timestamps, event/terminal contradiction or unqualified interpolation |
| IF-06 | Metric definition, value/status, units, window, comparability and evidence identity | Respect null/unavailable/censored states, distinguish full and partial results, preserve provenance | Ranking unlike windows or interpreting a missing value as numeric zero |
| IF-07 | Exact learned target/feature/artifact identities, domain, frozen parameters and qualification status | Validate artifact, feature order, sample-period compatibility and inference admissibility before use | Unapproved artifact in public release, mismatched target, leakage or undeclared substitution |
| IF-08 | Draft/committed separation, stable request/result identifiers and permitted view transitions | Respect transaction identity, reject stale responses and preserve committed evidence | A UI action mutates past results, stale worker response overwrites current result, or view silently changes the experiment |

For each interface the producer and consumer must agree on: semantic owner and requirement IDs; producer and consumer roles; schema version, field meaning and shape; units/sign/frame; required/nullability semantics; bounds and finiteness; ordering/timing; identity and ownership; validity/rejection conditions; error and cancellation behavior; permitted transitions; compatibility rule; producer fixture, consumer fixture and integration verification. A field marked not applicable must have an explicit reason in its owning contract; it cannot be omitted accidentally. Actual field names and wire representation must be specified once in 07 and reconciled against these semantic rules. A table of field names alone does not prove interface closure.

No implementation may resolve a conflict by selecting the more convenient interpretation, using a UI default as a numerical invariant, inventing a sentinel or coercing an unsupported profile. Record the conflicting clause IDs in the existing checklist, revise the owning definition, update consumers, and rerun the relevant specification checks before authorizing that baseline. If a conflict concerns the master invariant itself, revise 00 and require owner approval if material.

### 11.4 Input, execution and evidence transaction invariants (R006–R014, R016)

The following are common semantic stages, not alternative wire enum definitions. SSOT-03/04/06/07 specify actual enums, event order, statuses and transfer protocols.

| Stage | Required precondition | Permitted outcome and evidence |
|---|---|---|
| Draft | Editable user inputs, no authoritative result | Draft validity feedback only; previously committed results immutable |
| Request snapshot | Complete canonical validated configuration and explicit lane order/factor | Identity assigned to immutable request; invalid request is rejected before physics |
| Preflight | Model, controller, gain/artifact, numerical settings and resource budgets compatible | Accepted configuration and frozen gains, or structured rejection; rejected request has no physical trajectory |
| Execution | Accepted preflight, validated plant and controller state, declared schedule | State/command trace from actual accepted segments; no future command treated as applied |
| Terminal | Defined horizon/threshold, cancellation or fault with exact owner semantics | Terminal record, validity, observed duration and diagnostic distinction; no fictitious physical outcome |
| Analysis | Evidence sufficient for each metric and window under 04 | Numeric values only when defined, otherwise explicit status/null; unavailable analysis not a zero |
| Commit | Result belongs to active request and passes ownership/integrity checks | Valid result commits atomically; rejected/incomplete result handled by 06; late/stale response cannot replace committed evidence |
| Export/import/replay | Selected committed evidence and compatible version/structure | Full-precision evidence; compatible replay consumes actual stored accepted trace; reproduction recomputes under original compatible versions |

A single experiment may have different terminal outcomes among lanes; identity and trace boundaries must remain distinct. Cancellation, resource-limit, numerical and engine faults cannot be reclassified as threshold failures to make a benchmark denominator appear complete. The exact per-lane and experiment-level precedence rules are owned by 03/04/07. Every status and unavailable metric must be propagated through UI and export without losing information needed for interpretation. Presentation rounding, plot decimation and replay speed do not alter computation or exported evidence.

The parent source contains intentionally distinct comparison sources, and 04 describes which one factor is varied. The independent evaluation of a method shall report all required cases and preserve results even when they contradict the intended demonstration. For an analysis claiming a benefit of ML, identify the analytical target and compare with the strong fixed design and exact scheduler; the neural network approximates a known map in Phase 1. Claiming that it identifies unknown payloads, learns from runtime disturbances or provides a general superiority guarantee would exceed the specified profile.

### 11.5 Canonical evidence hierarchy and lean deliverables (R014, R016–R018, R020)

| Artifact class | Authority / lifecycle |
|---|---|
| Eight adopted owner Markdown documents | Only normative behavior authority; exact bytes versioned and immutable for a frozen baseline |
| Master build checklist and file inventory | Derived planning and acceptance ledger; exact planning snapshots approved at G0; later status/evidence updates are separately versioned, not new behavior authority |
| Generated schemas, types, tests and code | Realizations of the exact owners; discrepancy is defect, not an implicit requirement change |
| Reference fixtures, locked model artifacts, dependency locks, executed reports | Required evidence or build inputs when specified; generated by actual prescribed processes and bound to versions/hashes; not normative substitutes |
| Earlier source releases, reports, prototypes, reference media | Archived evidence only; not active inputs unless an owner explicitly names an exact required source |

The lean specification package is not a directive to delete required executable test evidence, dependency locks or trained model provenance from an implementation repository. A later release must include its mandatory code and evidence artifacts. Do not create extra parallel requirement ledgers, repeated audit prose or manually copied derived matrices. Keep failure evidence and necessary reproducibility inputs in the existing repository structure, with references in the consolidated checklist rather than duplicate reports. Avoid publishing user-supplied reference media, private records or historical backup archives absent explicit permission. Publication licensing, distribution terms and security review remain governed by 07.

## 12. Qualification, adoption and implementation authorization (R005, R017–R021)

### 12.1 Separate states and transitions

| Entity | State | Entry condition | Exit or invalidation rule |
|---|---|---|---|
| Specification | DRAFT | Authoring incomplete | REVIEWED only on recorded scoped review and explicit remaining decisions |
| Specification | REVIEWED | Exact revision read and checked for stated scope; unresolved items identified | ADOPTED only as part of complete G0 approval; further edit creates a new candidate identity |
| Specification | ADOPTED | Complete suite and approval bound to exact bytes | Supersession requires change control and new approval; cannot edit adopted bytes in place |
| Specification | SUPERSEDED | Approved replacement or retired historical issue identified | Historical evidence remains immutable; not active normative authority |
| Test | NOT_RUN | Required definition exists, no matching accepted execution | PASS/FAIL after actual execution; BLOCKED if prerequisites unavailable |
| Test | BLOCKED | Specific unmet prerequisite or inability to execute recorded | Return to NOT_RUN when executable, then execute; cannot imply success |
| Test | FAIL | Actual execution violates a declared criterion or evidence is invalid | Retain failed attempt; correction and matching re-execution required |
| Test | PASS | All mandatory subchecks meet the predeclared criteria for exact matching identities | Becomes NOT_RUN or BLOCKED for affected new identity; historical PASS is retained as historical only |
| Test branch | NOT_APPLICABLE | Owner definition explicitly excludes that branch for this profile, with reason | Not a substitute for failed or unexecuted mandatory work; re-evaluate on scope change |
| Gate | OPEN | One or more required checks not satisfied or explicit approval missing | PASS only if all requirements below are satisfied on matching identities |
| Gate | PASS | Required evidence and approval complete for declared identity | A relevant change or invalid evidence reopens the gate for the new identity |

Subchecks may pass at different implementation waves. A full test is not PASS until every required applicable subcheck is PASS. G0 is a specification/adoption gate; it does not require executing tests of application code not yet authorized. G1–G4 require actual implementation evidence, and their full acceptance may involve checks available in later waves. No partial gate label should be presented as a full gate PASS. Work may progress on prerequisites after G0 where the wave permits; unresolved correctness defects block the affected implementation or integration, not independent prerequisite work.

### 12.2 G0 mandatory closure procedure

Use the existing consolidated checklist, not a new independent ledger. The following checks refine its G0 conditions and are not new domain-test IDs.

| Closure item | Required evidence before G0 PASS | Accountable owner(s) |
|---|---|---|
| G0-a Scope and authority | Exact Phase 1 boundaries, product direction, eight owner files, known exclusions, no contradictory scope statements; explicit approval of proposed material decisions | 00 + product owner |
| G0-b Owner completeness | Each document read in full; all mandatory decisions for Phase 1 fixed, traceable to owner clauses; derivations, assumptions, bounds, rejection and independently testable thresholds explicit where applicable | 01–07 |
| G0-c Interfaces | IF-01–08 producer/consumer closure checked using §11.3; no unresolved field-level ambiguity that changes implementation or scientific results | both endpoints; 07 records concrete realization |
| G0-d Numerical feasibility | Independent authoring checks for prescribed critical algorithms, especially near-boundary/cancellation/repeated-root cases and metric/event semantics; exact limitations recorded; later production acceptance tests remain NOT_RUN | 01–05, 07 |
| G0-e Traceability and inventory | Every owner requirement and test definition has substantive coverage, required code/artifact path and execution prerequisite; mappings reviewed for adequacy, not just identifier presence; no cyclic production prerequisites | 07 + all owners |
| G0-f Dependency-only preflight | Actual resolved supported toolchain, exact versions, peer/transitive compatibility, security/license review, reproducible locks, immutable action references and offline bundling feasibility per 07; no app code authorization inferred | 07 |
| G0-g Owner access and publication | Repository/account permission, publication/disclosure and license choices, target devices and manual acceptance obligations explicitly agreed; private preflight not mistaken for public release | product owner, 06, 07 |
| G0-h Exact adoption | Owner approves exact eight SSOT hashes and initial checklist/inventory snapshots plus resolved build inputs and scope. Store record per 07 at the planned adopted-baseline path; no self-hash | product owner, 00, 07 |
| G0-i Start authorization | Owner expressly authorizes Wave 1 after all earlier items satisfied. Record decision and exact baseline identity; otherwise production code remains locked | product owner |

Review all open items once against the final reconciled suite, not independently mark them complete on each staged document. A material uncertainty affecting phase behavior, correctness, benchmark fairness or feasibility blocks G0. A future implementation test is not itself a G0 blocker if its exact inputs, oracle, expected semantics, tolerances, prerequisites and disposition are specified, and the relevant design feasibility checks are complete. Do not turn an unresolved algorithm choice into a future coding discretion to bypass G0.

### 12.3 Adoption identity and mutable ledger policy

The adoption record planned at `docs/ADOPTED_BASELINE.json` (07 owns its exact schema) binds the exact initial approved source set. It shall identify each of the eight owner paths, declared version and SHA-256 of the exact bytes; the initial checklist and inventory versions/hashes; the adopted dependency/toolchain input identities; scope/profile; approval decision and actor; and the applicable adoption date. The record itself cannot include its own final byte digest. Its bytes can be hashed by an external manifest. The transport ZIP checksum verifies a delivery, not necessarily a unique content identity when re-zipped. A matching filename or version without matching content digest is not sufficient.

Freeze the initial checklist/inventory snapshot used for adoption in immutable repository history or the exact adopted ZIP. Later checklist progress, test evidence references and manifest status updates may be maintained in the existing derived artifacts without retroactively modifying the adopted snapshot. A progress-only update must not change requirement meaning, scope, planned path identity, dependency semantics, test criteria or acceptance obligations; distinguish these from substantive changes. The release manifest binds the actual current source and progress artifact hashes together with the adoption record and immutable initial snapshot identity. The verifier must not compare a deliberately updated progress ledger as if it were the initial frozen bytes; it must instead verify the frozen snapshot and permitted progress changes. If 07 currently assumes exact current-ledger hashes equal initial adoption hashes, reconcile its implementation contract before G0. The exact binding is SSOT-07 §13.2 and the designated progress block of the master checklist; no weakening of hash checks.

Version identifiers and digests serve different purposes: the version expresses the declared revision, the digest identifies exact bytes. Changing one without reconciling the other cannot preserve an exact adoption record. All baseline/member hashes must be computed from actual files using SHA-256, not copied from an unrelated prior revision or predicted before files exist. Use the canonical content identity rules of 07 for runtime objects; raw file digests are distinct from canonical JSON object hashes. The record must not invent an owner signature or approval; an explicit owner statement bound to the identified candidate is the adoption decision, not a general request to continue document work.

### 12.4 Gate dependencies and evidence readiness

| Gate | Evidence that can be generated first | Later evidence needed for complete PASS | Required final disposition |
|---|---|---|---|
| G0 | Hardened owners, exact contracts, dependency-only cloud preflight and independent specification feasibility | Final suite reconciliation, approval and Wave 1 authorization | PASS before production implementation |
| G1 | Physics and PID local derivations, implementation fixtures and exact sampled stability | Required nonlinear strong fixed comparator and remaining interface/UI subchecks | PASS before final release, no unsupported robust label |
| G2 | Runtime scheduling/trace, oracle/convergence and metric fixtures | Full classical campaign and later applicable integration/replay/export subchecks | PASS before final release, no false outcome ranking |
| G3 | Train/validation protocol, freeze, independent evaluation, numerical inference checks | Closed-loop, model approval and applicable browser parity; no release learned feature prior to approved model | PASS before final release |
| G4 | Integrated builds, browser/device/accessibility, security, offline and preview qualification | Actual public endpoint acceptance, release identity, rollback and owner release decision | PASS before promotion as qualified release |

Do not demand G1 full PASS before generating the runtime needed for its nonlinear tests; do not demand G2 full PASS before generating the AI/browser prerequisites of later subchecks. The relevant local mathematical and execution prerequisites must nevertheless be demonstrated before trusting a dependent result. If early tests fail, fix the affected defect rather than continuing as if it passed. G3 is not permission to release a model without applicable integrated parity tests. A private or explicitly authorized non-promoted preview may be used for qualification under 07; it is not a qualified public release. Existing historical prototype may be used as a labeled unqualified fallback at owner discretion; no new claim or production release by exception to G4.

### 12.5 Verification evidence minimum and independence

Each acceptance test definition shall identify exact owner requirement(s), input profile, expected output/behavior or mathematical oracle, tolerances and conditions of applicability, including positive and negative cases where pertinent. Each executed test record shall identify test/subcheck ID, case set version/hash, implementation/build/model/profile identities, command or manual procedure, environment, actual outcome and units, expected criterion, status and relevant evidence reference. For failures include reproducible input and reason. For blocked/not-run checks record the prerequisite or absence of execution, not fabricated values. For manual reviews record the actual reviewer and observed result; no synthetic participant responses. Where required, preserve complete raw test output or independently reproducible evidence and hashes in existing test/release artifacts rather than a narrative-only tick.

Independent mathematical/reference tests shall implement the governing equations or use a separately qualified reference method, not reuse the implementation under test as its own oracle. Shared declared constants and canonical cases are permissible; shared incorrect algorithm implementation defeats independence. For classical and AI comparison sets freeze design and evaluation partitions before measuring results, retain all required cases and failures, and follow 04/05 if a new design requires an independently revised evaluation set. A stochastic test record must identify its random seed and prescribed sample method; deterministic grids are not population-level reliability evidence.

Review coverage at two levels: (1) structural completeness of requirement/test/file links; (2) substantive adequacy, including whether tests can detect incorrect signs, units, ordering, clipping, timing, status, leakage or misleading UI behaviors relevant to the requirement. A test that only asserts existence of a file is not evidence of numerical correctness. A screenshot is not proof that a displayed trajectory is computed. A test of gain prediction error alone is not sufficient AI qualification. SSOT-07 specifies executable test infrastructure; domain owners define criteria and oracle semantics.

## 13. Change and release-control procedure (R005, R014, R016–R021)

### 13.1 Change classification and impact

| Change class | Examples | Required response |
|---|---|---|
| Editorial | Correct typo or wording with no change in normative meaning | New candidate bytes/version; confirm semantic equivalence, update hash references and obtain appropriate baseline approval; no fabricated test rerun |
| Derived progress | Record executed test, update file completion status, bind existing evidence | Update existing ledger and its provenance; preserve frozen planning snapshot; no change to owner behavior |
| Semantic | Change state order, equation, threshold, PID realization, metric window, AI target, validity domain or interaction outcome | Revise owning SSOT and consumers; explicitly identify affected tests, profiles, artifacts, and required requalification before new adoption |
| Build/dependency | Change package version, lock, action, serialization or offline mechanism | 07 review, security/license/compatibility evidence, determine numerical/model/interface impact and rerun affected release checks |
| Product boundary | Remove controller, weaken benchmark, change model, drop support/quality gate, add backend, start Phase 2 | Explicit product-owner approval; revise master and relevant owners; no inherited qualification for changed scope |
| Evidence correction | Discover incorrect fixture, provenance, computation or acceptance interpretation | Preserve old evidence with correction disposition; invalidate affected PASS for the new/current claim, rerun prescribed tests with independent reference as needed |

A change entry shall contain affected IDs and exact old/new revision identity, reason, evidence/source basis, semantic effect, impacted interface producer/consumers, affected file/test IDs, impact on artifact compatibility and ML retraining, required gates to reopen, owner decision, and explicit residual uncertainty. Place the concise record in the owning SSOT for normative change and the existing checklist for execution status. Do not create a duplicate change report. Requirement IDs are stable; if a later change truly retires one, retain its historical trace and explicit approved disposition, never silently reuse it for unrelated behavior.

### 13.2 Minimum requalification map

| Changed owner or artifact | Minimum impact investigation (not a declaration that all other tests are unaffected) |
|---|---|
| 01 model, units or physical domain | 02 gains/stability, 03 dynamics/events, 04 metrics/experiments, 05 feature/target/model, 06 visuals/theory, 07 contracts and release |
| 02 controller state, gain target or sample design | 03 sampled execution, 04 benchmarks/telemetry, 05 target compatibility and retraining, 06 controller analysis, 07 schemas/tests |
| 03 timing, solver, trace or termination | 02 realization compatibility, 04 dense metrics/evidence, 05 closed-loop acceptance, 06 replay, 07 export/import/workers |
| 04 metric, case set or benchmark criterion | 02 robust benchmark label, 05 learning qualification, 06 result interpretation, 07 evidence/exports and tests |
| 05 trained target, features or weights | 02/04 compatibility, 03 integration preflight, 06 provenance/explanation, 07 artifact/release and browser parity |
| 06 UX or interaction | 03/04/07 status and trace identity, accessibility/usability, UI regression and no scientific semantics drift |
| 07 stack, schema, worker or build | Every affected contract, numerical parity, model identity, security, offline/hosted parity and release regression |
| 00 scope, gate or governance | All affected owners, derived inventory, test coverage and owner approval |

Determine affected tests from actual contract dependencies, not solely file names. If a boundary change alters results, invalidate the affected numerical evidence even if the interface compiles. A changed learned target, feature schema or physical profile triggers compatibility review and retraining or disabling under R013; disabling mandatory ML does not pass the complete Phase 1 release. A new release must bind its actual engine and learned model identities to the evaluated evidence. Old experiment imports remain subject to version compatibility rules, not retroactive reinterpretation.

### 13.3 Wave handoff and deployment authority

After G0, generate and verify files in the adopted inventory's dependency-aware waves. For each wave record exact source identity, files added/modified, mapped requirements, actual executed checks and failures, pending later-dependent checks, and next permitted work. Provide a single cumulative source archive or authorized repository revision and external checksum rather than a set of ambiguous patch-only files. A wave may be incomplete with explicit blockers; it cannot be described as deployable unless its actual build and applicable acceptance have been tested. Do not generate placeholder tests or fake locks/models to satisfy a filename. Cloud preflight and CI may be conducted through authorized tooling; credentials remain outside public assets. The product owner need not install development tools. If access or execution is unavailable, report it as a blocker, not as completed work.

Only 07 defines the concrete deployment mechanism, supported browsers/devices, security requirements, release packaging and rollback. Release evidence must correspond to the actual build and model served at the tested endpoint and offline artifact; a test of a different bundle is not acceptance. A staged public URL may only be shared as an explicitly authorized qualification preview, not promoted as the passed lab. A confirmed deployment is distinct from an inferred URL pattern. If a release fails, preserve any previous qualified release; do not claim a rollback target exists when none has been qualified.

## 14. Integrated hardening record and remaining reconciliation

This is the only change record for the SSOT-00 v0.4.0 revision; do not duplicate it into a standalone audit report. All 21 existing requirement identifiers are retained. The detailed elaborations in §§10–13 refine their interpretation rather than create new physics or product features.

| Reviewed area / IDs | Finding in parent | Hardened disposition and affected owner |
|---|---|---|
| R001–R005, R019 | Product boundary broadly correct; terms and user-visible workflow completion underdefined at master level | §11.1–2 defines claim and workflow boundaries; 06/07 reconcile actual acceptance, no feature change |
| R006–R007 | Equal-information phrasing could be read as requiring fixed and scheduled designs to consume identical gain-selection features | Explicit distinction between identical observations and intentional gain-source policy; consistent with 04 R002; 01/02/05/07 confirm |
| R008 | Common anti-windup rule conflicted if read as applying to ANTI_WINDUP study | Restrict equality to gain-source comparison; explicit controlled exceptions from 04; 02/04/06/07 reconcile |
| R009–R010 | Causal and outcome invariants present but transaction boundaries diffuse | §§11.3–4 define obligations and refusal conditions, not competing concrete enums; 03/04/06/07 confirm |
| R011–R012 | All computational entrypoints wording lacked distinction between externally validated ports and internal helper preconditions | Explicit validation inheritance and owned intermediate invariants; numerical algorithm specifics remain 03/07 |
| R013–R014 | Learned claims and reproducibility present, no uniform claim/evidence identity distinction | §§11.1, 11.4, 11.5, 12.5; 04/05/07 reconcile artifact and trace semantics |
| R015 | 'Research mode' could imply Phase 2 UI in Phase 1 | Replace with engineering workbench and preserve Phase 2 exclusion; 06 confirm |
| R016–R017 | Independent testing and modularity correct; insufficient definition of subcheck status, independence and mandatory disabled features | §§12.1, 12.5; explicitly block release if mandatory capability disabled; 07 reconcile |
| R018 | Adoption of exact checklist/inventory conflicted with later mutable progress ledger unless snapshots distinguished | §§12.3, 13 define frozen baseline vs progress, change/invalidation rules; **07 and final checklist must implement/reconcile exact representation** |
| R020–R021 | Web/cloud direction appropriate, dependency-only preflight and publication authority needed more explicit boundaries | §§12.2, 13.3; 07 retains actual dependency verification and owner permission requirements |
| §§5–7, IF-01–08 | Gate sequencing improved in parent but lifecycle and producer-consumer closure lacked granular preconditions | §§11.3, 12 define interface review and gate conditions; final suite reconciliation pending |
| §§1, 8–10 | Historical values could be mistaken for new qualification; stale package context and source status | Exact parent/source hashes and staged authority recorded; no new results claimed |

The historical individually staged review sequence is complete. The current mandatory work is G0 closure in the master checklist and §12.2: bounded numerical/schema feasibility, substantive test adequacy, authorized dependency-only preflight, publication and license decisions, exact adoption and implementation authorization. No production code or successor model/test generation occurred during the integration. No absolute nil ambiguity or OEM certification is asserted.

## 15. Integrated suite authority and remaining G0 scope (v0.5.0)

This issue supersedes the individually staged owner files and the v0.6 lean ZIP as an **unadopted** candidate. All eight current versions are bound by the raw file digests in the master checklist. Historical source identities and revision records remain historical evidence; statements about a future individual hardening step or an earlier candidate are not current work instructions. Current implementation requirements are the numbered owner requirements, their technical elaborations and the integration amendments in this issue set; where a historical summary differs from a current exact owner contract, use the latter. A real contradiction between current normative clauses still blocks adoption; do not treat this precedence rule as permission to invent behavior.

The master checklist is the only live execution/traceability ledger. Owner-specific qualification evidence remains necessary, but no standalone duplicate audit report is required. For G0, re-execution of earlier feasibility harnesses and additional exact-root topology checks is evidence only for their tested scope. The remaining G0 items in the checklist are mandatory. Do not claim all cross-domain combinations exhaustively validated, a dependency lock obtained, or owner approval inferred. The next action is targeted closure of those items, not broad re-authoring or application generation. Owner-approved changes to any normative field require re-review of both interface endpoints. All original requirements and domain test IDs remain mandatory.

## 16. Numerical feasibility checkpoint (v0.8)

The v0.7 exact parent ZIP SHA-256 is `4d051bfb2078217322ade2669434ed31da971bdc9bc8a6d91498aca16327c7e0`. Targeted numerical work only; owner 02 now has an exact stability-band certificate; owner 03 bounds rational root operations and endpoint representation; 04 reconciles uncertainty, dwell and workload; 05–07 bind consumers. Physical assumptions, PID control law, gain target and bounds, simulation profiles, metric thresholds, AI protocol, usability/release criteria and original identifiers are unchanged. G0-d has substantial executed authoring evidence but is not yet marked formally PASS: full cross-polynomial partition/refinement and aggregate analysis/cancellation feasibility, strict endpoint/trace integration and actual reference-device performance have not been executed as integrated software. No scope reduction or false release approval. The master checklist records the remaining specific tasks; other G0 conditions remain open.

## 17. v0.9 integrated feasibility checkpoint

Exact parent `Balance_Lab_SSOT_Numerical_v0.8.zip` SHA-256 `8fa9d44e2b6bc5d0306488de115a6f51d07d29b40cf892aee0bbd0f43fef9f74`. The scope is remaining numerical integration and selected concrete schema/protocol authoring feasibility. 03 §21 and 04 §17 clarify signed root proof, retained-certificate partition, conservative window error allocation and exact dwell identity; 07 §21 clarifies worker correlation, timing/status and boundary-validation semantics. Executed selected mathematical, actual-trace, worker and schema probes are embedded in 04/07. No scope or acceptance thresholds weakened. G0 remains OPEN. The master checklist distinguishes these executed authoring results from the complete strict semantic/schema review, substantive traceability, dependency/cloud preflight, owner authorization and subsequent production qualification. Remaining exceptional numerical paths and actual reference-device requirements must not be claimed passed. No production code, training, independent locked-test data, approved locks or deployment generated.

## v0.10 execution traceability binding

All original normative requirements and test definitions remain unchanged. Use the master checklist §7 and §9 per-ID routing, 07 §22 subcase evidence and actual prerequisite policy. An aggregate test cannot pass on a subset of its required cases. Prior authoring results are evidence only; no production or approval status inferred.
