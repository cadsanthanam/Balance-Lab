/** BL06 §11/17: same committed evidence and separate derived window. */
import {SessionStatus} from '../ui/Status.js';
import {ResultHeading,OutcomeMatrix,MetricTable} from '../ui/Results.js';
import type {ViewProps} from '../ui/Results.js';
import {EvidenceActions} from '../ui/EvidenceActions.js';
import {ReplayControls} from '../ui/ReplayControls.js';
import {Plots} from '../ui/Plots.js';
import {PolePlot} from '../ui/PolePlot.js';
import {DataTable} from '../ui/DataTable.js';
import type {LaneId} from '../core/contracts.js';
export function Analysis(props:ViewProps){
 const {session:s,dispatch}=props,r=s.committed?.result,l=r?.lanes.find(x=>x.laneId===s.presentation.lane);
 return <div className="bl-stack"><SessionStatus session={s}/><ResultHeading session={s} showPrevious={false}/><EvidenceActions {...props}/>
 {r&&<><nav className="bl-actions" aria-label="Analysis sections">{[['outcomes','Outcomes'],['histories','Time histories'],['stability','Stability'],['metrics','Metrics'],['data','Stored data']].map(([id,label])=><a key={id} href={'#'+id} onClick={e=>{e.preventDefault();const target=document.getElementById(id!);target?.scrollIntoView();target?.focus();}}>{label}</a>)}</nav><div id="outcomes" tabIndex={-1}><OutcomeMatrix result={r}/></div><ReplayControls {...props}/><div id="histories" tabIndex={-1}><Plots session={s} dispatch={dispatch}/></div>
 <section id="stability" tabIndex={-1} className="bl-panel bl-stack"><h2>Selected lane details</h2><div className="bl-field"><label htmlFor="bl-analysis-lane">Lane</label><select id="bl-analysis-lane" value={s.presentation.lane} onChange={e=>dispatch({type:'SELECT_LANE',lane:e.currentTarget.value as LaneId})}>{r.config.lanes.map(x=><option key={x.laneId}>{x.laneId}</option>)}</select></div><PolePlot report={l?.stability??null} gain={l?.preflight.resolvedGain??null} actualMass={r.config.plant.mpKg} actualHeight={r.config.plant.hM} tsUs={r.config.tsUs}/></section>
 <div id="metrics" tabIndex={-1}><MetricTable {...props}/></div><div id="data" tabIndex={-1} className="bl-stack"><details className="bl-panel"><summary>Accepted state data</summary><DataTable key={'state-'+s.committed!.identity+'-'+s.presentation.lane} session={s} dispatch={dispatch} kind="STATE"/></details><details className="bl-panel"><summary>Executed command intervals</summary><DataTable key={'command-'+s.committed!.identity+'-'+s.presentation.lane} session={s} dispatch={dispatch} kind="COMMAND"/></details></div></>}
 </div>;
}
