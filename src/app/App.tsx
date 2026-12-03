/** One application session, one worker owner. No solver or model loading in React. */
import {Component,useCallback,useEffect,useLayoutEffect,useRef,useSyncExternalStore} from 'react';
import type {ReactNode} from 'react';
import {SessionController,restrictSession} from './session.js';
import type {Event,RenderSession} from './session.js';
import {snapshot} from './viewQueries.js';
import {Shell,routeTitle} from '../ui/Shell.js';
import {Experiment} from '../views/Experiment.js';
import {Controller} from '../views/Controller.js';
import {Analysis} from '../views/Analysis.js';
import {Theory} from '../views/Theory.js';

export class AppErrorBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 override state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 override render(){return this.state.failed?<main className="bl-container bl-main"><h1>Balance Lab — application issue</h1><p role="alert">The application could not render the current view. No new scientific result has been established by this error.</p><a href="#experiment" onClick={()=>this.setState({failed:false})}>Return to experiment</a><button type="button" onClick={()=>location.reload()}>Reload application</button><p>Reload discards unsaved local evidence.</p></main>:this.props.children;}
}
function Confirm({session,dispatch}:{session:RenderSession;dispatch:(e:Event)=>void}){
 const dialog=useRef<HTMLDialogElement>(null),cancel=useRef<HTMLButtonElement>(null),invoker=useRef<HTMLElement|null>(null);
 const c=session.confirmation;
 useLayoutEffect(()=>{
  const d=dialog.current;if(!c||!d)return;
  invoker.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
  d.showModal();cancel.current?.focus();
  return ()=>{if(d.open)d.close();const target=invoker.current;invoker.current=null;if(target?.isConnected)target.focus();else document.getElementById('bl-main')?.focus();};
 },[c]);
 if(!c)return null;
 const title=c.kind==='DRAFT'?'Replace draft settings?':c.kind==='CLEAR'?'Release selected evidence?':'Open reviewed evidence?';
 return <dialog ref={dialog} aria-labelledby="bl-confirm-title" aria-describedby="bl-confirm-detail" onCancel={e=>{e.preventDefault();dispatch({type:'CONFIRM',yes:false});}}>
  <div className="bl-stack"><h2 id="bl-confirm-title">{title}</h2>
  <p id="bl-confirm-detail">{c.kind==='DRAFT'?'The proposed settings replace the affected draft fields. Committed evidence will not change.':c.kind==='CLEAR'?'The selected local evidence and associated generated download will be released. Unsaved data cannot be recovered.':'Opening this evidence replaces the current committed result. The draft remains unchanged. Export any evidence you need before replacing it.'}</p>
  {c.kind==='DRAFT'&&c.draft&&<details><summary>Review proposed controller settings</summary><p>Current: {session.draft.template.lanes.map(l=>l.gainSpec.sourceId+' / '+l.antiWindup).join('; ')}</p><p>Proposed: {c.draft.template.lanes.map(l=>l.gainSpec.sourceId+' / '+l.antiWindup).join('; ')}</p></details>}
  <div className="bl-actions"><button ref={cancel} type="button" onClick={()=>dispatch({type:'CONFIRM',yes:false})}>Cancel</button><button type="button" onClick={()=>dispatch({type:'CONFIRM',yes:true})}>{c.kind==='DRAFT'?'Replace draft':c.kind==='CLEAR'?'Release evidence':'Open evidence'}</button></div></div>
 </dialog>;
}
const now=()=>performance.now();
const views={'#experiment':Experiment,'#controller':Controller,'#analysis':Analysis,'#theory':Theory} as const;
export function App({controller,version}:{controller:SessionController;version:string}){
 const subscribe=useCallback((notify:()=>void)=>controller.subscribe(notify),[controller]);
 const get=useCallback(()=>controller.state,[controller]);
 const s=restrictSession(useSyncExternalStore(subscribe,get,get));
 const dispatch=useCallback((e:Event)=>controller.dispatch(e),[controller]);
 useEffect(()=>{
  const route=()=>{
   const hash=location.hash;
   dispatch({type:'ROUTE',route:hash,now:now()});
   if(!Object.hasOwn(views,hash))history.replaceState(null,'','#experiment');
  };
  route();window.addEventListener('hashchange',route);
  const visibility=()=>dispatch({type:'VISIBILITY',active:document.visibilityState==='hidden',now:now()});
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const reduced=()=>dispatch({type:'REDUCED_MOTION',active:motion.matches,now:now()});
  document.addEventListener('visibilitychange',visibility);motion.addEventListener('change',reduced);
  visibility();reduced();
  return ()=>{window.removeEventListener('hashchange',route);document.removeEventListener('visibilitychange',visibility);motion.removeEventListener('change',reduced);};
 },[dispatch]);
 useEffect(()=>{document.title=routeTitle(s.presentation.route)+' | Balance Lab';},[s.presentation.route]);
 useEffect(()=>{
  if(s.replay.status!=='PLAYING'||!s.replay.identity)return;
  let id=0,stopped=false;const identity=s.replay.identity;
  const frame=(wall:number)=>{if(stopped)return;dispatch({type:'REPLAY',event:{type:'FRAME',identity,now:wall}});if(!stopped&&controller.state.replay.status==='PLAYING'&&controller.state.replay.identity===identity)id=requestAnimationFrame(frame);};
  id=requestAnimationFrame(frame);return ()=>{stopped=true;cancelAnimationFrame(id);};
 },[s.replay.status,s.replay.identity,controller,dispatch]);
 useEffect(()=>{const r=s.committed?.result;if(!r||s.replay.status!=='PLAYING')return;for(const l of r.lanes)if(l.trace){const q=snapshot(r,l.laneId,s.replay.cursorS);if(!q.ok){dispatch({type:'REPLAY',event:{type:'QUERY_ERROR',detail:q.detail}});break;}}},[s.committed?.result,s.replay.status,s.replay.cursorS,dispatch]);
 // Diagnostic snapshot contains only byte counts, never trace contents. Separate from browser heap.
 useLayoutEffect(()=>{const root=document.documentElement;root.dataset.blResources=JSON.stringify(controller.resources);return ()=>{delete root.dataset.blResources;};},[controller,s.active,s.committed,s.pending,s.download]);
 // A START observation contains timing only, never source or scientific evidence bytes.
 useLayoutEffect(()=>{const root=document.documentElement;const observation=controller.startObservation;if(observation)root.dataset.blStartObservation=JSON.stringify(observation);return ()=>{delete root.dataset.blStartObservation;};},[controller,s.active,s.committed,s.pending]);
 // A committed DOM update is measurable, but is not a guarantee of a painted frame.
 useLayoutEffect(()=>{document.documentElement.dataset.blReplayCommit=String(s.replay.cursorS);},[s.replay.cursorS]);
 const View=views[s.presentation.route];
 return <Shell session={s} version={version} onCancel={()=>dispatch({type:'CANCEL'})}><View session={s} dispatch={dispatch} now={now}/><Confirm session={s} dispatch={dispatch}/></Shell>;
}
