'use client';

import { useEffect, useState } from 'react';
import { StrategyCanvas } from '@/components/strategy-canvas';

type Profile = 'cliente'|'rr';

export function StrategyQaProfile({slug,brandName,brandLogo,clientAvailable=true}:{slug:string;brandName:string;brandLogo?:string;clientAvailable?:boolean}) {
  const [profile,setProfile]=useState<Profile>(clientAvailable?'cliente':'rr');
  const [retry,setRetry]=useState(0);
  const [state,setState]=useState<{request:string;token?:string;error?:string}|null>(null);
  const [treeBusy,setTreeBusy]=useState(false);
  const request=`${profile}:${retry}`;
  const current=state?.request===request?state:null;

  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/strategy-qa-session',{
      method:'POST',cache:'no-store',credentials:'omit',signal:controller.signal,
      headers:{'Content-Type':'application/json'},body:JSON.stringify({profile,slug}),
    }).then(async res=>{
      if(!res.ok) throw Error('No pude abrir el perfil de pruebas.');
      const payload=await res.json();
      if(typeof payload.token!=='string')throw Error('No pude abrir el perfil de pruebas.');
      if(!controller.signal.aborted)setState({request,token:payload.token});
    }).catch(e=>{
      if(!controller.signal.aborted)setState({request,error:e instanceof Error?e.message:'No pude abrir el perfil de pruebas.'});
    });
    return ()=>controller.abort();
  },[profile,request,slug]);

  const profiles=<aside className="sc-profile" aria-label="Acceso de la marca de prueba">
    <small>FIVE · BASE DE PRUEBAS</small>
    {clientAvailable&&<button type="button" aria-pressed={profile==='cliente'} disabled={treeBusy||!current}
      className="sc-tool" onClick={()=>setProfile('cliente')}>Perfil cliente</button>}
    <button type="button" aria-pressed={profile==='rr'} disabled={treeBusy||!current}
      className="sc-tool" onClick={()=>setProfile('rr')}>Perfil RR</button>
  </aside>;
  if(current?.token)return <StrategyCanvas key={request} projectSlug={slug} brandName={brandName} brandLogo={brandLogo} showPesqueraTemplate={clientAvailable} qaToken={current.token} onPendingChange={setTreeBusy} profileControls={profiles}/>;
  return <section className="px-5 py-8">
    {!current&&<p role="status">Abriendo Estrategia…</p>}
    {current?.error&&<div role="alert"><p>{current.error}</p><button type="button" className="min-h-11 underline" onClick={()=>setRetry(x=>x+1)}>Reintentar conexión</button></div>}
  </section>;
}
