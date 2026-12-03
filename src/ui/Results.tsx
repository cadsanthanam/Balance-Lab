/** BL06 §17: outcome axes precede exact metrics. No computed ranking. */
import {useState,memo} from 'react';
import type {RenderSession as Session,Event} from '../app/session.js';
import {sameNonReplay} from '../app/session.js';
import type {MetricValue,MetricId,LaneId,WindowId,ExperimentConfig} from '../core/contracts.js';
import type {RenderResult as ExperimentResult} from '../app/viewQueries.js';
import {METRIC_REGISTRY} from '../core/contracts.js';
import {evidenceMetadata,metricRows,eligibleSubsetLanes} from '../app/viewQueries.js';
import {radiansToDegrees} from '../core/units.js';
import {SOURCE_LABELS,AW_LABELS,lessonFor} from '../content/lessons.js';
import {LaneStatus,displayNumber,timingLabel,PreviousEvidenceNotice} from './Status.js';
export type ViewProps={session:Session;dispatch:(e:Event)=>void;now:()=>number};
export const METRIC_LABELS:Readonly<Record<MetricId,string>>=Object.freeze({peak_angle:'Peak absolute angle',final_angle:'Signed final angle',final_rate:'Signed final rate',iae:'Integral absolute error',ise:'Integral squared error',itae:'Time-weighted absolute error',rms_angle:'RMS angle',rms_rate:'RMS angular rate',band_time_fraction:'Time within angle and rate limits',peak_raw_torque:'Peak requested torque',peak_applied_torque:'Peak applied torque',torque_squared_integral:'Squared applied torque integral',torque_rms:'RMS applied torque',clipped_duration:'Clipped duration',clipped_fraction:'Clipped fraction',at_limit_duration:'At-limit duration',actuator_work_signed:'Signed actuator work',actuator_work_absolute:'Absolute actuator work',disturbance_work_signed:'Signed disturbance work',damping_loss:'Viscous damping loss',energy_balance_residual:'Energy-balance residual'});
const windows:Readonly<Record<WindowId,string>>={O:'Observed',F:'Full 8 s',C:'Common duration',POST:'After disturbance'};
const compactIds:readonly MetricId[]=['rms_angle','peak_angle','clipped_fraction','peak_raw_torque','peak_applied_torque','actuator_work_absolute'];
const factor={GAIN_SOURCE:'Gain source',MANUAL_GAINS:'Manual gains',ANTI_WINDUP:'Anti-windup'} as const;
const status={VALID:'Valid',CENSORED:'Censored',NOT_APPLICABLE:'Not applicable',ANALYSIS_UNAVAILABLE:'Analysis unavailable',UNAVAILABLE:'Unavailable'} as const;
export function SettingsStrip({config:c}:{config:ExperimentConfig}){
 return <div className="bl-stack"><p>{c.plant.mpKg} kg at {c.plant.hM} m · initial tilt {displayNumber(radiansToDegrees(c.theta0Rad),'°')} · pulse {c.disturbanceNm} N·m · cap {c.capNm} N·m · sample {c.tsUs/1000} ms · max step {c.hmaxUs/1000} ms</p>
 <p>Comparison: {factor[c.comparisonFactor]}.</p><ol>{c.lanes.map(l=><li key={l.laneId}>{SOURCE_LABELS[l.gainSpec.sourceId]} — {AW_LABELS[l.antiWindup]}</li>)}</ol></div>;
}
export function ResultHeading({session:s,showPrevious=true}:{session:Session;showPrevious?:boolean}){
 const e=s.committed;if(!e)return <section className="bl-panel bl-stack"><h2>No committed result</h2><p>Run an admissible experiment or import compatible evidence. No trajectory or metrics are available.</p><a href="#experiment">Configure experiment</a></section>;
 const r=evidenceMetadata(e.result),c=r.config;
 return <section className="bl-panel bl-stack"><h2>{e.diagnostic?'Opened diagnostic — ':''}{c.experimentId} · {lessonFor(c.experimentId).title}</h2>
 {showPrevious&&<PreviousEvidenceNotice session={s}/>}
 {e.imported&&<p className="bl-notice">Imported evidence — integrity and schema checked; not proof of authorship or hardware performance.</p>}
 <p>Comparison: {{COMPLETE:'Complete',INCOMPLETE:'Incomplete',REJECTED:'Rejected'}[r.comparisonStatus]} · metric analysis: {{COMPLETE:'Complete',INCOMPLETE:'Incomplete',NOT_RUN:'Not run',NOT_APPLICABLE:'Not applicable'}[r.analysisStatus]}.</p><p>Result identity: <code>{e.identity}</code></p><SettingsStrip config={c}/>
 <details><summary>Exact settings and provenance</summary><dl className="bl-pair"><dt>Model</dt><dd>{c.plant.modelId} · {c.plant.modelVersion}</dd><dt>Engine</dt><dd><code>{r.engineBuildId}</code></dd><dt>Artifact manifest</dt><dd><code>{r.resolvedExperiment?.artifactManifestSha256??'Unavailable'}</code></dd><dt>Request hash</dt><dd><code>{r.requestHash}</code></dd><dt>Reproduction hash</dt><dd><code>{r.reproductionHash??'Unavailable'}</code></dd><dt>Runtime</dt><dd>{c.runtimeId} · {c.runtimeVersion}</dd><dt>Metrics</dt><dd>{c.metricsId} · {c.metricsVersion}</dd></dl>
 <p>Initial angle: {c.theta0Rad} rad. Sample period: {c.tsUs} µs. Maximum step: {c.hmaxUs} µs.</p>{r.resolvedExperiment&&<p>Inertia {r.resolvedExperiment.plantDefinition.inertiaKgM2} kg·m²; gravity coefficient {r.resolvedExperiment.plantDefinition.gravityCoefficientNm} N·m; damping {r.resolvedExperiment.plantDefinition.dampingNmSRad} N·m·s/rad.</p>}
 {r.lanes.map(l=><div key={l.laneId}><h3>{l.laneId}</h3><p>Run: {l.runId??'Not executed'}</p>{l.preflight.resolvedGain&&<p>Exact gains (SI): {l.preflight.resolvedGain.gains.kp}, {l.preflight.resolvedGain.gains.ki}, {l.preflight.resolvedGain.gains.kd}. Target: {l.preflight.resolvedGain.targetId??'Not applicable'}. Design digest: <code>{l.preflight.resolvedGain.designArtifactSha256??'Not applicable'}</code>. Model digest: <code>{l.preflight.resolvedGain.modelArtifactSha256??'Not applicable'}</code>.</p>}</div>)}</details>
 </section>;
}
export function MetricCell({metric:m,diagnostic=false}:{metric:MetricValue|undefined;diagnostic?:boolean}){
 if(!m)return <span>— Not evaluated</span>;
 const convert=m.unit==='1'?100:m.unit==='rad²·s'?(180/Math.PI)**2:m.unit.startsWith('rad')?180/Math.PI:1;
 const unit=m.unit==='1'?'%':m.unit.replace('rad','°');
 const value=m.status==='VALID'&&m.value!==null?displayNumber(m.value*convert,unit):'— '+status[m.status];
 return <div className="bl-stack"><span>{value}{diagnostic&&m.status==='VALID'?' · Observed diagnostic only':''}</span>{m.diagnostic&&<span className="bl-small">{m.diagnostic}</span>}
 <details><summary>Exact SI and window</summary><p>{m.value===null?'No numeric value':String(m.value)+' '+m.unit}. {status[m.status]}. {m.windowId}: {m.window?m.window.startS+'–'+m.window.endS+' s; duration '+m.window.durationS+' s':'No applicable endpoints'}.</p></details></div>;
}
export const OutcomeMatrix=memo(function OutcomeMatrix({result}:{result:ExperimentResult}){
 const r=evidenceMetadata(result);
 return <section className="bl-panel bl-stack"><h2>Physical outcomes and analysis</h2><p>Local stability assumes upright, unsaturated, disturbance-free operation. Completion does not establish settling, recovery or stability.</p>
 <div className="bl-result-grid">{r.lanes.map((l,i)=><section key={l.laneId} className="bl-panel bl-stack"><h3>Lane {i+1} · {SOURCE_LABELS[r.config.lanes[i]!.gainSpec.sourceId]}</h3><LaneStatus lane={l} timeS={l.terminal?.tS??null}/>{!l.hasTrace&&<p>Not executed — {l.preflight.detail??l.executionDiagnostic??'Request stopped or atomically rejected'}. No valid trajectory available.</p>}</section>)}</div>
 <p className="bl-help">Settling and recovery require both |angle| ≤ 1° and |rate| ≤ 5°/s continuously until the evaluation window ends, with at least 0.5 s of final dwell. {r.config.disturbanceNm===0?'Initial window [0, 8] s; recovery not applicable without disturbance.':'Initial window [0, 2.5] s; recovery window [2.75, 8] s, elapsed from pulse end.'}</p></section>;
});
function SubsetEditor({session:s,dispatch}:ViewProps){
 const r=s.committed!.result,eligible=eligibleSubsetLanes(r),[selected,setSelected]=useState<readonly LaneId[]>(s.presentation.subset?.laneIds??eligible);
 const ids=eligible.filter(id=>selected.includes(id)),locked=s.active!==null||s.pending!==null||s.download.bytes!==null||s.confirmation!==null;
 return <fieldset className="bl-panel bl-stack"><legend>Derived comparison subset</legend><p>Choose at least two eligible physical lanes in original order. This does not change the original experiment or plot visibility.</p>
 {r.config.lanes.map(l=><label key={l.laneId} className="bl-check"><input type="checkbox" checked={ids.includes(l.laneId)} disabled={locked||!eligible.includes(l.laneId)} onChange={e=>setSelected(e.currentTarget.checked?[...ids,l.laneId]:ids.filter(x=>x!==l.laneId))}/>{l.laneId} · {SOURCE_LABELS[l.gainSpec.sourceId]}{eligible.includes(l.laneId)?'':' (ineligible)'}</label>)}
 <div className="bl-actions"><button type="button" disabled={locked||ids.length<2||ids.length>=r.lanes.length} onClick={()=>dispatch({type:'SUBSET',ids})}>Apply comparison subset</button><button type="button" disabled={locked||!s.presentation.subset} onClick={()=>{setSelected(eligible);dispatch({type:'RESTORE_FULL'});}}>Restore full comparison</button></div>
 {s.active?.kind==='SUBSET'?<p role="status">Calculating derived common-window metrics…</p>:s.presentation.subset&&<p>Subset of <code>{s.committed!.identity}</code> · {s.presentation.subset.laneIds.join(', ')} · identity <code>{s.presentation.subset.subsetId}</code>.</p>}</fieldset>;
}
function MetricTableBody({session:s,dispatch,now,compact=false}:{session:Session;dispatch:ViewProps['dispatch'];now:()=>number;compact?:boolean}){
 const [stacked,setStacked]=useState(false);
 const e=s.committed;if(!e)return null;
 const r=e.result,w=s.presentation.window,subset=w==='C'?s.presentation.subset:null,ids=subset?subset.laneIds:r.config.lanes.map(l=>l.laneId);
 const rows=ids.map(id=>({id,values:metricRows(r,id,w,subset)}));
 const all=rows.flatMap(l=>l.values.ok?l.values.value:[]);
 const pending=s.active?.kind==='SUBSET'&&w==='C';
 const registry=compact?compactIds:METRIC_REGISTRY.map(([id])=>id);
 return <section className="bl-panel bl-stack"><h2>{compact?'Key response measures':'Detailed scientific metrics'}</h2>
 <div className="bl-field"><label htmlFor={compact?'compact-window':'metric-window'}>Metric window</label><select id={compact?'compact-window':'metric-window'} value={w} onChange={ev=>dispatch({type:'WINDOW',window:ev.currentTarget.value as WindowId})}>{(Object.keys(windows) as WindowId[]).filter(k=>k!=='C'||r.lanes.length>=2).map(k=><option key={k} value={k}>{windows[k]}</option>)}</select></div>
 {!compact&&r.lanes.length>=2&&<SubsetEditor key={e.identity} session={s} dispatch={dispatch} now={now}/>}
 {w==='POST'&&r.config.disturbanceNm===0&&<p>Not applicable — no disturbance.</p>}
 {w==='C'&&<p>{subset?'Derived common duration; original metrics retained.':'Original common duration across all selected lanes.'} Shared duration is not a ranking; threshold failures remain physical failures.</p>}
 {e.diagnostic&&<p>Diagnostic evidence: observed values are not comparable qualification results.</p>}
 {pending?<p role="status">New common-window analysis pending. Prior common values are not shown as current.</p>:<>
 <p>{windows[w]} · {all.some(m=>m.window!==null)?'Exact endpoints and duration are listed for each lane below.':'No applicable window for the available evidence.'}</p>
 <button type="button" aria-pressed={stacked} onClick={()=>setStacked(v=>!v)}>Stacked metric view</button>
 {stacked?<div className="bl-stack bl-metric-stack">{rows.map(l=><section className="bl-panel bl-stack" key={l.id}><h3>{l.id} · {SOURCE_LABELS[r.config.lanes.find(x=>x.laneId===l.id)!.gainSpec.sourceId]}</h3><dl><dt>Window endpoints</dt><dd>{l.values.ok&&l.values.value[0]?.window?l.values.value[0].window.startS+'–'+l.values.value[0].window.endS+' s ('+l.values.value[0].window.durationS+' s)':'Unavailable'}</dd>{registry.map(id=><div key={id}><dt>{METRIC_LABELS[id]}</dt><dd><MetricCell metric={l.values.ok?l.values.value.find(m=>m.id===id):undefined} diagnostic={e.diagnostic&&w==='O'}/></dd></div>)}{compact&&<><dt>Initial settling</dt><dd>{timingLabel(r.lanes.find(x=>x.laneId===l.id)?.initialSettling??null)}</dd><dt>Recovery</dt><dd>{timingLabel(r.lanes.find(x=>x.laneId===l.id)?.recovery??null)}</dd></>}</dl></section>)}</div>:<div className="bl-table-region" role="region" tabIndex={0} aria-label="Metric matrix"><table className="bl-metric-table"><caption>{windows[w]} — {subset?'derived subset':'original result'}</caption><thead><tr><th scope="col">Measure</th>{ids.map(id=><th key={id} scope="col">{id}</th>)}</tr></thead><tbody>
 <tr><th scope="row">Window endpoints</th>{rows.map(l=>{const v=l.values.ok?l.values.value[0]?.window:null;return <td key={l.id}>{v?v.startS+'–'+v.endS+' s ('+v.durationS+' s)':'Unavailable'}</td>;})}</tr>
 {registry.map(id=><tr key={id}><th scope="row">{METRIC_LABELS[id]}</th>{rows.map(l=><td key={l.id}><MetricCell metric={l.values.ok?l.values.value.find(m=>m.id===id):undefined} diagnostic={e.diagnostic&&w==='O'}/></td>)}</tr>)}
 {compact&&<><tr><th scope="row">Initial settling (timing window)</th>{ids.map(id=><td key={id}>{timingLabel(r.lanes.find(l=>l.laneId===id)?.initialSettling??null)}</td>)}</tr><tr><th scope="row">Recovery (timing window)</th>{ids.map(id=><td key={id}>{timingLabel(r.lanes.find(l=>l.laneId===id)?.recovery??null)}</td>)}</tr></>}
 </tbody></table></div>}
 </>}
 <p className="bl-help">Absolute mechanical work is the integral of |applied torque × angular velocity|; it is not electrical energy. Signed work, final angle and final rate retain their signs. No aggregate ranking is calculated.</p>
 </section>;
}
export const MetricTable=memo(MetricTableBody,(a,b)=>a.dispatch===b.dispatch&&a.now===b.now&&a.compact===b.compact&&sameNonReplay(a.session,b.session));
export function Results(props:ViewProps&{compact?:boolean;showPrevious?:boolean}){
 const r=props.session.committed?.result;
 return <div className="bl-stack"><ResultHeading session={props.session} showPrevious={props.showPrevious??true}/>{r&&<><OutcomeMatrix result={r}/><MetricTable {...props}/></>}</div>;
}
