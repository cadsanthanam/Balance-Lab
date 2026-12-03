# Balance Lab — Master Build Checklist and Handoff

**Issue:** v0.11.0 | 29 November 2026  
**Authority:** exact pre-adoption candidate (00 v0.9.0; 01–06 v0.7.0; 07 v0.8.0). Unchanged domain headers denote retained v0.10 lineage.  
**Status:** G0 OPEN; production code, successor model, deployment and release qualification NOT_RUN.

## 1. Start here — continuation in a fresh web chat

Use only the v0.11 lean ZIP as the current Phase 1 specification candidate. Read all eight SSOTs, this checklist and the file inventory. The owner SSOTs are the single authority for engineering behavior; this checklist and the CSV are derived planning/traceability records, not shadow specifications. Earlier archives are historical and are not needed for implementation. Preserve the Phase 1 fixed-pivot model, common sampled PID, fair comparisons, deterministic numerical execution, AI surrogate and full UX/release quality gates. Phase 2 remains outside scope. Development is web/cloud only; no local installation for the product owner. Do not generate production code before G0 and explicit adoption. Do not open the AI locked test until the candidate is frozen. After adoption, generate files in dependency-aware cumulative waves, run tests and record actual evidence. Do not claim OEM certification, physical validation or deployment without actual evidence.

Historical parent of v0.6: `Balance_Lab_SSOT_00_07_Phase1_v0.5.zip` SHA-256 `850fe3ddab5a84ec5ab1993a88faebd40c039e0d652af79894be76074c4bb9c2`. CRC and internal digests verified. This package retains all 145 requirement IDs and all 144 test IDs. Earlier authoring reports, historical revisions, separate release checklist and traceability CSV are deliberately omitted. The release checklist and trace links live here. Store this ZIP and its external SHA-256 as one working baseline; do not mix files from multiple versions. Do not publish private specification contents or references before disclosure/license approval.

## 2. Historical v0.6 specification review (retained evidence, not new qualification)

| Area | Finding and incorporated resolution | Owner |
|---|---|---|
| Governance | Prior gate/wave sequencing was circular. Distinguish local prerequisites, later cross-domain subchecks, full gate pass; dependency-only cloud preflight allowed before adoption. Retire stale authoring instructions. | 00, 07 |
| Physical | Upright clockwise sign, inertia, gravity, damping, energy and torque saturation consistent. Retain fixed-pivot ideal plant; clarify historical references and runtime test ownership. | 01 |
| PID | Correct sampled PID and exact ZOH placement. Clarify candidate gain bounds vs numeric failure, actual-plant instability not rejection for classical sources, gain IDs, cancellation-aware target and tie-break. | 02 |
| Runtime | Specify exact original-step refinement at 2 and 4 substeps; distinguish confirmed absence, confirmed event, ambiguous result; bound diagnostics; no zero-duration commands. | 03 |
| Experiments | Declare exact comparison-factor invariants/preset order, INITIAL timing window, partial-prefix diagnostics and paired AI outcome acceptance without rejecting improvements. | 04 |
| AI | Freeze staged data generation and exact MLP settings, separate parameter hash from report/approval hashes; prohibit test generation before model freeze. | 05 |
| UX | Retain previous valid evidence on rejected preflight; require explicit choice for incomplete replacement; align factor rules and chart extrema budget. | 06 |
| Architecture | Clarify data contracts, canonical source IDs, execution status, event diagnostics, candidate/approved manifest, non-self-referential hashes, bounded chart/import memory; prescribe candidate root algorithm; early cloud CI and browser configuration. | 07 |
| Documentation | Collapse two duplicate ledgers here; retain exact machine-readable inventory separately. F011/F012 retired (their requirements remain); original file IDs otherwise preserved. | 00, 07 |

### Historical v0.6 specification-level calculations (not rerun in this consolidation)

From the SSOT equations (not original website code), independently form the continuous A/B, exact ZOH using SciPy `cont2discrete`, augmented sampled matrix and scaled coefficient matching. Compare to SciPy `place_poles` and direct eigenvalues. All 476 grid/period cases checked: maximum absolute gain difference (across the three numeric gain coordinates in their respective SI units) 1.990e-13, maximum discrete root matching error 7.678e-15. R011 finite search reproduced at all four periods. Gain parity is arithmetic evidence only; no TypeScript kernel exists yet.

| Ts ms | Eligible candidates / 32 | Winning design mp,h,scale | Worst rho on 119-point grid | Primary-screen falls: nominal/minimax/midpoint/scheduled | Minimax/midpoint paired median RMS ratio |
|---:|---:|---|---:|---|---:|
| 5 | 29 | [0.2, 0.45, 1.5] | 0.991745684 | 88/88/88/88 | 0.9426 |
| 10 | 29 | [0.2, 0.45, 1.5] | 0.983613776 | 88/88/88/88 | 0.9544 |
| 25 | 27 | [0.2, 0.6, 1.5] | 0.960189902 | 88/88/88/88 | 0.8666 |
| 50 | 23 | [0.2, 0.6, 1.5] | 0.923621237 | 88/88/88/88 | 0.9069 |

Additional independent screening: 360 primary cases × four periods × four classical sources = 5,760 runs. RK4 at 1 ms, identical declared held torque/pulse, conditional integration; compute trapezoidal squared error, threshold and band membership on 1 ms sample grid. Minimax/midpoint/scheduled each had zero completed zero-pulse nonsettling and zero completed nonzero-pulse nonrecovery in this screening. This is intentionally **not** EXP-T15 or full runtime qualification: it does not implement dense-event localization, exact GL4 quadrature, all 540 coverage cases/source, or independent DOP853 trajectory comparisons. Do not use it to tune against held-out cases; retain the registered comparator, and run prescribed full tests later. No successor training, validation, test dataset generation or locked test access performed. No claims that the prescribed candidate cubic-root algorithm or cloud stack is already qualified. Detailed mathematical formulas, test cases and thresholds remain in owner SSOTs.

## 3. Remaining G0 conditions (all mandatory; do not repeat authoring)

- [ ] Authorize and execute **dependency-only cloud preflight**: actual registry availability and supported patch versions, direct/peer compatibility, security/license review, reproducible npm and Python hash locks, immutable GitHub Action SHAs. Update SSOT-07 only where verified evidence requires it. No production application code in this preflight.
- [ ] Complete residual G0-c/d review, using the executed v0.9 probes in 04 §17 and 07 §21 rather than repeating selected authoring work. Integrated cross-polynomial partition/refinement, representative full-horizon metric arithmetic/timing, Node analysis cancellation and selected schema/trace/report/archive projections have actual feasibility evidence. Remaining: complete nested strict schema and semantic fixtures, real partial-terminal stored-endpoint/aggregate proof and exceptional exact-operation cancellation paths (selected synthetic overlap arithmetic verified in v0.10), plus assess production test coverage. Actual browser/device qualification remains G1–G4. If an implementation-critical discrepancy is found, repair the owning SSOT; no silent workarounds. G0-c/d formal progress remains NOT_RUN pending full closure/adoption.
- [ ] Use the v0.10 per-ID mapping and targeted substantive link review in §8–9; close remaining atomic subcase adequacy, not just identifier coverage. Build inventory is a planned generation graph, not actual imports: finalize direct module imports when relevant code is generated, without violating owner dependency direction. Explicitly resolve any implementation-critical unknown before the affected file; if it affects SSOT adoption, revise before G0.
- [ ] Approve GitHub account/repository access, license/disclosure scope, Phase 1 support/device obligations and exact SSOT baseline. No public repository disclosure without explicit owner permission; no external API, database or local development added.
- [ ] Confirm offline bundling mechanism is feasible with resolved tooling (dependency-only capability probe permitted); actual same-engine file:// behavior is a later ARC-T18 gate. If incompatible, revise 07 before adopting a different mechanism.
- [ ] Adopt exact hashes of the eight SSOTs, this checklist and inventory; record explicit decision in `docs/ADOPTED_BASELINE.json` (exclude self from hash). Close G0 only after unresolved implementation-blocking specification findings are resolved. Owner authorizes Wave 1.

## 4. File-generation sequence and cloud-only workflow

`BL_FILE_BUILD_MANIFEST.csv` is the sole inventory. It has 150 planned paths (including documentation, generated artifacts, configuration, tests and source files), not 150 handwritten code files. Original IDs retained; F011/F012 deliberately absent. `dependency_paths` lists prerequisite groups for generation/testing, not a claim of actual import edges. Within-wave rows are topologically ordered by listed prerequisites; any later-dependent check is explicitly BLOCKED until ready. CI starts in Wave 1; full CI/release requirements are not postponed to the end. Add each mandatory test in the wave when its dependencies are ready; record all not-yet-executable subchecks as BLOCKED. No placeholders to simulate completion.

| Wave | Deliverable | Required exit evidence |
|---:|---|---|
| 0 | Adopt complete SSOT candidate | close §3, exact baseline, owner authorization |
| 1 | Toolchain/locks, strict contracts, schema/units/hash, CI and manifest verifier | clean pinned cloud environment, type/validation/hash tests; generated artifacts only from execution |
| 2 | Physical model, observation, actuator, disturbance | PHY local algebra, inputs and invariants |
| 3 | PID execution, small-matrix/stability, gain design, minimax artifact | CTL local tests; nonlinear strong comparator BLOCKED until Wave 5 |
| 4 | RK4, event handling, schedule/trace, independent Python oracle | NUM core and reference checks; browser/import later |
| 5 | Experiment/metric/evidence and frozen classical study | EXP core, 1440 primary + 540 coverage per source; finish applicable G1/G2 checks |
| 6 | AI training/validation, frozen artifact, locked independent evaluation; initial private qualification workflow F140 | AI gain and closed-loop gates; manifest candidate until W8/9 actual required parity/performance and owner approval |
| 7 | Experiment assembly, worker protocol, session and read-only query services | integration, cancellation, identity and resource checks |
| 8 | All four workspaces and seven lessons, visualizations, Playwright config, private candidate browser parity | G3 evidence and owner model approval, then public-mode browser tests; manual tasks and device tests |
| 9 | Offline bundle, complete CI/release, secure publication/rollback | all tests and manual acceptance; actual anonymous URL and owner release decision |

For every file, read its owning requirement/test IDs and preceding source files; generate complete source and tests. Verify types, imports, units, numeric/error semantics; run available tests and record actual outcomes. Update file hashes and reasons in generated build manifest. Deliver a cumulative repository ZIP and SHA-256 at coherent wave close; use only the latest owner-approved package for continuation. No hidden background work, no local toolchain required. Source publication is a separate authorization. A specification gap blocks the affected file until resolved; do not silently guess or lower quality thresholds.

## 5. Single release acceptance checklist

All successor qualification tests are NOT_RUN. Later-dependent subchecks may stay BLOCKED during implementation, not at release. Test IDs below refer to full definitions in owner documents; do not duplicate them into another report. G1–G4 are evidence groups, not circular generation prerequisites. No whole test or gate PASS until every applicable subcheck is verified; required unrun checks block final release.

| Gate | Mandatory acceptance and linked suite | Status |
|---|---|---|
| G0 | §3; 8 exact adopted SSOT hashes, checklist/inventory, resolved stack, approved publication/authorization | OPEN |
| G1 | PHY-T01–18 and CTL-T01–20: plant, signs/energy, ideal measurement/actuation, exact sampled PID and design, stability, anti-windup, strong classical comparator via EXP-T15; GUI portions verified later | OPEN |
| G2 | NUM-T01–20, EXP-T01–20 (AI/browser portions later): exact timing/hold/event, independent reference/convergence, metrics/windows, paired primary/coverage classical study, reproducible evidence | OPEN |
| G3 | AI-T01–20 and EXP-T16: frozen independent target/partitions, actual training, artifact validation, inference parity, admissibility and closed-loop comparisons; no gain-only approval | OPEN |
| G4 | UX-T01–24, ARC-T01–22 and all remaining subchecks: exact UI, real browsers/devices, WCAG/manual screen reader and keyboard, 5-user task study, security, performance, offline file://, public smoke, release/rollback and owner approval | OPEN |

- [ ] Actual clean CI build, dependencies/security/license/SBOM/notices, strict typecheck and all automated tests. No `continue-on-error` for required checks.
- [ ] Reference and nonlinear comparison results include failures, frozen case identities and no retuning against held-out cases. Release learned model requires all 04/05 tests, not a claim of AI superiority.
- [ ] Actual physical devices, human usability, engineering content review and applicable WCAG 2.2 AA criteria per 06; automation alone cannot satisfy manual criteria.
- [ ] Exact hosted dist and offline build, same model/engine, no hidden network calls, actual offline and anonymous public URL tests; approved licensing and content scope.
- [ ] Release evidence binds exact source, model, baseline, dependency lock, commands, environment and deployment identity; rollback rehearsal and explicit owner release acceptance. No OEM/hardware/production claim from this document.

If G4 cannot pass before FDP, use the separately preserved historical demo explicitly labeled as historical, not a qualified successor. Do not waive technical or human validation gates to meet a date.

## 6. Historical defect coverage (retained compactly; implementation open)

| Repair | Historical problem | Owner | Required proof |
|---|---|---|---|
| P01 | Weak sole fixed baseline | 02, 04 | predeclared fixed design and held-out fair comparison |
| P02 | Completion conflated with recovery/stability | 04, 03, 06 | distinct statuses in core/export/UI, zero-disturbance and unstable equilibrium cases |
| P03 | Sampled stability missing | 02 | actual realized poles vs independent oracle, boundary cases |
| P04 | Manual tuning absent | 02, 06 | validated gains and reset, engineering units |
| P05 | P/I/D observability absent | 02, 03, 06 | exact component traces and recomposition |
| P06 | Raw/applied torque distinction absent | 02, 01, 03 | actuator/command interval and saturation assertions |
| P07 | Limited anti-windup | 02 | conditional/back-calculation/none with analytic and nonlinear tests |
| P08 | Invalid core inputs accepted | 01, 02, 03, 07 | negative cap, nonfinite, bounds and incompatible configuration rejection |
| P09 | Sample-only threshold detection | 03 | event localization and convergence tests |
| P10 | RMS/work/recovery ambiguities | 04 | known integrals, window/censoring fixtures, terminal semantics |
| P11 | Controller and solver periods coupled | 03 | fixed controller period, variable solver substeps, independent reference |
| P12 | Ideal sensing/actuation only | 01, 02 | declare ideal limits, qualify only enabled nonideal profiles |
| P13 | Insufficient reproducibility | 04, 07 | versioned manifest/export, deterministic replay |
| P14 | Monolithic HTML architecture | 07 | pure modules, one owned computation path, interface tests |
| P15 | No production regression harness | 07, all | repeatable clean build/test/CI evidence |
| A01 | Existing ML target may become obsolete | 05, 02 | gain design ID match or retraining; reject incompatible artifact |
| A02 | Held-out synthetic errors insufficient | 05, 04 | independent inference parity and closed-loop held-out results |
| M01 | Fixed pivot is not a two-wheel robot | 01, 06 | truthful model identity, no implied vehicle dynamics |

## 7. Requirement-to-test traceability (consolidated)

Retained and strengthened 856 candidate links covering all 145 existing requirement IDs and 144 existing test IDs. Link coverage and identifier integrity verified; targeted mappings strengthened for shared roots, event/result schemas, candidate approval and worker transactions. The v0.10 review strengthens missing direct coverage and replaces broad grouped execution claims with per-ID routes. Full subcase-level adequacy, actual test creation and independent production results are not inferred from this mapping. Requirements and test definitions remain solely in owner SSOTs, including newly clarified subcases. Every successor test status = NOT_RUN; no authoring calculation confers PASS. At implementation maintain one evidence row per actual test/subcheck in generated CI/release evidence, not new authoring audit documents. Use owner requirement identifiers and version/hash, command/manual protocol, environment, expected/actual values, outcome, evidence location and reviewer/date. Keep actual test results separate from this normative package.

| Requirement | Test IDs (candidate links; all NOT_RUN) |
|---|---|
| BL00-R001 | ARC-T21, EXP-T02, EXP-T16, EXP-T19, UX-T01, UX-T18, UX-T24 |
| BL00-R002 | AI-T16, ARC-T04, ARC-T22, EXP-T15, EXP-T16, PHY-T01, PHY-T17, UX-T10 |
| BL00-R003 | ARC-T11, EXP-T01, EXP-T02, EXP-T20, UX-T01, UX-T02, UX-T03, UX-T04, UX-T05, UX-T06, UX-T18, UX-T24 |
| BL00-R004 | AI-T18, AI-T19, ARC-T12, ARC-T17, ARC-T18, ARC-T20 |
| BL00-R005 | ARC-T15, ARC-T21, ARC-T22, EXP-T15, EXP-T16, UX-T15, UX-T16, UX-T17 |
| BL00-R006 | ARC-T03, ARC-T04, ARC-T07, EXP-T18, PHY-T01, PHY-T02, PHY-T03, PHY-T04, PHY-T05, PHY-T06, PHY-T07, PHY-T08, PHY-T09, PHY-T10, UX-T03, UX-T16 |
| BL00-R007 | AI-T16, CTL-T15, CTL-T16, CTL-T17, EXP-T02, PHY-T11, UX-T10, UX-T11, UX-T12 |
| BL00-R008 | AI-T16, CTL-T13, CTL-T14, CTL-T16, CTL-T20, EXP-T02, EXP-T14, EXP-T15, EXP-T16 |
| BL00-R009 | ARC-T05, NUM-T01, NUM-T02, NUM-T03, NUM-T04, NUM-T05, NUM-T06, NUM-T07, NUM-T08, NUM-T09, NUM-T10, NUM-T11, NUM-T14, NUM-T15, UX-T09 |
| BL00-R010 | CTL-T08, CTL-T09, CTL-T10, CTL-T11, CTL-T12, EXP-T03, EXP-T12, UX-T14, UX-T15 |
| BL00-R011 | ARC-T03, ARC-T05, ARC-T06, ARC-T08, ARC-T12, ARC-T13, CTL-T07, CTL-T19, NUM-T13, NUM-T17, PHY-T12 |
| BL00-R012 | ARC-T15, EXP-T08, EXP-T10, EXP-T11, NUM-T02, NUM-T03, NUM-T04, NUM-T05, NUM-T06, NUM-T12, NUM-T19 |
| BL00-R013 | AI-T01, AI-T02, AI-T03, AI-T04, AI-T05, AI-T06, AI-T07, AI-T08, AI-T09, AI-T10, AI-T11, AI-T12, AI-T13, AI-T14, AI-T15, AI-T16, AI-T17, AI-T18, AI-T19, AI-T20 |
| BL00-R014 | ARC-T06, ARC-T07, ARC-T10, ARC-T11, EXP-T13, EXP-T18, EXP-T19, EXP-T20, NUM-T14, NUM-T18 |
| BL00-R015 | UX-T01, UX-T02, UX-T03, UX-T04, UX-T05, UX-T06, UX-T07, UX-T08, UX-T09, UX-T10, UX-T11, UX-T12, UX-T13, UX-T14, UX-T15, UX-T16, UX-T17, UX-T18, UX-T19, UX-T20, UX-T21, UX-T22, UX-T23, UX-T24 |
| BL00-R016 | ARC-T01, ARC-T02, ARC-T04, ARC-T05, ARC-T06, ARC-T07, ARC-T08, ARC-T09, ARC-T13, ARC-T14, ARC-T15, ARC-T16 |
| BL00-R017 | AI-T13, AI-T15, ARC-T02, ARC-T15, ARC-T16, ARC-T19, ARC-T21, EXP-T15, EXP-T16, UX-T24 |
| BL00-R018 | ARC-T01, ARC-T10, ARC-T21, ARC-T22 |
| BL00-R019 | AI-T18, ARC-T01, ARC-T17, ARC-T22, EXP-T15, UX-T10, UX-T17 |
| BL00-R020 | ARC-T02, ARC-T16, ARC-T17, ARC-T20, ARC-T21 |
| BL00-R021 | ARC-T01, ARC-T02, ARC-T16, ARC-T17, ARC-T18 |
| BL01-R001 | PHY-T01, PHY-T17 |
| BL01-R002 | ARC-T05, EXP-T01, NUM-T15, PHY-T18, UX-T07 |
| BL01-R003 | PHY-T05, PHY-T06, PHY-T07, PHY-T08, PHY-T09, PHY-T10, PHY-T17 |
| BL01-R004 | NUM-T01, PHY-T04, PHY-T05, PHY-T06, PHY-T07, PHY-T08, PHY-T09, PHY-T10 |
| BL01-R005 | NUM-T07, PHY-T01, PHY-T02, PHY-T03, PHY-T12, PHY-T18, UX-T03 |
| BL01-R006 | ARC-T03, CTL-T07, NUM-T13, PHY-T12 |
| BL01-R007 | PHY-T01, PHY-T02, PHY-T03, PHY-T18 |
| BL01-R008 | PHY-T04, PHY-T05, PHY-T06, PHY-T07, PHY-T08, PHY-T09 |
| BL01-R009 | PHY-T04, PHY-T10 |
| BL01-R010 | ARC-T04, CTL-T02, CTL-T07, CTL-T16, NUM-T09 |
| BL01-R011 | PHY-T11, PHY-T12 |
| BL01-R012 | NUM-T04, NUM-T07, NUM-T10, PHY-T13 |
| BL01-R013 | EXP-T07, EXP-T10, NUM-T12, PHY-T14, PHY-T15 |
| BL01-R014 | NUM-T04, NUM-T05, NUM-T06, NUM-T10, PHY-T16 |
| BL01-R015 | PHY-T17, UX-T10, UX-T11 |
| BL01-R016 | PHY-T01, PHY-T02, PHY-T03, PHY-T04, PHY-T05, PHY-T06, PHY-T07, PHY-T08, PHY-T09, PHY-T10, PHY-T11, PHY-T12, PHY-T13, PHY-T14, PHY-T15, PHY-T16, PHY-T17, PHY-T18 |
| BL01-R017 | AI-T18, ARC-T01, ARC-T17, ARC-T22, UX-T10, UX-T17 |
| BL02-R001 | CTL-T01, CTL-T16 |
| BL02-R002 | CTL-T01, CTL-T05, CTL-T07, CTL-T16 |
| BL02-R003 | CTL-T02, CTL-T07, CTL-T17, NUM-T09 |
| BL02-R004 | CTL-T03, CTL-T04, CTL-T05, CTL-T20, NUM-T11 |
| BL02-R005 | ARC-T06, CTL-T17, NUM-T11, UX-T12 |
| BL02-R006 | CTL-T06, CTL-T08, CTL-T11, CTL-T12 |
| BL02-R007 | CTL-T08 |
| BL02-R008 | ARC-T04, CTL-T09, CTL-T11, CTL-T12 |
| BL02-R009 | CTL-T09, CTL-T10 |
| BL02-R010 | ARC-T05, CTL-T15, CTL-T16, UX-T06 |
| BL02-R011 | CTL-T13, EXP-T14 |
| BL02-R012 | CTL-T14, EXP-T15, EXP-T17 |
| BL02-R013 | AI-T01, AI-T02, AI-T06, AI-T20, CTL-T15, CTL-T19 |
| BL02-R014 | ARC-T05, CTL-T18, CTL-T19, NUM-T13, UX-T08, UX-T15 |
| BL02-R015 | CTL-T01, CTL-T02, CTL-T03, CTL-T04, CTL-T05, CTL-T06, CTL-T07, CTL-T08, CTL-T09, CTL-T10, CTL-T11, CTL-T12, CTL-T13, CTL-T14, CTL-T15, CTL-T16, CTL-T17, CTL-T18, CTL-T19, CTL-T20 |
| BL02-R016 | ARC-T01, ARC-T22 |
| BL03-R001 | NUM-T01, NUM-T15 |
| BL03-R002 | NUM-T07, NUM-T08, NUM-T17 |
| BL03-R003 | ARC-T05, ARC-T09, EXP-T01, EXP-T02, NUM-T13, NUM-T15 |
| BL03-R004 | NUM-T01, NUM-T09 |
| BL03-R005 | CTL-T17, NUM-T04, NUM-T07, NUM-T09, NUM-T10, NUM-T16 |
| BL03-R006 | NUM-T02, NUM-T03, NUM-T12, NUM-T13 |
| BL03-R007 | EXP-T08, NUM-T02, NUM-T05, NUM-T19 |
| BL03-R008 | ARC-T06, EXP-T06, EXP-T11, NUM-T04, NUM-T05, NUM-T06, NUM-T19 |
| BL03-R009 | ARC-T06, NUM-T04, NUM-T05, NUM-T06, NUM-T10, NUM-T16, UX-T11 |
| BL03-R010 | ARC-T06, ARC-T07, ARC-T11, NUM-T09, NUM-T10, NUM-T11, NUM-T19, NUM-T20 |
| BL03-R011 | EXP-T04, EXP-T05, EXP-T06, EXP-T07, EXP-T08, EXP-T09, EXP-T10, EXP-T11, NUM-T12, NUM-T19 |
| BL03-R012 | ARC-T07, EXP-T03, NUM-T13, NUM-T16, UX-T15 |
| BL03-R013 | ARC-T13, ARC-T14, NUM-T17 |
| BL03-R014 | ARC-T09, NUM-T16, NUM-T17, UX-T08 |
| BL03-R015 | ARC-T10, EXP-T19, NUM-T14, NUM-T18, NUM-T20 |
| BL03-R016 | NUM-T03, NUM-T06, NUM-T12 |
| BL03-R017 | NUM-T02, NUM-T03, NUM-T06, NUM-T12, NUM-T18 |
| BL03-R018 | ARC-T01, ARC-T22 |
| BL04-R001 | ARC-T05, EXP-T01, EXP-T19 |
| BL04-R002 | AI-T16, ARC-T05, CTL-T16, CTL-T20, EXP-T02, EXP-T16 |
| BL04-R003 | EXP-T01, UX-T02 |
| BL04-R004 | ARC-T07, EXP-T03, EXP-T12, EXP-T13, UX-T15 |
| BL04-R005 | EXP-T08, EXP-T11, EXP-T13, UX-T16 |
| BL04-R006 | ARC-T07, EXP-T11, EXP-T12, EXP-T13, NUM-T19 |
| BL04-R007 | EXP-T04, EXP-T05, EXP-T06, EXP-T08, EXP-T09, EXP-T10, EXP-T11 |
| BL04-R008 | EXP-T07, EXP-T08, EXP-T09, EXP-T10 |
| BL04-R009 | ARC-T06, EXP-T04, EXP-T05, EXP-T06, EXP-T07, EXP-T08, EXP-T09, EXP-T10, EXP-T11, EXP-T17, NUM-T05, NUM-T19 |
| BL04-R010 | ARC-T07, EXP-T13, EXP-T17, UX-T16 |
| BL04-R011 | CTL-T13, EXP-T14, EXP-T15 |
| BL04-R012 | EXP-T15, EXP-T17 |
| BL04-R013 | AI-T09, AI-T13, AI-T15, EXP-T16 |
| BL04-R014 | EXP-T14, EXP-T15, EXP-T16, EXP-T17 |
| BL04-R015 | ARC-T11, ARC-T12, EXP-T18, EXP-T19 |
| BL04-R016 | ARC-T07, ARC-T09, ARC-T11, EXP-T18, EXP-T19, EXP-T20 |
| BL04-R017 | EXP-T01, EXP-T02, EXP-T03, EXP-T04, EXP-T05, EXP-T06, EXP-T07, EXP-T08, EXP-T09, EXP-T10, EXP-T11, EXP-T12, EXP-T13, EXP-T14, EXP-T15, EXP-T16, EXP-T17, EXP-T18, EXP-T19, EXP-T20 |
| BL05-R001 | AI-T01, AI-T16, AI-T18 |
| BL05-R002 | AI-T03, AI-T06, AI-T10, AI-T11 |
| BL05-R003 | AI-T02, CTL-T10 |
| BL05-R004 | AI-T03, AI-T11 |
| BL05-R005 | AI-T03, AI-T04, AI-T05, AI-T17, AI-T20 |
| BL05-R006 | AI-T04, AI-T05, AI-T08 |
| BL05-R007 | AI-T03, AI-T05, AI-T17 |
| BL05-R008 | AI-T14, AI-T15 |
| BL05-R009 | AI-T06, AI-T17, AI-T19, AI-T20, ARC-T08, ARC-T10 |
| BL05-R010 | AI-T06, AI-T07, AI-T08 |
| BL05-R011 | AI-T09, AI-T10, AI-T11, AI-T12, ARC-T08, CTL-T19 |
| BL05-R012 | AI-T18, UX-T15, UX-T17 |
| BL05-R013 | AI-T06, AI-T07, AI-T09, AI-T13 |
| BL05-R014 | AI-T15, AI-T16, EXP-T16, EXP-T17 |
| BL05-R015 | AI-T19, ARC-T14, ARC-T18 |
| BL05-R016 | AI-T06, AI-T13, AI-T15, AI-T17, AI-T20, ARC-T08, ARC-T22 |
| BL05-R017 | AI-T01, AI-T02, AI-T03, AI-T04, AI-T05, AI-T06, AI-T07, AI-T08, AI-T09, AI-T10, AI-T11, AI-T12, AI-T13, AI-T14, AI-T15, AI-T16, AI-T17, AI-T18, AI-T19, AI-T20 |
| BL05-R018 | AI-T20, ARC-T01, ARC-T22 |
| BL06-R001 | UX-T01, UX-T07 |
| BL06-R002 | UX-T20, UX-T21 |
| BL06-R003 | UX-T12, UX-T16, UX-T20, UX-T21, UX-T22 |
| BL06-R004 | UX-T03, UX-T04 |
| BL06-R005 | UX-T02, UX-T17, UX-T24 |
| BL06-R006 | ARC-T05, UX-T05, UX-T06 |
| BL06-R007 | ARC-T05, ARC-T09, UX-T07, UX-T08, UX-T15, UX-T18, UX-T23 |
| BL06-R008 | UX-T09, UX-T11, UX-T13 |
| BL06-R009 | PHY-T17, UX-T10, UX-T11 |
| BL06-R010 | ARC-T14, EXP-T20, NUM-T19, UX-T12, UX-T13, UX-T22 |
| BL06-R011 | CTL-T12, UX-T14 |
| BL06-R012 | ARC-T07, EXP-T13, EXP-T20, UX-T15, UX-T16, UX-T18 |
| BL06-R013 | AI-T18, AI-T19, UX-T17 |
| BL06-R014 | ARC-T13, UX-T08, UX-T23 |
| BL06-R015 | UX-T19, UX-T20, UX-T21 |
| BL06-R016 | UX-T19, UX-T20, UX-T21, UX-T22 |
| BL06-R017 | UX-T24 |
| BL06-R018 | UX-T01, UX-T02, UX-T03, UX-T04, UX-T05, UX-T06, UX-T07, UX-T08, UX-T09, UX-T10, UX-T11, UX-T12, UX-T13, UX-T14, UX-T15, UX-T16, UX-T17, UX-T18, UX-T19, UX-T20, UX-T21, UX-T22, UX-T23, UX-T24 |
| BL06-R019 | ARC-T01, ARC-T04, ARC-T05, ARC-T06, ARC-T07, ARC-T08, ARC-T09, ARC-T22 |
| BL07-R001 | AI-T18, ARC-T01, ARC-T15, ARC-T17, ARC-T18 |
| BL07-R002 | ARC-T02 |
| BL07-R003 | ARC-T01, ARC-T16, ARC-T21 |
| BL07-R004 | ARC-T03, ARC-T04, ARC-T10 |
| BL07-R005 | ARC-T04 |
| BL07-R006 | ARC-T05 |
| BL07-R007 | ARC-T06, ARC-T11, ARC-T12, NUM-T05, NUM-T16, NUM-T19, NUM-T20 |
| BL07-R008 | ARC-T07, EXP-T03, EXP-T11, EXP-T12, EXP-T13, EXP-T18, UX-T15, UX-T16 |
| BL07-R009 | AI-T03, AI-T05, AI-T06, AI-T07, AI-T13, AI-T14, AI-T15, AI-T17, AI-T19, AI-T20, ARC-T08 |
| BL07-R010 | ARC-T09, ARC-T13, EXP-T18, NUM-T16, UX-T07, UX-T08, UX-T09 |
| BL07-R011 | ARC-T01, ARC-T10, ARC-T21, EXP-T19 |
| BL07-R012 | ARC-T11, ARC-T12, EXP-T18, EXP-T19 |
| BL07-R013 | AI-T19, ARC-T13, ARC-T14, NUM-T17, UX-T23 |
| BL07-R014 | ARC-T15, CTL-T10, CTL-T12, EXP-T11, NUM-T05 |
| BL07-R015 | AI-T03, AI-T05, AI-T17, ARC-T01, ARC-T02, ARC-T08, ARC-T15, ARC-T16, ARC-T17, ARC-T18, ARC-T19, ARC-T20, ARC-T21 |
| BL07-R016 | ARC-T17, ARC-T18, ARC-T20 |
| BL07-R017 | ARC-T12, ARC-T17, ARC-T18, ARC-T19, ARC-T20, ARC-T21, ARC-T22 |
| BL07-R018 | ARC-T01, ARC-T02, ARC-T03, ARC-T04, ARC-T05, ARC-T06, ARC-T07, ARC-T08, ARC-T09, ARC-T10, ARC-T11, ARC-T12, ARC-T13, ARC-T14, ARC-T15, ARC-T16, ARC-T17, ARC-T18, ARC-T19, ARC-T20, ARC-T21, ARC-T22 |
| BL07-R019 | ARC-T01, ARC-T02, ARC-T15, ARC-T16, ARC-T19, ARC-T20, ARC-T21, ARC-T22 |

## 8. Integrated v0.7 reconciliation — compact forensic disposition

Scope: exact eight individually hardened owner documents plus v0.6 derived checklist/inventory. Source identities verified against the actual files and SSOT-07 historical source table; full-file structural scans for requirement/test declarations, versions, known interface literals and graph integrity; targeted semantic intra-owner and inter-owner review of high-risk contracts, including the prior owner closure registers. Re-executed all seven existing embedded Python feasibility harnesses from the supplied hardened SSOT-01–07. They all returned exit code 0. This is not a proof of exhaustive clause-by-clause semantic correctness of every sentence or every combination in the 100k-word suite. The source documents, valid original requirements and previously defined tests are retained. No production code, successor model, locked partition, cloud lock or deployment generated. Prior authoring checks are not production acceptance.

| Finding | Intra/inter-owner issue | Integrated disposition | Remaining proof |
|---|---|---|---|
| F-GOV | staged authorities/old handoff and mutable ledger vs frozen identity | 00 current candidate rule, 07 exact progress block, checklist identities | G0-a/h/i actual approval, verifier fixture |
| F-PHY | physical factory vs internal derivative/state-only energy and terminal inputs | 01/07 exact pure ports, fixture isolation, actual exposure | PHY/NUM/ARC production tests |
| F-CTL | continuous target ID, ML availability and artifact provenance | 02/05/07 exact ID, null rules, immutable fixed design hash, classical/learned admission | G0-d exact spectral certificate probes executed (02 §21); CTL production tests remain NOT_RUN |
| F-ROOT | point roots vs certified enclosures; approximate equality cannot establish tangency/dwell | 03 exact rational square-free Sturm topology and enclosure contract, 04/06/07 consume one provider | v0.8 bounded topology/rounding and representative workload probes executed; integrated partition/aggregate timing G0-d remains OPEN |
| F-EVENT | enum placeholders, failed refinement mistaken for no-event, terminal singleton and tied markers | 03/07 closed flags/statuses, explicit nulls, references and counts | event/trace schema negative fixtures G0-c/d; NUM tests |
| F-METRIC | null window lost window identity, complete trajectory ≠ complete analysis | 04/07 mandatory windowId, no-trace vs singleton, analysis status and incomplete row rules | G0-c schema fixtures; EXP/ARC/UX tests |
| F-ML | missing FAILED stage, report schema, approval and candidate-build circularity, timing protocol conflict | 05/07 staged candidate-only CI, manifest/report/approval schema, 05 warm/cold protocol, W6 workflow/W8 parity | G0-c report projection/negative schema; actual fit/evaluation/approval pending |
| F-UX | preview/subset and evidence ownership conflicts | 06/07 exact operation matching, committed buffers, immutable subset/legend, explicit analysis state | G0-c protocol fixtures; actual browser/accessibility/device tasks |
| F-ARC | approximate prerequisite groups, missing fixture/test edges, late private qualification workflow | 07 §15/19.3 and CSV dependency corrections/topological reorder, W6 candidate manifest not approved | actual source import graph, lock and CI execution unavailable until later |
| F-TRACE | preserved IDs insufficient to establish real coverage | expanded targeted links plus execution routing below | final substantive subcase adequacy G0-e OPEN; no placeholder tests |

### Re-executed authoring evidence (actual, selected scope only)

| Owner | Result in this run | Scope boundary |
|---|---|---|
| 01 | embedded harness exit 0 | physical algebra, symmetry, selected energy checks |
| 02 | embedded harness exit 0 | gain design, selected stability/root and PID fixtures |
| 03 | embedded original harness exit 0; new 255/255 exact rational topology/enclosure checks vs SymPy passed | original RK4/DOP853 selected runs; new rational root count/isolation fixture not complete bounded production algorithm |
| 04 | embedded harness exit 0 | polynomial quadrature/metric fixture arithmetic, benchmark counts |
| 05 | embedded harness exit 0 | constructed target/inference and constructor checks, no fitting or prescribed random partition generation |
| 06 | embedded harness exit 0 | contrast, geometry, parsing and replay arithmetic, no rendered UI or human tests |
| 07 | embedded historical harness exit 0 | v0.6 source graph/checksum, hashing/transfer fixture; new planning graph separately checked below |

These scripts are already embedded in their owner documents. The new topology script is embedded in 03 §19.1; no separate duplicate report or script is needed. Re-execution verifies the tested calculations only. All production acceptance tests and mandatory campaigns remain NOT_RUN/BLOCKED. Changes in 03 root method, 05/07 schemas, approval/report and progress conventions, and file-generation edges are proposed implementation-determinative decisions, not implicit user adoption. If these decisions create a new contradiction, change the owning clause and consumers before G0.

### v0.8 targeted numerical feasibility checkpoint (actual; not G0 PASS)

Exact parent archive SHA-256 `4d051bfb2078217322ade2669434ed31da971bdc9bc8a6d91498aca16327c7e0`. 02 §21 and 03 §20 contain the only new executed evidence and scratch harnesses. 367 root fixtures: 363 resolved and independently checked, four deliberately unsatisfiable/limited cases safely unavailable. 18 physical near-grazing fixtures: 10 contacts, four no-events, four ambiguous; no forced classification; selected separated-reference event timing max 6.51e-11 s. Exact spectral certificate: 564 represented cases in Node agreed with rational Python, 480 independent known-factor cases, 46 selected high-precision eigensolutions, 508 design spectra and 1,920 minimax margin checks. 24 discrepancies exposed by the old root-label primitive in 120 near-cutoff probes (11 continuous, 13 direct discrete polynomial, not a full shifted matrix simulation); added exact agreement guard. Representative four-lane root workload at 1ms/0.25ms: 288,000/1,152,000 queries, no unresolved, 0.573/1.302 s observed Node time; not full analysis/browser p95. 04 corrected analysis initial-root ceiling to 1,152,000 per lane including stationary queries.

Preserve conservative unresolved behavior. G0-d remains NOT_RUN in the formal adoption progress block (pre-adoption evidence, not formal completion). Remaining numerical tasks are the integrated cross-polynomial partition/refinement and aggregate resource/cancellation/full-analysis timing; actual production/device tests are later. G0-c schema fixtures, G0-e substantive traceability, G0-f cloud preflight and G0-g/h/i owner decisions remain open. No production files, model fit or independent AI dataset generated. No new planned repository paths.

### v0.9 integrated feasibility checkpoint (actual selected scope; not G0 PASS)

Parent SHA-256 `8fa9d44e2b6bc5d0306488de115a6f51d07d29b40cf892aee0bbd0f43fef9f74`. Actual partition checks 174 (172 resolved, two deliberate unavailable), 30 retained-certificate refinements, 126 independent actual dense metric comparisons and six timing classifications; 32,000/128,000 representative four-lane steps; tighter band root budget corrected aggregate uncertainty without changing acceptance tolerance. Node worker tests 10 cancellation cases and 13 resource predicates; strict boundary fixture total 96 (selected projections). See owner 03 §21, 04 §17 and 07 §21 for precise contracts, results, limitations and embedded reproducible probes. Full production tests and G0-c/d formal closure remain pending; no new production paths, no fitting or locked-data generation. Next: finish residual schema/exceptional path checks and substantive traceability, then cloud preflight and exact owner adoption; no general SSOT rewriting.

### v0.10 focused traceability and exceptional overlap checkpoint (actual selected scope)

- Verified exact v0.9 ZIP SHA-256 `ff619e1efc6ef64c7a0aee712c1ebf8c2db46fcb27f73ad91fa2a1c05d44de06` and all ten archive members. Examined declared requirement definitions, expanded acceptance registries, prior route table and all 150 manifest path rows. Reviewed direct links for the high-risk cross-domain obligations, replacing broad executable coverage annotations by explicit per-ID routes. Added 245 requirement-to-test links (from 611 to 856); all original links retained. For example, equal information/common kernel now routes to CTL-T16/AI-T16, immutable physical plant to ARC-T05/NUM-T15, metric failure isolation to ARC-T07, and governance/release boundaries to actual release and change-control checks. More links alone do not establish semantic adequacy.
- All 144 test IDs have a primary route; 402 total primary/contributing file references resolve to existing planned files. Corrected broad claims on PID, runtime, metric, AI and GUI test files, assigned independent Python references to their relevant metric/physics/control IDs, separated private AI and actual browser/human gates, and added missing exact test-generation prerequisites. Updated generation graph: 150 paths, 487 edges, no missing prerequisite or cycle/later-wave violation. Current source import graph is still unimplemented.
- New 04 §18 executed 120 synthetic partial/off-grid overlap cases with 1,320 scalar exact-rational comparisons and two exceptional empty/collapsed cases; max discrepancy 1.0842021724855044e-19. Partition availability observed, not independent band-measure proof in this probe. 03 §22 and 07 §22 sharpen exceptional proof, nested schema and evidence subcase acceptance without changing tolerances or original IDs. 07 §22.1 adds an executed 28-case synthetic BROWSER_PARITY report probe (1 valid passing, 3 valid failed reports, 24 invalid rejected), including same-count substitution, nested fields, expected values, identity and stage. No actual browser/model/data qualification.
- **Residual:** G0-e is advanced, not formally PASS: the per-ID routes and targeted substantive additions are reviewed, but exhaustive atomic requirement/subcase coverage and final direct imports must still be demonstrated. G0-c/d residual expensive exact-operation cancellation, stored endpoint topology and aggregate proof on real partial-event traces, full nested strict schema/archive semantics remain open. Actual cloud preflight, locks, action pins, license/disclosure/owner approval are still absent. No code wave is authorized. Do not repeat successful probes or add new audit files merely to close a label.

### v0.11 targeted pre-adoption checkpoint (actual evidence; no formal G0 PASS)

- Cloud run 3 (`46231277765`, artifact `15298121992`, candidate commit `923f364ff4269afa2aff00e9f13fb701e9715347`) completed nine automated stages on Node 22.23.5/npm 10.9.9/CPython 3.13.18; zero reported npm vulnerabilities and zero OSV-affected Python packages. The 115 internal evidence-file hashes and archive SHA-256 `2e04eaa4fb62d30d020e7401340a9794dd65e8803b92fe7051b7bdb8e70a6bae` match. Exact generated npm lock `10e48706920ed26faf04306227af9be6e763a2bece2f28a828202b77fd9eadd6`; Python lock `bd9da881b64c423b959344210ee3be859359b1f2a52d72600097519c5415a0ef`. These are preflight inputs, not adopted Wave 1 files. The run's summary is REVIEW_REQUIRED. Vitest and pytest positive and deliberate negative fixtures behaved correctly; offline capability is not full application qualification.
- Direct/transitive metadata review: 210 npm lock entries (159 installed), 13 Python wheels; all declare licenses. Six installed npm entries lack collected root license files; optional packages and bundled action notices/security remain review obligations. MPL-2.0 axe-core packages are development-only candidates; assess actual release bundle and preserve third-party notices. npm lifecycle scripts remain disabled during installation; audit evidence is time-specific. The four pinned action repositories provide MIT top-level license texts; bundled components still require review.
- Prior readiness evidence (ZIP `Balance_Lab_G0_Wave1_Readiness_Evidence.zip` SHA-256 `5107bea816224f8bd98b1a6cf5eac47fd20c9bd81da16fd748b32b92556441bc`): 12 transversal fall cases, 23,998 accepted segments, max event time discrepancy 3.0492e-11 s; 11 selected rational continuation/cancellation/budget checks; 56 EXP-02 configuration fixtures. No full production solver, locked model data or release acceptance.
- Current ZIP32 diagnostic: 47/47 expected outcomes for a restricted synthetic archive profile, including local/central header agreement, signed descriptor validation, size limits, streaming raw-DEFLATE output bounds, CRC and raw manifest hash checks. Actual fflate 0.8.3 run 4 (`46232596718`, artifact `15298372269`, candidate commit `dd2493004972ff97ce6c7edc2ca65c69adddd49a`) verified synchronous stored, synchronous deflate and streaming mixed ZIP32 output (9 member observations); all nine automated stages passed, 119 internal evidence hashes match, archive SHA-256 `d6204ba45ae2a516647e3a3c79670e05c6cf8f85cf061090942e01dbe8d8a0e4`; both raw locks are byte-identical to run 3. SSOT-07 §14 binds the observed signed descriptor profile. This does not establish full nested evidence, semantic recomputation or browser memory qualification.
- SSOT-07 version pins now reflect the actual run 3 candidate; pagination reconciles owner 03: nonnegative safe offset, valid limit 1..100, out-of-range empty page. Correct stale introductory authority in 00 and 07. Six unchanged owner documents and the manifest retain their exact v0.10 bytes. No scientific thresholds or production test definitions removed.
- Remaining G0: complete substantive residual nested schema/semantic and atomic coverage review, full exceptional solver-path feasibility as required by 00, review remaining supply-chain notices and implementation-blocking contract feasibility; resolve explicit owner license/disclosure/device/manual decisions and adopt exact inputs. All formal statuses remain NOT_RUN; do not treat partial evidence or a generic request to proceed as adoption.

### Current immutable candidate identities

| File | Exact v0.10 parent SHA-256 | Current v0.11 raw SHA-256 | Current version |
|---|---|---|---|
| `BL_SSOT_00_MASTER_GOVERNANCE.md` | `d08fb4ad759292545475b27311693a393d3aa250adfd411cee2d393884ddb877` | `c2d4774c2d246a2034c0d1de2854cf6a6a2d136f0a8654296bfdbcc824175382` | 0.9.0 |
| `BL_SSOT_01_PHYSICAL_SYSTEM.md` | `10d3c0fa2adcef1b422055bce8acd1a73e97c9a22e797c80e08cca5b6c367706` | `10d3c0fa2adcef1b422055bce8acd1a73e97c9a22e797c80e08cca5b6c367706` | 0.7.0 |
| `BL_SSOT_02_PID_CLASSICAL_CONTROL.md` | `4b65eabcd6b9343108b555377e0ac4b741ed51b9dcad565e97570ef8c34112ab` | `4b65eabcd6b9343108b555377e0ac4b741ed51b9dcad565e97570ef8c34112ab` | 0.7.0 |
| `BL_SSOT_03_SIMULATION_RUNTIME.md` | `cc331245e940c17b6462317831fa2a7c7fd6ade1edaf3c1ff83ce5c4b3b31958` | `cc331245e940c17b6462317831fa2a7c7fd6ade1edaf3c1ff83ce5c4b3b31958` | 0.7.0 |
| `BL_SSOT_04_EXPERIMENTS_EVIDENCE.md` | `9dc3205f011e6e8eb5c2a870be36484011408d4647a076e34929c7a024a853c6` | `9dc3205f011e6e8eb5c2a870be36484011408d4647a076e34929c7a024a853c6` | 0.7.0 |
| `BL_SSOT_05_AI_LEARNING_CONTROL.md` | `f062b3d21de81da40495f81bea4c440f74e53e3a92da3490162036b248bdd16e` | `f062b3d21de81da40495f81bea4c440f74e53e3a92da3490162036b248bdd16e` | 0.7.0 |
| `BL_SSOT_06_GUI_UX_PEDAGOGY.md` | `270bcd763c392b8f8fd0376bdc4c81287ac0e27e6076292e608300540de5181f` | `270bcd763c392b8f8fd0376bdc4c81287ac0e27e6076292e608300540de5181f` | 0.7.0 |
| `BL_SSOT_07_ARCHITECTURE_RELEASE.md` | `fc5176b91383a13269dc6a93cea358ee38d9b556e12c103f44e5a0d38d925357` | `d30d694ec522f6d1bf4302b5a0ea7c7c1e7c2b70142bc9700c29650c39e4a82d` | 0.8.0 |
| `BL_FILE_BUILD_MANIFEST.csv` | `2089be88e97d1261e7158c908c05f8641236f8ec9b69fb016ca013ba1f8be2d9` | `2089be88e97d1261e7158c908c05f8641236f8ec9b69fb016ca013ba1f8be2d9` | v0.10 routed inventory |

The checklist cannot contain its own raw digest; use the external archive SHA-256 and adoption snapshot procedure in 07. Current graph: 150 paths, 487 prerequisite links; 145 requirements and 144 tests; 856 candidate requirement-test links. No production PASS.

## 9. Execution routing for every domain test (derived, NOT_RUN)

The primary file is accountable for collecting the complete test-ID evidence; contributing files provide specific independent oracle, transaction, integration, device or release subcases. A file's presence, a generated fixture, or one local PASS cannot pass the whole ID. Execute each expanded owner subcase individually, preserving the full normative owner test text (including amendments); use the exact expected result/tolerances in the referenced owner section. Do not derive expected results from the production implementation. File IDs below resolve to the exact paths and generation wave in the CSV; the wave of the last listed file is a **minimum** for aggregate completion, not permission to skip actual device, locked-candidate, human or deployment prerequisites. Every earlier available subcase must execute in its earliest feasible wave; defer only the specific dependent subcase. `tests/unit` and `tests/integration` run by the prescribed Vitest scripts; reference/benchmark suites use `npm run test:reference`, `npm run qualify:classical`, `npm run qualify:ai` and pinned Python pytest. Browser suites run via the matching Playwright commands; actual manual/device/approval records require authentic evidence. GitHub job and generated report routes are evidence collection, not substitutes for tests. The CI-only AI candidate uses the authorized stage; approved-public and offline checks remain blocked until approval. An individual test's executable entrypoint may acquire additional exact imports in implementation within the allowed dependency graph; the following is an evidence routing contract, not executable code.

| Test ID | Primary file ID | Contributing file IDs | Earliest aggregate wave (minimum) | Normative independent acceptance definition |
|---|---|---|---:|---|
| PHY-T01 | F035 | — | 2 | 01 §19 |
| PHY-T02 | F035 | — | 2 | 01 §19 |
| PHY-T03 | F035 | — | 2 | 01 §19 |
| PHY-T04 | F035 | — | 2 | 01 §19 |
| PHY-T05 | F035 | — | 2 | 01 §19 |
| PHY-T06 | F035 | — | 2 | 01 §19 |
| PHY-T07 | F035 | — | 2 | 01 §19 |
| PHY-T08 | F035 | — | 2 | 01 §19 |
| PHY-T09 | F035 | — | 2 | 01 §19 |
| PHY-T10 | F035 | — | 2 | 01 §19 |
| PHY-T11 | F035 | — | 2 | 01 §19 |
| PHY-T12 | F035 | — | 2 | 01 §19 |
| PHY-T13 | F035 | — | 2 | 01 §19 |
| PHY-T14 | F035 | — | 2 | 01 §19 |
| PHY-T18 | F035 | — | 2 | 01 §19 |
| PHY-T15 | F056 | F058, F060, F053 | 4 | 01 §19 |
| PHY-T16 | F054 | F056, F060, F130 | 8 | 01 §19 |
| PHY-T17 | F130 | F129 | 8 | 01 §19 |
| CTL-T01 | F043 | — | 3 | 02 §16, §21 |
| CTL-T02 | F043 | — | 3 | 02 §16, §21 |
| CTL-T03 | F043 | — | 3 | 02 §16, §21 |
| CTL-T04 | F043 | — | 3 | 02 §16, §21 |
| CTL-T05 | F043 | — | 3 | 02 §16, §21 |
| CTL-T07 | F043 | — | 3 | 02 §16, §21 |
| CTL-T06 | F044 | F059, F056 | 4 | 02 §16, §21 |
| CTL-T11 | F044 | F059, F056 | 4 | 02 §16, §21 |
| CTL-T12 | F044 | F059, F056 | 4 | 02 §16, §21 |
| CTL-T08 | F045 | F059, F056 | 4 | 02 §16, §21 |
| CTL-T09 | F045 | F059, F056 | 4 | 02 §16, §21 |
| CTL-T10 | F045 | F059, F056 | 4 | 02 §16, §21 |
| CTL-T13 | F045 | F059, F056 | 4 | 02 §16, §21 |
| CTL-T14 | F083 | F076, F078 | 5 | 02 §16, §21 |
| CTL-T15 | F045 | F096 | 6 | 02 §16, §21 |
| CTL-T16 | F053 | F083, F097 | 6 | 02 §16, §21 |
| CTL-T17 | F053 | F055, F105 | 7 | 02 §16, §21 |
| CTL-T18 | F105 | F045, F053, F106 | 7 | 02 §16, §21 |
| CTL-T19 | F096 | F105 | 7 | 02 §16, §21 |
| CTL-T20 | F056 | F053, F060, F081 | 5 | 02 §16, §21 |
| NUM-T01 | F053 | F097 | 6 | 03 §15.2, §§19–22 |
| NUM-T02 | F053 | F054, F056 | 4 | 03 §15.2, §§19–22 |
| NUM-T03 | F056 | F060, F062 | 4 | 03 §15.2, §§19–22 |
| NUM-T06 | F056 | F060, F062 | 4 | 03 §15.2, §§19–22 |
| NUM-T12 | F056 | F060, F062 | 4 | 03 §15.2, §§19–22 |
| NUM-T04 | F054 | F055, F060 | 4 | 03 §15.2, §§19–22 |
| NUM-T05 | F054 | F055, F060 | 4 | 03 §15.2, §§19–22 |
| NUM-T07 | F053 | F055 | 4 | 03 §15.2, §§19–22 |
| NUM-T08 | F053 | F055 | 4 | 03 §15.2, §§19–22 |
| NUM-T09 | F053 | F055 | 4 | 03 §15.2, §§19–22 |
| NUM-T11 | F053 | F055 | 4 | 03 §15.2, §§19–22 |
| NUM-T10 | F055 | F054, F081 | 5 | 03 §15.2, §§19–22 |
| NUM-T13 | F053 | F054, F055, F105 | 7 | 03 §15.2, §§19–22 |
| NUM-T14 | F053 | F106, F130 | 8 | 03 §15.2, §§19–22 |
| NUM-T15 | F105 | F053 | 7 | 03 §15.2, §§19–22 |
| NUM-T16 | F105 | F053, F055, F106 | 7 | 03 §15.2, §§19–22 |
| NUM-T17 | F105 | F053, F054, F130 | 8 | 03 §15.2, §§19–22 |
| NUM-T18 | F137 | F130, F138 | 9 | 03 §15.2, §§19–22 |
| NUM-T19 | F055 | F054, F081, F129 | 8 | 03 §15.2, §§19–22 |
| NUM-T20 | F082 | F055, F105 | 7 | 03 §15.2, §§19–22 |
| EXP-T01 | F080 | F106, F130 | 8 | 04 §13, §§16–18 |
| EXP-T02 | F080 | F105, F097 | 7 | 04 §13, §§16–18 |
| EXP-T03 | F081 | F105, F106 | 7 | 04 §13, §§16–18 |
| EXP-T04 | F081 | F078, F079 | 5 | 04 §13, §§16–18 |
| EXP-T05 | F081 | F078, F079 | 5 | 04 §13, §§16–18 |
| EXP-T06 | F081 | F078, F079 | 5 | 04 §13, §§16–18 |
| EXP-T07 | F081 | F078, F079 | 5 | 04 §13, §§16–18 |
| EXP-T08 | F081 | F078, F079 | 5 | 04 §13, §§16–18 |
| EXP-T09 | F081 | F078, F079 | 5 | 04 §13, §§16–18 |
| EXP-T10 | F081 | F078, F079 | 5 | 04 §13, §§16–18 |
| EXP-T11 | F081 | F078, F079 | 5 | 04 §13, §§16–18 |
| EXP-T12 | F081 | F053, F105 | 7 | 04 §13, §§16–18 |
| EXP-T13 | F081 | F080, F105, F106 | 7 | 04 §13, §§16–18 |
| EXP-T14 | F083 | F076, F078, F079 | 5 | 04 §13, §§16–18 |
| EXP-T15 | F083 | F076, F078, F079 | 5 | 04 §13, §§16–18 |
| EXP-T16 | F097 | F095, F086 | 6 | 04 §13, §§16–18 |
| EXP-T17 | F081 | F083, F097 | 6 | 04 §13, §§16–18 |
| EXP-T18 | F082 | F105, F130 | 8 | 04 §13, §§16–18 |
| EXP-T19 | F082 | F105, F130 | 8 | 04 §13, §§16–18 |
| EXP-T20 | F130 | F129 | 8 | 04 §13, §§16–18 |
| AI-T01 | F096 | F105 | 7 | 05 §15, §18 |
| AI-T02 | F087 | F084, F059 | 6 | 05 §15, §18 |
| AI-T03 | F087 | F084, F085, F140 | 6 | 05 §15, §18 |
| AI-T04 | F087 | F084, F085, F140 | 6 | 05 §15, §18 |
| AI-T05 | F087 | F084, F085, F140 | 6 | 05 §15, §18 |
| AI-T06 | F096 | F097, F140 | 6 | 05 §15, §18 |
| AI-T07 | F097 | F130, F140 | 8 | 05 §15, §18 |
| AI-T08 | F096 | F087 | 6 | 05 §15, §18 |
| AI-T09 | F097 | F096, F086 | 6 | 05 §15, §18 |
| AI-T10 | F096 | F087, F105 | 7 | 05 §15, §18 |
| AI-T11 | F096 | F087, F105 | 7 | 05 §15, §18 |
| AI-T12 | F096 | F087, F105 | 7 | 05 §15, §18 |
| AI-T13 | F087 | F086, F097 | 6 | 05 §15, §18 |
| AI-T14 | F087 | F086, F097 | 6 | 05 §15, §18 |
| AI-T15 | F097 | F095, F086 | 6 | 05 §15, §18 |
| AI-T16 | F097 | F053 | 6 | 05 §15, §18 |
| AI-T17 | F087 | F097, F130, F140 | 8 | 05 §15, §18 |
| AI-T18 | F130 | F137, F133 | 9 | 05 §15, §18 |
| AI-T19 | F137 | F130, F097 | 9 | 05 §15, §18 |
| AI-T20 | F096 | F097, F105, F135 | 9 | 05 §15, §18 |
| UX-T01 | F130 | F106 | 8 | 06 §19 |
| UX-T02 | F130 | F106 | 8 | 06 §19 |
| UX-T03 | F130 | F106 | 8 | 06 §19 |
| UX-T04 | F130 | F106 | 8 | 06 §19 |
| UX-T05 | F130 | F106 | 8 | 06 §19 |
| UX-T06 | F130 | F106 | 8 | 06 §19 |
| UX-T07 | F106 | F105, F130 | 8 | 06 §19 |
| UX-T08 | F106 | F105, F130 | 8 | 06 §19 |
| UX-T09 | F130 | F129, F106 | 8 | 06 §19 |
| UX-T10 | F130 | F129, F106 | 8 | 06 §19 |
| UX-T11 | F130 | F129, F106 | 8 | 06 §19 |
| UX-T12 | F130 | F129, F106 | 8 | 06 §19 |
| UX-T13 | F130 | F129, F106 | 8 | 06 §19 |
| UX-T14 | F130 | F129, F106 | 8 | 06 §19 |
| UX-T15 | F130 | F129, F106 | 8 | 06 §19 |
| UX-T16 | F130 | F129, F106 | 8 | 06 §19 |
| UX-T17 | F130 | F096, F097 | 8 | 06 §19 |
| UX-T18 | F130 | F105, F082 | 8 | 06 §19 |
| UX-T19 | F131 | F130 | 8 | 06 §19 |
| UX-T20 | F131 | F130 | 8 | 06 §19 |
| UX-T21 | F131 | F130 | 8 | 06 §19 |
| UX-T22 | F131 | F130 | 8 | 06 §19 |
| UX-T23 | F130 | F106, F105, F137 | 9 | 06 §19 |
| UX-T24 | F149 | — | 9 | 06 §19 |
| ARC-T01 | F133 | F139, F135 | 9 | 07 §17, §§19–22 |
| ARC-T02 | F139 | F133, F135 | 9 | 07 §17, §§19–22 |
| ARC-T03 | F030 | F035, F043, F080, F082, F096, F105 | 7 | 07 §17, §§19–22 |
| ARC-T04 | F035 | F043, F044, F045, F053 | 4 | 07 §17, §§19–22 |
| ARC-T05 | F080 | F105, F106 | 7 | 07 §17, §§19–22 |
| ARC-T06 | F055 | F054, F105, F082 | 7 | 07 §17, §§19–22 |
| ARC-T07 | F081 | F082, F105, F130 | 8 | 07 §17, §§19–22 |
| ARC-T08 | F096 | F097, F087, F140, F135 | 9 | 07 §17, §§19–22 |
| ARC-T09 | F105 | F106, F130 | 8 | 07 §17, §§19–22 |
| ARC-T10 | F030 | F133, F135 | 9 | 07 §17, §§19–22 |
| ARC-T11 | F082 | F105, F130 | 8 | 07 §17, §§19–22 |
| ARC-T12 | F082 | F105, F130 | 8 | 07 §17, §§19–22 |
| ARC-T13 | F105 | F053, F082, F130, F149 | 9 | 07 §17, §§19–22 |
| ARC-T14 | F130 | F129, F149, F137 | 9 | 07 §17, §§19–22 |
| ARC-T15 | F139 | F056, F083, F097, F087, F140 | 6 | 07 §17, §§19–22 |
| ARC-T16 | F139 | F140, F141 | 9 | 07 §17, §§19–22 |
| ARC-T17 | F130 | F138, F135 | 9 | 07 §17, §§19–22 |
| ARC-T18 | F137 | F134 | 9 | 07 §17, §§19–22 |
| ARC-T19 | F131 | F130, F149 | 9 | 07 §17, §§19–22 |
| ARC-T20 | F138 | F136, F150 | 9 | 07 §17, §§19–22 |
| ARC-T21 | F135 | F146, F147, F149, F151 | 9 | 07 §17, §§19–22 |
| ARC-T22 | F135 | F133, F082, F096, F130, F151 | 9 | 07 §17, §§19–22 |

**Non-file prerequisites:** ARC-T02 requires actual dependency-only cloud preflight and clean pinned installs, licensing/security/SBOM/action evidence. ARC-T13/T14/T19, NUM-T17/T18, AI-T19, UX-T19–T24 require actual target devices, and UX-T24 requires the specified human study and expert review. ARC-T20/T21/T22 require actual publication authority, deployed URL identity and rollback/change-control decisions as applicable. AI-T02–T07/T09/T13–T17 require actual registered/frozen data/model at the corresponding stage; no locked-row generation before validation freeze. Browser candidate parity is not public approval. The 516 runtime runs, 7,920 classical lanes and 751 matched AI cases per source remain exact mandatory workload definitions, not satisfied by scratch fixtures. Preserve expected failures/rejections as successful tests only when all expected error, side-effect and evidence assertions hold.

## 10. Fresh-session handoff — paste with this ZIP

Continue Balance Lab Phase 1 using `Balance_Lab_SSOT_PreAdoption_v0.11.zip` as the sole current **unadopted** specification candidate. Verify the ZIP SHA-256 supplied with the delivery and the eight owner/member digests in this checklist. Read all ten files; retain prior source versions privately but do not mix them into the active baseline. All eight owner specifications have been individually hardened and integrated amendments added. Preserve 145 requirements, 144 test definitions, the 150-path planning inventory, the fixed-pivot plant, common PID, exact discrete gain target, fair comparative methodology, and every mandatory qualification threshold. No Phase 2, no local toolchain installation, no redundant audit documents.

Immediate work: close only remaining G0 items in §3 and 00 §12.2, particularly residual strict schema/semantic and exceptional numerical feasibility checks recorded in 04 §17 and 07 §21, and substantive expanded test traceability. Do not repeat completed v0.9/v0.10 selected probes unless relevant inputs change; reuse completed dependency-only GitHub cloud preflight and finish the specific remaining review of actual package/license/lock/action evidence and offline/archive capability. Obtain explicit repository/disclosure/license/device obligations and actual owner adoption of exact hashes before production authorization. Do not create fake `ADOPTED_BASELINE.json`, lockfiles, report approvals, model parameters or qualification outputs. No successor model fitting or independent locked test access before authorized implementation and registered stage. If a specific finding needs repair, edit the owning SSOT and affected consumers surgically; no duplicate audit ledger or wholesale reauthoring. Preserve original IDs, valid engineering scope and gate thresholds. If access to cloud or real devices is absent, report blocker rather than inventing results. After G0 passes and exact adoption/authorization, generate complete cumulative waves in the CSV order, run all ready tests, record blocked later-dependent tests and actual evidence in the progress block. W6 candidate workflow, W8 candidate parity, then approved public build; W9 deployment only after required gates and owner authorization. Deliver a single lean cumulative source ZIP per wave with SHA-256. Deadline does not waive quality. Do not claim production/OEM/WCAG/physical validation from specification or authoring fixtures.

## 11. Designated mutable progress block (all initial states)

Only the CSV lines between the exact delimiters below are progress-editable after adoption under 07 §19.4. Static unchecked bullets are frozen acceptance definitions, not live state; the progress block is authoritative for status. IDs and header frozen; status/evidence fields only. The initial archive remains immutable. No fake PASS. All domain tests and G0 closure subchecks initially NOT_RUN; G0–G4 OPEN. Gate status rows are separate from test rows. Evidence references actual generated record path plus SHA-256 as defined in 07. This block does not authorize implementation.

<!-- BL_PROGRESS_BEGIN -->
id,status,evidence
G0,OPEN,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
G1,OPEN,-
G2,OPEN,-
G3,OPEN,-
G4,OPEN,-
G0-a,NOT_RUN,-
G0-b,NOT_RUN,-
G0-c,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
G0-d,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
G0-e,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
G0-f,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
G0-g,NOT_RUN,-
G0-h,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
G0-i,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
PHY-T01,NOT_RUN,-
PHY-T02,NOT_RUN,-
PHY-T03,NOT_RUN,-
PHY-T04,NOT_RUN,-
PHY-T05,NOT_RUN,-
PHY-T06,NOT_RUN,-
PHY-T07,NOT_RUN,-
PHY-T08,NOT_RUN,-
PHY-T09,NOT_RUN,-
PHY-T10,NOT_RUN,-
PHY-T11,NOT_RUN,-
PHY-T12,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
PHY-T13,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
PHY-T14,NOT_RUN,-
PHY-T15,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
PHY-T16,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
PHY-T17,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
PHY-T18,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
CTL-T01,NOT_RUN,-
CTL-T02,NOT_RUN,-
CTL-T03,NOT_RUN,-
CTL-T04,NOT_RUN,-
CTL-T05,NOT_RUN,-
CTL-T06,NOT_RUN,-
CTL-T07,NOT_RUN,-
CTL-T08,NOT_RUN,-
CTL-T09,NOT_RUN,-
CTL-T10,NOT_RUN,-
CTL-T11,NOT_RUN,-
CTL-T12,NOT_RUN,-
CTL-T13,NOT_RUN,-
CTL-T14,NOT_RUN,-
CTL-T15,NOT_RUN,-
CTL-T16,NOT_RUN,-
CTL-T17,NOT_RUN,-
CTL-T18,NOT_RUN,-
CTL-T19,NOT_RUN,-
CTL-T20,NOT_RUN,-
NUM-T01,NOT_RUN,-
NUM-T02,NOT_RUN,-
NUM-T03,NOT_RUN,-
NUM-T04,NOT_RUN,-
NUM-T05,NOT_RUN,-
NUM-T06,NOT_RUN,-
NUM-T07,NOT_RUN,-
NUM-T08,NOT_RUN,-
NUM-T09,NOT_RUN,-
NUM-T10,NOT_RUN,-
NUM-T11,NOT_RUN,-
NUM-T12,NOT_RUN,-
NUM-T13,NOT_RUN,-
NUM-T14,NOT_RUN,-
NUM-T15,NOT_RUN,-
NUM-T16,NOT_RUN,-
NUM-T17,NOT_RUN,-
NUM-T18,NOT_RUN,-
NUM-T19,NOT_RUN,-
NUM-T20,NOT_RUN,-
EXP-T01,NOT_RUN,-
EXP-T02,NOT_RUN,-
EXP-T03,NOT_RUN,-
EXP-T04,NOT_RUN,-
EXP-T05,NOT_RUN,-
EXP-T06,NOT_RUN,-
EXP-T07,NOT_RUN,-
EXP-T08,NOT_RUN,-
EXP-T09,NOT_RUN,-
EXP-T10,NOT_RUN,-
EXP-T11,NOT_RUN,-
EXP-T12,NOT_RUN,-
EXP-T13,NOT_RUN,-
EXP-T14,NOT_RUN,-
EXP-T15,NOT_RUN,-
EXP-T16,NOT_RUN,-
EXP-T17,NOT_RUN,-
EXP-T18,NOT_RUN,-
EXP-T19,NOT_RUN,-
EXP-T20,NOT_RUN,-
AI-T01,NOT_RUN,-
AI-T02,NOT_RUN,-
AI-T03,NOT_RUN,-
AI-T04,NOT_RUN,-
AI-T05,NOT_RUN,-
AI-T06,NOT_RUN,-
AI-T07,NOT_RUN,-
AI-T08,NOT_RUN,-
AI-T09,NOT_RUN,-
AI-T10,NOT_RUN,-
AI-T11,NOT_RUN,-
AI-T12,NOT_RUN,-
AI-T13,NOT_RUN,-
AI-T14,NOT_RUN,-
AI-T15,NOT_RUN,-
AI-T16,NOT_RUN,-
AI-T17,NOT_RUN,-
AI-T18,NOT_RUN,-
AI-T19,NOT_RUN,-
AI-T20,NOT_RUN,-
UX-T01,NOT_RUN,-
UX-T02,NOT_RUN,-
UX-T03,NOT_RUN,-
UX-T04,NOT_RUN,-
UX-T05,NOT_RUN,-
UX-T06,NOT_RUN,-
UX-T07,NOT_RUN,-
UX-T08,NOT_RUN,-
UX-T09,NOT_RUN,-
UX-T10,NOT_RUN,-
UX-T11,NOT_RUN,-
UX-T12,NOT_RUN,-
UX-T13,NOT_RUN,-
UX-T14,NOT_RUN,-
UX-T15,NOT_RUN,-
UX-T16,NOT_RUN,-
UX-T17,NOT_RUN,-
UX-T18,NOT_RUN,-
UX-T19,NOT_RUN,-
UX-T20,NOT_RUN,-
UX-T21,NOT_RUN,-
UX-T22,NOT_RUN,-
UX-T23,NOT_RUN,-
UX-T24,NOT_RUN,-
ARC-T01,NOT_RUN,-
ARC-T02,NOT_RUN,-
ARC-T03,NOT_RUN,-
ARC-T04,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
ARC-T05,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
ARC-T06,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
ARC-T07,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
ARC-T08,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
ARC-T09,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
ARC-T10,NOT_RUN,-
ARC-T11,NOT_RUN,-
ARC-T12,NOT_RUN,-
ARC-T13,NOT_RUN,-
ARC-T14,NOT_RUN,-
ARC-T15,BLOCKED,docs/ADOPTED_BASELINE.json#b1bcbbd938fb1f875fe3a4ef2398514fde0e4081d664276e6a8dd28a914a01dc
ARC-T16,NOT_RUN,-
ARC-T17,NOT_RUN,-
ARC-T18,NOT_RUN,-
ARC-T19,NOT_RUN,-
ARC-T20,NOT_RUN,-
ARC-T21,NOT_RUN,-
ARC-T22,NOT_RUN,-
<!-- BL_PROGRESS_END -->
