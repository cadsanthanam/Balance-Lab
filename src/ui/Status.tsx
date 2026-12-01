/** Present independent owner status axes. Completion is not stability. */
import type {LaneResult,StabilityStatus,TimingOutcome} from '../core/contracts.js';
import type {RenderSession as Session} from '../app/session.js';
import {settingsDiffer} from '../app/session.js';
export function displayNumber(value:number|null,unit=''):string{
  if(value===null||!Number.isFinite(value))return '—';
  const abs=Math.abs(value);
  const raw=value!==0&&(abs<.001||abs>=10000)?value.toExponential(2):Number(value.toPrecision(3)).toString();
  return raw.replaceAll('-','−')+(unit?' '+unit:'');
}
export function localLabel(status:StabilityStatus|undefined):string{
  switch(status){case 'STABLE':return 'Locally stable';case 'UNSTABLE':return 'Locally unstable';case 'BOUNDARY':return 'Near stability boundary';case 'ANALYSIS_UNAVAILABLE':return 'Analysis unavailable';default:return 'Not evaluated';}
}
export function physicalLabel(l:Pick<LaneResult,'executionStatus'|'terminalReason'>,timeS:number|null):string{
  if(l.executionStatus==='NOT_EXECUTED')return 'Not executed';
  switch(l.terminalReason){
    case 'HORIZON_REACHED':return 'Completed 8 s';
    case 'TILT_LIMIT':return 'Tilt threshold reached at '+displayNumber(timeS,'s')+' (simulated failure)';
    case 'CANCELLED':return 'Cancelled — incomplete';
    case 'NUMERICAL_FAULT':return 'Incomplete — numerical issue';
    case 'EVENT_AMBIGUOUS':return 'Incomplete — event unresolved';
    case 'RESOURCE_LIMIT':return 'Incomplete — resource limit';
    case 'ENGINE_FAULT':return 'Incomplete — engine issue';
    default:return 'Incomplete — no confirmed terminal outcome';
  }
}
export function timingLabel(t:TimingOutcome|null):string{
  if(!t)return 'Not evaluated';
  switch(t.status){
    case 'SETTLED':return 'Settled at '+displayNumber(t.valueS,'s');
    case 'RECOVERED':return 'Recovered in '+displayNumber(t.valueS,'s')+' after pulse end';
    case 'NOT_SETTLED':return 'Not settled within window';
    case 'NOT_RECOVERED':return 'Not recovered within window';
    case 'CENSORED':return 'Unavailable after early threshold termination';
    case 'NOT_APPLICABLE':return 'Not applicable';
    case 'ANALYSIS_UNAVAILABLE':return 'Analysis unavailable';
    default:return 'Unavailable';
  }
}
export function LaneStatus({lane,timeS}:{lane:Pick<LaneResult,'preflight'|'executionStatus'|'terminalReason'|'executionDiagnostic'|'analysisStatus'|'analysisDiagnostic'|'stability'|'initialSettling'|'recovery'>;timeS:number|null}){
  return <div className="bl-stack">
    <dl className="bl-pair">
      <dt>Preflight</dt><dd>{lane.preflight.status==='ACCEPTED'?'Accepted':lane.preflight.status==='REJECTED'?'Rejected':'Not executed'}</dd>
      <dt>Physical outcome</dt><dd>{physicalLabel(lane,timeS)}</dd>
      <dt>Observed time</dt><dd>{displayNumber(timeS,'s')}</dd>
      <dt>Continuous local analysis</dt><dd>{localLabel(lane.stability?.continuous.status)}</dd>
      <dt>Discrete local analysis</dt><dd>{localLabel(lane.stability?.discrete.status)}</dd>
      <dt>Metric analysis</dt><dd>{{COMPLETE:'Complete',INCOMPLETE:'Incomplete',NOT_RUN:'Not run',NOT_APPLICABLE:'Not applicable'}[lane.analysisStatus]}</dd>
      <dt>Initial settling</dt><dd>{timingLabel(lane.initialSettling)}{lane.initialSettling?.window&&<small> · {lane.initialSettling.window.startS}–{lane.initialSettling.window.endS} s</small>}{lane.initialSettling?.diagnostic&&<small> · {lane.initialSettling.diagnostic}</small>}</dd>
      <dt>Recovery</dt><dd>{timingLabel(lane.recovery)}{lane.recovery?.window&&<small> · {lane.recovery.window.startS}–{lane.recovery.window.endS} s</small>}{lane.recovery?.diagnostic&&<small> · {lane.recovery.diagnostic}</small>}</dd>
    </dl>
    {lane.preflight.status==='REJECTED'&&<p className="bl-error">{lane.preflight.detail??'Controller not admitted.'} Check controller settings and artifact availability.</p>}
    {lane.executionDiagnostic&&<p className="bl-small">{lane.executionDiagnostic}</p>}
    {lane.analysisDiagnostic&&<p className="bl-small">{lane.analysisDiagnostic}</p>}
  </div>;
}
/** Shared evidence disclosure. Screen composition may suppress only a duplicate. */
export function PreviousEvidenceNotice({session}:{session:Session}){
  const differs=settingsDiffer(session);
  if(!session.committed||(!differs&&session.active?.kind!=='START'))return null;
  return <p className="bl-notice" data-tone="warning">Showing previous committed settings. {differs?'Edited settings have not been executed.':'The active request is separate from the committed results.'}</p>;
}
export function SessionStatus({session}:{session:Session}){
  const a=session.active, fraction=a?.progress?.fraction;
  const phase=a?{PREVIEW:'Checking draft',PREFLIGHT:'Validating',SIMULATE:'Running simulation',ANALYZE:'Analyzing',IMPORT:'Checking import',EXPORT:'Preparing evidence',SUBSET:'Calculating comparison',CANCELLING:'Cancelling'}[a.phase]:session.committed?'Results available':'No committed result';
  const milestone=typeof fraction==='number'?Math.min(100,Math.floor(fraction*4)*25):null;
  return <div className="bl-stack">
    <p role="status" aria-atomic="true" className="bl-status">{phase}{a?.phase==='SIMULATE'&&milestone!==null?' · '+milestone+'% milestone':''}</p>
    {a?.kind==='START'&&a.phase==='SIMULATE'&&typeof fraction==='number'&&<progress className="bl-progress" aria-label="Simulation progress" max={1} value={fraction}/>}
    <PreviousEvidenceNotice session={session}/>
    {session.pending&&<p className="bl-notice" data-tone="warning">Separate {session.pending.kind==='IMPORT'?'import review':'diagnostic'}: {session.pending.detail}. Existing evidence is retained until explicit replacement.</p>}
    {session.notice&&<p className="bl-notice" role={session.pending?.kind==='FAULT'||session.pending?.kind==='REJECTION'?'alert':'status'}>{session.notice}</p>}
  </div>;
}
