import { notFound } from 'next/navigation';
import { strategyQaEnvironment } from '@/lib/strategy/qa-environment';
import { AccesoRRPrueba } from '@/components/acceso-rr-prueba';

export default async function Page({params}:{params:Promise<{projectSlug:string}>}){
  const {projectSlug}=await params;
  if(strategyQaEnvironment()?.slug!==projectSlug)notFound();
  return <AccesoRRPrueba/>;
}
