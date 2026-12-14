import { type MapData } from './canvas';
import { phaseOneTemplate } from './tree';
import { pesqueraSeed } from './model';

const extras=[
  ['Madres cabeza de familia','Necesito resolver la cena en poco tiempo','Tres cenas listas en 20 minutos'],
  ['Hogares que buscan opciones saludables','No sé cuánto comprar sin desperdiciar','Guía de porciones para la semana'],
  ['Restaurantes','El tamaño inconsistente encarece el menú','Por qué pedir filetes calibrados'],
  ['Hoteles y catering','Cuesta ajustar la compra al número de huéspedes','Cómo armar un menú para grupos'],
  ['Familias de ingresos medios','El presupuesto cambia cada semana','Compara el costo real por porción'],
  ['Hoteles','El proveedor no entrega antes del desayuno','Checklist de entrega para el chef'],
  ['Casinos','Hay que comprar dentro del presupuesto por ración','Cómo calcular el costo por bandeja'],
  ['Catering','El menú debe viajar sin perder textura','Ideas de pescado que aguantan el traslado'],
  ['Tiendas de barrio','El cliente no reconoce presentaciones nuevas','Una ficha simple para explicar cada corte'],
] as const;

export function pesqueraMapTemplate(data:MapData, id:()=>string) {
  const seed=phaseOneTemplate(id), additions=[
    ['Familias de ingresos medios','detal','COP 35.000–70.000','Semanal','4 porciones','Instagram, WhatsApp','Que alcance para toda la familia','Tres almuerzos rendidores con una compra'],
    ['Hoteles','mayorista','Por cotización','Semanal','40+ porciones','WhatsApp','La ocupación cambia de un día a otro','Ajusta el pedido sin rehacer el menú'],
    ['Casinos','mayorista','Por cotización','Semanal','50+ porciones','WhatsApp','Necesitan porciones consistentes','Cómo cotizar porciones para un menú de 50'],
    ['Catering','mayorista','Por evento','Por evento','30+ porciones','Instagram, WhatsApp','No pueden quedarse cortos el día del evento','Calculadora de pescado por invitado'],
    ['Tiendas de barrio','mayorista','Por caja','Semanal','2–4 cajas','WhatsApp','Les preocupa perder producto por baja rotación','Tres presentaciones fáciles de rotar en vitrina'],
  ] as const;
  const extra:MapData={segments:[],pains:[],ideas:[]};
  for(const [name,channel,approx_ticket,purchase_frequency,volume,media,title,idea] of additions){
    const segment_id=id(),pain_id=id();extra.segments.push({id:segment_id,name,channel,approx_ticket,purchase_frequency,volume,media});
    extra.pains.push({id:pain_id,segment_id,title,intensity:'media'});
    extra.ideas.push({id:id(),pain_id,title:idea,state:'idea',format:'Reel',channel:'Instagram'});
  }
  const metadata=pesqueraSeed();
  const seededSegments=seed.segments.map((r,i)=>({...r,media:metadata.segments[i].content_channels.join(', '),
    approx_ticket:r.channel==='detal'?'COP 30.000–70.000':'Por cotización', purchase_frequency:'Semanal',
    volume:r.channel==='detal'?'2–5 porciones':'20+ porciones',priority:i===0||i===2}));
  const seededPains=seed.pains.map((r,i)=>({...r,intensity:metadata.pains[i].intensity??undefined,purchase_stage:metadata.pains[i].purchase_stage??undefined}));
  const seededIdeas=seed.ideas.map((r,i)=>({...r,hook:metadata.ideas[i].hook,format:metadata.ideas[i].format,channel:metadata.ideas[i].channel,
    state:(['funciono','producida','publicada','no_funciono','idea'] as const)[i%5]}));
  for(const [name,title,idea] of extras){
    const segment=[...seededSegments,...extra.segments].find(x=>x.name===name)!;
    const pain_id=id();extra.pains.push({id:pain_id,segment_id:segment.id,title,intensity:'media'});
    extra.ideas.push({id:id(),pain_id,title:idea,state:'idea',format:'Carrusel',channel:'Instagram'});
  }
  const mapping=new Map<string,string>();
  const seen=new Map(data.segments.map(x=>[x.name.toLowerCase(),x.id]));
  const segments=data.segments.map(s=>s.name.trim().toLowerCase()==='restaurantes'&&s.channel!=='mayorista'?{...s,channel:'mayorista' as const}:s);
  for(const s of [...seededSegments,...extra.segments]){
    const existing=seen.get(s.name.toLowerCase());
    if(existing){mapping.set(s.id,existing);continue;}
    seen.set(s.name.toLowerCase(),s.id);mapping.set(s.id,s.id);segments.push(s);
  }
  const pains=[...data.pains],ideas=[...data.ideas],mappedPains=new Map<string,string>();
  for(const p of [...seededPains,...extra.pains]){
    const segment_id=mapping.get(p.segment_id)!;
    const current=pains.find(x=>x.segment_id===segment_id&&x.title.toLowerCase()===p.title.toLowerCase());
    if(!current)pains.push({...p,segment_id});
    mappedPains.set(p.id,current?.id??p.id);
  }
  for(const i of [...seededIdeas,...extra.ideas]){
    const pain_id=mappedPains.get(i.pain_id)!;
    if(!ideas.some(x=>x.pain_id===pain_id&&x.title.toLowerCase()===i.title.toLowerCase()))ideas.push({...i,pain_id});
  }
  const sampleIdea=ideas.find(x=>x.title==='Qué mirar antes de comprar pescado');
  const tests=data.tests;
  const sample=sampleIdea&&tests&&!tests.some(t=>t.idea_id===sampleIdea.id);
  return {...data,segments,pains,ideas,tests:sample?[...tests,{id:id(),idea_id:sampleIdea.id,hypothesis:'Ejemplo: una guía de frescura genera más guardados que una foto sola.',
    platform:'Instagram',tested_on:'',learning:'Pendiente de validar con datos reales.',next_action:'Comparar dos publicaciones del mismo formato.'}]:tests,
    canvas:{...data.canvas,brand:{location:metadata.business.location,value_proposition:metadata.business.value_proposition,...data.canvas?.brand},
      tickets:{detal:'Ejemplo: COP 50.000',mayorista:'Por cotización',...data.canvas?.tickets}}};
}

