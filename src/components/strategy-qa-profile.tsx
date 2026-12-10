'use client';
import { useState } from 'react';

export function StrategyQaProfile() {
  const [error,setError]=useState('');
  const [pending,setPending]=useState(false);
  async function enter(profile:'cliente'|'rr') {
    setError('');setPending(true);
    try {
      const res=await fetch('/api/strategy-qa-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({profile})});
      if(!res.ok)throw new Error('No se pudo abrir este perfil de pruebas.');
      window.location.reload();
    } catch(e) {setError(e instanceof Error?e.message:'No se pudo abrir el perfil.');setPending(false);}
  }
  return <aside className="mx-auto max-w-6xl space-y-2 px-4 pt-4 sm:px-8" aria-label="Acceso de la marca de prueba">
    <p className="font-semibold">Five · Vista previa de Pesquera</p>
    <p className="text-sm text-blanco-70">Los cambios se guardan en una base compartida de prueba. No ingreses datos privados de clientes.</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={pending} className="min-h-11 rounded border border-blanco-40 px-3" onClick={()=>void enter('cliente')}>Entrar como cliente</button>
      <button type="button" disabled={pending} className="min-h-11 rounded border border-blanco-40 px-3" onClick={()=>void enter('rr')}>Entrar como RR</button>
    </div>{error&&<p role="alert">{error}</p>}
  </aside>;
}
