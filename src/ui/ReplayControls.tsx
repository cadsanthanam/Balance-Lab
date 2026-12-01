/** Exact cursor controls. Only session replay reducer advances time. */
import {useState} from 'react';
import type {RenderSession as Session,Event} from '../app/session.js';
import type {Speed} from '../app/replay.js';
export function ReplayControls({session:s,dispatch,now}:{session:Session;dispatch:(e:Event)=>void;now:()=>number}){
 const r=s.replay;
 // Editing buffer is presentation only, never a second cursor.
 const [entry,setEntry]=useState<string|null>(null);
 const fire=(event:Extract<Event,{type:'REPLAY'}>['event'])=>dispatch({type:'REPLAY',event});
 const disabled=r.endS===null,playing=r.status==='PLAYING';
 return <section className="bl-panel bl-stack" aria-label="Replay"><h2>Replay accepted trajectory</h2>
  {disabled?<p>No valid trajectory available.</p>:<p>Cursor {r.cursorS.toFixed(3)} s of {r.endS!.toFixed(3)} s</p>}
  <div className="bl-actions"><button type="button" disabled={disabled||r.endS===0||!playing&&(s.active?.kind==='START'||s.presentation.route==='#theory')} onClick={()=>{setEntry(null);fire({type:playing?'PAUSE':'PLAY',now:now()});}}>{playing?'Pause':'Play'}</button><button type="button" disabled={disabled} onClick={()=>{setEntry(null);fire({type:'RESTART'});}}>Restart</button>
   <label htmlFor="bl-speed">Speed</label><select id="bl-speed" value={r.speed} disabled={disabled} onChange={e=>fire({type:'SPEED',speed:Number(e.currentTarget.value) as Speed,now:now()})}>{[.25,.5,1,2].map(x=><option key={x} value={x}>{x}×</option>)}</select></div>
  <div className="bl-field"><label htmlFor="bl-cursor">Replay time (s)</label><input id="bl-cursor" type="range" min={0} max={r.endS??0} step={.001} value={r.cursorS} disabled={disabled} onChange={e=>{setEntry(null);fire({type:'SEEK',timeS:Number(e.currentTarget.value)});}} onKeyDown={e=>{const k=e.key;if(k==='Home'||k==='End'||k==='ArrowLeft'||k==='ArrowRight'||k==='PageUp'||k==='PageDown'){e.preventDefault();setEntry(null);fire({type:'KEY',key:k});}}}/></div>
  <div className="bl-field"><label htmlFor="bl-exact-time">Exact time (s)</label><input id="bl-exact-time" type="text" inputMode="decimal" value={entry??String(r.cursorS)} disabled={disabled} aria-invalid={r.error!==null} aria-describedby={r.error?'bl-time-error':undefined} onChange={e=>setEntry(e.currentTarget.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();fire({type:'TIME_INPUT',raw:entry??String(r.cursorS)});}}}/>
   <button type="button" disabled={disabled} onClick={()=>fire({type:'TIME_INPUT',raw:entry??String(r.cursorS)})}>Seek exact time</button><button type="button" disabled={disabled} onClick={()=>{setEntry(null);fire({type:'KEY',key:'End'});}}>Exact end</button>{r.error&&<p id="bl-time-error" className="bl-error">{r.error}</p>}</div>
 </section>;
}
