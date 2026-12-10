import { beforeEach, describe,expect,it,vi } from 'vitest';
const h=vi.hoisted(()=>({ getAll:vi.fn(), getUser:vi.fn(), lookup:vi.fn(), eq:vi.fn() }));
vi.mock('server-only', ()=>({}));
vi.mock('react',()=>({cache:<T>(fn:T)=>fn}));
vi.mock('next/headers',()=>({cookies:async()=>({getAll:h.getAll})}));
vi.mock('@/lib/supabase/server',()=>({createClient:async()=>({auth:{getUser:h.getUser}})}));
vi.mock('@/lib/supabase/service',()=>({createServiceClient:async()=>({from:()=>({select:()=>({eq:h.eq})})})}));
import { verifiedRR } from './verified-rr';

describe('verified RR identity',()=>{
  const identity={id:'auth-id',email:'rr@example.test',email_confirmed_at:'2026-12-10'};
  const person={id:identity.id,email:identity.email,full_name:'RR de prueba',is_active:true,is_team_member:true};
  beforeEach(()=>{
    vi.clearAllMocks();
    h.getAll.mockReturnValue([{name:'sb-example-auth-token',value:'example'}]);
    h.getUser.mockResolvedValue({data:{user:identity},error:null});
    h.eq.mockReturnValue({maybeSingle:h.lookup});
    h.lookup.mockResolvedValue({data:person,error:null});
  });
  it('uses the identity checked by Supabase, and matches its ID in the roster',async()=>{
    expect(await verifiedRR()).toEqual({id:identity.id,email:identity.email,name:'RR de prueba'});
    expect(h.eq).toHaveBeenCalledWith('id',identity.id);
  });
  it('does not make a legacy workspace cookie an RR credential',async()=>{
    h.getAll.mockReturnValue([{name:'hub_sesion',value:'example'}]);
    expect(await verifiedRR()).toBeNull();
    expect(h.getUser).not.toHaveBeenCalled();
  });
  it('rejects an unconfirmed account, a switched email, a client and an inactive member',async()=>{
    h.getUser.mockResolvedValueOnce({data:{user:{...identity,email_confirmed_at:null}},error:null});
    expect(await verifiedRR()).toBeNull();
    for(const invalid of [{...person,email:'other@example.test'},{...person,is_active:false},{...person,is_team_member:false}]){
      h.lookup.mockResolvedValueOnce({data:invalid,error:null});
      expect(await verifiedRR()).toBeNull();
    }
  });
});
