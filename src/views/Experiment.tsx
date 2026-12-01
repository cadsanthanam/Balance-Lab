/** BL06 §11: experiment composition, shared session only. */
import {useState,useEffect} from 'react';
import {Workspace} from '../ui/Shell.js';
import {ConfigFields} from '../ui/ConfigFields.js';
import {LaneSettings} from '../ui/LaneSettings.js';
import {SessionStatus} from '../ui/Status.js';
import {Pendulum,DraftPendulum} from '../ui/Pendulum.js';
import {ReplayControls} from '../ui/ReplayControls.js';
import {Plots} from '../ui/Plots.js';
import {Results,SettingsStrip} from '../ui/Results.js';
import type {ViewProps} from '../ui/Results.js';
import {EvidenceActions} from '../ui/EvidenceActions.js';
import {lessonFor} from '../content/lessons.js';
import {snapshotDescription,snapshot} from '../app/viewQueries.js';
import type {LaneId} from '../core/contracts.js';
export function Experiment(props:ViewProps){
 const {session:s,dispatch}=props,r=s.committed?.result;
 return <Workspace configuration={<ConfigFields {...props}><LaneSettings {...props}/></ConfigFields>}>
 <SessionStatus session={s}/>
 {!r?<section className="bl-panel bl-stack"><h2>Initial configuration — not a trajectory</h2>{s.draft.canonical?<><SettingsStrip config={s.draft.canonical}/><div className="bl-lanes" data-count={s.draft.canonical.lanes.length}>{s.draft.canonical.lanes.map(l=><DraftPendulum key={l.laneId} config={s.draft.canonical!} laneId={l.laneId}/>)}</div></>:<p>Invalid configuration. Correct the draft to display its initial pose.</p>}</section>:<><Apparatus key={s.committed!.identity} {...props}/><ReplayControls {...props}/></>}
 <Results {...props} compact/>
 {r&&<><Plots session={s} dispatch={dispatch}/><a href="#analysis">Inspect analysis</a></>}
 <EvidenceActions {...props}/>
 <details className="bl-panel"><summary>Next investigation</summary><p>{lessonFor(r?.config.experimentId??s.draft.origin).interpretation}</p><p>Export the current result before making a separate run if you need to retain it.</p></details>
 </Workspace>;
}
/** Pause on a genuine accepted-trace query error; missing lanes are textual. */
export function Apparatus({session:s,dispatch}:ViewProps){
 const r=s.committed?.result,[announcement,setAnnouncement]=useState('');
 const cursor=s.replay.cursorS,id=s.presentation.lane;
 useEffect(()=>{
  if(!r||s.replay.status!=='PLAYING')return;
  for(const l of r.lanes)if(l.trace){const q=snapshot(r,l.laneId,cursor);if(!q.ok){dispatch({type:'REPLAY',event:{type:'QUERY_ERROR',detail:q.detail}});break;}}
 },[r,cursor,s.replay.status,dispatch]);
 if(!r)return null;
 return <section className="bl-panel bl-stack"><h2>Accepted trajectory · {r.config.experimentId}</h2><div className="bl-field"><label htmlFor="bl-apparatus-lane">Selected lane</label><select id="bl-apparatus-lane" value={id} onChange={e=>{setAnnouncement('');dispatch({type:'SELECT_LANE',lane:e.currentTarget.value as LaneId});}}>{r.config.lanes.map(l=><option key={l.laneId}>{l.laneId}</option>)}</select></div>
 <div className="bl-lanes" data-count={r.lanes.length}>{r.lanes.map(l=><Pendulum key={l.laneId} result={r} laneId={l.laneId} cursorS={cursor}/>)}</div>
 <button type="button" onClick={()=>{const q=snapshotDescription(r,id,cursor);setAnnouncement(q.ok?q.value:q.detail);if(!q.ok&&r.lanes.find(l=>l.laneId===id)?.trace)dispatch({type:'REPLAY',event:{type:'QUERY_ERROR',detail:q.detail}});}}>Read current values</button><p aria-live="polite" aria-atomic="true">{announcement}</p>
 </section>;
}
