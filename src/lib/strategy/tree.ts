import { z } from 'zod';
import { pesqueraSeed, SALES_CHANNELS } from './model';

export const IDEA_STATES = ['idea', 'producida', 'publicada', 'funciono', 'no_funciono'] as const;
export const IDEA_LABELS: Record<typeof IDEA_STATES[number], string> = {
  idea: 'Idea', producida: 'Producida', publicada: 'Publicada', funciono: 'Funcionó', no_funciono: 'No funcionó',
};
const title = z.string().trim().min(1).max(160);
export const phaseOneSegments = z.strictObject({id:z.uuid(),name:title,channel:z.enum(SALES_CHANNELS)});
export const phaseOnePains = z.strictObject({id:z.uuid(),segment_id:z.uuid(),title});
export const phaseOneIdeas = z.strictObject({id:z.uuid(),pain_id:z.uuid(),title,state:z.enum(IDEA_STATES)});
export const phaseOneTree = z.strictObject({
  revision:z.number().int().nonnegative(), segments:z.array(phaseOneSegments).max(100),
  pains:z.array(phaseOnePains).max(300), ideas:z.array(phaseOneIdeas).max(500),
}).superRefine((tree, ctx) => {
  const segments = new Set(tree.segments.map(x=>x.id)), pains = new Set(tree.pains.map(x=>x.id));
  const add = (path:(string|number)[],message:string)=>ctx.addIssue({code:'custom',path,message});
  if (segments.size!==tree.segments.length || pains.size!==tree.pains.length || new Set(tree.ideas.map(x=>x.id)).size!==tree.ideas.length) add(['segments'],'Hay identificadores repetidos.');
  tree.pains.forEach((x,i)=>{if(!segments.has(x.segment_id))add(['pains',i],'Este dolor necesita un segmento.');});
  tree.ideas.forEach((x,i)=>{if(!pains.has(x.pain_id))add(['ideas',i],'Esta idea necesita un dolor.');});
});
export type PhaseOneTree = z.infer<typeof phaseOneTree>;

export function phaseOneTemplate(makeId:()=>string) {
  const seed=pesqueraSeed();
  const segments=new Map(seed.segments.map(x=>[x.key,makeId()])), pains=new Map(seed.pains.map(x=>[x.key,makeId()]));
  return phaseOneTree.parse({revision:0,
    segments:seed.segments.map(x=>({id:segments.get(x.key),name:x.name,channel:x.channel})),
    pains:seed.pains.map(x=>({id:pains.get(x.key),segment_id:segments.get(x.segment),title:x.title})),
    ideas:seed.ideas.map(x=>({id:makeId(),pain_id:pains.get(x.pain),title:x.title,state:'idea'})),
  });
}

export function removeNode(tree:PhaseOneTree,kind:'segment'|'pain'|'idea',id:string):PhaseOneTree {
  const pains = tree.pains.filter(x=>kind==='segment'?x.segment_id!==id:kind==='pain'?x.id!==id:true);
  const kept = new Set(pains.map(x=>x.id));
  return {...tree, segments:tree.segments.filter(x=>kind!=='segment'||x.id!==id),pains,
    ideas:tree.ideas.filter(x=>kept.has(x.pain_id)&&(kind!=='idea'||x.id!==id))};
}
