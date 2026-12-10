'use client';
import { useState } from 'react';
import { rrBrandAccess } from '@/lib/rr-brand-access';
import { SelectorCliente } from '@/components/selector-cliente';

const brands=[
  {slug:'pesquera-prueba',name:'Pesquera de prueba',client_name:'Datos ficticios',brand_primary_color:'#fa72ca',description:null},
  {slug:'c2ls-prueba',name:'C2LS de prueba',client_name:'Datos ficticios',brand_primary_color:'#e0ef4d',description:null},
  {slug:'mas-marcas-prueba',name:'Más Marcas de prueba',client_name:'Datos ficticios',brand_primary_color:'#72a9ff',description:null},
];
const modes=[
  ['rr','RR verificado'],['no-verificado','RR sin verificar'],['cliente','Cliente'],
] as const;
type Mode=typeof modes[number][0];

export function AccesoRRPrueba(){
  const [mode,setMode]=useState<Mode>('rr'),[active,setActive]=useState(brands[0].slug);
  const forBrand=(slug:string)=>rrBrandAccess(
    {active:true,internal:mode!=='cliente',verified:mode==='rr'},
    slug===brands[0].slug?mode==='cliente'?'client_viewer':'editor':null,
  );
  const opened=brands.filter(b=>forBrand(b.slug).canSwitch||b.slug===active).map(b=>({...b,rol:forBrand(b.slug).role??'client_viewer'}));
  const role=forBrand(active);
  return <section className="mx-auto max-w-2xl space-y-4 px-5 py-10">
    <p className="eyebrow">FIVE / VISTA PREVIA DE ACCESO</p>
    <h1 className="text-3xl font-bold">Cambiar de marca sin perder tu rol</h1>
    <p className="text-blanco-70">Compara tres perfiles ficticios. La prueba no usa cuentas, marcas ni datos de producción.</p>
    <div className="flex flex-wrap gap-2">{modes.map(([key,label])=><button className="min-h-11 border border-blanco-40 px-3 aria-pressed:border-fuchsia-400"
      key={key} type="button" aria-pressed={mode===key} onClick={()=>{setMode(key);setActive(brands[0].slug);}}>{label}</button>)}</div>
    <div className="max-w-sm">
      <SelectorCliente actual={active} abiertos={opened} cerrados={[]} reviewSwitch={slug=>{if(forBrand(slug).canSwitch)setActive(slug);}}/>
    </div>
    <div role="status" className="border border-blanco-20 p-4">
      <strong>{brands.find(b=>b.slug===active)?.name}</strong>
      <p>{role.canEdit?'Editor: crear y editar piezas y votar.':'Cliente: solo su marca y sus permisos actuales.'}</p>
      {mode==='no-verificado'&&<p className="text-sm text-blanco-70">Mantiene su marca asignada. Para abrir las demás, necesita verificar su cuenta de RR.</p>}
    </div>
  </section>;
}
