import {defineConfig,loadEnv} from 'vite';
import type {Plugin,UserConfig} from 'vite';
import {isSha256} from './src/core/sha256.js';
import {validateFixedDesign} from './src/control/fixedDesign.js';
// Same source and build binding in both private distribution variants.
// The offline-only transform switches the existing worker factory, not the engine.
function inlineWorker():Plugin {
 return {name:'balance-lab-offline-worker',enforce:'pre',transform(code,id){
  if(!id.replaceAll('\\','/').endsWith('/src/app/workerClient.ts'))return;
  const original="const createBrowserWorker:WorkerFactory=()=>new Worker(new URL('../workers/engine.worker.ts',import.meta.url),{type:'module'});";
  if(code.split(original).length!==2)throw Error('Offline worker factory does not match the reviewed source');
  return {code:"import OfflineEngineWorker from '../workers/engine.worker.ts?worker&inline';\n"+code.replace(original,"const createBrowserWorker:WorkerFactory=()=>new OfflineEngineWorker();"),map:null};
 }};
}
export default defineConfig(({mode})=>{
 const offline=mode==='wave9-offline-candidate';
 if(!offline&&mode!=='wave8-candidate')throw Error('Public build prohibited: approved model and release gates not available.');
 const text=loadEnv(mode,'.','BL_').BL_CANDIDATE_BINDING;
 if(!text)throw Error('Missing trusted private candidate binding');
 const b=JSON.parse(text) as {engineBuildId:string;artifactManifestSha256:string;baselineManifestSha256:string;fixedArtifactText:string};
 if(![b.engineBuildId,b.artifactManifestSha256,b.baselineManifestSha256].every(isSha256)||typeof b.fixedArtifactText!=='string'||!validateFixedDesign(new TextEncoder().encode(b.fixedArtifactText)).ok)throw Error('Invalid candidate binding');
 const config:UserConfig={base:'./',define:{__BL_CLIENT_BINDING__:JSON.stringify({engineBuildId:b.engineBuildId,artifactManifestSha256:b.artifactManifestSha256,version:'Wave 9 candidate · '+b.engineBuildId.slice(0,12)}),__BL_WORKER_BINDING__:JSON.stringify(b)},build:{target:'es2022',sourcemap:false,outDir:'dist',emptyOutDir:true},esbuild:{jsx:'automatic'},worker:{format:'iife'}};
 if(offline){
  // Vite library mode deliberately leaves NODE_ENV references for consumers.
  // The standalone browser has no Node process; compile the dependency branches
  // to production at build time, without introducing a runtime global or CSP bypass.
  config.define={...config.define,'process.env.NODE_ENV':JSON.stringify('production')};
  config.plugins=[inlineWorker()];config.build={...config.build,outDir:'evidence/wave9-offline/intermediate',modulePreload:false,cssCodeSplit:false,lib:{entry:'src/main.tsx',name:'BalanceLab',formats:['iife'],fileName:()=> 'balance-lab.js',cssFileName:'balance-lab'},rollupOptions:{output:{inlineDynamicImports:true}}};}
 return config;
});
