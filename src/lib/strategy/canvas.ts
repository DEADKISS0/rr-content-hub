import { z } from 'zod';
import { phaseOneIdeas, phaseOnePains, phaseOneSegments, phaseOneTree } from './tree';
const text = z.string().max(500);
const note = z.string().max(1200);
export const canvasTree = z.strictObject({
  revision:z.number().int().nonnegative(),
  segments:z.array(phaseOneSegments.extend({approx_ticket:text.optional(), purchase_frequency:text.optional(), volume:text.optional(), media:text.optional(), priority:z.boolean().optional()})).max(100),
  pains:z.array(phaseOnePains.extend({intensity:z.enum(['','baja','media','alta']).optional(), purchase_stage:z.enum(['','descubrimiento','consideracion','decision','recompra']).optional(), evidence:note.optional()})).max(300),
  ideas:z.array(phaseOneIdeas.extend({hook:note.optional(),format:text.optional(),channel:text.optional()})).max(500),
  tests:z.array(z.strictObject({id:z.uuid(),idea_id:z.uuid(),hypothesis:note,platform:text,tested_on:z.union([z.iso.date(),z.literal('')]),learning:note,next_action:note})).max(200).optional(),
  canvas:z.strictObject({
    brand:z.strictObject({name:z.string().trim().min(1).max(160).optional(),location:text.optional(),value_proposition:note.optional()}).optional(),
    tickets:z.strictObject({detal:text.optional(),mayorista:text.optional()}).optional(),
    layout:z.record(z.string().regex(/^(brand|detal|mayorista|[0-9a-f-]{36})$/i), z.strictObject({
      x:z.number().min(-1e6).max(1e6).optional(), y:z.number().min(-1e6).max(1e6).optional(), expanded:z.boolean().optional(),
    })).optional(),
  }).optional(),
}).superRefine((input,ctx)=>{
  const {revision,segments,pains,ideas,tests}=input;
  const bare=phaseOneTree.safeParse({revision,segments:segments.map(({id,name,channel})=>({id,name,channel})),pains:pains.map(({id,segment_id,title})=>({id,segment_id,title})),ideas:ideas.map(({id,pain_id,title,state})=>({id,pain_id,title,state}))});
  const ids=[...segments,...pains,...ideas,...(tests??[])].map(x=>x.id);
  if(!bare.success||new Set(ids).size!==ids.length||tests?.some(t=>!ideas.some(i=>i.id===t.idea_id)))
    ctx.addIssue({code:'custom',message:'Revisa las conexiones entre los nodos.'});
  if(Object.keys(input.canvas?.layout??{}).some(id=>!['brand','detal','mayorista'].includes(id)&&!ids.includes(id)))
    ctx.addIssue({code:'custom',message:'Hay posiciones de nodos que ya no existen.'});
});
export type CanvasTree=z.infer<typeof canvasTree>;
export type MapData=Omit<CanvasTree,'revision'>;
