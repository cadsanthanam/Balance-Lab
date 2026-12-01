import {createRoot} from 'react-dom/client';
import {App,AppErrorBoundary} from './app/App.js';
import {WorkerClient} from './app/workerClient.js';
import {SessionController} from './app/session.js';
import {isSha256} from './core/sha256.js';
import './styles/tokens.css';
import './styles/app.css';

declare const __BL_CLIENT_BINDING__:Readonly<{engineBuildId:string;artifactManifestSha256:string;version:string}>|undefined;
const rootElement=document.getElementById('root');
if(!rootElement)throw Error('Missing application mount');
const root=createRoot(rootElement);
function supported():boolean{
 return typeof Worker==='function'&&typeof Float64Array==='function'&&typeof Uint8Array==='function'&&typeof Blob==='function'&&typeof File==='function'&&typeof structuredClone==='function'&&typeof URL.createObjectURL==='function'&&'download' in document.createElement('a')&&typeof ResizeObserver==='function'&&typeof HTMLDialogElement!=='undefined'&&typeof HTMLDialogElement.prototype.showModal==='function'&&typeof matchMedia==='function'&&!!globalThis.crypto?.subtle;
}
function unavailable(detail:string){root.render(<main className="bl-container bl-main"><h1>Balance Lab</h1><p role="alert">{detail}</p><button type="button" onClick={()=>location.reload()}>Retry initialization</button></main>);}
if(!supported())unavailable('This browser lacks required local simulation capabilities. Use a supported modern browser; no simulation fallback is available.');
else if(typeof __BL_CLIENT_BINDING__==='undefined'||!isSha256(__BL_CLIENT_BINDING__.engineBuildId)||!isSha256(__BL_CLIENT_BINDING__.artifactManifestSha256))unavailable('Trusted candidate build identity unavailable. No experiment can run.');
else{
 const {version,engineBuildId,artifactManifestSha256}=__BL_CLIENT_BINDING__,binding={engineBuildId,artifactManifestSha256};
 const controller=new SessionController(new WorkerClient(binding),binding,false);
 root.render(<AppErrorBoundary><App controller={controller} version={version}/></AppErrorBoundary>);
 const teardown=(e:PageTransitionEvent)=>{if(!e.persisted){controller.dispose();root.unmount();window.removeEventListener('pagehide',teardown);}};
 window.addEventListener('pagehide',teardown);
}
