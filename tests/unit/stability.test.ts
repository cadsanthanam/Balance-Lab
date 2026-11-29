import {describe,it,expect} from 'vitest';
import {expm,multiply,coefficients,solve} from '../../src/control/smallMatrix.js';
import type {Result} from '../../src/core/contracts.js';
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
describe('SSOT-02 matrix primitives',()=>{
  it('zero and diagonal exponentials',()=>{
    expect(get(expm([[0,0],[0,0]]))).toEqual([[1,0],[0,1]]);
    const e=get(expm([[2,0],[0,-3]]));expect(e[0]![0]).toBeCloseTo(Math.exp(2),12);expect(e[1]![1]).toBeCloseTo(Math.exp(-3),12);
  });
  it('nilpotent exponential exact polynomial',()=>expect(get(expm([[0,1,0],[0,0,1],[0,0,0]]))).toEqual([[1,1,.5],[0,1,1],[0,0,1]]));
  it('rotation exponential independent trig oracle',()=>{const e=get(expm([[0,-2],[2,0]]));expect(e[0]![0]).toBeCloseTo(Math.cos(2),12);expect(e[0]![1]).toBeCloseTo(-Math.sin(2),12);expect(e[1]![0]).toBeCloseTo(Math.sin(2),12);});
  it('matrix multiplication',()=>expect(get(multiply([[1,2],[3,4]],[[5,6],[7,8]]))).toEqual([[19,22],[43,50]]));
  it('characteristic coefficients triangular oracle',()=>{expect(get(coefficients([[1,2],[0,3]]))).toEqual([-4,3]);expect(get(coefficients([[1,2,3],[0,2,4],[0,0,3]]))).toEqual([-6,11,-6]);});
  it('pivoted solve known solution',()=>{const x=get(solve([[0,2,1],[1,-1,0],[2,1,1]],[7,-1,7]));expect(x[0]).toBeCloseTo(1,12);expect(x[1]).toBeCloseTo(2,12);expect(x[2]).toBeCloseTo(3,12);});
  it('rejects invalid and singular inputs',()=>{expect(expm([[NaN,0],[0,0]]).ok).toBe(false);expect(expm([[1e100,0],[0,0]]).ok).toBe(false);expect(solve([[1,2],[2,4]],[1,2]).ok).toBe(false);expect(multiply([[1,0],[0,1]],[[1,0,0],[0,1,0],[0,0,1]]).ok).toBe(false);});
});

import {polynomialRoots,rootDistance} from '../../src/control/smallMatrix.js';
import {exactContinuousLabel,exactSampledLabel,exactClosedDisk,analyzeStability} from '../../src/control/stability.js';
import {createPlant} from '../../src/physics/plant.js';
describe('root and certificate fixtures',()=>{
 it('distinct real roots',()=>expect(rootDistance(get(polynomialRoots([-6,11,-6])),[{re:1,im:0},{re:2,im:0},{re:3,im:0}])).toBeLessThan(1e-10));
 it('complex pair and real root',()=>expect(rootDistance(get(polynomialRoots([4,9,10])),[{re:-2,im:0},{re:-1,im:2},{re:-1,im:-2}])).toBeLessThan(1e-10));
 it('triple zero',()=>expect(get(polynomialRoots([0,0,0]))).toEqual([{re:0,im:0},{re:0,im:0},{re:0,im:0}]));
 it('continuous exact signs',()=>{expect(exactContinuousLabel([3,2])).toBe('STABLE');expect(exactContinuousLabel([1,0])).toBe('BOUNDARY');expect(exactContinuousLabel([0,-1])).toBe('UNSTABLE');});
 it('sampled exact signs and negative radius degree drop',()=>{expect(exactSampledLabel([[.5,0],[0,.8]])).toBe('STABLE');expect(exactSampledLabel([[1,0],[0,.5]])).toBe('BOUNDARY');expect(exactSampledLabel([[1.1,0],[0,.5]])).toBe('UNSTABLE');expect(exactClosedDisk([[-.5,0],[0,.5]],.5)).toBe(true);});
 it('open-loop unstable and reduced dimension',()=>{const p=get(createPlant({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg:0,hM:.6}));const r=get(analyzeStability(p,{kp:0,ki:0,kd:0},5000));expect(r.continuous.status).toBe('UNSTABLE');expect(r.discrete.status).toBe('UNSTABLE');expect(r.discrete.roots.length).toBe(2);});
});
