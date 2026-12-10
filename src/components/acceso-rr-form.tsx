'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function AccesoRRForm(){
  const router=useRouter();
  const [email,setEmail]=useState(''),[code,setCode]=useState(''),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[note,setNote]=useState('');
  return <form className="mt-5 space-y-4" onSubmit={async ev=>{
    ev.preventDefault();if(busy)return;setBusy(true);setNote('');
    try{
      const r=await fetch('/api/acceso-rr',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,...(sent?{code}:{})})});
      const d=await r.json();
      setNote(d.message);
      if(r.ok&&sent){router.replace('/');router.refresh();return;}
      if(r.ok)setSent(true);
    }catch{setNote('No se pudo conectar. Intenta otra vez.');}
    finally{setBusy(false);}
  }}>
    <label className="block">Correo de RR<input className="mt-1 block w-full border border-blanco-40 bg-negro p-3" type="email" autoComplete="email" value={email} onChange={ev=>{setEmail(ev.target.value);setSent(false);setCode('');}} required/></label>
    {sent&&<><p className="text-sm text-blanco-70">Abre el enlace del correo. Si recibiste un código de seis dígitos, escríbelo aquí.</p><label className="block">Código<input className="mt-1 block border border-blanco-40 bg-negro p-3" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={ev=>setCode(ev.target.value)} required/></label></>}
    <button type="submit" disabled={busy} className="min-h-11 border border-blanco-40 px-3">{busy?'Un momento…':sent?'Verificar código':'Enviar acceso a mi correo'}</button>
    {note&&<p role="status">{note}</p>}
  </form>;
}
