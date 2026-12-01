/** BL06 §11.1: distinct draft preview / committed design context. */
import {useState} from 'react';
import {Workspace} from '../ui/Shell.js';
import {ConfigFields} from '../ui/ConfigFields.js';
import {LaneSettings} from '../ui/LaneSettings.js';
import {PolePlot} from '../ui/PolePlot.js';
import {ModelCard} from '../ui/ModelCard.js';
import {Plots} from '../ui/Plots.js';
import {ReplayControls} from '../ui/ReplayControls.js';
import {SessionStatus} from '../ui/Status.js';
import {SettingsStrip} from '../ui/Results.js';
import type {ViewProps} from '../ui/Results.js';
import {evidenceMetadata} from '../app/viewQueries.js';
import {SOURCE_LABELS} from '../content/lessons.js';
export function Controller(props:ViewProps){
 const {session:s,dispatch}=props,[context,setContext]=useState<'DRAFT'|'COMMITTED'>('DRAFT');
 const committed=context==='COMMITTED'&&s.committed?evidenceMetadata(s.committed.result):null;
 const preview=!committed&&s.preview.status==='AVAILABLE'&&s.preview.revision===s.draft.revision&&s.draft.canonical?s.preview.data:null;
 const c=committed?.config??s.draft.canonical,rows=committed?.lanes??preview?.preflightReports??[];
 return <div className="bl-stack"><SessionStatus session={s}/><fieldset className="bl-panel bl-actions"><legend>Design context</legend><label><input type="radio" name="design-context" checked={!committed} onChange={()=>setContext('DRAFT')}/> Draft preview</label><label><input type="radio" name="design-context" checked={!!committed} disabled={!s.committed} onChange={()=>setContext('COMMITTED')}/> Committed design (read-only)</label></fieldset>
 <Workspace configuration={committed?<section className="bl-stack"><SettingsStrip config={committed.config}/><button type="button" onClick={()=>dispatch({type:'USE_AS_DRAFT'})}>Use committed settings as draft</button></section>:<ConfigFields {...props}><LaneSettings {...props}/></ConfigFields>}>
 <section className="bl-panel bl-stack"><h2>{committed?'Committed design':'Draft preflight — no simulation'}</h2>{c?<SettingsStrip config={c}/>:<p>Invalid draft.</p>}
 {rows.length===0?<p>Local gain and stability preview unavailable or pending.</p>:rows.map(l=><section className="bl-stack" key={l.laneId}><h3>{l.laneId} · {SOURCE_LABELS[c!.lanes.find(x=>x.laneId===l.laneId)!.gainSpec.sourceId]}</h3><p>{l.preflight.status} — {l.preflight.detail??'Resolved'}</p><PolePlot report={l.preflight.stability} gain={l.preflight.resolvedGain} actualMass={c!.plant.mpKg} actualHeight={c!.plant.hM} tsUs={c!.tsUs}/></section>)}</section>
 {s.committed&&<section className="bl-stack"><h2>Executed evidence (original committed context)</h2><ReplayControls {...props}/><Plots session={s} dispatch={dispatch}/></section>}
 <ModelCard session={s} context={committed?'COMMITTED':'DRAFT'}/>
 </Workspace></div>;
}
