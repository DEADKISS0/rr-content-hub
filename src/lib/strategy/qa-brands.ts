/** Isolated review fixtures only. No production slug belongs here. */
export const QA_PRIMARY_BRAND='pesquera-estrategia-qa';
export const QA_BRANDS=[QA_PRIMARY_BRAND,'c2ls-navegacion-qa','mas-marcas-navegacion-qa'] as const;
export function isQaBrand(slug:unknown):slug is typeof QA_BRANDS[number]{
  return typeof slug==='string'&&(QA_BRANDS as readonly string[]).includes(slug);
}

const sharedSections=['','/ideas','/aprobaciones','/roadmap','/estrategia','/produccion','/publicaciones'] as const;
export function qaBrandDestination(pathname:string,destination:string){
  if(!isQaBrand(destination))return null;
  const current=pathname.split('/')[1];
  if(!isQaBrand(current))return null;
  const suffix=pathname.slice(current.length+1);
  return `/${destination}${sharedSections.some(s=>s===suffix)?suffix:'/estrategia'}`;
}
