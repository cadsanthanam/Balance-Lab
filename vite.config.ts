import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
// Candidate-only identity; full release binding and offline packaging remain Wave 9.
const hash=(v:string|Uint8Array)=>createHash('sha256').update(v).digest('hex');
const raw=(p:string)=>readFileSync(p);
const canonical=(v:unknown):string=>JSON.stringify(v,(_k,x:unknown)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:a>b?1:0)):x);
export default defineConfig(({mode})=>{
 if(mode!=='wave8-candidate')throw Error('Public build prohibited: approved model and release gates not available. Use the private wave8-candidate mode for engineering tests only.');
 const baseline=raw('docs/ADOPTED_BASELINE.json'),fixed=raw('models/fixed-minimax.json'),fixedDigest=hash(fixed);
 if(fixedDigest!=='57ffd40c9a9224906d96a698e9e3fa2e57d30330f2dce411c891444bbc0d3a05')throw Error('Fixed design digest mismatch');
 const paths=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean).sort();
 const manifest=raw('docs/BL_FILE_BUILD_MANIFEST.csv').toString('utf8').split(/\r?\n/).slice(1).filter(Boolean).map(l=>l.split(',')[2]!);
 if(paths.some(p=>!manifest.includes(p)))throw Error('Unlisted candidate source path');
 const source=paths.filter(p=>!['docs/ADOPTED_BASELINE.json','docs/BL_FILE_BUILD_MANIFEST.csv','docs/BL_MASTER_BUILD_CHECKLIST.md'].includes(p)).map(path=>({path,sha256:hash(raw(path))}));
 const sourceTreeDigest=hash(canonical(source)),baselineManifestSha256=hash(baseline);
 const artifactManifestSha256=hash(canonical({domain:'BL.PRIVATE.CLASSICAL_CANDIDATE.1',fixedDigest,learned:null}));
 const dependencyLockDigest=hash(canonical({npm:hash(raw('package-lock.json')),python:hash(raw('research/requirements.lock.txt')),toolchain:hash(baseline),actions:hash(raw('.github/workflows/ci.yml'))}));
 const engineBuildId=hash(canonical({domain:'BL.WAVE8.CANDIDATE.1',baselineManifestSha256,sourceTreeDigest,dependencyLockDigest,artifactManifestSha256}));
 return {base:'./',define:{__BL_CLIENT_BINDING__:JSON.stringify({engineBuildId,artifactManifestSha256,version:'Wave 8 candidate · '+engineBuildId.slice(0,12)}),__BL_WORKER_BINDING__:JSON.stringify({engineBuildId,artifactManifestSha256,baselineManifestSha256,fixedArtifactText:fixed.toString('utf8')})},build:{target:'es2022',sourcemap:false,outDir:'dist',emptyOutDir:true},esbuild:{jsx:'automatic'},worker:{format:'iife'}};
});
