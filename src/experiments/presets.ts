/** BL04-R003 / §8.3: immutable guided experimental presets, not result fixtures. */
import type {ExperimentConfig,ExperimentId,GainSpec,Gains,LaneConfig,LaneId,AntiWindup,Result} from '../core/contracts.js';
import {createPlant} from '../physics/plant.js';
import {discreteDesign} from '../control/gainDesign.js';
export const EXPERIMENT_IDS=['EXP-01','EXP-02','EXP-03','EXP-04','EXP-05','EXP-06','EXP-07'] as const;
const ids=['lane-1','lane-2','lane-3','lane-4'] as const;
const principal=['BL.GAIN.NOMINAL.1','BL.GAIN.FIXED_MINIMAX.1','BL.GAIN.SCHEDULED.1','BL.GAIN.ML.1'] as const;
type Lesson=Readonly<{question:string;controlledChange:string;inspect:string;interpretation:string}>;
export const LESSONS:Readonly<Record<ExperimentId,Lesson>>=Object.freeze({
 'EXP-01':Object.freeze({question:'How do P, I and D contributions affect the response?',controlledChange:'Omit individual terms from the same nominal discrete design.',inspect:'P/I/D contributions, poles, error trajectory and terminal status.',interpretation:'PID gains need not be optimal for P, PI or PD.'}),
 'EXP-02':Object.freeze({question:'How does known payload mass affect fixed and scheduled control?',controlledChange:'Repeat with 0 and 0.8 kg at unchanged height and settings.',inspect:'Inertia, gravity coefficient, gains, paired outcomes and effort.',interpretation:'Payload alone does not determine instability growth.'}),
 'EXP-03':Object.freeze({question:'How does the balanced plant respond to a signed disturbance?',controlledChange:'Change only disturbance amplitude.',inspect:'Pulse exposure, torque, angular rate and recovery after pulse end.',interpretation:'A zero-amplitude pulse is not physical disturbance exposure.'}),
 'EXP-04':Object.freeze({question:'How does torque saturation affect a loaded plant?',controlledChange:'Repeat with a 12 N·m cap.',inspect:'Raw versus applied torque, clipping, at-limit duration and outcome.',interpretation:'More available torque does not guarantee recovery.'}),
 'EXP-05':Object.freeze({question:'What does anti-windup change?',controlledChange:'Keep the resolved gains and vary only integral update method.',inspect:'Committed integral, branch, executed intervals and recovery.',interpretation:'Anti-windup does not eliminate clipping.'}),
 'EXP-06':Object.freeze({question:'How closely does the learned surrogate approximate exact gain design?',controlledChange:'Compare exact scheduled and learned gains on the same known plant.',inspect:'Gains, admissibility, local stability and matched nonlinear response.',interpretation:'The surrogate is not online adaptation; one example proves no superiority.'}),
 'EXP-07':Object.freeze({question:'How does digital sampling affect local and nonlinear response?',controlledChange:'Repeat at 5, 10, 25 and 50 ms.',inspect:'Discrete poles, sampling period, per-period gains and trace.',interpretation:'Automatic sources retune; use manual gains for a fixed-gain sampling study.'})
});
const defaults:Readonly<Record<ExperimentId,readonly [number,number,number,number,number]>>=Object.freeze({
 'EXP-01':[0,.6,8,0,12],'EXP-02':[.55,.6,8,1.5,12],'EXP-03':[.55,.6,0,1.5,12],
 'EXP-04':[.8,.6,25,5,2],'EXP-05':[.55,.6,25,5,4],'EXP-06':[.55,.6,8,1.5,12],'EXP-07':[.8,.6,8,0,12]
});
function lane(laneId:LaneId,gainSpec:GainSpec,antiWindup:AntiWindup='CONDITIONAL'):LaneConfig{
 return Object.freeze({laneId,gainSpec:Object.freeze(gainSpec),antiWindup});
}
function manual(g:Gains):GainSpec{return Object.freeze({sourceId:'BL.GAIN.MANUAL.1',gains:Object.freeze(g)});}
export function makePreset(id:ExperimentId):Result<ExperimentConfig>{
 if(!EXPERIMENT_IDS.includes(id))return {ok:false,code:'INVALID_CONFIGURATION',detail:'Unknown experiment preset',field:'/experimentId'};
 const [mpKg,hM,angle,disturbanceNm,capNm]=defaults[id];
 const plant=createPlant({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg,hM});if(!plant.ok)return plant;
 let lanes:LaneConfig[],comparisonFactor:ExperimentConfig['comparisonFactor']='GAIN_SOURCE';
 if(id==='EXP-01'){
  const design=discreteDesign(plant.value,5000);if(!design.ok)return design;
  if(!design.value.inBounds)return {ok:false,code:'DESIGN_FAILURE',detail:'Preset nominal gains outside public bounds',field:null};
  const {kp,ki,kd}=design.value.gains;
  lanes=[manual({kp,ki:0,kd:0}),manual({kp,ki,kd:0}),manual({kp,ki:0,kd}),manual({kp,ki,kd})].map((g,i)=>lane(ids[i]!,g));
  comparisonFactor='MANUAL_GAINS';
 }else if(id==='EXP-05'){
  comparisonFactor='ANTI_WINDUP';
  lanes=(['NONE','CONDITIONAL','BACK_CALCULATION'] as const).map((m,i)=>lane(ids[i]!,{sourceId:'BL.GAIN.SCHEDULED.1'},m));
 }else lanes=principal.slice(0,id==='EXP-07'?3:4).map((sourceId,i)=>lane(ids[i]!,{sourceId}));
 return {ok:true,value:Object.freeze({schemaId:'BL.RUN_CONFIG.1',schemaVersion:'1.0.0',experimentId:id,experimentVersion:'1.0.0',overrides:Object.freeze([]),comparisonFactor,plant:plant.value.config,theta0Rad:angle*(Math.PI/180),disturbanceNm,capNm,tsUs:5000,hmaxUs:1000,horizonUs:8000000,seed:null,lanes:Object.freeze(lanes),runtimeId:'BL.RUNTIME.SAMPLE_HOLD_RK4.1',runtimeVersion:'1.0.0',metricsId:'BL.METRICS.DENSE.1',metricsVersion:'1.0.0'})};
}
