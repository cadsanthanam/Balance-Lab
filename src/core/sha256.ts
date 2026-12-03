import { sha256 as nobleSha256 } from '@noble/hashes/sha256';
import type { Result, Sha256 } from './contracts.js';
import { canonicalBytes } from './canonical.js';
import type { JsonLimits } from './strictJson.js';
/** Raw byte digest, not authentication; usable with file:// and a classic worker. */
export function sha256(bytes:Uint8Array):Sha256 {
  const digest=nobleSha256(bytes);
  let out=''; for(const b of digest)out+=b.toString(16).padStart(2,'0'); return out;
}
/** Portable incremental digest; caller owns scheduling and buffer lifetime. */
export function createSha256Hasher(){
 const h=nobleSha256.create();
 return Object.freeze({update:(bytes:Uint8Array)=>{h.update(bytes);},digest:():Sha256=>{let out='';for(const b of h.digest())out+=b.toString(16).padStart(2,'0');return out;}});
}
export function isSha256(value:unknown):value is Sha256 { return typeof value==='string'&&/^[0-9a-f]{64}$/.test(value); }
export function canonicalSha256(value:unknown,limits:JsonLimits):Result<Sha256> {
  const encoded=canonicalBytes(value,limits);
  return encoded.ok?{ok:true,value:sha256(encoded.value)}:encoded;
}
