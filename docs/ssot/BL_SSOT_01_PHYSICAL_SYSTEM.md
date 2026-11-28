# BL-SSOT-01 — Physical System, Sensors and Actuators

**Issue:** v0.7.0 | 28 November 2026  
**Status:** v0.10 traceability candidate; G0 OPEN; not adopted; production qualification NOT_RUN
**Authority:** eight owners in Balance_Lab_SSOT_Traceability_v0.10.zip; SSOT-00 v0.8.0, SSOT-01–07 v0.7.0; exact identities in master checklist.
**Release profile:** Phase 1 FDP; simulation only  
**Owner:** physical model and physical signal semantics

**Integrated authority note:** Current candidate v0.10; previous revision records and source identities describe historical inputs. Current owner bindings and remaining G0 items are in this issue and the accompanying master checklist. No older owner overrides this suite.

## 0. Authority and source basis

This document owns the mechanical system, coordinate system, state, parameter bounds, force/torque semantics, ideal sensor and actuator profiles, energy relations and physical validity domain. SSOT-02 owns control, SSOT-03 owns time integration/event localization, SSOT-04 owns performance metrics, SSOT-05 owns learning and SSOT-07 owns concrete schemas. Requirements marked SHALL become normative upon adoption. No claim of hardware validation, OEM certification or completed implementation is made.

Historical sources: exact `Balance_Lab_Deploy.zip` and `Balance_Lab_PID_Audit.zip`, hashes and member hashes in the archived v0.5 source manifest (source archive hashes in SSOT-00; not an implementation dependency). The former's `physics(m,h)` returns `I=.12+m*h*h`, `G=9.81*(.3+m*h)`, `b=.08`; its `simulate` uses `acc=(G*sin(theta)-b*omega+u+d)/I`. The audit independently reproduces those coefficients and shows excellent numerical agreement within the tested cases, but does not validate a physical robot. Neither source is normative. This candidate retains the same nominal physics and changes input validation, physical interface and experimental semantics explicitly. The video is motivation only, not a calibration source.

The mathematical basis is rigid-body dynamics and Lagrangian mechanics, checked against the pendulum formulation in Tedrake [R1] and the general kinetic/potential energy formulation in Lynch and Park [R2]. Their simple pendulum convention is not this document's upright coordinate; the derivation below makes the transformation explicit.

## 1. Physical identity and release scope

**BL01-R001 — Model identity.** Phase 1 SHALL implement exactly `BL.PENDULUM.FIXED_PIVOT.1` (model semantics version 1.0.0): a planar uniform slender rigid rod with a rigidly attached point payload on its centreline, rotating around an immovable friction-damped pivot. An ideal external torque actuator is collocated with that pivot. There is one rotational degree of freedom. The pivot reaction does no work. Ground contact is not modeled. The upright reference is unstable in open loop.

A graphic may depict a physical apparatus, but must show a fixed pivot/support, not a rolling robot. No wheel translation, balancing through wheel traction, motor current, battery consumption, gearbox, backlash, Coulomb friction, flexibility, collision, 3D dynamics, actual load sensing or online mass change is represented. Phase 2 additions require independent IDs/profiles and qualification; no parameter substitution can turn this plant into a wheeled robot.

**BL01-R002 — Immutable plant.** Mass and payload position are fixed throughout each run. The payload may be changed before a new run only. Instantaneously changing mass or inertia during a run without momentum and energy accounting is prohibited. The UI SHALL describe the experiment as comparison across operating conditions, not continuous online payload adaptation.

## 2. Coordinates, state and units

**BL01-R003 — Coordinate convention.** In a right-handed inertial frame, x is horizontal right, y vertical up, z out of the page. Define theta measured clockwise from +y in the x-y plane. The positive generalized rotational axis is therefore -z. The pivot is at (0,0). For distance r along the rod, position is `(r sin(theta), r cos(theta))`. Positive omega = dtheta/dt increases theta; positive generalized torque increases omega. All actuator and disturbance torques use the generalized sign, not the +z vector sign. Gravity is `(0,-g)`. The UI screen-y inversion shall be a rendering transform only.

| Symbol | Meaning | Internal unit |
|---|---|---|
| theta | signed unwrapped upright angle | rad |
| omega | signed angular velocity | rad/s |
| M | rod mass | kg |
| L | rod length from pivot | m |
| mp | point payload mass | kg |
| h | point payload distance along rod | m |
| g | gravitational acceleration magnitude | m/s² |
| b | viscous damping coefficient | N·m·s/rad |
| I | total inertia about pivot | kg·m² |
| G | gravitational torque coefficient | N·m |
| tauRaw | requested generalized actuator torque | N·m |
| tau | applied generalized actuator torque | N·m |
| d | exogenous generalized disturbance torque | N·m |
| E | mechanical energy with zero at horizontal pose at rest | J |

**BL01-R004 — State.** Physical state is exactly `[theta, omega]`, in that order, finite binary64 numbers, with continuous evolution during a valid executed interval. PID integrator, filter, random seed, simulation clock and metric accumulators are not physical mechanical states. Angle is never wrapped or clipped by the plant. Phase 1 initializes omega=0; nonzero initial omega may be used in independent physics fixtures only, not selectable participant configuration. Display angles may be converted using 180/pi; no rounded UI value is fed back to the solver.

## 3. Parameter contract

**BL01-R005 — Release parameter envelope.** The following values are declared synthetic design choices inherited from the original experiment where applicable. They are not measurements of any particular robot or motor. Use closed intervals unless explicitly stated otherwise. Defaults define the baseline comparative demonstration; SSOT-04 may choose named presets within these bounds.

| Parameter | Default | Admissible Phase 1 values | Mutability |
|---|---:|---|---|
| rod mass M (kg) | 1.0 | exactly 1.0 | fixed |
| rod length L (m) | 0.60 | exactly 0.60 | fixed |
| gravity g (m/s²) | 9.81 | exactly 9.81 | fixed |
| damping b (N·m·s/rad) | 0.08 | exactly 0.08 | fixed |
| payload mp (kg) | 0.55 | 0 to 0.80 | pre-run |
| payload distance h (m) | 0.60 | 0.30 to 0.60 | pre-run |
| initial theta (rad) | 8*pi/180 | -25*pi/180 to +25*pi/180 | pre-run |
| initial omega (rad/s) | 0 | exactly 0 | fixed |
| actuator cap (N·m) | 12 | 2 to 20 | pre-run |
| pulse magnitude (N·m) | +1.5 | -5 to +5 | pre-run |
| pulse start (s) | 2.50 | fixed 2.50 | fixed |
| pulse end (s) | 2.75 | fixed 2.75 | fixed |
| absolute tilt termination (rad) | pi/2 | fixed pi/2 | fixed |

The signed angle and signed pulse extend the original nonnegative UI ranges by symmetry; tests must cover both signs. The release horizon and sample/integration intervals are owned by SSOT-03; its fixed Phase 1 horizon is 8 s. Pulse times here are physical profile constants; runtime shall schedule them as exact segment boundaries. Input control increments are UX choices, not quantization of the physical model. At mp=0, h is retained as configured metadata and has no physical effect; SSOT-05 must account for this invariance in its training and evaluation. Reject h out of range even when mp=0.

**BL01-R006 — Validation.** Reject missing, wrong type, non-finite, out-of-domain and incompatible profile values at the physical factory boundary. Do not coerce strings, substitute defaults for invalid fields, round, silently clip, or accept negative torque limits. A configuration error is not a failed physical experiment. Fixed constants are resolved internally by model identity; if an import supplies them they must match the identity's declared constants. Distinguish experiment validation from physics internal fixture evaluation (e.g. b=0 for energy conservation); fixture-only settings are never accepted via the release factory. All physical calculations shall detect non-finite intermediates; on a numerical fault no synthetic continuation or fabricated telemetry is permitted.

## 4. Mechanical derivation

**BL01-R007 — Mass and inertia.** The rod line density is M/L. Integrate about the pivot:

$$I_r=\int_0^L r^2(M/L)\,dr=ML^2/3.$$

A rigid point payload contributes mp*h², giving

$$I=ML^2/3+m_ph^2.$$

The total first moment about the pivot is `q = ML/2 + mp*h`, total mass `Mtot = M+mp`, centre-of-mass distance `rc=q/Mtot`. Define

$$G=gq=g(ML/2+m_ph).$$

I is strictly positive; q and G are positive. These quantities are derived, not independently editable. Across the declared rectangular domain, I is in [0.12, 0.408] kg·m² and G in [2.943, 7.6518] N·m. Do not assume independent sampling of I and G because they share mp,h. The exact derived values are recomputed from authoritative configuration for every run.

**BL01-R008 — Dynamics.** Velocity of material at r has squared norm r² omega². The kinetic and potential energies are

$$T=\tfrac12 I\omega^2,\qquad V=G\cos\theta.$$

With Lagrangian `T-V` and nonconservative generalized torque `-b*omega+tau+d`, Euler–Lagrange gives

$$I\ddot\theta=G\sin\theta-b\omega+\tau+d.$$

An independent moment check uses physical +z torque `x F_y = -r mg sin(theta)`; its projection onto -z is positive, consistent with destabilizing gravity. The state derivative is

$$f(x,\tau,d)=[\omega,(G\sin\theta-b\omega+\tau+d)/I]^T.$$

Inputs tau,d represent actual instantaneous torque over each scheduled segment. No controller, clipping, RNG, integrator update or event detection occurs inside f. The physical evaluator is pure, deterministic and uses radians. Stage-state evaluation beyond the experimental threshold is allowed for numerical event bracketing; it is not an accepted continuing trajectory. Nonfinite values cause a fault, not a fall.

## 5. Equilibrium and analytical interfaces

**BL01-R009 — Equilibrium and linearization.** With zero applied and disturbance torque the exact equilibria are theta=k*pi, omega=0. The Phase 1 reference is theta=0. At this equilibrium the linearization is

$$A=\begin{bmatrix}0&1\\G/I&-b/I\end{bmatrix},\quad B_u=B_d=\begin{bmatrix}0\\1/I\end{bmatrix}.$$

Here B_d denotes the disturbance input matrix in continuous time, not the discrete plant input matrix of SSOT-02. Use explicit names in code to avoid confusion. Open-loop poles satisfy `I*s²+b*s-G=0`; since I,G>0 one root is positive and the other negative. At theta=pi the gravity derivative reverses sign and the damped open-loop equilibrium is locally asymptotically stable; this downward equilibrium is outside the participant experiment's termination envelope. SSOT-02 shall compute controller stability using its own actual realized sampled dynamics, not only this continuous plant.

Static torque required at angle theta is `tau=-G*sin(theta)-d`, with omega=0. For a given static d, an equilibrium at a specified angle is feasible if `abs(G*sin(theta)+d)<=cap`. This is a static necessary and sufficient torque condition for zero acceleration at rest, not a dynamic capture region or a stability guarantee. At upright with a persistent disturbance, balancing requires tau=-d. Saturation cannot be bypassed by AI.

## 6. Sensor and actuator profiles

**BL01-R010 — Ideal sampled observation.** `BL.SENSOR.IDEAL_SAMPLE.1` returns theta and omega from the accepted physical state at each controller sample instant. No noise, latency, bias, quantization, differentiation or filtering is modeled. Observation timestamp equals sample timestamp; units and validity explicit. The exact payload mp,h are configuration/design information available to analytical and ML schedulers before the run. They are not values inferred by an onboard sensor. All comparators have the same feedback observation. A fixed controller can deliberately retain pre-designed gains; that is a controller design distinction, not a sensor advantage. The disturbance schedule is known to experiment/runtime but SHALL NOT be directly passed to the PID or learned gain predictor as privileged runtime information. Phase 1 does not implement online sensor estimation.

**BL01-R011 — Ideal saturated actuator.** `BL.ACTUATOR.IDEAL_TORQUE_LIMIT.1` maps finite requested torque to actual torque via `max(-cap,min(cap,tauRaw))`. Physical torque is held by the runtime, not by this stateless map. The output record includes raw torque, applied torque, cap, `clipped = abs(tauRaw)>cap`, and `atLimit = abs(tau)>=cap`. Equality is at-limit but not clipped. No actuator lag, rate limit, dead zone or power model is implied. Invalid cap or nonfinite command is rejected, not interpreted as an extreme valid command. SSOT-02 owns anti-windup using these outputs; SSOT-03 owns interval attribution. External disturbance is NOT clipped by the actuator: it acts independently on the pivot. No hidden torque rescaling or gain changes.

**BL01-R012 — Disturbance profile.** `BL.DIST.TORQUE_PULSE.1` applies d=amplitude for t in [2.50,2.75) s, zero elsewhere. Zero amplitude means no disturbance. Values are in N·m, not force in N. Impulse for the nominal pulse is 0.375 N·m·s; it is not energy. External force, terrain, impact and payload addition are not interchangeable with this torque pulse. SSOT-03 must split integration at both edges; use left-segment constant d through its integration endpoint and next segment d at the following interval. This prevents RK4 endpoint contamination at a discontinuity. The exact event precedence belongs to SSOT-03.

## 7. Energy and physical interpretation

**BL01-R013 — Mechanical energy identity.** `E=0.5*I*omega²+G*cos(theta)`; potential reference is arbitrary but fixed. For constant plant parameters,

$$\dot E=\tau\omega+d\omega-b\omega^2.$$

Thus actuator signed work `Wa=integral(tau*omega dt)`, disturbance signed work `Wd=integral(d*omega dt)`, dissipation `D=integral(b*omega² dt) >= 0` and energy balance `E1-E0=Wa+Wd-D`. Absolute mechanical effort is `integral(abs(tau*omega) dt)`; it differs from signed net work and is not electrical energy, power consumption or battery use. SSOT-04 owns numerical quadrature, metric windows and normalization. SSOT-03 owns consistent integration and event truncation. All work must use actual applied torque, not raw commanded torque. UI shall identify negative actuator power as mechanical energy absorption, without implying regenerative hardware.

With no actuation/disturbance, energy is nonincreasing for b>=0; for b=0 the exact continuous dynamics conserve it. With nonzero actuation/d, energy need not decrease. Numerical conservation within a tolerance is a solver test, not evidence of material realism.

## 8. Physical termination and display

**BL01-R014 — Threshold.** The experiment ends at the first reached absolute angle pi/2. This is a pedagogical failure threshold, not a modeled impact or ground contact. SSOT-03 shall locate the event, record terminal state/time and omit any unexecuted command. No extrapolated trace or animation past the terminal event. Crossing in either direction is equivalent. The local stability classification remains independent of this finite-horizon termination; a mathematically unstable equilibrium can remain exactly at rest in an ideal deterministic simulation.

**BL01-R015 — Visualization.** The renderer shall derive rod and payload positions from the actual state and declared dimensions, using a consistent orthographic physical schematic. It may change scale or use symbolic line widths and payload marker size, but must not imply geometric scale for the point mass. The pivot stays fixed; show the upright reference and signed angle, optional torque direction and disturbance status from trace. No independent animation oscillator, wheel locomotion, real sensor readings or hidden filtering. Rendering shall not feed back into physics.

## 9. Logical interfaces and ownership handoffs

| ID | Producer → consumer | Required semantics |
|---|---|---|
| BL01-IF-A / IF-01 | plant factory → 02/03/04/05/06 | model ID/version, validated mp,h, fixed M,L,g,b, derived I,G, state order, units, linearization, validity |
| BL01-IF-B / IF-02 | observation map → 02/03 | sample timestamp, theta,omega, profile ID, validity; no truth leakage beyond declared ideal state |
| BL01-IF-C / IF-02 | 02 → actuator map → 03 | tauRaw, cap, tau, clipped, atLimit; held interval association by 03 |
| BL01-IF-D / IF-04 | disturbance profile → 03 | pulse start/end, signed amplitude, segment boundaries |
| BL01-IF-E / IF-05/06 | physical evaluator → 03/04 | state derivative, energy and instantaneous power quantities, no accumulated metric ownership |
| BL01-IF-F | plant factory → 05 | mp,h and model identity; target compatibility by 02/05; no inferred load claim |
| BL01-IF-G | plant state → 06 | true spatial geometry, signed tilt, payload location and physical status; no GUI physics |

SSOT-07 defines concrete field names/types and error codes. This table is the semantic contract. A mismatch with the controller, runtime, AI or UI owner must be resolved in the owning SSOT before G0 adoption, not by a compatibility hack in production code.

## 10. Verification protocol and acceptance criteria

**BL01-R016 — Independent qualification.** Use closed-form fixtures, independent energy/moment derivation and a separate reference evaluator. For scalar algebra fixtures use absolute error <=1e-12 in the stated SI unit or relative error <=1e-12 (larger allowance); for finite-difference Jacobians use a central step of 1e-6 in each state coordinate and absolute discrepancy <=1e-7 in corresponding derivative units. State exactly equal to zero under zero input shall yield zero derivative. For saturation and validation use exact branch outcomes and rejection, not approximate tolerance. The tolerances are candidate predeclared acceptance criteria for binary64 algebra, not physical measurement accuracy. Integrated trajectory/event/energy tolerances are owned by SSOT-03 and must be independently specified before implementation tests. No test marked PASS merely because a fixture is defined.

| Test ID | Input / independent expectation | Production acceptance |
|---|---|---|
| PHY-T01 | mp=0, any valid h: I=.12, G=2.943, rc=.30 | numerical tolerance; h invariance |
| PHY-T02 | mp=.55,h=.60: I=.318, G=6.1803, rc=.63/1.55 | numerical tolerance |
| PHY-T03 | mp=.8,h=.6: I=.408, G=7.6518, rc=.78/1.8 | numerical tolerance |
| PHY-T04 | theta=omega=tau=d=0 for all domain corners and grid | zero derivative |
| PHY-T05 | mp=0, theta=0,omega=0,tau=1,d=0 | acceleration 8.333333333333333 rad/s² |
| PHY-T06 | nominal unloaded, theta=pi/6,omega=0,tau=d=0 | acceleration 12.2625 rad/s²; sign reverses for negative angle |
| PHY-T07 | nominal unloaded, theta=0,omega=1,tau=d=0 | acceleration -2/3 rad/s² |
| PHY-T08 | nominal unloaded, theta=pi/6,omega=0,tau=-1.4715,d=0 | zero acceleration within tolerance |
| PHY-T09 | compare f(-theta,-omega,-tau,-d) with -f(theta,omega,tau,d) | symmetry at both signs over declared test grid |
| PHY-T10 | numerical Jacobian of f at upright; independent analytic A,B | finite-difference tolerance |
| PHY-T11 | cap=12, raw=-13,-12,0,12,13 | applied=-12,-12,0,12,12; clipped only at ±13; atLimit at ±12/13 |
| PHY-T12 | cap=-1,0,NaN,Inf; invalid mass/height, string/missing inputs | explicit rejection before execution |
| PHY-T13 | pulse at t=2.5-epsilon,2.5,2.75-epsilon,2.75 (epsilon=1e-6 s) | 0, amplitude, amplitude, 0; segment scheduling in 03 |
| PHY-T14 | E derivative from chain rule for theta=.2,omega=-.7,tau=2,d=-1 | match torque-power identity; D rate=.0392 W |
| PHY-T15 | integrated free damped/undamped fixture, driven and pulse cases | SSOT-03 R017 energy/reference thresholds |
| PHY-T16 | terminal crossing in both directions, no post-event force | SSOT-03 localization and trace contract |
| PHY-T17 | render exact theta=0 and +/-pi/6, two h values | pivot invariant, correct projection/sign, actual state only |
| PHY-T18 | nominal/maximum h, zero mass with two h values | no difference in derived dynamics for zero mass; ML invariance tested by 05 |

Qualification grid: masses 0 to .8 in .05 increments (17), heights .3 to .6 in .05 increments (7), giving 119 parameter configurations; include exact corners and both signed angular/torque cases. A test grid is not proof of global robustness. Independently generated Python fixtures may live under research/test assets after G0, not inside production plant code. Authoring-check evidence remains in the archived predecessor; no production test execution is implied.

## 11. Phase 2 extension boundaries

**BL01-R017 — Deferred profiles.** The following require separate mathematical identities, parameter evidence and tests: sensor noise/bias/latency and state estimators; motor electrical/mechanical dynamics and gearing; nonlinear friction and backlash; time-varying payload with momentum exchange; cart-pole and two-wheel robot with translational coordinates, wheel/rotor inertias, no-slip or traction laws, contact constraints and control forces. Wheel-ground coupling is essential to wheeled balancing; a fixed pivot torque cannot be renamed as a wheel torque model. Physical hardware experiments require measured parameter identification and independently reviewed safety constraints. No virtual-lab release authorizes hardware actuation.

## 12. Traceability and open decisions

| Requirement group | Master obligations / historical repair | Owner confirmation needed |
|---|---|---|
| R001–R005 | BL00-R002/R006/R007/R019; M01 | 02/03/05/06 |
| R006 | BL00-R011; P08 | 07 validation schema |
| R007–R009 | BL00-R006/R009/R010/R012 | 02 linear/sampled design, 03 solver |
| R010–R012 | BL00-R007/R008/R009; P06/P12 | 02 anti-windup and 03 scheduler |
| R013–R014 | BL00-R009/R010/R014; P09/P10 | 03 event & quadrature, 04 metrics |
| R015 | BL00-R015; M01 | 06 interaction and schematic |
| R016 | BL00-R017; P15 | 03/07 test thresholds & execution |
| R017 | BL00-R019 | Phase 2 revision |

Decisions for review: D01-01 fixed-pivot model only; D01-02 ideal sensors and saturated torque only; D01-03 fixed payload per run; D01-04 signed initial angle/pulse extension; D01-05 fixed nominal plant constants and 90-degree threshold; D01-06 fixed pulse interval; D01-07 algebraic tolerances. These are candidate decisions in this issue. Current bindings are in SSOT-02–07; final reconciliation/adoption and executable tests remain pending. No unresolved physics implementation default is delegated to the GUI. No production code or adopted qualification is claimed.

## 13. Reference register

- [R1] Russ Tedrake, *Underactuated Robotics*, Ch. 2, The Simple Pendulum, equations of motion and energy discussion. https://underactuated.mit.edu/pend.html — original reference page reopened 28 November 2026. The reference uses a different angle convention; equations in this SSOT independently derived for upright clockwise angle and distributed rod mass.
- [R2] Kevin M. Lynch and Frank C. Park, *Modern Robotics: Mechanics, Planning, and Control*, Ch. 8.1, Lagrangian Formulation of Dynamics. https://modernrobotics.northwestern.edu/nu-gm-book-resource/chapter-8-1-lagrangian-formulation-of-dynamics-part-1-of-2/ — original reference page reopened 28 November 2026; general energy formulation, not a validation of these parameters.
- [R3] Tedrake, *Underactuated Robotics*, Ch. 3, Acrobots, Cart-Poles, and Quadrotors. https://underactuated.mit.edu/acrobot.html — original reference page reopened 28 November 2026; separate coupled dynamics motivate model boundary, not a wheeled-model specification.
- [R4] Historical prototype and PID audit identified by the archived v0.5 source manifest (source archive hashes in SSOT-00; not an implementation dependency). Their observed results are not acceptance thresholds for this release.

## 14. Historical source lineage — Exact staged identity, revision authority and scope of hardening

- Parent archive: `Balance_Lab_SSOT_Lean_v0.6.zip`, SHA-256 `ab2d122a1a7e7c679dae696c3a2e2236ffbdd0d7a2c67e5cf2c4d51f4b6c87ed`.
- Parent member: `BL_SSOT_01_PHYSICAL_SYSTEM.md`, issue v0.2.0, SHA-256 `ba8653435ff1816255bad13a7e56a0b4d6b3ba272b9d2dd56b5e1acd32d52771`. Parent CRC, sidecar hash and extracted member identity checked.
- Staged governance: `BL_SSOT_00_MASTER_GOVERNANCE.md` v0.4.0, SHA-256 `c1e1a524e6866909e16f613cdb789ea4cfc2d5dd9ef8159f15720632b6655077`.
- At individual SSOT-01 v0.3.0 delivery, other owners remained unchanged. This is a historical source statement; the current integrated owner versions are in the master checklist.
- Historical prototype `Balance_Lab_Deploy.zip` SHA-256 `8a73b1876f1363f6d85a79c884cd252fd42e7d3606428d7dc25bddfd0951483a`; original physical evaluator and simulation body re-opened. The equations are retained; prototype interfaces and audit results are not current execution contracts.

All 17 requirement identifiers and 18 PHY test identifiers remain in their original ownership. Sections 15–21 below make the earlier requirements operational; the stated refinements resolve the specific ambiguities in §22 and shall be applied together with §§1–13. They do not create a parallel implementation path. In particular, §16 distinguishes the plant factory from experiment validation and from numerical stage validation, rather than interpreting §3 as requiring the plant factory to accept unrelated experiment fields. Where a downstream concrete schema needs amendment, the interface obligation is explicit in §21; this does not silently rewrite that owner. No model semantics version bump is warranted for the unchanged mathematical plant and unchanged release profile; documentation issue is incremented. If subsequent reconciliation changes physical equations, signal semantics or valid configuration, review whether the corresponding compatibility identity must change before adoption. This remains a candidate pending G0; no engineering or product certification is implied.

## 15. Mechanical model elaboration (R001–R004, R007–R009, R013)

### 15.1 Exact assumptions and degrees of freedom

The rod is a one-dimensional uniform mass distribution of length L, with negligible transverse section for its inertia. The point payload has mass but zero intrinsic inertia, and remains fixed to the rod at radius h; no relative motion exists. M describes the unloaded rod only, not the combined mass. The pivot is assumed fixed in an inertial frame, with an ideal bearing reaction and a separate viscous moment. Its position does not accelerate. The actuator and external disturbance are ideal independent couples about the pivot, not forces at the rod tip. Gravity acts uniformly downward, with constant g. Viscous damping acts on angular velocity relative to the stationary pivot. With one coordinate, the inertia is constant for a frozen plant and there is no velocity-product term in the rotational equation. These assumptions are deliberately idealized; the model is neither an identified commercial device nor a model of an underactuated cart-pole. In particular, a directly torque-actuated fixed-pivot pendulum has one actuated degree of freedom. Do not describe it as a wheeled self-balancing vehicle or as underactuated simply because the upright equilibrium is unstable.

The configuration is continuous in the allowed interval; the UI increment does not discretize the physical plant. Even at mp=0, the originally configured h is retained for provenance. A mass of zero removes its inertial and gravitational contribution; it is not a payload at the origin. An infinitesimal positive mass is not zero. The plant shall not perform any feature canonicalization reserved for the ML owner. No random perturbation is inserted at upright or to make one controller visibly fail.

### 15.2 Full kinematics and independent moment derivation

Let `er=(sin(theta),cos(theta))`, `et=(cos(theta),-sin(theta))`. The rotation axis for positive theta is -z. For any material point at fixed distance r, position, velocity and acceleration are

$$p=r e_r,\quad v=r\omega e_t,\quad a=r\alpha e_t-r\omega^2 e_r,\qquad \alpha=\dot\omega.$$

The tangential acceleration contributes the generalized inertial moment `r² dm * alpha`. The radial centripetal term is along the rod and contributes zero pivot moment. With gravity vector `(0,-g)`, physical +z moment `p_x*(-g dm)` is negative for positive small theta; generalized moment about -z is its negative. Integrating over the rod and adding the point mass gives

$$\int_0^L g r\sin\theta\,(M/L)\,dr+m_pgh\sin\theta=G\sin\theta.$$

Damping is `-b*omega`, so the generalized rotational balance is exactly

$$\left(\int_0^L r^2(M/L)dr+m_ph^2\right)\alpha=G\sin\theta-b\omega+\tau+d.$$

This Newton–Euler derivation independently confirms the sign convention of §4. For a clockwise positive theta above the horizontal and zero omega/inputs, gravity produces positive angular acceleration (except theta=0). A negative theta gives the opposite. Positive applied torque increases angular acceleration; positive omega produces a negative damping torque. Do not use physical +z torque directly in this scalar equation without negating it. No additional gravity term, centrifugal torque, effective-length substitution, mass-normalization of torque or empirical acceleration scaling is permitted.

A graphical world coordinate is computed by the same kinematic definition for the rod tip r=L, its geometric center r=L/2, and the payload r=h. The combined center of mass is `rc*er`, where `rc=q/(M+mp)`; the rod center, payload position and combined center of mass are different quantities. A point payload marker does not have a specified diameter. The renderer may use symbolic thickness and marker size, not convert them to physical inertia. Pivot reaction forces and centripetal loads are not required output variables in Phase 1; if a future profile adds them, force and reaction conventions must be independently specified. Their omission does not invalidate the pivot moment equation.

### 15.3 Parameter dependency and analytical range facts

The physical domain is a rectangle in (mp,h), not in (I,G). Their dependencies are explicit:

$$\frac{\partial I}{\partial m_p}=h^2,\quad\frac{\partial I}{\partial h}=2m_ph,\quad\frac{\partial G}{\partial m_p}=gh,\quad\frac{\partial G}{\partial h}=gm_p.$$

Both I and G are nondecreasing in either physical parameter. The upright small-signal gravity coefficient `G/I` need not increase with mass; in fact

$$\frac{\partial(G/I)}{\partial m_p}=\frac{g h(ML^2/3-(ML/2)h)}{I^2}.$$

For the prescribed L=.60 m, this derivative changes sign at h=.40 m, and is exactly zero at that height. This is not a claim that open-loop pole locations are invariant there: `b/I` still changes. In particular, increasing a distal load may reduce angular acceleration per unit torque, while changing gravitational stiffness and damping rate. Correct the common misconception that a heavier payload universally produces a faster open-loop fall or that mass alone determines controller gains. The analytical scheduler uses both physical parameters, not a single mass heuristic.

For the release plant, define the inertia I, first moment q, total mass Mtot, center distance rc, G and damping from §4. Exact mathematical limits: Mtot ∈ [1,1.8] kg, q ∈ [.3,.78] kg·m, rc ∈ [.30,.78/1.8] m, I ∈ [.12,.408] kg·m², G ∈ [2.943,7.6518] N·m. The rc bounds follow because the rod center is .30 m and all payload positions are at or above that radius, with maximum rc at maximal mp and h. They are sanity checks, not independent editable fields or artificial state clipping bounds. Binary64 arithmetic may differ from decimal mathematical endpoints by a rounding unit; the defining computation is authoritative, not a second exact decimal equality test against a derived endpoint.

With admissible applied torque and disturbance and constant b=.08, an analytical conservative rate bound for the exact continuous solution from omega0=0 follows from `I*d|omega|/dt <= G + cap + |amplitude| - b*|omega|` (upper right derivative at omega=0). It is

$$|\omega(t)|\leq \frac{G+cap+|amplitude|}{b}(1-e^{-bt/I})$$

and is at most `(7.6518+20+5)/.08 = 408.1475 rad/s` over the release domain. This is a loose diagnostic physical bound, not an operating rating, new failure criterion, accuracy proof, or a bound on arbitrary numerical trial states. SSOT-03 remains responsible for detecting numerical faults and threshold events. Never clamp omega to this bound or terminate a valid run because a conservative diagnostic is displayed. No claim about a globally invariant region of upright balance follows from this bound.

### 15.4 Equilibrium, local analytical interface and static torque feasibility

For constant `tau+d`, a static state `(theta*,0)` satisfies `G*sin(theta*)+tau+d=0`; the zero-input equilibria of §5 follow. For an arbitrary equilibrium the linearization is

$$A(\theta_*)=\begin{bmatrix}0&1\\(G/I)\cos\theta_*&-b/I\end{bmatrix},\quad B=\begin{bmatrix}0\\1/I\end{bmatrix}.$$

The release design port always returns the matrix at theta*=0 with zero equilibrium input. It is not a trajectory-varying linearization and must not use the current or initial nonzero angle. The scalar B is the input column for either applied actuator or disturbance; for independent inputs the continuous input matrix would be `[B B]`. Denote continuous `B` or `B_u`/`B_dist`, never conflate the latter with discrete `Bd` in SSOT-02. No discretization, control pole placement, controllability conditioning or eigenvalue selection belongs in this physical module.

At upright the roots satisfy `s²+(b/I)s-G/I=0`. Since G>0 and I>0, use the cancellation-avoiding expressions below for independent reference calculations (the production closed-loop root algorithm belongs to SSOT-02/07):

```
Droot = sqrt(b*b + 4*I*G)
sPlus = 2*G / (Droot + b)
sMinus = -(Droot + b)/(2*I)
```

One positive root proves local open-loop instability; this neither forces motion from exact unperturbed upright nor implies every finite-horizon trajectory crosses the threshold. At the downward equilibrium theta=pi, the characteristic polynomial has positive damping and positive stiffness; b>0 yields local asymptotic stability. This is an analytical teaching result outside Phase 1 accepted states; a runtime may not start a downward equilibrium experiment under the release profile. Mathematical theta=k*pi values may not evaluate to exact sine zero in binary64; only the exactly represented upright zero case has an exact zero derivative requirement.

At rest, the torque required to maintain a specified angle under a constant exogenous moment is `tauRequired=-G*sin(theta)-d`. Define the static feasibility statement `abs(tauRequired)<=cap`; equality is feasible in the ideal static model and leaves zero margin in that direction. This is not a new preflight rejection for experiment configurations; it says nothing about transient capture, closed-loop asymptotic stability, angular rate, integral state, or whether a specific controller can supply that torque. For example, at upright under a +5 N·m disturbance, a 2 N·m cap cannot statically cancel it while it persists; a 12 N·m cap can, but recovery after a short pulse remains a dynamic question. At maximum load and theta=25 degrees with d=0 the gravity torque is about 3.2338 N·m; the 2 N·m cap cannot hold that pose. The configured initial angle remains valid; an experiment may succeed or fail subsequently depending on the trajectory. No rejection or hidden gain correction is made from this illustrative static check. It is an analytical explanation, not an additional mandatory user control or extra simulation state.

### 15.5 Energy, power and work semantics

The same constant I and G from the plant definition are used for the energy evaluator. Its zero datum is horizontal at rest, with potential `G*cos(theta)`; `E` is not forced nonnegative for trial states outside the release envelope. Neither energy nor damping modifies the ODE independently. Given finite state and held inputs, the instantaneous quantities are

| Quantity | Formula | Unit / sign |
|---|---|---|
| Kinetic energy T | `0.5*I*omega*omega` | J, nonnegative |
| Potential energy V | `G*cos(theta)` | J, datum-dependent |
| Mechanical energy E | `T+V` | J |
| Actuator power Pa | `tau*omega` | W, signed |
| Disturbance power Pd | `d*omega` | W, signed |
| Viscous dissipation rate Pvisc | `b*omega*omega` | W, nonnegative |
| Net mechanical energy rate | `Pa+Pd-Pvisc` | W, signed |
| Absolute actuator mechanical power | `abs(Pa)` | W, nonnegative |

At rest, a nonzero static holding torque has zero mechanical power, not zero electrical power in a real actuator. Negative actuator power means mechanical energy is extracted from the modeled system, not guaranteed electrical regeneration. At theta=0 and omega=0, energy is G; this is the upright potential maximum, not a zero-energy reference. At theta=pi/2 mathematically potential is zero, but `cos(pi/2)` in binary64 need not be zero; no artificial zero snapping. At zero input and b=0, continuous exact energy is constant. With b>0 it decreases or remains momentarily constant. At a torque jump, theta, omega and E are continuous (finite step in torque, not a delta impulse); acceleration and instantaneous power may jump. Numerical energy balance is checked using the accepted trajectory and actual held inputs with SSOT-03/04 quadrature, not by assuming the stored Hermite theta derivative exactly equals stored omega; this is an approximation discrepancy to be tested. Do not compute work from the PID raw command, from frame-to-frame SVG displacement, from a torque applied after termination or from `G*sin(theta)` as though it were an actuator. Preserve signed work separately from absolute effort; no motor-efficiency or electrical-energy labels in this profile.

## 16. Physical implementation contract (R003–R008, R010–R012, R016)

### 16.1 Ownership and concrete data alignment

The physical owner defines mathematical meaning and exact validation semantics. The current SSOT-07 R004–R006 owns serialization, exact public keys, domain result wrappers and validation composition. The following bindings deliberately reuse that candidate rather than inventing a second public schema. Names of logical operations below describe required behavior, not additional public API routes; SSOT-07 will freeze the exact exported TypeScript functions and their imports.

| Value or port | Current SSOT-07 binding / semantics |
|---|---|
| Physical parameter configuration | `PlantConfig={modelId,modelVersion,mpKg,hM}` with exact model identity/version in R001 and validated input bounds |
| Derived plant | `PlantDefinition={config,rodMassKg,rodLengthM,gravityMS2,dampingNmSRad,inertiaKgM2,gravityCoefficientNm,centerOfMassM}`; all derived fields computed by the factory |
| Experiment-only initial angle and cap | `ExperimentConfig.theta0Rad`, `.capNm`; validated by composed configuration validation; not part of PlantConfig |
| Experiment-only pulse | `ExperimentConfig.disturbanceNm`; profile edges fixed by this owner |
| State | exact two-element tuple `[thetaRad,omegaRadS]`, not an angle in degrees nor a mixed vector with PID state |
| Linearization | `{A:[[number,number],[number,number]],B:[number,number]}`; rows/columns in state order; continuous plant |
| Observation | `{timeUs,thetaRad,omegaRadS,sensorProfileId}` exactly per R005; successful record is valid, errors returned separately rather than a fabricated `valid` field |
| Actuation | `{rawNm,capNm,appliedNm,clipped,atLimit}` exactly per R005; profile identity supplied in resolved profile/header, not an added mutable field |
| Held external torque | signed `dNm` in segment, amplitude `disturbanceNm` in request, exact profile identity in resolved header |
| Energy/power | pure physical evaluator quantities in §15.5; exact return names and file/API placement to be bound by 07, no separate persistent trajectory format |

`G` always means gravity coefficient (N·m); `g` is acceleration (m/s²). The runtime's numerical step size is not physical payload height. The `B` returned by physics is a continuous vector; controller code alone owns its ZOH transformation. `theta0Rad` is a configured initial state, not the reference setpoint. Raw torque may exceed the cap legitimately. The cap restricts applied actuator torque, not the algebraic sum of all moments. `Pvisc` is power, not the PID proportional term. These distinctions shall survive code, telemetry and UI labels.

### 16.2 Validation stages and exact admissibility

Validation at a trust boundary is performed before allocating trajectories, training inference or advancing a state. Composed validators may report the first deterministic error or a complete structured diagnostic as prescribed by 07; no partially constructed success is permitted. The physical factory is a closed-schema operation on `PlantConfig` only, and does not require cap, pulse, initial angle or timing fields it does not own. Shared physical checks are reused by the overall experiment validator and actuator/observation ports, not copied into GUI handlers. No fixed constant is accepted as an editable override; in external evidence an embedded `PlantDefinition` or profile header is separately checked against recomputation and compatibility rules of 07. In particular, a malicious evidence package cannot override inertia, gravity coefficient or b by inserting values in PlantConfig. If an import contains a recognized derived record, its model identity and each claimed physical value must agree with recomputation according to the evidence validation semantics of 07; a conflicting value is rejected, not used or silently rewritten.

| Input | Exact acceptance condition |
|---|---|
| PlantConfig object | Non-null record with exactly the four public keys in R005 of 07; no missing/extra/duplicate keys at external serialization boundary; exact strings for model ID/version |
| mpKg | Binary64 number, finite, `0 <= mpKg <= 0.8`; no string, null, boolean or unit coercion |
| hM | Binary64 number, finite, `0.30 <= hM <= 0.60`, even if mpKg=0 |
| theta0Rad | Finite binary64 `-thetaInitMax <= theta0Rad <= thetaInitMax`, where `thetaInitMax=(25*Math.PI)/180` is the single shared bound; default `(8*Math.PI)/180`; do not use a rounded decimal bound |
| capNm | Finite binary64 `2 <= capNm <= 20` |
| disturbanceNm | Finite binary64 `-5 <= disturbanceNm <= 5` |
| Runtime fixed initial rate | Exactly zero; no user field for omega0; test fixtures can explicitly supply other finite values outside the release input contract |
| Scheduled observation time | Safe integer microseconds, nonnegative and in runtime's valid scheduled interval; membership in the sample schedule established by runtime, not inferred from rounded seconds |
| External state tuple | Exactly length 2, finite numbers; reject missing elements, holes, extra elements and nonfinite values; no conversion from degrees or wrapping |
| Raw actuator torque | Any finite binary64 number (no additional finite magnitude limit in this owner); cap separately validated; a legitimate finite command above cap is not itself a numerical fault |

Closed bounds are tested directly after canonical unit conversion and normalized configuration negative zero (07 R004). No epsilon expansion, approximate snapping, or rounding is used for input admissibility. Degree presentation/input belongs to 06/07: canonical conversion for a degree entry is `deg*Math.PI/180` after finite validation; the same expression defines presets and bounds, avoiding inconsistent endpoint rounding. Exact degree endpoints accepted in UI must convert to exact canonical endpoints. No conversion twice, no implicit degrees in SI ports. Normalization of -0 in canonical configurations is not an extra physical deadband; no near-zero mass, angle, rate or command is snapped. Internal numerical signed zero is mathematically zero; no requirement for bitwise sign of zero across engines. Follow 07 canonical serialization for evidence. Reject an adjacent representable value outside a bound; accept adjacent inside values. Unknown keys in external records are rejected by 07 before a domain object is constructed.

Distinguish these three contexts, rather than applying the initial-angle bound to every derivative call:

1. **Preflight input:** invalid user data or profile → configuration rejection (current 07 `INVALID_CONFIGURATION` or `UNSUPPORTED_VERSION`/`INCOMPATIBLE_ARTIFACT` where appropriate), no trajectory/physical failure. External parser rejects duplicate keys and invalid representations. A recognized but unsupported version is not a fallback to current semantics.
2. **Validated runtime values:** internal physical functions consume finite trusted parameters and state; they still check local invariants and nonfinite outputs. A wrong internal state, cap or command discovered after execution starts is a numerical or engine fault according to its origin (07/03), not a new user configuration error and not a threshold event. No nonfinite state is accepted. The runtime must not call the observer or advance from an already terminal state. A finite RK stage may lie outside the allowed participant initial angle or beyond ±pi/2, solely to bracket/localize a trial event; the plant evaluator must not reject it solely on those grounds. No stage becomes accepted just because it is finite.
3. **Independent mathematical fixtures:** private test reference code may use b=0, nonzero omega0, alternative pulse timing or a different cap if declared by the test. Do not expose a `test=true` flag, alternate browser route or imported configuration that bypasses the release factory. Tests exercising a release boundary use the genuine release values. Fixture data and acceptance scopes must be labeled in tests and evidence. An isolated reference fixture cannot be exported as a qualified participant run.

The physical kernel is pure and does not use the current wall clock, network, random generator, mutable UI state or global mutable state. Constant profile data are read-only. The validated configuration is snapshotted; all lanes use the same immutable physical definition by value; changes in a draft never alter the already resolved plant. Shared objects may be reused if immutable; numerical state values and controller state cannot be shared mutably. The factory checks finiteness of derived values and positive I. A failure to compute valid derived values after successful configuration validation is an invariant/engine fault, not an excuse to change defaults.

### 16.3 Deterministic algebra and operation order

For the release implementation, use binary64 with the following straightforward operation grouping; equivalent independent mathematical formulas are permitted in reference tests. Do not use float32, decimal-round intermediate physical values, fitted approximations of sin/cos, hidden unit factors or a numerical differentiation of the potential in the production derivative. Full precision computation and exact operation order make cross-module consistency testable; cross-engine numerical equivalence rather than universal bitwise identity is governed by 03/07.

```
# Mathematical specification pseudocode; not a generated production file.
plant(cfg):
    validatePlantConfig(cfg)
    M=1.0; L=0.60; g=9.81; b=0.08
    mp=cfg.mpKg; h=cfg.hM
    Irod=(M*L*L)/3
    Ipayload=(mp*h)*h
    I=Irod+Ipayload
    q=(M*L)/2+mp*h
    G=g*q
    Mtot=M+mp
    rc=q/Mtot
    requireFinite(Irod,Ipayload,I,q,G,Mtot,rc,b,g)
    require I>0 and G>0 and Mtot>0 and 0<rc<=L
    return immutable PlantDefinition using current 07 keys

initialState(validatedExperiment):
    return [validatedExperiment.theta0Rad, 0]

physicalDerivative(plant, state, appliedNm, heldDisturbanceNm):
    requireFinite(state[0],state[1],appliedNm,heldDisturbanceNm)
    theta,omega=state
    gravityMoment=plant.gravityCoefficientNm*sin(theta)
    dampingMoment=-plant.dampingNmSRad*omega
    netMoment=((gravityMoment+dampingMoment)+appliedNm)+heldDisturbanceNm
    alpha=netMoment/plant.inertiaKgM2
    requireFinite(gravityMoment,dampingMoment,netMoment,alpha)
    return [omega,alpha]

uprightLinearization(plant):
    I=plant.inertiaKgM2; G=plant.gravityCoefficientNm; b=plant.dampingNmSRad
    return {A:[[0,1],[G/I,-b/I]], B:[0,1/I]}

physicalEnergyAndPower(plant, state, appliedNm, heldDisturbanceNm):
    theta,omega=state; I=plant.inertiaKgM2; G=plant.gravityCoefficientNm
    T=(0.5*I*omega)*omega; V=G*cos(theta); E=T+V
    Pa=appliedNm*omega; Pd=heldDisturbanceNm*omega
    Pvisc=(plant.dampingNmSRad*omega)*omega
    rate=(Pa+Pd)-Pvisc
    requireFinite(T,V,E,Pa,Pd,Pvisc,rate,abs(Pa))
    return named quantities of §15.5, no integrated accumulators
```

The derivative and energy/power ports take **applied** torque and segment-held external moment. Their signatures need not include a cap because the authoritative actuator map already resolved the command, and runtime validates interval inputs. Do not silently clip again inside either port; an incorrect held input is a runtime contract violation. For an accepted release segment runtime checks `abs(appliedNm)<=capNm` exactly, and held disturbance equals the scheduled amplitude or zero; the derivative is not a scheduler, and it shall be possible for the isolated fixture to evaluate constant inputs without invoking PID. Do not infer whether an interval was executed from an isolated derivative evaluation. The energy port used for a terminal state alone may evaluate T,V,E without defining current power; it must not fabricate an active command merely to obtain energy. Power at an executed segment endpoint is a left-input evaluation for quadrature, not a newly applied terminal torque. 07 shall bind a pure state-energy query or equivalent composition that does not imply an active command.

## 17. Ideal sensor, actuator and disturbance realization (R010–R012, R014)

### 17.1 Observation contract

The observer is a stateless map from an accepted sample and its exact timestamp to the R005 observation record. The ideal observation copies the physical state values (no recomputation, no filtering, no rounding or quantization). It does not return acceleration, true torque, future state, payload estimate, planned disturbance, solver stage or hidden metric. The fact that the experiment knows mp,h does not turn these into additional sensor channels. Analytical and ML gain sources may consume only the designated pre-run features of SSOT-02/05; fixed comparators retain their designed gains. All use the same measurement semantics. Independent controller state and sample history belong to 02.

```
observe(timeUs, acceptedState):
    require safe integer timeUs within scheduled observation domain
    require exactly two finite state values
    return {timeUs,thetaRad:acceptedState[0],omegaRadS:acceptedState[1],
            sensorProfileId:'BL.SENSOR.IDEAL_SAMPLE.1'}
```

`acceptedState` precondition is established by SSOT-03. In particular, the observer is not called at an event, horizon or invalid trial endpoint even when the timestamp is also a sample tick. The observer does not perform event detection or derive a sampling period from its time argument. A rejected observation does not produce a placeholder zero angle or rate; if the controller cannot consume valid data, the execution stops at the last valid accepted state per 03. There is no asynchronous sensor stream or sensor fusion in the profile. Replay queries may show physical state between observation instants, but must label it simulated angle/rate, not imply a newly acquired controller sample. No alternate observation source for ML.

### 17.2 Saturation and exact flag semantics

```
actuator(rawNm,capNm):
    validate finite rawNm and finite capNm in [2,20]
    appliedNm=max(-capNm,min(capNm,rawNm))
    clipped=(abs(rawNm)>capNm)
    atLimit=(abs(appliedNm)==capNm)
    return {rawNm,capNm,appliedNm,clipped,atLimit}
```

The final equality form is equivalent to `>=` in R011 after exact saturation. It does not permit `abs(applied)>cap`; check that invariant independently. For a finite admissible input the output is odd in raw torque and monotone nondecreasing with raw torque; it is exactly the raw value within the closed cap interval, exactly the signed limit outside. A command at equality is not clipped. With positive cap, clipped implies atLimit; the converse is false. No approximate comparison tolerance is used for flags. The anti-windup owner must consume actual output, not approximate flags from a displayed rounded value. No finite raw torque is rejected merely because it is large; e.g. `Number.MAX_VALUE` maps to positive cap. An overflow in computing raw torque before the map is a nonfinite numerical fault, not the same valid case. Back-calculation, integral management, saturation duration and hold semantics belong to 02, 04 and 03 respectively. The actuator does not update an integrator, inject a torque to counter disturbance or integrate power. It is not a DC motor model: no current, voltage, speed-dependent torque curve, thermal limit, gear ratio or torque slew. User-facing labels shall say "ideal torque limit" rather than implying hardware specifications.

### 17.3 Exact pulse schedule and its independent action

Use the fixed profile `BL.DIST.TORQUE_PULSE.1`. Logical input amplitude is the validated `disturbanceNm`. Schedule constants are `pulseStartUs=2500000`, `pulseEndUs=2750000`; time unit is integer microseconds. The scheduled-time evaluator returns amplitude if `2500000<=timeUs<2750000`, else zero, on a valid nonnegative scheduled tick. Horizon is from 03. No floating-time accumulation, rounding of a fractional event, inclusive end, smoothing, duration scaling or secret correction factor is allowed. For all Phase 1 runs the two pulse edges are scheduled boundaries even when amplitude is zero; zero amplitude produces no actual disturbance exposure. The pulse does not modify plant inertia or controller gains. Pulse events are moments, not a horizontal force, collision impulse or ramp test.

At a segment start determine held `dNm` from that segment's start tick. Keep that value for all stages and dense endpoint derivatives of the current trial segment, including the right endpoint. At a shared boundary the next executed interval uses the new value. At exactly 2.50 s, the **pointwise right-sided profile** is amplitude but the immediately preceding interval used zero through its endpoint evaluation; at 2.75 s the next interval is zero while the preceding interval used amplitude. State remains continuous. Querying an interval and querying the scheduled profile at a boundary are different operations. Terminal fractional time belongs to 03; no evaluation of a fictitious scheduled sample after termination. If a terminal event coincides with an edge, runtime precedence in 03 determines the reached markers and executed intervals. The physical owner does not create a second precedence algorithm.

For `Tend` in [0,8], ideal signed executed disturbance impulse for a valid prefix is `disturbanceNm * max(0,min(Tend,2.75)-2.50)` N·m·s. The full nominal impulse is .375 N·m·s; the full ±5 pulse gives ±1.25 N·m·s. This is an independent reference identity for runtime tests, not a new primary user metric or an estimate of work. Actual disturbance work requires omega, and a sign reversal of omega may reverse power during the same pulse. Applied actuator torque remains within cap regardless of d. For cap=2, raw torque=+10, pulse amplitude=+5 during pulse, applied=+2 and total external actuator-plus-disturbance moment is +7 N·m before gravity/damping. Clipping total +7 to +2 is a physical error. A negative pulse behaves analogously. Finite pulse start/end causes no instantaneous momentum jump; only the integrated effect over nonzero time changes momentum. No delta impulse is simulated.

## 18. State validity, termination and rendering (R004, R014–R015)

The physical evaluator defines the exact mathematical failure boundary `theta=+pi/2` or `theta=-pi/2`, irrespective of angular velocity or torque sign. The first reachable contact of either threshold (including tangency) is a terminal event in the mathematical experiment. An angle crossing the threshold is not a modeled impact, collision response, spring stop or physical emergency stop. The threshold is a policy on accepted experiment time, not a boundary condition for the ODE. SSOT-03 alone resolves first numerical contact, near-grazing ambiguity, event localization tolerances, accepted prefix and terminal precedence. The initial admissible angle interval is strictly inside the threshold; the release factory must not accept an initial angle at ±pi/2. In isolated event tests an initially terminal state may be supplied according to 03. Invalid numerical data takes precedence over interpreting it as a physical threshold event. Do not compare rounded degrees to 90 or clamp the stored terminal angle exactly to pi/2; the actual dense residual is recorded and assessed by 03. A qualified numerical event may have a tiny residual on either side, and cannot be reclassified by the UI. No accepted continuing segment exists after the terminal record. No frozen terminal pose implies a new applied torque, new disturbance interval, new measurement or physical collision.

For the orthographic schematic, with fixed screen pivot `(cx,cy)` and a positive common scale S pixels/m, world point mapping is `xPix=cx+S*r*sin(theta)`, `yPix=cy-S*r*cos(theta)`. Thus positive theta moves the tip to the right; negative theta mirrors it. The positive generalized torque arrow is clockwise on screen. The same scale, pivot orientation and true length apply to all lanes; zoom/layout may change consistently without changing the physics. Numerical fields derive from the exact accepted trace query; use raw radians to compute geometry and only round human-facing degree text. For mp=0 omit the payload marker as required by 06 R009; preserve the configured h in metadata. If shown, center-of-mass marker must use rc rather than L/2 or h. Optional markers/force arrows must not imply real measured sensor outputs. No animated spinning wheels, cart displacement, exaggerated oscillation, eased pose interpolation, collision effects or UI-driven physical state update. A static final frame uses last accepted state and indicates end status; ongoing lanes may continue through the common replay cursor, but the ended lane must not display current torque/power as though it were still executing. This is a scientific illustration and not CAD geometry or a digital twin.

## 19. Expanded independent fixture definitions (R016; elaborates existing PHY-T01–T18)

The test identifiers in §10 remain unchanged. Expand those same tests as follows; subcases are not new requirement/test IDs. Use independent expected values, not outputs from the production kernel used as oracle. Tests must be executable in the cloud qualification suite; the selected authoring checks of §20 are not their execution. Unless an explicit tolerance is defined by 03, 04 or 07, use `abs(actual-expected)<=max(1e-12,1e-12*abs(expected))` for the scalar SI physical comparisons of §10; for numerical Jacobian absolute tolerance 1e-7 per element. For fixtures whose expected value is exactly zero by algebra and represented inputs, the stated exact zero rule in PHY-T04 takes precedence. Input validation, profile identity, sign classification of exactly saturated flags and integer timing use exact expected outcomes. Report each failed subcase without collapsing it into an aggregate passed result. For reference displays the decimal precision below is sufficient for these tolerances when full precision is used in test code; preferably compute expected algebra independently using exact decimal/rational constants or independently integrated mass distribution.

### 19.1 Core static fixtures (PHY-T01–T03, T18)

| mp (kg) | h (m) | I (kg·m²) | q (kg·m) | G (N·m) | rc (m) | G/I (s⁻²) | -b/I (s⁻¹) | 1/I |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | .30 or .60 | .12 | .30 | 2.943 | .30 | 24.525 | -.666666666666667 | 8.333333333333334 |
| .55 | .60 | .318 | .63 | 6.1803 | .406451612903226 | 19.43490566037736 | -.251572327044025 | 3.144654088050314 |
| .80 | .60 | .408 | .78 | 7.6518 | .433333333333333 | 18.75441176470588 | -.196078431372549 | 2.450980392156863 |
| .80 | .30 | .192 | .54 | 5.2974 | .30 | 27.590625 | -.416666666666667 | 5.208333333333333 |
| .80 | .40 | .248 | .62 | 6.0822 | .344444444444444 | 24.525 | -.322580645161290 | 4.032258064516129 |

Use the full grid `mp=i/20 kg` for integer i=0..16 and `h=(6+j)/20 m` for integer j=0..6 (119 rows, exact intended decimal values, not repeated increment accumulation). Independent reference integrates `r²/L` and `r/L` numerically or symbolically before adding payload. Check identity of zero-mass dynamics across all seven h values (compare numerical physical outputs; provenance h deliberately differs). Check I,G monotonic and positive and finite; do not use monotonic G/I as a test. For .40 m payload positions the analytical G/I is constant over mass; compare within tolerance. Test all plant-derived constants and `config` preservation, not only I/G. The 119-point grid is coverage, not proof over the full continuous domain.

### 19.2 Differential and equilibrium fixtures (PHY-T04–T10, T14)

- PHY-T04: exact state `[0,0]`, applied/d=0, all 119 plant rows, derivative exactly zero in both components; no artificial disturbance. Under zero torque/d, nonzero positive and negative small theta have respectively positive and negative gravitational acceleration at rest.
- PHY-T05–08: reproduce the four original acceleration expectations exactly within §10 tolerance; include the opposite signed mirrors. For the torque-balance example with mp=0, theta=pi/6, omega=0, tau=-1.4715,d=0, `sin(pi/6)` binary64 rounding may cause a small residual; do not snap it to zero.
- PHY-T09: full Cartesian grid per plant: theta={-pi/3,-.2,0,.2,pi/3} rad, omega={-3,0,3} rad/s, tau={-2,0,2} N·m, d={-5,0,5} N·m. 135 state/input rows per plant; evaluate f and the sign-reversed tuple and compare. Also compare alpha to a separate distributed moment evaluator. This is internal algebraic fixture coverage with theta/rate outside participant initial-state settings, not a set of full release experiments. With cap=2 the specified applied torques are all valid. d values are instantaneous held fixtures; not all imply active pulse at t=0.
- PHY-T10: central differences at `[0,0]` with step 1e-6 on each state coordinate independently and on each of the two torque inputs; compare each column against the independent A and B of §5 over all 119 rows. Compare analytic open-loop roots against characteristic polynomial residual and signs; reference table below for teaching/verification. Evaluate linearization at upright only; changing configured theta0 must not change plant A/B.
- PHY-T14: repeat the chain-rule identity over the PHY-T09 grid. Compute E and its analytic gradient independently, then `grad(E) dot f`; compare `Pa+Pd-Pvisc`. Original scalar fixture theta=.2,omega=-.7,tau=2,d=-1 gives Pa=-1.4 W, Pd=.7 W, Pvisc=.0392 W, rate=-.7392 W. Check signs of both power channels and nonnegative dissipation. For omega=0, every power and rate is zero even if tau and d are not zero. Compare E at upright and horizontal; horizontal potential is zero within algebra tolerance, not exact bitwise zero. No extra energy state is required.

| mp,h | Open-loop s+ (s⁻¹) | Open-loop s− (s⁻¹) |
|---|---:|---:|
| 0,.60 | 4.630144390109285 | -5.296811056775951 |
| .55,.60 | 4.284511765111715 | -4.536084092155741 |
| .80,.60 | 4.233706789392770 | -4.429785220765320 |
| .80,.30 | 5.048474422118427 | -5.465141088785095 |

For all plant rows use independent root reference (e.g. analytic formula in §15.4 or independent linear-algebra library). The static feasibility examples are additional PHY-T08 analytical checks, not new runtime functions mandated by this owner. Check `tauRequired` cancels acceleration at rest whenever applied without clipping; when required magnitude exceeds cap, actual saturated torque yields the corresponding nonzero acceleration; equality is feasible. Include both positive and negative d. Never reject a valid experiment configuration solely because that check fails.

### 19.3 Interface, boundary and adversarial cases (PHY-T11–T13)

PHY-T11: at each cap in {2,12,20}, use raw values `-cap-1,-cap,-cap/2,0,cap/2,cap,cap+1`, and immediately adjacent representable numbers on either side of ±cap, plus ±largest finite binary64 number. Expected applied value is raw inside, signed cap outside; `clipped` false at exact equality and true only outside; `atLimit` true at equality/outside. Check monotonicity, odd symmetry, exact bound, no sign inversion, no modification of raw telemetry. Use an independent comparison-based piecewise oracle, not the production map itself. Invalid raw NaN and ±Infinity rejected even though clamp could numerically yield a finite value; invalid cap rejected before attempting map. At cap=12, raw=12 exactly must not show clipped. Use both `+0` and `-0` as zero, no exact signed-zero telemetry requirement beyond canonical config policy. Check no privileged disturbance cancellation in the actuator.

PHY-T12: vary one input at a time from a known-valid default. For mp,h,initial angle,cap,amplitude test both endpoints, immediately adjacent representable values inside and outside, NaN, ±Infinity, numeric-looking strings, booleans, null, undefined/missing; only finite in-domain numeric values accepted. Generate adjacent representable values with an independent binary64 `nextafter` helper, not arbitrary decimal epsilon. Test invalid identity/version, empty/missing/extra fields and array/nonobject configuration; at the external parser test duplicate keys. Out-of-range h rejected with zero mass. Test explicit injected derived fields and mismatched immutable fixed constants in evidence. Release configuration containing `omega0`, editable b or pulse edge fields must not pass the strict public schema; separate fixture-only constructors cannot be reached from external input. Verify invalid configuration cannot create a trace; for nonfinite internal state/command, verify fault rather than physical failure using runtime tests. Valid trial theta >pi/2 with finite state must still yield a derivative, while attempted continuing acceptance past threshold must be rejected by runtime. A derivative fixture at theta=pi/2+1e-4, omega=1, applied=d=0 is appropriate for this distinction. For observation map test exact copy at time 0 and a valid nonzero sample time, invalid length/state, fractional/negative or unsafe timestamp; the runtime test establishes the observation is never produced at terminal or non-sample times. No alternate test profile exposed via production imports or UI. This expands PHY-T12 to cover existing R006/R010 ownership; no new API routes or test IDs needed.

PHY-T13: for each amplitude {-5,0,1.5,5}, evaluate scheduled ticks 0, 2499999,2500000,2500001,2749999,2750000,2750001,8000000. Expected `0,0,a,a,a,0,0,0` respectively. Check signed impulse formula of §17.3 at T=2.49,2.50,2.625,2.75,8.0; full pulse exposure duration .25 s if complete, .125 s at 2.625 s. At 2.625 s default cumulative pulse impulse is .1875 N·m·s; outside pulse before start zero. Runtime tests NUM-T07/T10 also check left-held input at RK right endpoint and independent off-grid fixture schedule, no impulse at zero executed duration, no total moment clipping, and exact agreement between accepted interval lengths and stored impulse. Do not use `t==2.5` floating-time comparisons or test only endpoints with positive amplitude. The scheduled profile evaluator is distinct from a trace query at terminal: the former can return a profile value at a tick without claiming actual application.

### 19.4 Reference integration, threshold and visualization (PHY-T15–T17)

PHY-T15: use the following independent physics-only constant-input trajectory fixtures, together with SSOT-03 R017 and NUM-T12. These declared reference fixtures are not participant configurations. For each, integrate with an independently implemented DOP853 reference, rtol=1e-12, atol=1e-13, max step .001 s or smaller, and compare the production RK4 at supported refinement settings, at common times and using the existing 03 acceptance thresholds. Use independent quadrature for signed work and dissipation. No closed-loop PID is required in these fixtures; no test-only model can be activated in the app. Add driven and segmented pulse fixtures of 03 using the unchanged release profile and split integration; include both signs and stop at first event if reached. A reference energy residual validates the independent mathematical/numerical check, not production conformance.

| Fixture | mp,h,b | theta0,omega0 | tau,d | Duration |
|---|---|---|---|---|
| Free undamped | 0,.60,0 | .2,0 | 0,0 | .20 s |
| Free damped | .55,.60,.08 | .2,0 | 0,0 | .20 s |
| Driven | .80,.30,.08 | .2,-.7 | 2,-1 | .25 s |

| Fixture | Reference theta at end (rad) | Reference omega at end (rad/s) | Wa (J) | Wd (J) | D (J) |
|---|---:|---:|---:|---:|---:|
| Free undamped | .305472119779411 | 1.137115590171981 | 0 | 0 | 0 |
| Free damped | .280855191265954 | .851916946515727 | 0 | 0 | .003561115688940 |
| Driven | .353312495534935 | 2.047604848273534 | .306624991069869 | -.153312495534935 | .019470685403687 |

The full reference results are independently computed in §20. The driven fixture's rate changes sign, so signed and absolute mechanical work are not interchangeable; do not assume the signed work formula also gives absolute effort. Energy-balance acceptance uses 03 R017, not scalar algebra tolerance against a numerical trajectory. Zero-equilibrium exact test uses actual release b and zero applied torque, no special undamped substitution. A separate reference evaluator may vary b for fixtures and must explicitly document it.

PHY-T16: first ±pi/2 reached, no continuing accepted states or applied commands after event. Use positive and negative mirrored cases with max payload and low cap in NUM-T06, plus terminal coincident sample/edge/horizon and near-grazing cases per NUM-T04 and 03 R008/R009. Compare event sign/time against independent reference under 03 tolerances; preserve a fault or ambiguity as such. At terminal the current command is null; last executed command may be shown separately. Do not introduce a second threshold snap check in the physical module; do not treat an event residual allowed by 03 as a physical fault.

PHY-T17: select `theta=0,±pi/6,±pi/2` for geometry unit fixtures; compute world coordinates at r=L and both h=.30/.60. For theta=0 tip is `(0,.60)`; at +pi/6 tip `(.30,.30*sqrt(3))`; at -pi/6 tip `(-.30,.30*sqrt(3))`; at ±pi/2 tip `(±.60,0)` within tolerance. Payload at h=.30 uses half these distances; h=.60 tip position coincides with payload location. At arbitrary S and fixed pivot, test screen transform by independent projection; exact mathematical y=0 at horizontal may differ by rounding. Preserve pivot position, signed angle and direction under resize; with zero payload do not draw its marker. UX-T10 also verifies equal scale, no wheel/cart, and actual accepted-state use. Qualification of actual browser interactions requires implementation and is not an authoring check.

## 20. Executed mathematical authoring checks and reproducibility record

The following independent checks were executed in this authoring session, using the v0.6 model and the unchanged mathematical assumptions above. The source equations were read from the parent owner and original prototype; no production TypeScript implementation exists to test. SymPy derived the inertia and gravity integrals, energy chain-rule identity and three differential partials (six symbolic equalities). Python/NumPy/SciPy evaluated a separate distributed-moment oracle, numerical Jacobians, symmetry and energy rates. The exact grid and state tuples are in §19. The test script used ordinary double precision for numerical checks, independent quadrature of the uniform rod and a DOP853 reference integration. These checks are illustrative of specification correctness and preserve the independent-oracle obligation; they do not satisfy PHY-T01–T18 production gates.

| Check actually executed | Result |
|---|---|
| Parent ZIP CRC, sidecar SHA-256, exact parent member identity | Passed |
| Symbolic equalities | 6/6 |
| Distributed-mass I and G comparisons | 119 plant configurations; max absolute differences 0 kg·m² and 0 N·m in this execution |
| Central-difference state and both input Jacobian columns | 119 plant configurations; max absolute entry discrepancy 4.597211500367848e-12 (respective units), below 1e-7 |
| Independent generalized gravity moment vs computed acceleration | 16,065 tuples; absolute acceleration difference <1e-11 rad/s² in each |
| Sign symmetry of derivative | 16,065 paired tuples; max absolute discrepancy 0 in this execution |
| Instantaneous energy-rate identity | 16,065 tuples; maximum absolute discrepancy 1.0658141036401503e-14 W |
| Three independent DOP853 physics reference trajectories | All reached declared reference horizons without crossing threshold; absolute energy residuals 0, 6.175615574477433e-16 and 2.185751579730777e-16 J |
| Production factory, observation, actuator, scheduling, dense event, energy metrics, import and GUI tests | NOT_RUN; production code does not exist |

The Jacobian and power calculations are dimensioned scalar comparisons, not a measured uncertainty of a real apparatus. A reported zero means equality in that particular binary64 calculation, not a proof of exact floating-point equivalence in every environment. The three trajectory checks used an independent integrator and separate quadrature, not the unbuilt release runtime. They provide reference data, not an assertion that the future RK4 passes. No AI data partition was generated, read or used. All accepted physical parameter values and labels are declared synthetic; no hardware calibration was attempted.

The following compact reproduction excerpt records the reference procedure in the owning specification rather than adding a separate audit file. It is specification verification code, not a production implementation. Reproduce with Python, NumPy, SymPy and SciPy; exact library versions for executed authoring checks are stated after the excerpt. The complete production qualification must implement the remaining test subcases and archive actual CI outcomes in the consolidated ledger.

```python
import math, json, itertools
import numpy as np
import sympy as s
from scipy.integrate import quad, solve_ivp

r,M,L,m,h,g,b,th,w,tau,d=s.symbols('r M L m h g b th w tau d',real=True); I=s.integrate(r*r*M/L,(r,0,L))+m*h*h; G=g*(s.integrate(r*M/L,(r,0,L))+m*h); E=I*w*w/2+G*s.cos(th); alpha=(G*s.sin(th)-b*w+tau+d)/I
assert s.simplify(I-(M*L**2/3+m*h*h))==0
assert s.simplify(G-g*(M*L/2+m*h))==0
assert s.simplify(s.diff(E,th)*w+s.diff(E,w)*alpha-(tau*w+d*w-b*w*w))==0
assert s.simplify(s.diff(alpha,th).subs(th,0)-G/I)==0
assert s.simplify(s.diff(alpha,w)+b/I)==0
assert s.simplify(s.diff(alpha,tau)-1/I)==0
# independent moment integration numerical reference vs algebra
errI=errG=errJ=errE=errSym=0; n=0; jcount=0
for i,j in itertools.product(range(17),range(7)):
    mp=i/20; hh=(6+j)/20
    ii=.12+mp*hh**2; gg=9.81*(.3+mp*hh)
    refI=quad(lambda r:r*r/.6,0,.6,epsabs=1e-13)[0]+mp*hh**2
    refG=9.81*(quad(lambda r:r/.6,0,.6,epsabs=1e-13)[0]+mp*hh)
    errI=max(errI,abs(ii-refI));errG=max(errG,abs(gg-refG))
    def f(x,u,d): return np.array([x[1],(gg*math.sin(x[0])-.08*x[1]+u+d)/ii])
    eps=1e-6
    A=np.array([[0,1],[refG/refI,-.08/refI]]); B=np.array([0,1/refI]); jac=np.column_stack([(f(np.eye(2)[k]*eps,0,0)-f(-np.eye(2)[k]*eps,0,0))/(2*eps) for k in range(2)])
    errJ=max(errJ,np.max(abs(jac-A)),np.max(abs((f([0,0],eps,0)-f([0,0],-eps,0))/(2*eps)-B)),np.max(abs((f([0,0],0,eps)-f([0,0],0,-eps))/(2*eps)-B)));jcount+=1
    for theta,omega,u,dd in itertools.product([-math.pi/3,-.2,0,.2,math.pi/3],[-3,0,3],[-2,0,2],[-5,0,5]):
        a=f([theta,omega],u,dd); aa=f([-theta,-omega],-u,-dd); errSym=max(errSym,np.max(abs(a+aa)))
        # gravity moment independently as distributed force about -z
        moment=quad(lambda r:9.81*r*math.sin(theta)/.6,0,.6,epsabs=1e-13)[0]+9.81*mp*hh*math.sin(theta)
        assert abs(a[1]-(moment-.08*omega+u+dd)/refI)<1e-11
        errE=max(errE,abs(-gg*math.sin(theta)*omega+ii*omega*a[1]-(u*omega+dd*omega-.08*omega**2)));n+=1
assert errI<1e-12 and errG<1e-12 and errJ<1e-7 and errE<1e-12 and errSym<1e-12
# reference integration energy fixture with separately integrated power via quad dense solution, not runtime
traject=[]
for name,mp,hh,bb,x,u,dd,H in [('free_undamped',0,.6,0,(.2,0),0,0,.2),('free_damped',.55,.6,.08,(.2,0),0,0,.2),('driven',.8,.3,.08,(.2,-.7),2,-1,.25)]:
    ii=quad(lambda r:r*r/.6,0,.6)[0]+mp*hh*hh;gg=9.81*(quad(lambda r:r/.6,0,.6)[0]+mp*hh)
    def rhs(t,x):return [x[1],(gg*math.sin(x[0])-bb*x[1]+u+dd)/ii]
    sol=solve_ivp(rhs,[0,H],x,method='DOP853',rtol=1e-12,atol=1e-13,max_step=.001,dense_output=True); assert sol.success and np.max(abs(sol.y[0]))<math.pi/2
    energy=lambda y: .5*ii*y[1]**2+gg*math.cos(y[0]); y=sol.y[:,-1]; Wa=quad(lambda t:u*sol.sol(t)[1],0,H,epsabs=1e-12)[0]; Wd=quad(lambda t:dd*sol.sol(t)[1],0,H,epsabs=1e-12)[0]; D=quad(lambda t:bb*sol.sol(t)[1]**2,0,H,epsabs=1e-12)[0]; res=energy(y)-energy(x)-Wa-Wd+D; assert abs(res)<1e-10
    traject.append(dict(case=name,theta=float(y[0]),omega=float(y[1]),Wa=Wa,Wd=Wd,D=D,residual=res))
print(json.dumps(dict(symbolic=6,grid=119,state_input_cases=n,grid_inertia_max_abs=errI,grid_gravity_max_abs=errG,Jacobian_max_abs=errJ,energy_identity_max_abs=errE,symmetry_max_abs=errSym,trajectory_reference=traject),indent=2))
```

The self-contained excerpt uses the same independent integration, loop bounds and assertions as the executed authoring check. No extra runtime dependency is implied. Executed environment: Python 3.13.5, NumPy 2.3.5, SciPy 1.17.0, SymPy 1.14.0. The reference output table and tolerances above, not a screenshot or the historical video, are the mathematical fixture basis.

## 21. Downstream interface reconciliation and implementation mapping

The following is the owner-side closure contract for staged hardening. It identifies required downstream checks, not changes to files in this delivery. Keep the existing canonical IF identifiers of §9 and map the same requirements to the existing file inventory. Each downstream hardened owner shall refer to this model identity and the adopted version of this document. No compatibility adapter may reinterpret sign, units, timing, state, inputs or parameter validity to make mismatched documents appear consistent.

| Consumer | Required check and decision to carry forward |
|---|---|
| SSOT-02 | R001/R002/R003/R006–R009: consume exact plant and upright A/B, same signed theta/omega, map requested torque only through 01 actuator, use `.appliedNm` in concrete contract (logical pseudocode `.tau` in current 02 is a notation alias, not a competing field). No disturbance/pulse in gain features or controller observation. Fixed/scheduled distinction is design information, not sensor inequality. Keep stability independent of threshold. |
| SSOT-03 | R002/R004–R010/R017: start from canonical initial tuple; exact tick pulse resolver, hold both applied/d at all RK stages; allow trial state outside boundary, locate first event including grazing, no new observation at terminal. Use distinct state/interval association. Verify PHY-T15/T16 against independent reference; no duplicate numerical tolerances in 01. |
| SSOT-04 | R003/R004 onward: common physical config, units, immutable inputs, derived metadata; signed external moment and actual held torque; use power/energy semantics, exact pulse exposure, correct censored outcomes, zero disturbance non-applicability. Do not conflate absolute mechanical work with electrical energy or static feasibility with recovery. |
| SSOT-05 | R001/R002/R004 etc.: validate original mp,h first, canonical feature zero-mass rule only in 05, preserve original configured h, no derived features as extra MLP inputs unless owner explicitly prescribes a separate comparator. Exact physics-compatible discrete targets owned by 02. No successor training/test access in this revision. |
| SSOT-06 | R008/R009 and theory: fixed pivot, correct clockwise sign/projection, true geometry and trace, no moving wheels, show actual applied torque, omit payload marker at zero mass, distinguish zero current mechanical power from motor energy use. Input unit conversion shared with 07 and this document's endpoints. |
| SSOT-07 | R004–R007/R012: concrete readonly types, strict `PlantConfig`, `PlantDefinition`, `observe`, `actuator` keys and profile IDs, exact canonical validation; bind energy/state-only query and power return fields, profile header and disturbance evaluator, domain-vs-runtime fault routing, degree conversion constants, fixture isolation, actual implementation function/file imports. Confirm evidence-derived value comparison and physical validation composition. No duplicate public model schemas. |

Existing file-manifest assignments checked: `src/physics/plant.ts` (F031) — factory, state derivative, energy/linearization; `src/physics/sensors.ts` (F032) — observation map; `src/physics/actuator.ts` (F033) — torque limiter; `src/physics/disturbance.ts` (F034) — profile and scheduled tick evaluator; `tests/unit/physics.test.ts` (F035) — direct PHY-T01–T14/T18 subcases; F053–F056 runtime/reference tests — PHY-T15/T16 and runtime contract; `src/ui/Pendulum.tsx` (F116) and corresponding UX tests — PHY-T17. `src/core/contracts.ts` and shared validation own concrete external schema and error envelope; physics files must remain independent of React, ECharts, worker messages and browser storage. This mapping clarifies semantic ownership, not an authorization to add files beyond the final reconciled manifest. SSOT-07 and master checklist must update substantive traceability for the expanded subcases and concrete bindings at suite closure. No extra physical profile, sensor algorithm, controller or UI screen is requested by this revision.

## 22. Integrated revision record and handoff

| Parent issue | Resolution in this issue | Effect / confirmation |
|---|---|---|
| Physical identity correct, but underactuation/robot terminology could be misused | §15.1 explicitly one actuated rotational DOF; fixed-pivot assumptions and rejected vehicle interpretation | 06 theory and product disclosure |
| Coordinate/moment signs correct but kinematic terms and reference frames only partly explicit | §§15.2–15.4 independent Newton–Euler derivation, center-of-mass distinctions, parameter coupling and static feasibility | 02/06; no changed dynamics |
| Parameter domain correct, exact factory vs experiment vs fixture validation unspecified | §16.1–16.2 canonical key alignment and trust boundary semantics, endpoints and adversarial cases | 07 concrete validation/error mapping |
| Finite internal trial state could be mistaken for a valid accepted release state | §§16.2,18 enforce separate acceptance, no plant threshold clamp | 03 event/trace owner |
| Sensor record validity and actuator raw/applied naming could diverge across owners | §§16–17 use current 07 record keys and declared successful-record validity | 02/03/07 binding |
| Pulse discontinuity described mathematically but exact tick and pointwise/interval distinction underspecified | §17.3 fixes integer edges, stage hold, impulse and terminal interpretation | 03/04/07 |
| Energy identity correct, power-at-terminal and mechanical/electrical distinction needed operational detail | §15.5 and §16.3 separate power and energy, no phantom command or unmodeled electrical inference | 03/04/06/07 |
| Existing tests too broad to generate independent subcases consistently | §19 expands all existing PHY IDs without replacing them; §20 actual independent authoring checks | CI production tests remain open |
| Scope of physical contract vs serialization and file ownership | §21 exact downstream reconciliation; current concrete schema reused; final bindings remain in 07 | Suite closure, checklist/manifest update |

No requirement or test identifier was removed. No change to rod parameters, physical governing equations, payload domain, disturbance schedule, threshold, state order, sensor fidelity, actuator model or release scope. Proposed clarifications such as canonical angle conversion/grouping, direct validation boundaries, exact clock profile evaluation, explicit state-only energy query and fixture expansion are staged engineering decisions; the complete suite must adopt them consistently. Phase 2 remains deferred. Mathematical authoring checks passed in their recorded scope; the actual production implementation, adversarial validation, event localization, complete closed-loop qualification, UI, dependency preflight, cross-domain reconciliation and G0 adoption are NOT_RUN or OPEN as applicable. No claim of nil residual ambiguity, physical hardware validation, OEM certification or implementation authority is made. Proceed next with SSOT-02 hardening against the exact v0.6 baseline plus staged SSOT-00 and this replacement. Retain one owner document for this domain and no independent audit report.

## 23. Integrated interface bindings (v0.4.0)

IF-01/02 use SSOT-07 R005/§9.2 exact keys and Result wrapper, with SI units and physical authority in this owner. `createPlant` takes only the validated four-key PlantConfig. The pure derivative, energy and power functions return structured numerical failure when arithmetic fails; caller context determines preflight rejection versus runtime fault. `initialState` applies the release initial-angle bound, while isolated numerical test fixtures use their own nonparticipant adapter. `observe` is only for accepted nonterminal scheduled states; dense query/replay is not observation. `energy` accepts state alone, `power` uses actual segment-held actuator/disturbance, and terminal queries do not fabricate input. All profile IDs, degree conversion and payload-height rules in 07 §9.2 agree with this owner. A fixture-generated out-of-domain state or initial threshold fixture cannot be admitted through participant evidence import. Disturbance markers are reached schedule edges; actual exposure comes from positive-duration accepted segments only. SSOT-03 owns marker precedence and event truncation. No change to mass, geometry, equations, parameter domain or actuator/sensor fidelity.

## v0.10 execution traceability binding

All original normative requirements and test definitions remain unchanged. Use the master checklist §7 and §9 per-ID routing, 07 §22 subcase evidence and actual prerequisite policy. An aggregate test cannot pass on a subset of its required cases. Prior authoring results are evidence only; no production or approval status inferred.
