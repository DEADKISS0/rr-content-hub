import { describe,expect,it } from 'vitest';
import { rrBrandAccess } from './rr-brand-access';

describe('Acceso entre marcas',()=>{
  it('lets verified RR edit any new brand without becoming owner',()=>{
    expect(rrBrandAccess({active:true,internal:true,verified:true},null)).toEqual({role:'editor',canSwitch:true,canEdit:true,inherited:true});
    expect(rrBrandAccess({active:true,internal:true,verified:true},'owner').role).toBe('owner');
  });
  it('does not grant cross-brand access to a legacy session, client, or inactive profile',()=>{
    for(const person of [null,{active:true,internal:true,verified:false},{active:true,internal:false,verified:true},{active:false,internal:true,verified:true}]){
      expect(rrBrandAccess(person,null)).toEqual({role:null,canSwitch:false,canEdit:false,inherited:false});
    }
  });
  it('keeps existing team assignments and does not upgrade client roles',()=>{
    expect(rrBrandAccess({active:true,internal:true,verified:false},'creator')).toMatchObject({role:'creator',canSwitch:true,canEdit:true,inherited:false});
    expect(rrBrandAccess({active:true,internal:false,verified:true},'client_approver')).toMatchObject({role:'client_approver',canSwitch:false,canEdit:false,inherited:false});
  });
});
