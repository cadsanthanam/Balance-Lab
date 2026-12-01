import {defineConfig,loadEnv} from 'vite';
import {isSha256} from './src/core/sha256.js';
import {validateFixedDesign} from './src/control/fixedDesign.js';
// Private browser candidate only. CI generates this binding from verified tracked bytes.
// Neither query strings nor participant messages can supply it.
export default defineConfig(({mode})=>{
 if(mode!=='wave8-candidate')throw Error('Public build prohibited: approved model and release gates not available.');
 const text=loadEnv(mode,'.','BL_').BL_CANDIDATE_BINDING;
 if(!text)throw Error('Missing trusted private candidate binding');
 const b=JSON.parse(text) as {engineBuildId:string;artifactManifestSha256:string;baselineManifestSha256:string;fixedArtifactText:string};
 if(![b.engineBuildId,b.artifactManifestSha256,b.baselineManifestSha256].every(isSha256)||typeof b.fixedArtifactText!=='string'||!validateFixedDesign(new TextEncoder().encode(b.fixedArtifactText)).ok)throw Error('Invalid candidate binding');
 return {base:'./',define:{__BL_CLIENT_BINDING__:JSON.stringify({engineBuildId:b.engineBuildId,artifactManifestSha256:b.artifactManifestSha256,version:'Wave 8 candidate · '+b.engineBuildId.slice(0,12)}),__BL_WORKER_BINDING__:JSON.stringify(b)},build:{target:'es2022',sourcemap:false,outDir:'dist',emptyOutDir:true},esbuild:{jsx:'automatic'},worker:{format:'iife'}};
});
