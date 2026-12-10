import {describe,expect,it} from 'vitest';
import {isQaBrand,qaBrandDestination} from './qa-brands';
describe('Five Preview brand navigation',()=>{
  it('opens the same section on the destination, without carrying piece IDs across brands',()=>{
    expect(qaBrandDestination('/pesquera-estrategia-qa/ideas','c2ls-navegacion-qa')).toBe('/c2ls-navegacion-qa/ideas');
    expect(qaBrandDestination('/pesquera-estrategia-qa/ideas/QA01','c2ls-navegacion-qa')).toBe('/c2ls-navegacion-qa/estrategia');
  });
  it('cannot navigate to production or an external link',()=>{
    expect(isQaBrand('c2ls')).toBe(false);
    expect(qaBrandDestination('/pesquera-estrategia-qa/estrategia','https://example.invalid')).toBeNull();
    expect(qaBrandDestination('/wundeer/ideas','c2ls-navegacion-qa')).toBeNull();
  });
});
