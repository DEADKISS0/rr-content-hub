import { describe,expect,it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { blankChecklist, checklist, checklistState, ideaStatus, patchChecklist, plainSearch } from './phase-two';
import { canvasTree } from './canvas';
describe('Fase 2: checklist, métricas y reintentos',()=>{
  const id=randomUUID(), segment=randomUUID(), pain=randomUUID(), trial=randomUUID(), variant=randomUUID();
  const state={revision:1,segments:[{id:segment,name:'Restaurantes',channel:'mayorista'}],pains:[{id:pain,segment_id:segment,title:'Entrega'}],
    ideas:[{id,pain_id:pain,title:'Entrega sin retrasos',state:'publicada',checklist:{produced:true,published:true,testing:false,outcome:'inconcluso' as const}},
      {id:variant,pain_id:pain,title:'Reintento',state:'idea',retry_of:id}]};
  it('keeps publishing and outcomes in order, unlike producing a video',()=>{
    expect(checklist({state:'publicada'})).toEqual({produced:true,published:true,testing:false,outcome:''});
    expect(patchChecklist(blankChecklist,{published:true,outcome:'funciono'})).toEqual(blankChecklist);
    const done=patchChecklist({...blankChecklist,produced:true,published:true,testing:true},{outcome:'no_funciono'});
    expect(checklistState(done)).toBe('no_funciono');
    expect(done.testing).toBe(false);
    expect(patchChecklist(done,{published:false}).outcome).toBe('');
  });
  it('allows a linked variant without marking it as done',()=>{
    expect(canvasTree.safeParse(state).success).toBe(true);
    expect(ideaStatus(state.ideas[1])).toBe('reintentar');
    expect(canvasTree.safeParse({...state,ideas:[{...state.ideas[1],retry_of:variant}]}).success).toBe(false);
  });
  it('preserves zero metrics, requires a date for a result, and bounds retention',()=>{
    const test={id:trial,idea_id:id,hypothesis:'Más guardados',platform:'Instagram',tested_on:'2026-12-10',learning:'',next_action:'',outcome:'inconcluso',metrics:{views:0,retention_pct:53.25,reach:null}};
    expect(canvasTree.safeParse({...state,tests:[test]}).success).toBe(true);
    expect(canvasTree.safeParse({...state,tests:[{...test,tested_on:''}]}).success).toBe(false);
    expect(canvasTree.safeParse({...state,tests:[{...test,metrics:{retention_pct:101}}]}).success).toBe(false);
    expect(plainSearch('Guión y retención')).toBe('guion y retencion');
  });
});
