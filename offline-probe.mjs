// Dependency-only capability fixture. No Balance Lab application or model.
import { build } from 'vite';
import { chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = await mkdtemp(join(process.cwd(), '.g0-offline-'));
const out = resolve('evidence');
try {
  await writeFile(join(root,'worker.js'), `self.onmessage = e => self.postMessage(e.data * 2);`);
  async function bundle(file, name) {
    const output = await build({configFile:false, root, logLevel:'error', define:{'process.env.NODE_ENV':JSON.stringify('production')}, build:{write:false, target:'es2022', minify:false, lib:{entry:join(root,file), name, formats:['iife']}, rollupOptions:{output:{inlineDynamicImports:true}}}});
    const outputs = (Array.isArray(output)?output:[output]).flatMap(o=>o.output);
    if(outputs.length!==1 || outputs[0].type!=='chunk' || outputs[0].imports.length || outputs[0].dynamicImports.length) throw Error('not one standalone chunk');
    return outputs[0].code;
  }
  const worker = await bundle('worker.js','G0Worker');
  // Serialize worker code as a JS string, not as executable HTML. Fail if the final script could terminate its script tag.
  await writeFile(join(root,'entry.js'), `import React from 'react'; import {createRoot} from 'react-dom/client'; import {z} from 'zod';\nconst workerSource=${JSON.stringify(worker).replace(/</g,'\\u003c')};\nconst root=createRoot(document.getElementById('app')); const url=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'})); const w=new Worker(url); w.onmessage=e=>{root.render(React.createElement('p',{id:'result'},String(z.number().parse(e.data)))); w.terminate(); URL.revokeObjectURL(url);}; w.postMessage(21);`);
  const main = await bundle('entry.js','G0Main');
  if (/<\/script/i.test(main)) throw Error('unsafe HTML script delimiter');
  const hash = createHash('sha256').update(main,'utf8').digest('base64');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; worker-src blob:; connect-src 'none'; style-src 'none'; base-uri 'none'"><title>G0 capability fixture</title></head><body><div id="app"></div><script>${main}</script></body></html>`;
  const file=join(root,'probe.html'); await writeFile(file,html);
  const browser=await chromium.launch();
  try {
    const context=await browser.newContext({offline:true});
    const page=await context.newPage(); const errors=[]; const network=[];
    page.on('pageerror',e=>errors.push(String(e))); page.on('request',r=>{if(/^https?:/i.test(r.url()))network.push(r.url());});
    await page.goto(pathToFileURL(file).href);
    await page.locator('#result').waitFor({timeout:10000});
    const result=await page.locator('#result').textContent();
    if(result!=='42'||errors.length||network.length) throw Error(JSON.stringify({result,errors,network}));
    await writeFile(join(out,'offline-probe.json'),JSON.stringify({scope:'Vite React Zod single HTML classic Blob worker, synthetic fixture only',result,errors,network,browser:browser.version(),bytes:Buffer.byteLength(html),sha256:createHash('sha256').update(html).digest('hex')},null,2));
    await context.close();
  } finally { await browser.close(); }
} finally { await rm(root,{recursive:true,force:true}); }
