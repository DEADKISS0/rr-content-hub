import {describe,expect,it} from 'vitest';
import {strategyLiveEnabled,strategyMembership,validStrategySlug} from './live-policy';
const user={id:'1',email:'rr@example.invalid',email_confirmed_at:'2026-12-10'};
const team={id:'1',email:'rr@example.invalid',is_active:true,is_team_member:true};
const client={...team,is_team_member:false};
describe('live Strategy access',()=>{
  it('allows verified active RR across brands, and denies clients with no explicit access',()=>{
    expect(strategyMembership(user,team,null)).toMatchObject({canEdit:true,team:true});
    expect(strategyMembership(user,client,null)).toBeNull();
    expect(strategyMembership(user,client,'editor')).toMatchObject({canEdit:true,team:false});
    expect(strategyMembership(user,client,'client_approver')).toMatchObject({canEdit:true,team:false});
    expect(strategyMembership(user,client,'client_viewer')).toMatchObject({canEdit:false,team:false});
  });
  it('does not accept a legacy identity, an unconfirmed email or mismatched account',()=>{
    expect(strategyMembership(null,team,'editor')).toBeNull();
    expect(strategyMembership({...user,email_confirmed_at:null},team,'editor')).toBeNull();
    expect(strategyMembership(user,{...team,id:'2'},'editor')).toBeNull();
    expect(strategyMembership(user,{...team,email:'other@example.invalid'},'editor')).toBeNull();
    expect(strategyMembership(user,{...team,is_active:false},'editor')).toBeNull();
  });
  it('runs only on production with explicit scope, and allows no redirect targets',()=>{
    const env={VERCEL_ENV:'production',HUB_STRATEGY_ENABLED:'1',HUB_STRATEGY_SCOPE:'all'};
    expect(strategyLiveEnabled('pesquera-oro-del-mar',env)).toBe(true);
    expect(strategyLiveEnabled('pesquera-oro-del-mar',{...env,VERCEL_ENV:'preview'})).toBe(false);
    expect(strategyLiveEnabled('wundeer',{...env,HUB_STRATEGY_SCOPE:'',HUB_STRATEGY_PILOT_SLUG:'pesquera-oro-del-mar'})).toBe(false);
    for(const slug of ['//example.org','../other','a/b','https://example.org','%2f',''])expect(validStrategySlug(slug)).toBe(false);
  });
});
