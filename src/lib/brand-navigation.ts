/** Only sections shared by all brands; never carry a piece ID to another project. */
const SHARED=new Set(['','/ideas','/ideas/en-votacion','/estrategia','/aprobaciones','/roadmap','/produccion','/publicaciones']);
export function brandDestination(pathname:string,destination:string){
  if(!/^[a-z0-9-]{2,70}$/.test(destination))return null;
  const source=pathname.split('/')[1];
  const suffix=source?pathname.slice(source.length+1):'';
  return `/${destination}${SHARED.has(suffix)?suffix:''}`;
}

/** Mirrors the switching endpoint: authorization comes from the destination, not an owner default. */
export function roleForBrandSwitch(input:{signedIn:boolean;teamActive:boolean;assignedRole?:string}){
  if(!input.signedIn)return 'client_viewer';
  return input.teamActive?input.assignedRole??null:null;
}
