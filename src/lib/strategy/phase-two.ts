import { z } from 'zod';
export const OUTCOMES=['','funciono','no_funciono','inconcluso'] as const;
export const outcomeLabels={ '':'Sin resultado',funciono:'Funcionó',no_funciono:'No funcionó',inconcluso:'Inconcluso'} as const;
export const metricFields=[['reach','Alcance'],['views','Reproducciones'],['retention_pct','Retención (%)'],['saves','Guardados'],['shares','Compartidos'],['comments','Comentarios'],['leads','Leads'],['sales','Ventas']] as const;
export const metricSchema=z.strictObject({
  reach:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  views:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  retention_pct:z.number().min(0).max(100).nullable().optional(),
  saves:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  shares:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  comments:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  leads:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  sales:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
});
export const checklistSchema=z.strictObject({produced:z.boolean(),producing:z.boolean().optional(),published:z.boolean(),testing:z.boolean(),outcome:z.enum(OUTCOMES)});
export type Checklist=z.infer<typeof checklistSchema>;
export const blankChecklist:Checklist={produced:false,published:false,testing:false,outcome:''};
export function checklist(idea:{state:string;checklist?:Checklist}):Checklist {
  if(idea.checklist)return idea.checklist;
  if(idea.state==='producida')return {...blankChecklist,produced:true};
  if(idea.state==='publicada'||idea.state==='funciono'||idea.state==='no_funciono')return {...blankChecklist,produced:true,published:true,outcome:idea.state==='publicada'?'':idea.state};
  return blankChecklist;
}
export function checklistState(x:Checklist){return x.outcome==='funciono'||x.outcome==='no_funciono'?x.outcome:x.published?'publicada':x.produced?'producida':'idea';}
export function patchChecklist(current:Checklist,patch:Partial<Checklist>):Checklist {
  const next={...current,...patch};
  if(!next.produced)return next.producing?{...blankChecklist,producing:true}:blankChecklist;
  next.producing=undefined;
  if(!next.published)return {...blankChecklist,produced:true};
  if(next.outcome)return {...next,testing:false};
  return next;
}
export function ideaStatus(idea:{state:string;checklist?:Checklist;retry_of?:string}){
  const x=checklist(idea);
  if(x.outcome)return x.outcome;
  if(x.testing)return 'en_prueba';
  if(x.producing&&!x.produced)return 'en_produccion';
  return idea.retry_of&&!x.produced?'reintentar':checklistState(x);
}
export const statusAppearance={
  idea:['Idea nueva','#a9a3ad'],en_produccion:['En producción','#f5cf68'],producida:['Video hecho','#f5cf68'],publicada:['Publicada','#72a9ff'],
  en_prueba:['En prueba','#ffac6f'],funciono:['Funcionó','#78deb6'],no_funciono:['No funcionó','#ff838c'],
  inconcluso:['Inconcluso','#c6acff'],reintentar:['Reintento','#f5cf68'],
} as const;
export type IdeaStatus=keyof typeof statusAppearance;
export const plainSearch=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es').trim();
