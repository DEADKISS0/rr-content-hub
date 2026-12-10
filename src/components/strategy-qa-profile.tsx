'use client';

import { useEffect, useState } from 'react';
import { StrategyTree } from '@/components/strategy-tree';

type Profile = 'cliente'|'rr';

export function StrategyQaProfile({slug}:{slug:string}) {
  const [profile,setProfile]=useState<Profile>('cliente');
  const [retry,setRetry]=useState(0);
  const [state,setState]=useState<{request:string;token?:string;error?:string}|null>(null);
  const [treeBusy,setTreeBusy]=useState(false);
  const request=`${profile}:${retry}`;
  const current=state?.request===request?state:null;

  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/strategy-qa-session',{
      method:'POST',cache:'no-store',credentials:'omit',signal:controller.signal,
      headers:{'Content-Type':'application/json'},body:JSON.stringify({profile}),
    }).then(async res=>{
      if(!res.ok) throw Error('No pude abrir el perfil de pruebas.');
      const payload=await res.json();
      if(typeof payload.token!=='string')throw Error('No pude abrir el perfil de pruebas.');
      if(!controller.signal.aborted)setState({request,token:payload.token});
    }).catch(e=>{
      if(!controller.signal.aborted)setState({request,error:e instanceof Error?e.message:'No pude abrir el perfil de pruebas.'});
    });
    return ()=>controller.abort();
  },[profile,request]);

  return <>
    <aside className="mx-auto max-w-6xl space-y-2 px-4 pt-4 sm:px-8" aria-label="Acceso de la marca de prueba">
      <p className="font-semibold">Five · Vista previa de Pesquera</p>
      <p className="text-sm text-blanco-70">Usa solo datos de prueba. El árbol se guarda en la base compartida de pruebas.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={profile==='cliente'} disabled={treeBusy||!current}
          className="min-h-11 rounded border border-blanco-40 px-3" onClick={()=>setProfile('cliente')}>Perfil cliente</button>
        <button type="button" aria-pressed={profile==='rr'} disabled={treeBusy||!current}
          className="min-h-11 rounded border border-blanco-40 px-3" onClick={()=>setProfile('rr')}>Perfil RR</button>
      </div>
      {!current&&<p role="status">Abriendo Estrategia…</p>}
      {current?.error&&<div role="alert"><p>{current.error}</p><button type="button" className="min-h-11 underline" onClick={()=>setRetry(x=>x+1)}>Reintentar conexión</button></div>}
    </aside>
    {current?.token&&<StrategyTree key={request} projectSlug={slug} qaToken={current.token} onPendingChange={setTreeBusy}/>}
  </>;
}
