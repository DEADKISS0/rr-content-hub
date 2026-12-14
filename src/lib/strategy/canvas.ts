import { z } from 'zod';
import { phaseOneIdeas, phaseOnePains, phaseOneSegments, phaseOneTree } from './tree';
import { checklistSchema, checklistState, metricSchema, OUTCOMES } from './phase-two';
const text = z.string().max(500);
const note = z.string().max(1200);
export const canvasTree = z.strictObject({
  revision:z.number().int().nonnegative(),
  segments:z.array(phaseOneSegments.extend({approx_ticket:text.optional(), purchase_frequency:text.optional(), volume:text.optional(), media:text.optional(), priority:z.boolean().optional()})).max(100),
  pains:z.array(phaseOnePains.extend({intensity:z.enum(['','baja','media','alta']).optional(), purchase_stage:z.enum(['','descubrimiento','consideracion','decision','recompra']).optional(), evidence:note.optional()})).max(300),
  ideas:z.array(phaseOneIdeas.extend({hook:note.optional(),format:text.optional(),channel:text.optional(),checklist:checklistSchema.optional(),retry_of:z.uuid().optional()})).max(500),
  tests:z.array(z.strictObject({id:z.uuid(),idea_id:z.uuid(),hypothesis:note,platform:text,tested_on:z.union([z.iso.date(),z.literal('')]),learning:note,next_action:note,metrics:metricSchema.optional(),outcome:z.enum(OUTCOMES).optional(),target:note.optional()})).max(200).optional(),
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
  const ideasById=new Map(ideas.map(i=>[i.id,i]));
  for(const i of ideas){
    const c=i.checklist;
    if(c&&((c.producing&&c.produced)||(!c.produced&&c.published)||(!c.published&&(c.testing||!!c.outcome))||(c.testing&&!!c.outcome)||checklistState(c)!==i.state))
      ctx.addIssue({code:'custom',message:'Primero registra el video y su publicación.'});
    if(i.retry_of){
      const target=ideasById.get(i.retry_of);
      if(!target||target.id===i.id||target.pain_id!==i.pain_id)ctx.addIssue({code:'custom',message:'El reintento debe partir de otra idea del mismo dolor.'});
    }
  }
  for(const t of tests??[])if(t.outcome&&!t.tested_on)ctx.addIssue({code:'custom',message:'Registra la fecha antes de concluir la prueba.'});
  if(Object.keys(input.canvas?.layout??{}).some(id=>!['brand','detal','mayorista'].includes(id)&&!ids.includes(id)))
    ctx.addIssue({code:'custom',message:'Hay posiciones de nodos que ya no existen.'});
});
export type CanvasTree=z.infer<typeof canvasTree>;
export type MapData=Omit<CanvasTree,'revision'>;
