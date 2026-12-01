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
 return <div className="bl-stack"><SessionStatus session={s}/><ResultHeading session={s}/><EvidenceActions {...props}/>
 {r&&<><OutcomeMatrix result={r}/><ReplayControls {...props}/><Plots session={s} dispatch={dispatch}/>
 <section className="bl-panel bl-stack"><h2>Selected lane details</h2><div className="bl-field"><label htmlFor="bl-analysis-lane">Lane</label><select id="bl-analysis-lane" value={s.presentation.lane} onChange={e=>dispatch({type:'SELECT_LANE',lane:e.currentTarget.value as LaneId})}>{r.config.lanes.map(x=><option key={x.laneId}>{x.laneId}</option>)}</select></div><PolePlot report={l?.stability??null} gain={l?.preflight.resolvedGain??null} actualMass={r.config.plant.mpKg} actualHeight={r.config.plant.hM} tsUs={r.config.tsUs}/></section>
 <MetricTable {...props}/><details className="bl-panel"><summary>Accepted state data</summary><DataTable key={'state-'+s.committed!.identity+'-'+s.presentation.lane} session={s} dispatch={dispatch} kind="STATE"/></details><details className="bl-panel"><summary>Executed command intervals</summary><DataTable key={'command-'+s.committed!.identity+'-'+s.presentation.lane} session={s} dispatch={dispatch} kind="COMMAND"/></details></>}
 </div>;
}
