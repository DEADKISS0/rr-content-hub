import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { canvasTree } from './canvas';
import { pesqueraMapTemplate } from './canvas-template';

describe('editable strategy canvas',()=>{
  const blank={segments:[],pains:[],ideas:[],canvas:{}};
  it('merges a linked Pesquera template without duplicating or replacing edits',()=>{
    const first=pesqueraMapTemplate(blank,randomUUID);
    expect(canvasTree.safeParse({revision:0,...first}).success).toBe(true);
    expect(first.segments.find(x=>x.name==='Restaurantes')?.channel).toBe('mayorista');
    first.segments.find(x=>x.name==='Restaurantes')!.channel='detal';
    expect(pesqueraMapTemplate(first,randomUUID).segments.find(x=>x.name==='Restaurantes')?.channel).toBe('mayorista');
    first.segments.find(x=>x.name==='Restaurantes')!.channel='mayorista';
    expect(first.segments.find(x=>x.name==='Madres cabeza de familia')?.channel).toBe('detal');
    expect(first.segments.every(x=>first.pains.filter(p=>p.segment_id===x.id).length>=2)).toBe(true);
    first.segments[0].approx_ticket='Editado';
    expect(pesqueraMapTemplate(first,randomUUID)).toEqual(first);
  });
  it('creates a private example test only when the RR test collection is present',()=>{
    expect(pesqueraMapTemplate(blank,randomUUID).tests).toBeUndefined();
    expect(pesqueraMapTemplate({...blank,tests:[]},randomUUID).tests).toHaveLength(1);
  });
  it('rejects orphan tests and stale layout keys',()=>{
    const doc=pesqueraMapTemplate({...blank,tests:[]},randomUUID);
    expect(canvasTree.safeParse({revision:1,...doc,ideas:[]}).success).toBe(false);
    expect(canvasTree.safeParse({revision:1,...doc,canvas:{layout:{[randomUUID()]:{x:20,y:20}}}}).success).toBe(false);
  });
});
