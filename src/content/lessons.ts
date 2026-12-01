/** BL04 R003 / BL06 R005: teaching questions, never expected numerical results. */
import type {ExperimentId,PublicGainSourceId,AntiWindup} from '../core/contracts.js';
export type Lesson=Readonly<{id:ExperimentId;title:string;question:string;context:string;steps:readonly string[];comparison:string;interpretation:string}>;
export const LESSONS:readonly Lesson[]=Object.freeze([
  {id:'EXP-01',title:'P, PI, PD and PID',question:'How do the individual PID terms affect balance?',context:'The four manual lanes use the nominal sampled design, with omitted terms set to zero.',steps:['Inspect the four gain triples.','Run the preset.','Compare physical outcomes, local poles and PID contributions.'],comparison:'Gain terms vary; plant, sampling and torque limit are held fixed.',interpretation:'Can local instability coexist with a completed finite-horizon run?'},
  {id:'EXP-02',title:'Payload variation',question:'How does a change in payload affect controller behaviour?',context:'Payload mass and position change inertia and gravity moment. Four principal gain sources share the same plant.',steps:['Inspect the default payload and controller sources.','Run with the selected sources.','Repeat with payload masses 0 and 0.8 kg in separate runs.'],comparison:'Compare gain sources within a run; change payload mass between runs.',interpretation:'Compare physical outcomes before RMS, recovery and effort in identical windows.'},
  {id:'EXP-03',title:'Disturbance rejection',question:'How do controllers respond to a signed torque pulse?',context:'The pulse is applied from 2.50 to 2.75 s. Recovery time is measured from pulse end.',steps:['Inspect the initial upright state and signed pulse.','Run the preset.','Change the signed pulse and run again.'],comparison:'Gain source varies within a run; pulse amplitude varies between runs.',interpretation:'Does entering the band briefly establish sustained recovery?'},
  {id:'EXP-04',title:'Actuator constraint',question:'What changes when available actuator torque is limited?',context:'The applied actuator torque is bounded; the raw PID command can exceed that bound.',steps:['Inspect the 2 N·m limit and initial tilt.','Run the preset.','Repeat with a 12 N·m actuator limit.','Compare raw and applied torque and clipping.'],comparison:'Compare sources at one limit, then change only the limit between runs.',interpretation:'Why can an unsaturated local design differ from the nonlinear outcome?'},
  {id:'EXP-05',title:'Anti-windup',question:'How does integral management affect response under saturation?',context:'All three lanes use the same analytical scheduled gains; only anti-windup changes.',steps:['Inspect none, conditional integration and back-calculation.','Run the preset.','Compare integral state, clipping and recovery.'],comparison:'Only anti-windup mode varies between lanes.',interpretation:'How does the integral state evolve while actuator torque is clipped?'},
  {id:'EXP-06',title:'Learned gain surrogate',question:'How closely can learned gains approximate exact analytical scheduling?',context:'The proposed neural surrogate predicts PID gains from configured payload information; the execution kernel is the same.',steps:['Use the same scenario as EXP-02.','Inspect actual approved model availability and gain predictions.','If admitted, run and compare with analytical scheduling.'],comparison:'Gain source varies; all physical and time settings are shared.',interpretation:'Why might a known analytical model compute exact gains without ML?'},
  {id:'EXP-07',title:'Sampled stability',question:'How does controller sampling affect local poles and physical response?',context:'The three classical sources are evaluated with discrete sample-and-hold control.',steps:['Run at 5 ms.','Repeat at 10, 25 and 50 ms in separate runs.','Compare discrete poles and nonlinear outcomes.'],comparison:'Classical gain sources share one period per run; period varies between runs.',interpretation:'Why is the continuous local classification not enough to describe sampled control?'},
].map(l=>Object.freeze({...l,steps:Object.freeze(l.steps)})) as readonly Lesson[]);
export function lessonFor(id:ExperimentId):Lesson {
  const lesson=LESSONS.find(l=>l.id===id);
  if(!lesson)throw Error('Unknown experiment');
  return lesson;
}
export const FDP_QUICK_PATH=Object.freeze(['EXP-02','EXP-06'] as const);
export const SOURCE_LABELS:Readonly<Record<PublicGainSourceId,string>>=Object.freeze({
 'BL.GAIN.NOMINAL.1':'Nominal fixed PID',
 'BL.GAIN.FIXED_MINIMAX.1':'Fixed PID — minimax design',
 'BL.GAIN.SCHEDULED.1':'Analytical scheduled PID',
 'BL.GAIN.ML.1':'ML-assisted PID',
 'BL.GAIN.MANUAL.1':'Manual PID',
 'BL.GAIN.CONTINUOUS.1':'Continuous-design PID',
});
export const AW_LABELS:Readonly<Record<AntiWindup,string>>=Object.freeze({NONE:'None',CONDITIONAL:'Conditional integration',BACK_CALCULATION:'Back-calculation'});
