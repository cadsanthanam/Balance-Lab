/** BL07-R004–R009, §10, §12, §19. Readonly port contracts; domain semantics stay with owners. */
export type ErrorCode = 'INVALID_CONFIGURATION' | 'DESIGN_FAILURE' | 'ML_REJECTED' | 'ANALYSIS_UNAVAILABLE' | 'INCOMPATIBLE_ARTIFACT' | 'RESOURCE_LIMIT' | 'NUMERICAL_FAULT' | 'EVENT_AMBIGUOUS' | 'ENGINE_FAULT' | 'CANCELLED' | 'INVALID_EVIDENCE' | 'UNSUPPORTED_VERSION';
export type Result<T> = Readonly<{ok:true;value:T}> | Readonly<{ok:false;code:ErrorCode;detail:string;field:string|null}>;
export type JsonValue = null | boolean | number | string | readonly JsonValue[] | {readonly [key:string]:JsonValue};
export type State = readonly [number,number];
export type Sha256 = string;
export type PlantConfig = Readonly<{modelId:'BL.PENDULUM.FIXED_PIVOT.1';modelVersion:'1.0.0';mpKg:number;hM:number}>;
export type PlantDefinition = Readonly<{config:PlantConfig;rodMassKg:number;rodLengthM:number;gravityMS2:number;dampingNmSRad:number;inertiaKgM2:number;gravityCoefficientNm:number;centerOfMassM:number}>;
export type Linearization = Readonly<{A:readonly [State,State];B:State}>;
export type Observation = Readonly<{timeUs:number;thetaRad:number;omegaRadS:number;sensorProfileId:'BL.SENSOR.IDEAL_SAMPLE.1'}>;
export type ActuatorOutput = Readonly<{rawNm:number;capNm:number;appliedNm:number;clipped:boolean;atLimit:boolean}>;
export type Gains = Readonly<{kp:number;ki:number;kd:number}>;
export const PUBLIC_GAIN_SOURCE_IDS = ['BL.GAIN.NOMINAL.1','BL.GAIN.FIXED_MINIMAX.1','BL.GAIN.SCHEDULED.1','BL.GAIN.ML.1','BL.GAIN.MANUAL.1','BL.GAIN.CONTINUOUS.1'] as const;
export type PublicGainSourceId = typeof PUBLIC_GAIN_SOURCE_IDS[number];
export type QualificationGainSourceId = 'BL.GAIN.MIDPOINT_FIXED.1'|'BL.GAIN.SIMPLE_REGRESSION.1';
export type GainSourceId = PublicGainSourceId|QualificationGainSourceId;
export type GainSpec = Readonly<{sourceId:Exclude<PublicGainSourceId,'BL.GAIN.MANUAL.1'|'BL.GAIN.CONTINUOUS.1'>}> | Readonly<{sourceId:'BL.GAIN.MANUAL.1';gains:Gains}> | Readonly<{sourceId:'BL.GAIN.CONTINUOUS.1';designMpKg:number;designHM:number}>;
export type QualificationGainSpec = Readonly<{sourceId:QualificationGainSourceId}>;
export const ANTI_WINDUP_MODES = ['NONE','CONDITIONAL','BACK_CALCULATION'] as const;
export type AntiWindup = typeof ANTI_WINDUP_MODES[number];
export type PidBranch = 'INTEGRAL_DISABLED'|'CONDITIONAL_INTEGRATE'|'CONDITIONAL_HOLD'|'BACK_CALCULATION'|'NONE_INTEGRATE';
export type PidState = Readonly<{xINm:number}>;
export type ResolvedGain = Readonly<{sourceId:GainSourceId;gains:Gains;targetId:string|null;targetVersion:string|null;designMpKg:number|null;designHM:number|null;designScale:number|null;designArtifactSha256:Sha256|null;modelArtifactSha256:Sha256|null;admissibility:'ACCEPTED'}>;
export type StabilityStatus = 'STABLE'|'UNSTABLE'|'BOUNDARY'|'ANALYSIS_UNAVAILABLE';
export type ComplexRoot = Readonly<{re:number;im:number}>;
export type StabilityReport = Readonly<{continuous:Readonly<{status:StabilityStatus;roots:readonly ComplexRoot[];maxRealPerS:number|null;diagnostic:string|null}>;discrete:Readonly<{status:StabilityStatus;roots:readonly ComplexRoot[];rho:number|null;diagnostic:string|null}>;diagnostic:string|null}>;
export type PidTransaction = Readonly<{observation:Observation;gains:Gains;errorRad:number;pNm:number;iNm:number;dNm:number;rawNm:number;appliedNm:number;capNm:number;clipped:boolean;atLimit:boolean;xIBeforeNm:number;deltaProposedNm:number;xINextProposedNm:number;antiWindup:AntiWindup;branch:PidBranch}>;
export type LaneId = 'lane-1'|'lane-2'|'lane-3'|'lane-4';
export type ExperimentId = 'EXP-01'|'EXP-02'|'EXP-03'|'EXP-04'|'EXP-05'|'EXP-06'|'EXP-07';
export type ComparisonFactor = 'GAIN_SOURCE'|'MANUAL_GAINS'|'ANTI_WINDUP';
export type LaneConfig = Readonly<{laneId:LaneId;gainSpec:GainSpec;antiWindup:AntiWindup}>;
export type ExperimentConfig = Readonly<{schemaId:'BL.RUN_CONFIG.1';schemaVersion:'1.0.0';experimentId:ExperimentId;experimentVersion:'1.0.0';overrides:readonly string[];comparisonFactor:ComparisonFactor;plant:PlantConfig;theta0Rad:number;disturbanceNm:number;capNm:number;tsUs:5000|10000|25000|50000;hmaxUs:250|500|1000;horizonUs:8000000;seed:null;lanes:readonly LaneConfig[];runtimeId:'BL.RUNTIME.SAMPLE_HOLD_RK4.1';runtimeVersion:'1.0.0';metricsId:'BL.METRICS.DENSE.1';metricsVersion:'1.0.0'}>;
export type ResolvedLane = Readonly<{laneId:LaneId;gain:ResolvedGain;stability:StabilityReport;antiWindup:AntiWindup}>;
export type ResolvedExperiment = Readonly<{config:ExperimentConfig;plantDefinition:PlantDefinition;resolvedLanes:readonly ResolvedLane[];artifactManifestSha256:Sha256;engineBuildId:Sha256}>;
export type RootEnclosure = Readonly<{loQ:number;hiQ:number;representativeQ:number;exact:boolean}>;
export type RootSet = Readonly<{kind:'ALL'|'NONE'|'FINITE';roots:readonly RootEnclosure[]}>;
export type EventQualityFlag = 'ENDPOINT_ROOT'|'EXACT_ROOT'|'NEAR_GRAZING'|'REFINEMENT_CONFIRMED';
export type RefinementStatus = 'FOUND'|'NO_EVENT'|'UNRESOLVED'|'FAULT'|'CANCELLED'|'RESOURCE_LIMIT';
export type InvestigationDisposition = 'EVENT_CONFIRMED'|'NO_EVENT_CONFIRMED'|'AMBIGUOUS'|'NUMERICAL_FAULT'|'CANCELLED'|'RESOURCE_LIMIT';
export type RefinementReport = Readonly<{substeps:2|4;status:RefinementStatus;found:boolean|null;tEventS:number|null;sign:-1|1|null;minBoundaryDistanceRad:number|null;agreement:boolean|null;diagnostic:string|null}>;
export type EventInvestigation = Readonly<{trialStartS:number;trialDtS:number;originalStatus:RefinementStatus;originalEventS:number|null;originalSign:-1|1|null;originalMinBoundaryDistanceRad:number|null;originalDiagnostic:string|null;refinements:readonly RefinementReport[];disposition:InvestigationDisposition;dispositionDiagnostic:string|null;diagnosticAttempts:number}>;
export type TerminalReason = 'HORIZON_REACHED'|'TILT_LIMIT'|'CANCELLED'|'NUMERICAL_FAULT'|'EVENT_AMBIGUOUS'|'RESOURCE_LIMIT'|'ENGINE_FAULT';
export type TerminalEvent = Readonly<{sign:-1|1;residualRad:number;segmentIndex:number|null;qualityFlags:readonly EventQualityFlag[];root:RootEnclosure;investigationIndex:number|null;refinementReports:readonly RefinementReport[]}>;
export type Terminal = Readonly<{reason:TerminalReason;tS:number;lastState:State;diagnostic:string|null;event:TerminalEvent|null}>;
export type Marker = Readonly<{tUs:number;kind:'SAMPLE'|'PULSE_START'|'PULSE_END'|'HORIZON';amplitudeNm:number|null}>;
export type StateSample = Readonly<{tS:number;thetaRad:number;omegaRadS:number}>;
export type Segment = Readonly<{t0S:number;t1S:number;trialDtS:number;qEnd:number;x0:State;x1Trial:State;f0:State;f1:State;commandIndex:number;dNm:number}>;
export type CommandInterval = Readonly<{t0S:number;t1S:number;transaction:PidTransaction;nextStateCommitted:boolean}>;
/** Units and profileIds are readonly metadata maps; exact key set to be finalized by trace owner before W4 ingress. */
export type RunHeader = Readonly<{schemaId:'BL.TRACE.1';schemaVersion:'1.0.0';requestId:string;runId:string;laneId:LaneId;requestHash:Sha256;reproductionHash:Sha256;resolvedExperiment:ResolvedExperiment;units:Readonly<Record<string,string>>;profileIds:Readonly<Record<string,string>>}>;
export type TraceCounts = Readonly<{acceptedSteps:number;normalAttempts:number;diagnosticSteps:number;investigations:number;stateCount:number;segmentCount:number;commandCount:number}>;
/** Typed buffers are transferred only by their owning transaction; readonly wrapper is not a runtime buffer freeze. */
export type TraceWire = Readonly<{header:RunHeader;counts:TraceCounts;states:Float64Array;segments:Float64Array;commandNumbers:Float64Array;commandFlags:Uint8Array;markers:readonly Marker[];terminal:Terminal;eventDiagnostics:readonly EventInvestigation[]}>;
export type TraceStore = TraceWire;
export type SampleQuery = Readonly<{state:State;timeS:number;ended:boolean;currentCommand:CommandInterval|null;currentDisturbanceNm:number|null;lastApplied:CommandInterval|null}>;
export type Page<T> = Readonly<{records:readonly T[];totalCount:number;nextOffset:number|null}>;
export const METRIC_REGISTRY = [
 ['peak_angle','rad'],['final_angle','rad'],['final_rate','rad/s'],['iae','rad·s'],['ise','rad²·s'],['itae','rad·s²'],['rms_angle','rad'],['rms_rate','rad/s'],['band_time_fraction','1'],['peak_raw_torque','N·m'],['peak_applied_torque','N·m'],['torque_squared_integral','(N·m)²·s'],['torque_rms','N·m'],['clipped_duration','s'],['clipped_fraction','1'],['at_limit_duration','s'],['actuator_work_signed','J'],['actuator_work_absolute','J'],['disturbance_work_signed','J'],['damping_loss','J'],['energy_balance_residual','J']
] as const;
export type MetricId = typeof METRIC_REGISTRY[number][0];
export type MetricUnit = typeof METRIC_REGISTRY[number][1];
export type WindowId = 'O'|'F'|'C'|'POST';
export type Window<W extends string=WindowId> = Readonly<{id:W;startS:number;endS:number;durationS:number}>;
export type MetricStatus = 'VALID'|'CENSORED'|'NOT_APPLICABLE'|'ANALYSIS_UNAVAILABLE'|'UNAVAILABLE';
export type MetricValue = Readonly<{id:MetricId;unit:MetricUnit;value:number|null;status:MetricStatus;windowId:WindowId;window:Window|null;diagnostic:string|null}>;
export type TimingStatus = 'SETTLED'|'NOT_SETTLED'|'RECOVERED'|'NOT_RECOVERED'|'CENSORED'|'NOT_APPLICABLE'|'UNAVAILABLE'|'ANALYSIS_UNAVAILABLE';
export type TimingOutcome = Readonly<{status:TimingStatus;valueS:number|null;windowId:'INITIAL'|'POST';window:Window<'INITIAL'|'POST'>|null;diagnostic:string|null}>;
export type AnalysisStatus = 'NOT_RUN'|'COMPLETE'|'INCOMPLETE'|'NOT_APPLICABLE';
export type MLRejectReason = 'UNSUPPORTED_PERIOD'|'FEATURE_INVALID'|'ARTIFACT_INVALID'|'ARTIFACT_INCOMPATIBLE'|'ARTIFACT_NOT_APPROVED'|'INFERENCE_NONFINITE'|'GAIN_OUT_OF_BOUNDS'|'ANALYSIS_UNAVAILABLE'|'SAMPLED_BOUNDARY'|'SAMPLED_UNSTABLE';
export type Features = Readonly<{mpKg:number;hM:number}>;
export type PreflightReport = Readonly<{status:'ACCEPTED'|'REJECTED'|'NOT_EXECUTED';code:ErrorCode|null;detail:string|null;mlReason:MLRejectReason|null;predictedGains:Gains|null;stability:StabilityReport|null;resolvedGain:ResolvedGain|null;rawFeatures:Features|null;canonicalFeatures:Features|null;featureKey:string|null}>;
export type LanePreflight = Readonly<{laneId:LaneId;preflight:PreflightReport}>;
export type LaneResult = Readonly<{laneId:LaneId;preflight:PreflightReport;executionStatus:'NOT_EXECUTED'|'TERMINATED'|'INCOMPLETE';terminalReason:TerminalReason|null;executionDiagnostic:string|null;trace:TraceStore|null;stability:StabilityReport|null;metrics:readonly MetricValue[];initialSettling:TimingOutcome|null;recovery:TimingOutcome|null;analysisStatus:AnalysisStatus;analysisDiagnostic:string|null}>;
export type ExperimentResult = Readonly<{requestId:string;requestHash:Sha256;reproductionHash:Sha256|null;config:ExperimentConfig;resolvedExperiment:ResolvedExperiment|null;lanes:readonly LaneResult[];comparisonStatus:'COMPLETE'|'INCOMPLETE'|'REJECTED';diagnostics:readonly string[];engineBuildId:Sha256;analysisStatus:AnalysisStatus;analysisDiagnostic:string|null}>;
export type ComparisonView = Readonly<{subsetId:string;reproductionHash:Sha256;laneIds:readonly LaneId[];commonWindow:Window<'C'>|null;metricsByLane:readonly Readonly<{laneId:LaneId;metrics:readonly MetricValue[]}>[];analysisStatus:AnalysisStatus;analysisDiagnostic:string|null}>;
export type QualificationStage = 'REGISTERED'|'FITTED'|'VALIDATED_LOCKED'|'GAIN_EVALUATED'|'CLOSED_LOOP_EVALUATED'|'VERIFIED'|'APPROVED'|'FAILED';
export type ModelManifest = Readonly<{schemaId:'BL.ML.MANIFEST.1';schemaVersion:'1.0.0';parameterSha256:Sha256;trainingConfigSha256:Sha256;trainingLogSha256:Sha256;validationReportSha256:Sha256|null;testReportSha256:Sha256|null;coverageReportSha256:Sha256|null;closedLoopReportSha256:Sha256|null;approvalStatus:'CANDIDATE'|'APPROVED';approvalDecisionId:string|null;qualificationStage:QualificationStage;candidateIdentity:Sha256;candidateSourceDigest:Sha256;browserParityReportSha256:Sha256|null;regressionArtifactSha256:Sha256|null;boundaryReportSha256:Sha256|null;performanceReportSha256:Sha256|null}>;
export type ModelParameters = Readonly<{schemaId:'BL.ML.PARAMS.1';schemaVersion:'1.0.0';sourceId:'BL.GAIN.ML.1';physicalModelId:'BL.PENDULUM.FIXED_PIVOT.1';physicalModelVersion:'1.0.0';targetId:'BL.GAIN.ZOH_PP.1';targetVersion:'1.0.0';featureId:'BL.FEATURE.MASS_HEIGHT.1';featureVersion:'1.0.0';tsUs:5000;scale:1;featureNames:readonly ['mp_kg','h_m'];featureUnits:readonly ['kg','m'];gainNames:readonly ['Kp','Ki','Kd'];gainUnits:readonly ['N·m/rad','N·m/(rad·s)','N·m·s/rad'];domain:Readonly<{mpMinKg:0;mpMaxKg:0.8;hMinM:0.3;hMaxM:0.6}>;zeroPayloadCanonicalHM:0.45;xMean:State;xScale:State;yMean:readonly [number,number,number];yScale:readonly [number,number,number];layers:readonly [ModelLayer<'tanh'>,ModelLayer<'tanh'>,ModelLayer<'identity'>];training:Readonly<{partitionSha256:Readonly<{train:Sha256;validation:Sha256;testDefinition:Sha256;coverageDefinition:Sha256}>;codeSha256:Sha256;configSha256:Sha256;environmentSha256:Sha256;seed:number;optimizer:Readonly<{algorithm:string;nIter:number;loss:number;converged:boolean;warnings:readonly string[]}>}>}>;
export type ModelLayer<A extends 'tanh'|'identity'> = Readonly<{weights:readonly (readonly number[])[];bias:readonly number[];activation:A}>;
export type RunBinding = Readonly<{config:ExperimentConfig;engineBuildId:Sha256;artifactManifestSha256:Sha256}>;
export type WorkerEnvelope<T extends string,P> = Readonly<{protocolVersion:'1.0.0';workerGeneration:number;requestId:string;requestHash:Sha256;type:T;payload:P}>;
export type WorkerInput =
 WorkerEnvelope<'START',RunBinding> |
 WorkerEnvelope<'PREVIEW',RunBinding & Readonly<{draftRevision:number}>> |
 WorkerEnvelope<'SUBSET',Readonly<{evidenceIdentity:Sha256;laneIds:readonly LaneId[];source:ExperimentResult}>> |
 WorkerEnvelope<'EXPORT',Readonly<{evidenceIdentity:Sha256;source:ExperimentResult;subset:ComparisonView|null}>> |
 WorkerEnvelope<'IMPORT',Readonly<{bytes:ArrayBuffer;byteSha256:Sha256}>> |
 WorkerEnvelope<'CANCEL'|'DISPOSE',Readonly<Record<string,never>>>;
export type Progress = Readonly<{phase:'PREFLIGHT'|'SIMULATE'|'ANALYZE'|'EXPORT'|'IMPORT'|'PREVIEW'|'SUBSET';laneId:LaneId|null;acceptedSteps:number;completedLanes:number;totalLanes:number;fraction:number|null}>;
export type WorkerOutput =
 WorkerEnvelope<'PREFLIGHT',Readonly<{preflightReports:readonly LanePreflight[];resolvedExperiment:ResolvedExperiment|null}>> |
 WorkerEnvelope<'PREVIEW_RESULT',Readonly<{draftRevision:number;preflightReports:readonly LanePreflight[];resolvedExperiment:ResolvedExperiment|null}>> |
 WorkerEnvelope<'PROGRESS',Progress> |
 WorkerEnvelope<'RESULT',Readonly<{result:ExperimentResult}>> |
 WorkerEnvelope<'SUBSET_RESULT',Readonly<{evidenceIdentity:Sha256;view:ComparisonView}>> |
 WorkerEnvelope<'EXPORT_RESULT',Readonly<{evidenceIdentity:Sha256;bytes:ArrayBuffer;filename:string;sha256:Sha256}>> |
 WorkerEnvelope<'IMPORT_RESULT',Readonly<{result:ExperimentResult;subset:ComparisonView|null;imported:true}>> |
 WorkerEnvelope<'FAULT',Readonly<{code:ErrorCode;detail:string;field:string|null;result:ExperimentResult|null}>> |
 WorkerEnvelope<'CANCELLED',Readonly<{result:ExperimentResult|null}>>;
