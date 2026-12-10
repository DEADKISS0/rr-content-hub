'use client';

import { useEffect, useRef, useState } from 'react';
import { IDEA_LABELS, IDEA_STATES, phaseOneTemplate, phaseOneTree, removeNode, type PhaseOneTree } from '@/lib/strategy/tree';

type Data = Omit<PhaseOneTree,'revision'>;
type Kind = 'segment'|'pain'|'idea';
const input = 'min-h-11 w-full min-w-0 rounded border border-blanco-40 bg-negro px-3 text-base text-blanco';
const button = 'min-h-11 rounded border border-blanco-40 px-3 text-sm font-semibold text-blanco focus-visible:outline focus-visible:outline-2';
const blank:Data = {segments:[],pains:[],ideas:[]};
const channels = {detal:'Al detal',mayorista:'Al por mayor'} as const;

export function StrategyTree({projectSlug,qaToken,onPendingChange}:{projectSlug:string;qaToken?:string;onPendingChange?:(busy:boolean)=>void}) {
  const url=`/api/strategy-tree/${encodeURIComponent(projectSlug)}`;
  const [data,setData]=useState<Data>(blank);
  const [ready,setReady]=useState(false);
  const [editing,setEditing]=useState(false);
  const [error,setError]=useState('');
  const [conflict,setConflict]=useState(false);
  const [saved,setSaved]=useState(JSON.stringify(blank));
  const [sending,setSending]=useState(false);
  const [reload,setReload]=useState(0);
  const [filter,setFilter]=useState<'todos'|'detal'|'mayorista'>('todos');
  const [closed,setClosed]=useState<Set<string>>(new Set());
  const [confirm,setConfirm]=useState<{kind:Kind,id:string,label:string,count:number}|null>(null);
  const version=useRef(0);
  const inFlight=useRef(false);

  useEffect(()=>{
    const ctrl=new AbortController();
    fetch(url,{cache:'no-store',signal:ctrl.signal,headers:qaToken?{'x-five-strategy-qa':qaToken}:undefined}).then(async res=>{
      const body=await res.json();
      if(!res.ok)throw Error(body.error);
      const {revision,segments,pains,ideas}=body;
      const view={segments,pains,ideas};
      if(ctrl.signal.aborted)return;
      version.current=revision;
      setData(view);setSaved(JSON.stringify(view));setEditing(body.canEdit===true);setReady(true);
    }).catch(err=>{if(!ctrl.signal.aborted)setError(err instanceof Error?err.message:'No se pudo cargar la estrategia.');});
    return ()=>ctrl.abort();
  },[url,reload,qaToken]);

  const snapshot=JSON.stringify(data);
  const dirty=ready&&snapshot!==saved;
  const valid=phaseOneTree.safeParse({revision:0,...data}).success;

  useEffect(()=>{
    if(!dirty||!valid||!editing||error||conflict||sending||inFlight.current)return;
    const timer=setTimeout(async()=>{
      inFlight.current=true;setSending(true);
      try{
        const res=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json',...(qaToken?{'x-five-strategy-qa':qaToken}:{})},
          body:JSON.stringify({revision:version.current,...JSON.parse(snapshot)})});
        const response=await res.json();
        if(!res.ok){if(res.status===409)setConflict(true);throw Error(response.error);}
        version.current=response.revision;setSaved(snapshot);
      }catch(err){setError(err instanceof Error?err.message:'No se pudieron guardar los cambios.');}
      finally{inFlight.current=false;setSending(false);}
    },450);
    return ()=>clearTimeout(timer);
  },[dirty,valid,editing,error,conflict,sending,snapshot,url,qaToken]);

  useEffect(()=>{onPendingChange?.(dirty||sending);},[dirty,sending,onPendingChange]);

  useEffect(()=>{
    if(!dirty&&!sending)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[dirty,sending]);

  function addSegment(channel:'detal'|'mayorista') {
    const id=crypto.randomUUID();
    setData(prev=>({...prev,segments:[...prev.segments,{id,name:'Nuevo segmento',channel}]}));
    setFilter('todos');
    requestAnimationFrame(()=>document.getElementById(`strategy-${id}`)?.focus());
  }
  function addPain(segment_id:string) {
    const id=crypto.randomUUID();
    setData(prev=>({...prev,pains:[...prev.pains,{id,segment_id,title:'Nuevo dolor'}]}));
    setClosed(prev=>{const next=new Set(prev);next.delete(segment_id);return next;});
    requestAnimationFrame(()=>document.getElementById(`strategy-${id}`)?.focus());
  }
  function addIdea(pain_id:string) {
    const id=crypto.randomUUID();
    setData(prev=>({...prev,ideas:[...prev.ideas,{id,pain_id,title:'Nueva idea',state:'idea'}]}));
    requestAnimationFrame(()=>document.getElementById(`strategy-${id}`)?.focus());
  }
  const groups=data.segments.filter(row=>filter==='todos'||row.channel===filter);

  return <section aria-labelledby="strategy-tree" className="mx-auto max-w-6xl min-w-0 space-y-4 px-4 py-8 sm:px-8">
    <header>
      <p className="eyebrow">ESTRATEGIA DE LA MARCA</p>
      <h1 id="strategy-tree" className="display-title mt-2">Públicos, dolores e ideas</h1>
      <p className="mt-2 text-blanco-70">Crea un segmento, agrega lo que le preocupa y guarda las ideas que quieres probar.</p>
      <p role="status" className="mt-3 text-sm text-blanco-80">
        {!ready?error?'Estrategia no disponible.':'Cargando estrategia…':!editing?'Tu perfil tiene acceso de lectura.':
          error?'Cambios sin guardar.':sending?'Guardando…':dirty?valid?'Cambios pendientes…':'Completa los nombres para guardar.':'Guardado en esta marca.'}
      </p>
    </header>
    {error&&<div role="alert" className="space-y-2 border border-mostaza p-3">
      <p>{error}</p>
      {conflict?<button type="button" className={button} onClick={()=>{
        if(!window.confirm('¿Descartar tus cambios sin guardar y cargar la versión del equipo?'))return;
        setError('');setConflict(false);setReady(false);setReload(x=>x+1);
      }}>Cargar última versión</button>:<button type="button" className={button} onClick={()=>{setError('');if(!ready)setReload(x=>x+1);}}>Reintentar</button>}
    </div>}
    {confirm&&<div role="alertdialog" aria-labelledby="strategy-delete-title" aria-describedby="strategy-delete-note" className="space-y-2 border border-mostaza p-3">
      <h2 id="strategy-delete-title" className="break-words font-semibold">¿Quitar «{confirm.label}»?</h2>
      <p id="strategy-delete-note">{confirm.count? `También se quitarán ${confirm.count} elementos asociados del árbol.`:'Se quitará del árbol de esta marca.'}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" autoFocus className={button} onClick={()=>setConfirm(null)}>Cancelar</button>
        <button type="button" className={button} onClick={()=>{
          setData(prev=>{const {segments,pains,ideas}=removeNode({revision:version.current,...prev},confirm.kind,confirm.id);return {segments,pains,ideas};});
          setConfirm(null);
        }}>Confirmar eliminación</button>
      </div>
    </div>}
    {ready&&<>
      <nav aria-label="Canales y segmentos" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={filter==='todos'} className={button} onClick={()=>setFilter('todos')}>Todos</button>
        {Object.entries(channels).map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} className={button}
          onClick={()=>setFilter(key as keyof typeof channels)}>{label}</button>)}
        {editing&&<button type="button" className="btn-brutal min-h-11" onClick={()=>addSegment(filter==='mayorista'?'mayorista':'detal')}>Agregar segmento</button>}
      </nav>
      {!groups.length&&<div className="space-y-2 border border-blanco-20 p-4">
        <p>{data.segments.length?'No hay segmentos para este canal.':'Todavía no hay segmentos. Ejemplo: restaurantes al por mayor.'}</p>
        {editing&&!data.segments.length&&<button type="button" className={button} onClick={()=>{
          const {segments,pains,ideas}=phaseOneTemplate(()=>crypto.randomUUID());
          setData({segments,pains,ideas});setFilter('todos');
        }}>Cargar plantilla editable</button>}
      </div>}
      <ul className="space-y-3">
      {groups.map(segment=>{
        const pains=data.pains.filter(x=>x.segment_id===segment.id);
        const ids=new Set(pains.map(p=>p.id));
        const desc=pains.length+data.ideas.filter(i=>ids.has(i.pain_id)).length;
        return <li key={segment.id} className="min-w-0 rounded border border-blanco-30 p-3 sm:p-4">
          <button type="button" aria-expanded={!closed.has(segment.id)} aria-controls={`branch-${segment.id}`}
            className="min-h-11 w-full break-words text-left text-lg font-bold"
            onClick={()=>setClosed(prev=>{const next=new Set(prev);if(next.has(segment.id))next.delete(segment.id);else next.add(segment.id);return next;})}>
            {segment.name||'Segmento sin nombre'} <span className="text-sm text-blanco-60">· {channels[segment.channel]} · {pains.length} {pains.length===1?'dolor':'dolores'}</span>
          </button>
          {!closed.has(segment.id)&&<div id={`branch-${segment.id}`} className="space-y-3">
            {editing&&<div className="grid gap-2 sm:grid-cols-[2fr_1fr_auto]">
              <label>Nombre del segmento<input id={`strategy-${segment.id}`} className={input} maxLength={160} value={segment.name}
                onChange={e=>setData(prev=>({...prev,segments:prev.segments.map(x=>x.id===segment.id?{...x,name:e.target.value}:x)}))}/></label>
              <label>Canal<select className={input} value={segment.channel}
                onChange={e=>setData(prev=>({...prev,segments:prev.segments.map(x=>x.id===segment.id?{...x,channel:e.target.value as keyof typeof channels}:x)}))}>
                {Object.entries(channels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
              <button type="button" className={button} onClick={()=>setConfirm({kind:'segment',id:segment.id,label:segment.name,count:desc})}>Quitar segmento</button>
            </div>}
            {!pains.length&&<p className="text-blanco-70">Sin dolores aún. ¿Qué le cuesta a este público?</p>}
            <ul className="space-y-3">
            {pains.map(pain=>{
              const ideas=data.ideas.filter(x=>x.pain_id===pain.id);
              return <li className="min-w-0 border-l-2 border-mostaza pl-3" key={pain.id}>
                <div className="flex flex-wrap items-end gap-2">
                  {editing?<label className="min-w-0 flex-1 basis-48">Punto de dolor<input id={`strategy-${pain.id}`} className={input} maxLength={160} value={pain.title}
                    onChange={e=>setData(prev=>({...prev,pains:prev.pains.map(x=>x.id===pain.id?{...x,title:e.target.value}:x)}))}/></label>:<h2 className="font-semibold">{pain.title}</h2>}
                  {editing&&<button type="button" className={button} onClick={()=>setConfirm({kind:'pain',id:pain.id,label:pain.title,count:ideas.length})}>Quitar dolor</button>}
                </div>
                {!ideas.length&&<p className="mt-2 text-blanco-70">Sin ideas aún. ¿Qué contenido respondería a este dolor?</p>}
                <ul className="my-3 space-y-2">
                  {ideas.map(idea=><li key={idea.id} className="min-w-0 space-y-2 rounded border border-blanco-20 p-2">
                    {editing?<div className="grid min-w-0 gap-2 sm:grid-cols-[2fr_1fr_auto]">
                      <label>Idea<input id={`strategy-${idea.id}`} className={input} maxLength={160} value={idea.title}
                        onChange={e=>setData(prev=>({...prev,ideas:prev.ideas.map(x=>x.id===idea.id?{...x,title:e.target.value}:x)}))}/></label>
                      <label>Estado<select className={input} value={idea.state}
                        onChange={e=>setData(prev=>({...prev,ideas:prev.ideas.map(x=>x.id===idea.id?{...x,state:e.target.value as typeof idea.state}:x)}))}>
                        {IDEA_STATES.map(state=><option key={state} value={state}>{IDEA_LABELS[state]}</option>)}</select></label>
                      <button type="button" className={button} onClick={()=>setConfirm({kind:'idea',id:idea.id,label:idea.title,count:0})}>Quitar idea</button>
                    </div>:<p className="break-words">{idea.title} · {IDEA_LABELS[idea.state]}</p>}
                  </li>)}
                </ul>
                {editing&&<button type="button" className={button} onClick={()=>addIdea(pain.id)}>Agregar idea</button>}
              </li>;
            })}
            </ul>
            {editing&&<button type="button" className={button} onClick={()=>addPain(segment.id)}>Agregar dolor</button>}
          </div>}
        </li>;
      })}
      </ul>
    </>}
  </section>;
}
