/** BL06 §16.2: bounded stored rows, not reconstructed display samples. */
import {useState,useMemo,memo} from 'react';
import type {RenderSession as Session,Event} from '../app/session.js';
import {statePage,commandPage,pageAtTime} from '../app/viewQueries.js';
import {parseDecimal} from '../app/replay.js';
import {radiansToDegrees} from '../core/units.js';
type Row=Readonly<{key:number;values:readonly string[]}>;
const exact=(v:number)=>String(v).replaceAll('-','−');
function StoredDataTable({session:s,dispatch,kind}:{session:Session;dispatch:(e:Event)=>void;kind:'STATE'|'COMMAND'}){
 const [raw,setRaw]=useState('0'),[error,setError]=useState<string|null>(null),[stacked,setStacked]=useState(false);
 const r=s.committed?.result,id=s.presentation.lane,offset=kind==='STATE'?s.presentation.stateOffset:s.presentation.commandOffset;
 const state=useMemo(()=>r&&kind==='STATE'?statePage(r,id,offset):null,[r,kind,id,offset]),command=useMemo(()=>r&&kind==='COMMAND'?commandPage(r,id,offset):null,[r,kind,id,offset]);
 const result=state??command,total=result?.ok?result.value.totalCount:0;
 const columns=kind==='STATE'?['Time (s)','Angle (rad)','Angular rate (rad/s)','Angle (°)','Angular rate (°/s)']:['Start (s)','End (s)','Raw (N·m)','Applied (N·m)','P (N·m)','I (N·m)','D (N·m)','Integral state before (N·m)','Clipped','At limit','Branch','Next state committed'];
 const rows=useMemo<Row[]>(()=>state?.ok?state.value.records.map((v,i)=>({key:offset+i,values:[v.tS,v.thetaRad,v.omegaRadS,radiansToDegrees(v.thetaRad),radiansToDegrees(v.omegaRadS)].map(exact)})):command?.ok?command.value.records.map((v,i)=>{const t=v.transaction;return {key:offset+i,values:[v.t0S,v.t1S,t.rawNm,t.appliedNm,t.pNm,t.iNm,t.dNm,t.xIBeforeNm].map(exact).concat(String(t.clipped),String(t.atLimit),t.branch,String(v.nextStateCommitted))};}):[],[state,command,offset]);
 const page=(n:number)=>dispatch({type:'PAGE',kind,offset:n});
 const jump=()=>{const p=parseDecimal(raw,0,8);if(!p.ok){setError(p.detail);return;}if(!r)return;const v=pageAtTime(r,id,p.value,kind);if(v.ok){page(v.value);setError(null);}else setError(v.detail);};
 return <section className="bl-panel bl-stack"><h2>{kind==='STATE'?'Accepted state data':'Executed command intervals'} · {id}</h2>
 {!result?.ok?<p>{result&&!result.ok?result.detail:'No valid trajectory available.'}</p>:<>
 <p role="status">{total?offset+1:0}–{offset+rows.length} of {total} records</p>
 <div className="bl-actions"><button type="button" disabled={offset===0} onClick={()=>page(0)}>First</button><button type="button" disabled={offset===0} onClick={()=>page(Math.max(0,offset-100))}>Previous</button><button type="button" disabled={offset+100>=total} onClick={()=>page(offset+100)}>Next</button><button type="button" disabled={offset+100>=total} onClick={()=>page(Math.floor(Math.max(0,total-1)/100)*100)}>Last</button><button type="button" aria-pressed={stacked} onClick={()=>setStacked(!stacked)}>Stacked view</button></div>
 <div className="bl-field"><label htmlFor={'jump-'+kind}>Jump to time (s)</label><input id={'jump-'+kind} value={raw} inputMode="decimal" onChange={e=>setRaw(e.currentTarget.value)} aria-invalid={error!==null} aria-describedby={error?'jump-error-'+kind:undefined} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();jump();}}}/><button type="button" onClick={jump}>Find page</button>{error&&<p id={'jump-error-'+kind} className="bl-error" role="alert">{error}</p>}</div>
 {kind==='COMMAND'&&<p className="bl-small">At terminal, the final interval is historical; there is no current command.</p>}
 {rows.length===0?<p>No stored records.</p>:stacked?<div className="bl-stack">{rows.map(row=><dl className="bl-panel bl-pair" key={row.key}>{columns.map((c,i)=><div key={c}><dt>{c}</dt><dd>{row.values[i]}</dd></div>)}</dl>)}</div>:<div className="bl-table-region" role="region" aria-label={kind+' data table'} tabIndex={0}><table className="bl-data-table"><caption>Full precision stored values · {id}</caption><thead><tr><th scope="col">Record</th>{columns.map(c=><th scope="col" key={c}>{c}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.key}><th scope="row">{row.key+1}</th>{row.values.map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody></table></div>}
 </>}</section>;
}

/** Replay-only updates do not invalidate stored pages or local table interactions. */
export const DataTable=memo(StoredDataTable,(a,b)=>a.kind===b.kind&&a.dispatch===b.dispatch&&a.session.committed?.result===b.session.committed?.result&&a.session.presentation.lane===b.session.presentation.lane&&(a.kind==='STATE'?a.session.presentation.stateOffset===b.session.presentation.stateOffset:a.session.presentation.commandOffset===b.session.presentation.commandOffset));
