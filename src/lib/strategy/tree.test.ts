import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { phaseOneTemplate, phaseOneTree, removeNode } from './tree';

describe('árbol editable de Estrategia',()=>{
  it('prepara una plantilla de dos canales con identificadores nuevos cada vez',()=>{
    const a=phaseOneTemplate(randomUUID), b=phaseOneTemplate(randomUUID);
    expect(new Set(a.segments.map(x=>x.channel))).toEqual(new Set(['mayorista','detal']));
    expect(a.segments[0].id).not.toBe(b.segments[0].id);
  });
  it('quitar un segmento quita sus dolores e ideas, no las otras ramas',()=>{
    const a=phaseOneTemplate(randomUUID), target=a.segments[0];
    const b=removeNode(a,'segment',target.id);
    expect(phaseOneTree.safeParse(b).success).toBe(true);
    expect(b.segments.length).toBe(a.segments.length-1);
    expect(b.pains.some(x=>x.segment_id===target.id)).toBe(false);
    const removed=a.pains.filter(x=>x.segment_id===target.id).map(x=>x.id);
    expect(b.ideas.some(x=>removed.includes(x.pain_id))).toBe(false);
    expect(b.pains.some(x=>x.segment_id===a.segments[1].id)).toBe(true);
  });
  it('solo acepta los cinco estados aprobados y una idea siempre requiere dolor',()=>{
    const a=phaseOneTemplate(randomUUID);
    expect(phaseOneTree.safeParse({...a,ideas:[{...a.ideas[0],state:'producida'}]}).success).toBe(true);
    expect(phaseOneTree.safeParse({...a,pains:[]}).success).toBe(false);
    expect(phaseOneTree.safeParse({...a,ideas:[{...a.ideas[0],state:'en_prueba'}]}).success).toBe(false);
  });
});
