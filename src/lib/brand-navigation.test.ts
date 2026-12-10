import { describe, expect, it } from 'vitest';
import { brandDestination, roleForBrandSwitch } from './brand-navigation';

describe('Switching brands without escalating access', () => {
  it('preserves shared sections and drops brand-specific details', () => {
    expect(brandDestination('/wundeer/ideas','candilejas')).toBe('/candilejas/ideas');
    expect(brandDestination('/wundeer/estrategia','candilejas')).toBe('/candilejas/estrategia');
    expect(brandDestination('/wundeer/ideas/id','candilejas')).toBe('/candilejas');
    expect(brandDestination('/wundeer/ideas','https://elsewhere.invalid')).toBeNull();
  });
  it('shows assigned RR roles, no owner fallback',()=>{
    expect(roleForBrandSwitch({signedIn:true,teamActive:true,assignedRole:'editor'})).toBe('editor');
    expect(roleForBrandSwitch({signedIn:true,teamActive:true})).toBeNull();
    expect(roleForBrandSwitch({signedIn:true,teamActive:false,assignedRole:'client_approver'})).toBeNull();
    expect(roleForBrandSwitch({signedIn:false,teamActive:false})).toBe('client_viewer');
  });
});
