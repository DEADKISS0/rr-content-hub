import Link from 'next/link';
import { AccesoRRForm } from '@/components/acceso-rr-form';

export default async function AccesoRRPage({searchParams}:{searchParams:Promise<{error?:string}>}){
  const {error}=await searchParams;
  return <main className="mx-auto max-w-lg px-5 py-12">
    <Link href="/" className="text-sm underline">Volver al Content Hub</Link>
    <p className="eyebrow mt-7">ACCESO DEL EQUIPO</p>
    <h1 className="mt-2 text-3xl font-bold">Verifica tu cuenta de RR</h1>
    <p className="mt-2 text-blanco-70">Usa el correo registrado en RR para trabajar en todas las marcas. Esto no cambia el acceso de los clientes.</p>
    {error&&<p role="alert" className="mt-3">No pudimos verificar este enlace. Solicita otro para continuar.</p>}
    <form action="/api/acceso-rr/google" method="get"><button type="submit" className="mt-5 min-h-11 border border-blanco-40 px-3">Continuar con Google</button></form>
    <p className="mt-4 text-sm text-blanco-60">También puedes verificar por correo si está habilitado para tu cuenta.</p>
    <AccesoRRForm/>
  </main>;
}
