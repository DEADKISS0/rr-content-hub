'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Background, Controls, Handle, MiniMap, Position, ReactFlow, type Edge, type Node, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import '@xyflow/react/dist/style.css';
import './strategy-canvas.css';
import { canvasTree, type MapData } from '@/lib/strategy/canvas';
import { pesqueraMapTemplate } from '@/lib/strategy/canvas-template';
import Image from 'next/image';
import { removeNode } from '@/lib/strategy/tree';
import { blankChecklist, checklist, checklistState, ideaStatus, metricFields, OUTCOMES, outcomeLabels, patchChecklist, plainSearch, statusAppearance, type Checklist, type IdeaStatus } from '@/lib/strategy/phase-two';

type Kind='brand'|'channel'|'segment'|'pain'|'idea'|'test';
type Channel='detal'|'mayorista';
type Item={id:string; parent?:string; kind:Kind; title:string; summary:string; state?:IdeaStatus;check?:Checklist;retryOf?:string;testOutcome?:typeof OUTCOMES[number]};
type Card=Node<Item&{logo?:string;count:number;open:boolean;active:boolean;dim:boolean;canAdd:boolean;edit:()=>void;branch:()=>void;plus:()=>void},'strategy'>;
const labels:Record<Kind,string>={brand:'Marca',channel:'Canal',segment:'Cliente final',pain:'Punto de dolor',idea:'Idea',test:'Prueba / resultado'};
const icons:Record<Kind,string>={brand:'◈',channel:'⎇',segment:'♙',pain:'⚑',idea:'✦',test:'⚗'};
const colors:Record<Kind,string>={brand:'#fa72ca',channel:'#72a9ff',segment:'#78deb6',pain:'#ff9576',idea:'#f5cf68',test:'#be9eff'};
const names:Record<Channel,string>={detal:'Al detal',mayorista:'Al por mayor'};
const nextKind:Partial<Record<Kind,Kind>>={channel:'segment',segment:'pain',pain:'idea',idea:'test'};
const measures={width:246,height:122};
const empty:MapData={segments:[],pains:[],ideas:[],canvas:{}};
const id=()=>crypto.randomUUID();
const join=(...values:(string|undefined|false)[])=>values.filter(Boolean).join(' · ');

function StrategyCard({data:d}:NodeProps<Card>){
  return <div className={`sc-card sc-${d.kind}${d.active?' sc-active':''}${d.dim?' sc-dim':''}${d.check?' sc-has-check':''}${d.retryOf?' sc-retry':''}`} style={{'--sc-accent':d.state?statusAppearance[d.state][1]:colors[d.kind]} as React.CSSProperties}>
    <Handle type="target" position={Position.Left} isConnectable={false}/>
    <div className="sc-card-head"><span aria-hidden="true">{d.logo?<Image unoptimized src={d.logo} width={25} height={19} alt="" className="sc-logo"/>:icons[d.kind]}</span><small>{labels[d.kind]}</small>{d.count>0&&<span className="sc-badge" aria-label={`${d.count} elementos`}>{d.count}</span>}</div>
    <button type="button" className="sc-card-title nodrag" onClick={d.edit}>{d.title}</button>
    <div className="sc-card-foot"><span title={d.summary}>{d.summary||'Sin detalles todavía'}</span>
      {d.count>0&&<button type="button" className="nodrag sc-icon" aria-label={`${d.open?'Colapsar':'Expandir'} ${d.title}`} aria-expanded={d.open} onClick={d.branch}>{d.open?'−':'+'}</button>}
      {d.canAdd&&(!d.count||d.open)&&<button type="button" className="nodrag sc-icon" aria-label={`Agregar desde ${d.title}`} onClick={d.plus}>+</button>}
    </div>
    {d.check&&<div className="sc-mini-check" aria-label="Checklist de la idea"><span>{d.check.produced?'✓':'○'} Video</span><span>{d.check.published?'✓':'○'} Publicación</span><strong>{d.state?statusAppearance[d.state][0]:''}</strong></div>}
    <Handle type="source" position={Position.Right} isConnectable={false}/>
  </div>;
}
const nodeTypes={strategy:StrategyCard};

function derive(data:MapData, brandName:string):Item[] {
  return [
    {id:'brand',kind:'brand',title:data.canvas?.brand?.name||brandName,summary:join(data.canvas?.brand?.location,`${data.segments.length} clientes · ${data.pains.length} dolores · ${data.ideas.length} ideas`)},
    ...(['detal','mayorista'] as const).map((c):Item=>({id:c,parent:'brand',kind:'channel',title:names[c],summary:data.canvas?.tickets?.[c]||'Sin ticket promedio'})),
    ...data.segments.map((x):Item=>({id:x.id,parent:x.channel,kind:'segment',title:x.name||'Cliente sin nombre',summary:join(x.priority&&'★',x.approx_ticket,x.purchase_frequency,x.volume,x.media)||'Cliente de este canal'})),
    ...data.pains.map((x):Item=>({id:x.id,parent:x.segment_id,kind:'pain',title:x.title||'Dolor sin título',summary:join(x.intensity&&({baja:'▰ Baja',media:'▰▰ Media',alta:'▰▰▰ Alta'}[x.intensity]),x.purchase_stage)||'Dolor de este cliente'})),
    ...data.ideas.map((x):Item=>({id:x.id,parent:x.pain_id,kind:'idea',title:x.title||'Idea sin título',summary:join(x.format,x.channel,x.hook),state:ideaStatus(x),check:checklist(x),retryOf:x.retry_of})),
    ...(data.tests??[]).map((x):Item=>({id:x.id,parent:x.idea_id,kind:'test',title:x.hypothesis||'Nueva prueba',summary:join(x.tested_on,x.platform,x.outcome&&outcomeLabels[x.outcome],x.learning)||'Prueba interna de RR',testOutcome:x.outcome})),
  ];
}

export function StrategyCanvas({projectSlug,brandName,brandLogo,showPesqueraTemplate=true,exampleData,qaToken,onPendingChange,profileControls}:{projectSlug:string;brandName:string;brandLogo?:string;showPesqueraTemplate?:boolean;exampleData?:MapData;qaToken?:string;onPendingChange?:(pending:boolean)=>void;profileControls?:ReactNode}){
  const url=`/api/strategy-tree/${encodeURIComponent(projectSlug)}?view=canvas2`;
  const localExample=!!exampleData;
  const [data,setData]=useState<MapData>(exampleData??empty);
  const [ready,setReady]=useState(localExample),[editable,setEditable]=useState(localExample),[error,setError]=useState(''),[conflict,setConflict]=useState(false);
  const [lastSaved,setLastSaved]=useState(''),[saving,setSaving]=useState(false),[reload,setReload]=useState(0);
  const [selected,setSelected]=useState(''),[menu,setMenu]=useState(''),[treeMode,setTreeMode]=useState(false);
  const [search,setSearch]=useState(''),[channelFilter,setChannelFilter]=useState(''),[clientFilter,setClientFilter]=useState('');
  const [stateFilter,setStateFilter]=useState(''),[resultFilter,setResultFilter]=useState(''),[focus,setFocus]=useState(false);
  const revision=useRef(0), sending=useRef(false);
  const [flow,setFlow]=useState<ReactFlowInstance<Card,Edge>|null>(null);
  const [narrow,setNarrow]=useState(false);
  const [localBranches,setLocalBranches]=useState<Record<string,boolean>>({});
  const [drag,setDrag]=useState<{id:string;x:number;y:number}|null>(null);
  const [confirm,setConfirm]=useState<Item|null>(null);
  const closeEditor=()=>{setSelected('');setConfirm(null);};
  const layout=data.canvas?.layout;
  const canTests=data.tests!==undefined;
  const rows=useMemo(()=>derive(data,brandName),[data,brandName]);
  const index=useMemo(()=>new Map(rows.map(x=>[x.id,x])),[rows]);
  const children=useMemo(()=>{const index=new Map<string,Item[]>();for(const r of rows)if(r.parent)index.set(r.parent,[...(index.get(r.parent)??[]),r]);return index;},[rows]);
  const snapshot=JSON.stringify(data), dirty=!localExample&&ready&&snapshot!==lastSaved;
  const valid=useMemo(()=>canvasTree.safeParse({revision:0,...data}).success,[data]);
  const current=index.get(selected), action=index.get(menu);
  const mayAdd=(kind:Kind)=>editable&&!!nextKind[kind]&&(kind!=='idea'||canTests);
  function branchOpen(row:Item){return localBranches[row.id]??layout?.[row.id]?.expanded??row.kind==='brand';}
  const filterOn=!!(search.trim()||channelFilter||clientFilter||stateFilter||resultFilter);
  function ancestors(row:Item){
    const chain:Item[]=[];let x:Item|undefined=row;
    while(x){chain.push(x);x=x.parent?index.get(x.parent):undefined;}
    return chain;
  }
  const picked=filterOn?rows.filter(row=>{
    const path=ancestors(row), subject=path.find(x=>x.kind==='segment'), idea=path.find(x=>x.kind==='idea');
    return (!search.trim()||path.some(x=>plainSearch(x.title+' '+x.summary).includes(plainSearch(search))))
      && (!channelFilter||path.some(x=>x.id===channelFilter))&&(!clientFilter||subject?.id===clientFilter)
      && (!stateFilter||idea?.state===stateFilter)&&(!resultFilter||(row.kind==='test'?row.testOutcome:idea?.check?.outcome)===resultFilter);
  }):rows;
  const included=new Set(filterOn?picked.flatMap(row=>ancestors(row).map(x=>x.id)):rows.map(x=>x.id));
  const focused=current?new Set([...ancestors(current).map(r=>r.id),...rows.filter(r=>ancestors(r).some(p=>p.id===current.id)).map(r=>r.id)]):null;
  const visible:Item[]=[];
  function visit(row:Item){if(!included.has(row.id)&&row.kind!=='brand')return;visible.push(row);if(filterOn||branchOpen(row))children.get(row.id)?.forEach(visit);}
  visit(rows[0]);

  useEffect(()=>{
    const mq=window.matchMedia('(max-width: 640px)');
    const sync=()=>setNarrow(mq.matches);
    sync();mq.addEventListener('change',sync);
    return ()=>mq.removeEventListener('change',sync);
  },[]);
  useEffect(()=>{
    if(localExample)return;
    const ctrl=new AbortController();
    fetch(url,{signal:ctrl.signal,cache:'no-store',headers:qaToken?{'x-five-strategy-qa':qaToken}:undefined}).then(async r=>{
      const body=await r.json();if(!r.ok)throw Error(body.error);
      const result=canvasTree.parse({revision:body.revision,segments:body.segments,pains:body.pains,ideas:body.ideas,tests:body.tests,canvas:body.canvas});
      const {revision:version,...draft}=result;
      if(ctrl.signal.aborted)return;
      revision.current=version;setData(draft);setLastSaved(JSON.stringify(draft));setEditable(body.canEdit===true);setReady(true);
    }).catch(e=>{if(!ctrl.signal.aborted)setError(e.message||'No se pudo abrir el mapa.');});
    return ()=>ctrl.abort();
  },[url,qaToken,reload,localExample]);
  useEffect(()=>{
    if(localExample||!dirty||!valid||!editable||error||saving||sending.current)return;
    const timer=setTimeout(async()=>{
      sending.current=true;setSaving(true);
      try{
        const rs=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json',...(qaToken?{'x-five-strategy-qa':qaToken}:{})},body:JSON.stringify({revision:revision.current,...JSON.parse(snapshot)})});
        const body=await rs.json();
        if(!rs.ok){if(rs.status===409)setConflict(true);throw Error(body.error);}
        revision.current=body.revision;setLastSaved(snapshot);
      }catch(e){setError(e instanceof Error?e.message:'No pude guardar los cambios.');}
      finally{sending.current=false;setSaving(false);}
    },480);
    return ()=>clearTimeout(timer);
  },[dirty,valid,editable,error,saving,snapshot,url,qaToken,localExample]);
  useEffect(()=>{onPendingChange?.(dirty||saving);},[dirty,saving,onPendingChange]);
  useEffect(()=>{
    if(!dirty&&!saving)return;
    const warn=(ev:BeforeUnloadEvent)=>ev.preventDefault();window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[dirty,saving]);
  useEffect(()=>{
    const key=(ev:KeyboardEvent)=>{
      if(ev.key==='Escape'){setMenu('');setSelected('');setConfirm(null);return;}
      if(ev.key!=='/'||!editable||(ev.target instanceof HTMLElement&&ev.target.closest('input,textarea,select,[contenteditable]')))return;
      ev.preventDefault();setMenu(selected||'brand');
    };
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  },[editable,selected]);

  function writeLayout(key:string,value:{expanded?:boolean;x?:number;y?:number}){
    setData(d=>({...d,canvas:{...d.canvas,layout:{...d.canvas?.layout,[key]:{...d.canvas?.layout?.[key],...value}}}}));
  }
  function fit(){requestAnimationFrame(()=>requestAnimationFrame(()=>flow?.fitView({padding:.18,maxZoom:1,duration:370})));}
  useEffect(()=>{
    if(!flow||!filterOn)return;
    const frame=requestAnimationFrame(()=>{void flow.fitView({padding:.24,maxZoom:.95,duration:260});});
    return ()=>cancelAnimationFrame(frame);
  },[flow,filterOn,search,channelFilter,clientFilter,stateFilter,resultFilter]);
  function reveal(row:Item){
    if(editable)writeLayout(row.id,{expanded:!branchOpen(row)});
    else setLocalBranches(d=>({...d,[row.id]:!branchOpen(row)}));
    if(!branchOpen(row))fit();
  }
  function edit(key:string){setConfirm(null);setSelected(key);setMenu('');}
  function add(parent:Item){
    if(!mayAdd(parent.kind))return;
    const key=id();
    setData(d=>{
      const canvas={...d.canvas,layout:{...d.canvas?.layout,[parent.id]:{...d.canvas?.layout?.[parent.id],expanded:true}}};
      switch(parent.kind){
        case 'channel':return {...d,canvas,segments:[...d.segments,{id:key,channel:parent.id as Channel,name:'Nuevo cliente'}]};
        case 'segment':return {...d,canvas,pains:[...d.pains,{id:key,segment_id:parent.id,title:'Nuevo dolor'}]};
        case 'pain':return {...d,canvas,ideas:[...d.ideas,{id:key,pain_id:parent.id,title:'Nueva idea',state:'idea'}]};
        case 'idea':return {...d,canvas,tests:[...(d.tests??[]),{id:key,idea_id:parent.id,hypothesis:'Nueva prueba',tested_on:'',platform:'',learning:'',next_action:''}]};
        default:return d;
      }
    });
    edit(key);fit();
  }
  function retryIdea(row:Item){
    const original=data.ideas.find(i=>i.id===row.id);
    if(!editable||!original)return;
    const key=id();
    setData(d=>({...d,ideas:[...d.ideas,{...original,id:key,title:`Reintento: ${original.title}`.slice(0,160),state:'idea',checklist:blankChecklist,retry_of:original.id}]}));
    setSearch('');setStateFilter('');setResultFilter('');edit(key);fit();
  }
  function branchAll(expanded:boolean){
    if(!editable)return;
    setData(d=>({...d,canvas:{...d.canvas,layout:Object.fromEntries(rows.map(r=>[r.id,{...d.canvas?.layout?.[r.id],expanded:r.kind==='brand'||expanded}]))}}));fit();
  }
  function resetPositions(){
    setData(d=>({...d,canvas:{...d.canvas,layout:Object.fromEntries(Object.entries(d.canvas?.layout??{}).map(([k,v])=>[k,{expanded:v.expanded}]))}}));fit();
  }
  function remove(row:Item){
    const kind=row.kind;
    if(kind==='brand'||kind==='channel')return;
    setData(d=>{
      const next=kind==='test'?d:removeNode({revision:revision.current,...d},kind,row.id);
      const tests=d.tests?.filter(t=>t.id!==row.id&&next.ideas.some(i=>i.id===t.idea_id));
      const alive=new Set(['brand','detal','mayorista',...next.segments.map(x=>x.id),...next.pains.map(x=>x.id),...next.ideas.map(x=>x.id),...(tests??[]).map(x=>x.id)]);
      const knownIdeas=new Set(next.ideas.map(i=>i.id));
      const ideas=d.ideas.filter(i=>knownIdeas.has(i.id)).map(i=>i.retry_of&&!knownIdeas.has(i.retry_of)?{...i,retry_of:undefined}:i);
      return {...d,segments:next.segments,pains:next.pains,ideas,tests,canvas:{...d.canvas,layout:Object.fromEntries(Object.entries(d.canvas?.layout??{}).filter(([k])=>alive.has(k)))}};
    });
    setConfirm(null);setSelected('');fit();
  }
  const graph=new dagre.graphlib.Graph().setDefaultEdgeLabel(()=>({})).setGraph({rankdir:localExample&&narrow?'TB':'LR',ranksep:72,nodesep:22,marginx:20,marginy:20});
  for(const r of visible)graph.setNode(r.id,{...measures,height:r.kind==='idea'?151:measures.height});
  for(const r of visible)if(r.parent)graph.setEdge(r.parent,r.id);
  dagre.layout(graph);
  const nodes:Card[]=visible.map(r=>{
    const p=graph.node(r.id),pos=layout?.[r.id];
    const start=narrow&&visible.length===3?{x:20,y:20+visible.indexOf(r)*146}:null;
    return {id:r.id,type:'strategy',ariaLabel:`${labels[r.kind]}: ${r.title}`,draggable:editable,selectable:false,
      position:drag?.id===r.id?drag:{x:pos?.x??start?.x??p.x-measures.width/2,y:pos?.y??start?.y??p.y-(r.kind==='idea'?151:measures.height)/2},
      data:{...r,logo:r.kind==='brand'?brandLogo:undefined,count:filterOn?0:children.get(r.id)?.length??0,open:filterOn||branchOpen(r),active:selected===r.id,dim:!!(focus&&focused&&!focused.has(r.id)),
        canAdd:mayAdd(r.kind),edit:()=>edit(r.id),branch:()=>reveal(r),plus:()=>setMenu(r.id)}};
  });
  const edges:Edge[]=visible.flatMap(r=>!r.parent?[]:[{id:`${r.parent}:${r.id}`,source:r.parent,target:r.id,type:'smoothstep',animated:r.parent===selected,style:{stroke:colors[r.kind],strokeOpacity:.5,strokeWidth:1.5}}]);
  const rendered=new Set(visible.map(r=>r.id));
  for(const r of visible)if(r.retryOf&&rendered.has(r.retryOf))edges.push({
    id:`retry:${r.id}`,source:r.retryOf,target:r.id,type:'smoothstep',label:'Reintento',style:{stroke:'#f5cf68',strokeDasharray:'5 5'},
    labelStyle:{fill:'#f5cf68'},labelBgStyle:{fill:'#211a24'},
  });
  function tree(row:Item):ReactNode {
    if(!included.has(row.id)&&row.kind!=='brand')return null;
    return <li key={row.id} className={`sc-tree-item${focus&&focused&&!focused.has(row.id)?' sc-dim':''}`} style={{borderColor:row.state?statusAppearance[row.state][1]:colors[row.kind]}}>
      <div><button type="button" className="sc-tool" onClick={()=>edit(row.id)}><span style={{color:colors[row.kind]}}>{icons[row.kind]}</span> {row.title}{row.state&&<small> · {statusAppearance[row.state][0]}</small>}</button>
        {!filterOn&&!!children.get(row.id)?.length&&<button type="button" onClick={()=>reveal(row)} className="sc-tool" aria-label={`${branchOpen(row)?'Colapsar':'Expandir'} ${row.title}`}>{branchOpen(row)?'−':'+'}</button>}
        {mayAdd(row.kind)&&<button type="button" className="sc-tool" onClick={()=>setMenu(row.id)}>Agregar</button>}
      </div>
      {(filterOn||branchOpen(row))&&<ul>{children.get(row.id)?.map(tree)}</ul>}
    </li>;
  }

  return <section className="sc-workspace" aria-labelledby="sc-heading">
    <header className="sc-heading">
      <div><p className="sc-kicker">RR CONTENT HUB / ESTRATEGIA</p><h1 id="sc-heading">Mapa estratégico<span>.</span></h1></div>
      {profileControls}
    </header>
    {localExample&&<p className="sc-example" role="note"><strong>Mapa de ejemplo.</strong> Explora, mueve nodos y prueba cambios. No se guardan ni afectan a ningún cliente.</p>}
    {error&&<div role="alert" className="sc-alert">{error} <button className="sc-tool" onClick={()=>{
      if(conflict&&!window.confirm('¿Descartar los cambios locales y abrir la versión del equipo?'))return;
      if(!ready||conflict){setReady(false);setReload(x=>x+1);}
      setError('');setConflict(false);
    }}>{conflict?'Cargar última versión':'Reintentar'}</button></div>}
    <div className="sc-toolbar">
      <div className="sc-actions">
        <button type="button" className="sc-tool" aria-pressed={!treeMode} onClick={()=>setTreeMode(false)}>Mapa</button>
        <button type="button" className="sc-tool" aria-pressed={treeMode} onClick={()=>setTreeMode(true)}>Árbol</button>
        {ready&&editable&&!localExample&&showPesqueraTemplate&&<button type="button" className="sc-tool sc-accent" onClick={()=>{setData(d=>pesqueraMapTemplate(d,id));fit();}}>Usar plantilla</button>}
        {ready&&editable&&!localExample&&!showPesqueraTemplate&&!data.segments.length&&<button type="button" className="sc-tool sc-accent" onClick={()=>{
          setData(d=>d.segments.length?d:{...d,segments:[
            {id:id(),name:'Cliente al detal',channel:'detal'},{id:id(),name:'Cliente por mayor',channel:'mayorista'},
          ]});
        }}>Cargar plantilla editable</button>}
        {localExample&&<button type="button" className="sc-tool" onClick={()=>{if(exampleData){setData(exampleData);setSelected('');setMenu('');setConfirm(null);setSearch('');setChannelFilter('');setClientFilter('');setStateFilter('');setResultFilter('');fit();}}}>Reiniciar ejemplo</button>}
        {ready&&<button type="button" className="sc-tool" aria-pressed={focus} onClick={()=>setFocus(f=>!f)}>Modo foco</button>}
        {ready&&<details className="sc-tools sc-filters"><summary className="sc-tool">Filtros{filterOn?' · activos':''}</summary><div>
          <label>Canal<select aria-label="Canal" value={channelFilter} onChange={e=>{setChannelFilter(e.target.value);setClientFilter('');}}><option value="">Todos</option><option value="detal">Al detal</option><option value="mayorista">Al por mayor</option></select></label>
          <label>Cliente final<select aria-label="Cliente final" value={clientFilter} onChange={e=>setClientFilter(e.target.value)}><option value="">Todos</option>{data.segments.filter(s=>!channelFilter||s.channel===channelFilter).map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label>
          <label>Estado de idea<select aria-label="Estado de idea" value={stateFilter} onChange={e=>setStateFilter(e.target.value)}><option value="">Todos</option>{Object.entries(statusAppearance).map(([k,v])=><option key={k} value={k}>{v[0]}</option>)}</select></label>
          <label>Resultado<select aria-label="Resultado" value={resultFilter} onChange={e=>setResultFilter(e.target.value)}><option value="">Todos</option>{OUTCOMES.filter(Boolean).map(k=><option key={k} value={k}>{outcomeLabels[k]}</option>)}</select></label>
          <button type="button" className="sc-tool" onClick={()=>{setSearch('');setChannelFilter('');setClientFilter('');setStateFilter('');setResultFilter('');}}>Limpiar filtros</button>
        </div></details>}
        {ready&&<details className="sc-tools"><summary className="sc-tool">Vista</summary><div>
          {editable&&<><button className="sc-tool" onClick={()=>branchAll(true)}>Expandir todo</button><button className="sc-tool" onClick={()=>branchAll(false)}>Colapsar todo</button></>}
          {!treeMode&&<button className="sc-tool" onClick={fit}>Ajustar a pantalla</button>}
          {!treeMode&&editable&&<button className="sc-tool" onClick={resetPositions}>Reorganizar automáticamente</button>}
        </div></details>}
      </div>
      {ready&&<input className="sc-search" type="search" aria-label="Buscar en el mapa" placeholder="Buscar en el mapa…" value={search} onChange={e=>setSearch(e.target.value)} />}
      <p role="status" className="sc-save" data-strategy-dirty={dirty||saving}>{localExample?'Ejemplo editable · sin guardado':!ready?'Abriendo mapa…':!editable?'Solo lectura':error?'Cambios sin guardar':saving?'Guardando…':dirty?valid?'Cambios pendientes…':'Completa el título para guardar':'● Guardado en esta marca'}</p>
    </div>
    <div className="sc-stage">
      {filterOn&&!picked.length&&<p className="sc-filter-empty" role="status">No hay resultados con estos filtros.</p>}
      {ready&&(treeMode?<ul className="sc-tree">{tree(rows[0])}</ul>:<ReactFlow<Card,Edge> nodes={nodes} edges={edges} nodeTypes={nodeTypes}
        onInit={setFlow} fitView fitViewOptions={{padding:.18,maxZoom:1}} minZoom={.08} maxZoom={2.4}
        onNodeClick={(event,node)=>{if(!(event.target instanceof Element)||!event.target.closest('button'))edit(node.id);}}
        ariaLabelConfig={{'controls.ariaLabel':'Controles del mapa','controls.zoomIn.ariaLabel':'Acercar','controls.zoomOut.ariaLabel':'Alejar',
          'controls.fitView.ariaLabel':'Ajustar mapa','node.a11yDescription.default':'Toca el nombre de un nodo para abrir su panel.'}}
        onNodeDrag={(_,node)=>setDrag({id:node.id,...node.position})}
        onNodeDragStop={(_,node)=>{writeLayout(node.id,node.position);setDrag(null);}}
        onDoubleClick={ev=>{if(editable&&ev.target instanceof Element&&ev.target.classList.contains('react-flow__pane'))setMenu(selected||'brand');}}
        onPaneClick={()=>{closeEditor();setMenu('');}} nodesConnectable={false} deleteKeyCode={null} zoomOnDoubleClick={false}
        colorMode="dark" proOptions={{hideAttribution:true}}>
        <Background gap={20} size={1} color="#39303e"/>
        <Controls showInteractive={false} position="bottom-left"/>
        <MiniMap<Card> nodeColor={node=>node.data.state?statusAppearance[node.data.state][1]:colors[node.data.kind]} pannable zoomable position="bottom-right" ariaLabel="Minimapa de estrategia"/>
      </ReactFlow>)}
      {ready&&!treeMode&&<details className="sc-legend"><summary>Estados de idea</summary>{Object.entries(statusAppearance).map(([k,v])=><p key={k} style={{color:v[1]}}>● {v[0]}</p>)}</details>}
      {ready&&!treeMode&&<p className="sc-hint">Mantén pulsado el fondo para mover el mapa · Usa + para abrir ramas</p>}
      {action&&<aside className="sc-menu" aria-label="Agregar al mapa">
        <div className="sc-panel-head"><p className="sc-kicker">AGREGAR AL MAPA</p><button className="sc-icon" aria-label="Cerrar menú" onClick={()=>setMenu('')}>×</button></div>
        {mayAdd(action.kind)?<button className="sc-tool sc-accent" onClick={()=>add(action)}>Agregar {labels[nextKind[action.kind]!].toLowerCase()}</button>:
          <>{(['detal','mayorista'] as const).map(c=><button className="sc-tool" key={c} onClick={()=>add(index.get(c)!)}>Nuevo cliente · {names[c]}</button>)}</>}
      </aside>}
      {current&&<aside className="sc-editor" aria-label={`Editar ${labels[current.kind].toLowerCase()}`} style={{'--sc-accent':colors[current.kind]} as React.CSSProperties}>
        <div className="sc-panel-head"><p className="sc-kicker">{icons[current.kind]} {labels[current.kind]}</p><button className="sc-icon" aria-label="Cerrar panel" onClick={closeEditor}>×</button></div>
        <h2>{current.title}</h2>
        {current.retryOf&&<p className="sc-variant-label">Reintento de {index.get(current.retryOf)?.title||'una idea anterior'}</p>}
        <Editor key={current.id} row={current} data={data} setData={setData} disabled={!editable} brandName={brandName}/>
        {editable&&current.kind==='idea'&&<button className="sc-tool sc-accent" onClick={()=>retryIdea(current)}>Nueva idea (reintento)</button>}
        {editable&&current.parent&&current.kind!=='channel'&&<button className="sc-tool sc-danger" onClick={()=>setConfirm(current)}>Eliminar nodo</button>}
        {confirm&&<div role="alertdialog" aria-label="Confirmar eliminación" className="sc-alert">
          <p>¿Eliminar «{confirm.title}»{children.get(confirm.id)?.length?' y toda su rama':''}?</p>
          <button className="sc-tool" onClick={()=>setConfirm(null)}>Cancelar</button> <button className="sc-tool sc-danger" onClick={()=>remove(confirm)}>Confirmar eliminación</button>
        </div>}
      </aside>}
    </div>
  </section>;
}

function Editor({row,data,setData,disabled,brandName}:{row:Item;data:MapData;setData:React.Dispatch<React.SetStateAction<MapData>>;disabled:boolean;brandName:string}){
  const segment=data.segments.find(x=>x.id===row.id),pain=data.pains.find(x=>x.id===row.id),idea=data.ideas.find(x=>x.id===row.id),test=data.tests?.find(x=>x.id===row.id);
  const field=(label:string,value:string|undefined,onChange:(s:string)=>void, opts?:{long?:boolean;type?:string;max?:number})=><label>{label}{opts?.long?
    <textarea rows={3} value={value??''} maxLength={opts.max??1200} onChange={e=>onChange(e.target.value)}/>:
    <input type={opts?.type??'text'} value={value??''} maxLength={opts?.max??500} onChange={e=>onChange(e.target.value)}/>}</label>;
  function choice<T extends string>(label:string,value:T,choices:ReadonlyArray<readonly [T,string]>,onChange:(s:T)=>void){
    return <label>{label}<select aria-label={label} value={value} onChange={e=>onChange(e.target.value as T)}>{choices.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>;
  }
  const brand=(v:NonNullable<NonNullable<MapData['canvas']>['brand']>)=>setData(d=>({...d,canvas:{...d.canvas,brand:{...d.canvas?.brand,...v}}}));
  const seg=(v:Partial<MapData['segments'][number]>)=>setData(d=>({...d,segments:d.segments.map(s=>s.id===row.id?{...s,...v}:s)}));
  const issue=(v:Partial<MapData['pains'][number]>)=>setData(d=>({...d,pains:d.pains.map(s=>s.id===row.id?{...s,...v}:s)}));
  const concept=(v:Partial<MapData['ideas'][number]>)=>setData(d=>({...d,ideas:d.ideas.map(s=>s.id===row.id?{...s,...v}:s)}));
  const trial=(v:Partial<NonNullable<MapData['tests']>[number]>)=>setData(d=>({...d,tests:d.tests?.map(s=>s.id===row.id?{...s,...v}:s)}));
  const check=idea?checklist(idea):blankChecklist;
  function updateCheck(patch:Partial<Checklist>){
    const next=patchChecklist(check,patch);
    concept({checklist:next,state:checklistState(next)});
  }
  return <fieldset className="sc-fields" disabled={disabled}>
    {row.kind==='brand'&&<>{field('Nombre de la marca',data.canvas?.brand?.name??brandName,s=>brand({name:s}),{max:160})}
      {field('Ubicación',data.canvas?.brand?.location,s=>brand({location:s}))}
      {field('Propuesta de valor',data.canvas?.brand?.value_proposition,s=>brand({value_proposition:s}),{long:true})}</>}
    {row.kind==='channel'&&field('Ticket promedio',data.canvas?.tickets?.[row.id as Channel],s=>setData(d=>({...d,canvas:{...d.canvas,tickets:{...d.canvas?.tickets,[row.id]:s}}})))}
    {segment&&<>{field('Nombre del cliente',segment.name,name=>seg({name}),{max:160})}
      {choice('Canal',segment.channel,[['detal',names.detal],['mayorista',names.mayorista]],channel=>seg({channel}))}
      {field('Ticket aproximado',segment.approx_ticket,approx_ticket=>seg({approx_ticket}))}
      {field('Frecuencia de compra',segment.purchase_frequency,purchase_frequency=>seg({purchase_frequency}))}
      {field('Volumen estimado',segment.volume,volume=>seg({volume}))}
      {field('¿Dónde consume contenido?',segment.media,media=>seg({media}))}
      <label className="sc-check"><input type="checkbox" checked={!!segment.priority} onChange={e=>seg({priority:e.target.checked})}/>Cliente prioritario</label></>}
    {pain&&<>{field('Punto de dolor',pain.title,title=>issue({title}),{max:160})}
      {choice('Intensidad',pain.intensity??'',[['','Sin definir'],['baja','Baja'],['media','Media'],['alta','Alta']],intensity=>issue({intensity}))}
      {choice('Etapa de compra',pain.purchase_stage??'',[['','Sin definir'],['descubrimiento','Descubrimiento'],['consideracion','Consideración'],['decision','Decisión'],['recompra','Recompra']],purchase_stage=>issue({purchase_stage}))}
      {field('Evidencia o cita',pain.evidence,evidence=>issue({evidence}),{long:true})}</>}
    {idea&&<>{field('Título de la idea',idea.title,title=>concept({title}),{max:160})}
      {field('Gancho',idea.hook,hook=>concept({hook}),{long:true})}{field('Formato',idea.format,format=>concept({format}))}
      {field('Canal de publicación',idea.channel,channel=>concept({channel}))}
      <div className="sc-checklist">
        <p className="sc-kicker">CHECKLIST DE LA IDEA</p>
        {!check.produced&&<label className="sc-check"><input type="checkbox" checked={!!check.producing} onChange={e=>updateCheck({producing:e.target.checked})}/>En producción</label>}
        <label className="sc-check"><input type="checkbox" checked={check.produced} onChange={e=>updateCheck({produced:e.target.checked})}/>Ya hice el video</label>
        <label className="sc-check"><input type="checkbox" checked={check.published} disabled={!check.produced} onChange={e=>updateCheck({published:e.target.checked})}/>Ya la publiqué</label>
        <label className="sc-check"><input type="checkbox" checked={check.testing} disabled={!check.published||!!check.outcome} onChange={e=>updateCheck({testing:e.target.checked})}/>En prueba</label>
        {check.published&&choice('¿Funcionó?',check.outcome,OUTCOMES.map(k=>[k,outcomeLabels[k]] as const),outcome=>updateCheck({outcome}))}
      </div></>}
    {test&&<>{field('Hipótesis',test.hypothesis,hypothesis=>trial({hypothesis}),{long:true})}
      {field('Fecha de prueba',test.tested_on,tested_on=>trial({tested_on,...(!tested_on?{outcome:'' as const}:{})}),{type:'date'})}
      {field('Plataforma',test.platform,platform=>trial({platform}))}
      {field('Meta o criterio de éxito',test.target,target=>trial({target}),{long:true})}
      {test.tested_on?choice('Resultado de la prueba',test.outcome??'',OUTCOMES.map(k=>[k,outcomeLabels[k]] as const),outcome=>trial({outcome})):
        <p className="sc-kicker">Añade una fecha para registrar el resultado.</p>}
      <p className="sc-kicker">MÉTRICAS · VACÍO = SIN MEDIR</p>
      <div className="sc-metrics">{metricFields.map(([k,label])=><label key={k}>{label}<input type="number" min="0"
        max={k==='retention_pct'?100:Number.MAX_SAFE_INTEGER} step={k==='retention_pct'?'.01':'1'} value={test.metrics?.[k]??''}
        onChange={e=>{const value=e.target.value===''?null:e.target.valueAsNumber;
          if(value===null||(Number.isFinite(value)&&value>=0&&(k==='retention_pct'?value<=100:Number.isSafeInteger(value))))
            trial({metrics:{...test.metrics,[k]:k==='retention_pct'&&value!==null?Math.round(value*100)/100:value}});
        }}/></label>)}</div>
      {field('Aprendizaje',test.learning,learning=>trial({learning}),{long:true})}
      {field('Siguiente acción',test.next_action,next_action=>trial({next_action}),{long:true})}</>}
  </fieldset>;
}
