import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { canonicalBytes } from '../../src/core/canonical.js';
import { parseStrictJson, MODEL_JSON_LIMITS as L, type JsonLimits } from '../../src/core/strictJson.js';
import { sha256, canonicalSha256, isSha256, createSha256Hasher } from '../../src/core/sha256.js';
import { arrayOf, booleanValue, enumeration, exactObject, finiteNumber, finiteRange, literal, nullable, oneOf, refine, safeInteger, stringValue, tuple2, validate } from '../../src/core/validation.js';
import { degreesToRadians, radiansToDegrees, ticksToSeconds, exactScheduledSecondsToTicks, normalizeZero, isScheduledTick } from '../../src/core/units.js';
import { METRIC_REGISTRY, PUBLIC_GAIN_SOURCE_IDS } from '../../src/core/contracts.js';
import type { Result } from '../../src/core/contracts.js';

const encoder=new TextEncoder(), decoder=new TextDecoder();
const parse=(text:string,limits:JsonLimits=L)=>parseStrictJson(encoder.encode(text),limits);
function ok<T>(r:Result<T>):T { if(!r.ok)throw Error(r.code+': '+r.detail);return r.value; }
const canonical=(v:unknown,limits:JsonLimits=L)=>decoder.decode(ok(canonicalBytes(v,limits)));

describe('ARC-T03: strict byte-level JSON',()=>{
  test.each(['{"a":1,"a":2}','{"a":1,"\\u0061":2}','{"x":[{"a":1,"a":2}]}','{"a":1,}', '[1,]', '01','+1','-01','1.','1e','1e+','1e400','-1e400','1e-400','-9e-999','NaN','Infinity','undefined','true false','[','{','"\\ud800"','"\\udc00"','"\\ud800x"','"\\u00fg"','"\\q"','"\n"','\uFEFF{}','\u00a0{}','{} trailing','{"x":2}[]'])('rejects %s',s=>{expect(parse(s).ok).toBe(false);});
  test('fatal UTF-8, including overlong encoding and UTF-8 surrogate',()=>{
    for(const data of [[0xc0,0xaf],[0xed,0xa0,0x80],[0xff],[0xef,0xbb,0xbf,0x7b,0x7d]])expect(parseStrictJson(Uint8Array.from(data),L).ok).toBe(false);
  });
  test('accepts strict primitives, scalar pairs and nonzero subnormal',()=>{
    expect(ok(parse('  [true,false,null,-0,0e-999,5e-324,"\\ud83d\\ude00"]\r\n'))).toEqual([true,false,null,0,0,5e-324,'😀']);
    expect(Object.is(ok(parse('-0')),0)).toBe(true);
  });
  test('nested limits and exact resource errors',()=>{
    const nest=(n:number)=>'['.repeat(n)+'0'+']'.repeat(n);
    expect(parse(nest(32)).ok).toBe(true);expect(parse(nest(33))).toMatchObject({ok:false,code:'RESOURCE_LIMIT'});
    expect(parse('"abcdef"',{...L,maxBytes:4,maxTokenChars:4})).toMatchObject({ok:false,code:'RESOURCE_LIMIT'});
    expect(parse('{"abc":0}',{...L,maxTokens:2,maxContainerEntries:2})).toMatchObject({ok:false,code:'RESOURCE_LIMIT'});
    expect(parse('[0,1,2]',{...L,maxContainerEntries:2})).toMatchObject({ok:false,code:'RESOURCE_LIMIT'});
    expect(parse('123456',{...L,maxTokenChars:4})).toMatchObject({ok:false,code:'RESOURCE_LIMIT'});
    expect(parse('{}',{...L,maxDepth:33}).ok).toBe(false);
  });
  test('prototype key is data at decoder layer, rejected by exact schema',()=>{
    const obj=ok(parse('{"__proto__":{"polluted":true}}'));
    expect(Object.getPrototypeOf(obj)).toBeNull();expect(Object.hasOwn(obj as object,'__proto__')).toBe(true);
    expect(validate(exactObject({x:finiteNumber}),obj).ok).toBe(false);
    expect(({} as Record<string,unknown>).polluted).toBeUndefined();
  });
});
describe('ARC-T03: generic exact structural validation',()=>{
  const schema=exactObject({kind:literal('sample'),data:exactObject({n:finiteRange(0,80),flag:booleanValue}),pair:tuple2(finiteNumber,stringValue(12)),optional:nullable(safeInteger(0,8))});
  const valid={kind:'sample',data:{n:-0,flag:true},pair:[1,'x'],optional:null};
  test('readonly defensive copies, explicit null and signed zero',()=>{
    const r=ok(validate(schema,valid));expect(r.data.n).toBe(0);expect(Object.is(r.data.n,-0)).toBe(false);expect(Object.isFrozen(r)).toBe(true);expect(Object.isFrozen(r.data)).toBe(true);expect(Object.isFrozen(r.pair)).toBe(true);expect(r).not.toBe(valid);
  });
  test.each([
    {...valid,extra:1},{...valid,data:{n:1,flag:true,extra:0}},{...valid,data:{n:'1',flag:true}},{...valid,data:{n:Infinity,flag:true}},
    {...valid,data:{n:-1,flag:true}},{...valid,data:{n:81,flag:true}},{...valid,data:{n:1,flag:1}},{...valid,pair:[1]},
    {...valid,pair:[1,'x','y']},{...valid,pair:[1,'\ud800']},{...valid,optional:undefined},{...valid,optional:1.5},{...valid,optional:9},{...valid,kind:'other'},
    Object.create(valid) as unknown, null,[],new Date(),
  ])('rejects incompatible input %#',v=>{expect(validate(schema,v).ok).toBe(false);});
  test('rejects accessor without evaluating it and rejects symbols/hidden fields',()=>{
    let invoked=false;const data=Object.defineProperty({flag:true},'n',{enumerable:true,get(){invoked=true;throw Error('getter');}});
    expect(validate(schema,{...valid,data}).ok).toBe(false);expect(invoked).toBe(false);
    const ext={...valid,[Symbol('hidden')]:1};expect(validate(schema,ext).ok).toBe(false);
    expect(validate(schema,Object.defineProperty({...valid},'hidden',{value:0})).ok).toBe(false);
  });
  test('exact enum, tuple, array, variant and refine',()=>{
    expect(validate(enumeration(['x','y'] as const),'z').ok).toBe(false);
    expect(ok(validate(oneOf(literal('a'),literal('b')),'b'))).toBe('b');
    expect(validate(arrayOf(finiteNumber,1,2),new Array(1)).ok).toBe(false);
    expect(validate(arrayOf(finiteNumber,1,2),[1,2,3]).ok).toBe(false);
    expect(validate(refine(finiteNumber,n=>n>0,'positive'),0).ok).toBe(false);
    expect(ok(validate(stringValue(4,1),'π'))).toBe('π');
  });
});
describe('ARC-T10: canonicalization and independent known-answer digests',()=>{
  test.each([
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['abc','ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    ['π😀','069129000e689a2799cf733b7ebd22deb2bc0cedffbc3a66c7ad5e2a1ec354d9'],
  ])('raw SHA-256 %s',(s,h)=>{expect(sha256(encoder.encode(s))).toBe(h);expect(isSha256(h)).toBe(true);});
  test('portable incremental hash agrees with independent known answer across chunk boundaries',()=>{
    const h=createSha256Hasher();h.update(encoder.encode('a'));h.update(new Uint8Array());h.update(encoder.encode('bc'));
    expect(h.digest()).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    const bytes=Uint8Array.from({length:513},(_,i)=>i%251),stream=createSha256Hasher();for(let i=0;i<bytes.length;i+=63)stream.update(bytes.subarray(i,i+63));expect(stream.digest()).toBe(sha256(bytes));
  });
  test('UTF-16 key order, integer-like keys, signed zero and subnormal',()=>{
    const value={'2':1,'10':-0,a:'π😀',z:5e-324,'𐀀':true,'\ue000':null};
    expect(canonical(value)).toBe('{"10":0,"2":1,"a":"π😀","z":5e-324,"𐀀":true,"\ue000":null}');
    expect(ok(canonicalSha256(value,L))).toBe('f3fe71fb43fda9aeb82d93a420ec749d292738da39f4784f9945d3887b94a15f');
    expect(canonical([1e-7,1e-6,1e21,-0])).toBe('[1e-7,0.000001,1e+21,0]');
  });
  test('hash of canonical input differs from raw whitespace and mutation',()=>{
    const s='{"b":1, "a":2}';const v=ok(parse(s));
    expect(ok(canonicalSha256(v,L))).not.toBe(sha256(encoder.encode(s)));
    expect(ok(canonicalSha256(v,L))).not.toBe(ok(canonicalSha256({a:3,b:1},L)));
    expect(isSha256('A'.repeat(64))).toBe(false);
  });
  test('no accessor or toJSON execution, unsupported records and sparse arrays',()=>{
    let invoked=false;const get=Object.defineProperty({},'x',{enumerable:true,get(){invoked=true;return 1;}});
    const cycle:Record<string,unknown>={};cycle.self=cycle;
    for(const v of [get,{toJSON(){invoked=true;return 0;}},cycle,new Array(1),Object.assign([1],{other:2}),{x:undefined},new Date(),new Map(),1n,NaN,Infinity,'\ud800',{[Symbol('x')]:1},Object.defineProperty({},'x',{value:1})])expect(canonicalBytes(v,L).ok).toBe(false);
    expect(invoked).toBe(false);
  });
  test('deterministic seeded property: canonical parse round-trip on finite JSON',()=>{
    const arb=fc.array(fc.tuple(fc.integer({min:-100,max:100}),fc.boolean(),fc.string({maxLength:8})),{maxLength:20});
    fc.assert(fc.property(arb,a=>{const text=canonical(a);return canonical(ok(parse(text)))===text;}),{seed:20261129,numRuns:256});
  });
  test('canonical resource caps',()=>{
    expect(canonicalBytes(['abcd'],{...L,maxBytes:4,maxTokenChars:4})).toMatchObject({ok:false,code:'RESOURCE_LIMIT'});
    expect(canonicalBytes({x:{y:1}},{...L,maxDepth:1})).toMatchObject({ok:false,code:'RESOURCE_LIMIT'});
  });
});
describe('SI and contract constants',()=>{
  test('SI conversions preserve signed values and reject nonfinite',()=>{
    expect(degreesToRadians(-25)).toBe((-25*Math.PI)/180);
    expect(radiansToDegrees(Math.PI)).toBe(180);expect(normalizeZero(-0)).toBe(0);
    expect(()=>degreesToRadians(Infinity)).toThrow();expect(()=>radiansToDegrees(NaN)).toThrow();
  });
  test.each([0,250,500,1000,5000,10000,25000,50000,2500000,2750000,8000000])('scheduled tick %d is exact',tick=>{
    expect(isScheduledTick(tick)).toBe(true);expect(exactScheduledSecondsToTicks(ticksToSeconds(tick))).toBe(tick);
  });
  test('reject fractional time and unsafe tick',()=>{
    expect(()=>ticksToSeconds(-1)).toThrow();expect(()=>ticksToSeconds(0.5)).toThrow();expect(()=>ticksToSeconds(Number.MAX_SAFE_INTEGER+1)).toThrow();expect(()=>exactScheduledSecondsToTicks(0.0000005)).toThrow();
  });
  test('registered metric and source identities',()=>{
    expect(METRIC_REGISTRY).toHaveLength(21);expect(new Set(METRIC_REGISTRY.map(x=>x[0])).size).toBe(21);
    expect(PUBLIC_GAIN_SOURCE_IDS).toHaveLength(6);expect(PUBLIC_GAIN_SOURCE_IDS).not.toContain('BL.GAIN.SIMPLE_REGRESSION.1');
  });
});
