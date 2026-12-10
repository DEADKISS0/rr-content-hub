import {describe,expect,it,vi,beforeEach} from 'vitest';
const h=vi.hoisted(()=>({access:vi.fn(),rpc:vi.fn()}));
vi.mock('@/lib/strategy/live-context',()=>({strategyLiveAccess:h.access}));
import {GET,PUT} from '@/app/api/strategy-tree/[projectSlug]/route';
const context={params:Promise.resolve({projectSlug:'wundeer'})};
const api='https://rr-content-hub-five.vercel.app/api/strategy-tree/wundeer';
const data={revision:1,segments:[],pains:[],ideas:[],tests:[]};
const membership={kind:'ok',db:{rpc:h.rpc},id:'brand',email:'person@example.invalid',canEdit:true};
describe('live Strategy API',()=>{
  beforeEach(()=>vi.resetAllMocks());
  it('returns no data if verified membership is missing',async()=>{
    h.access.mockResolvedValue({kind:'signin'});
    expect((await GET(new Request(api),context)).status).toBe(401);
    expect(h.rpc).not.toHaveBeenCalled();
    h.access.mockResolvedValue({kind:'denied'});
    expect((await GET(new Request(api),context)).status).toBe(403);
    expect(h.rpc).not.toHaveBeenCalled();
  });
  it('the client never receives an internal test collection even if the DB returns one',async()=>{
    h.access.mockResolvedValue({...membership,team:false});
    h.rpc.mockResolvedValue({data,error:null});
    const r=await GET(new Request(api),context);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({revision:1,segments:[],pains:[],ideas:[],canEdit:true});
    expect(r.headers.get('Cache-Control')).toBe('private, no-store');
  });
  it('allows RR to receive tests and blocks client writes of test data',async()=>{
    h.access.mockResolvedValue({...membership,team:true});
    h.rpc.mockResolvedValue({data,error:null});
    expect(await (await GET(new Request(api),context)).json()).toMatchObject({tests:[]});
    h.access.mockResolvedValue({...membership,team:false});
    h.rpc.mockClear();
    const r=await PUT(new Request(api,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),context);
    expect(r.status).toBe(403);
    expect(h.rpc).not.toHaveBeenCalled();
  });
});
