import { crearSesion, leerSesion } from '@/lib/hub-session';
import { strategyQaEnvironment } from '@/lib/strategy/qa-environment';

import { isQaBrand, QA_PRIMARY_BRAND } from './qa-brands';

export function isQaProfileForBrand(profile:keyof typeof QA_PROFILES, projectSlug:unknown){
  return isQaBrand(projectSlug)&&(profile==='rr'||projectSlug===QA_PRIMARY_BRAND);
}

export const QA_PROFILES = {
  cliente: 'qa-estrategia-cliente@example.invalid',
  rr: 'qa-estrategia-rr@example.invalid',
} as const;
const HEADER = 'x-five-strategy-qa';
const MAX_AGE = 2 * 60 * 60 * 1000;

export function signStrategyQaSession(profile: keyof typeof QA_PROFILES, nombre: string, projectSlug:string=QA_PRIMARY_BRAND) {
  const qa = strategyQaEnvironment();
  if (!qa||!isQaProfileForBrand(profile,projectSlug)) return null;
  return crearSesion({email:QA_PROFILES[profile],nombre,proyecto:projectSlug}).valor;
}

export function readStrategyQaSession(request: Request, projectSlug: string) {
  const qa = strategyQaEnvironment();
  if (!qa || !isQaBrand(projectSlug) || request.headers.get('sec-fetch-site') === 'cross-site') return null;
  const token = request.headers.get(HEADER);
  if (!token || token.length > 1000) return null;
  const session = leerSesion(token);
  if (!session || session.proyecto !== projectSlug || !Object.entries(QA_PROFILES).some(([profile,email])=>email===session.email&&isQaProfileForBrand(profile as keyof typeof QA_PROFILES,projectSlug))) return null;
  const age = Date.now() - Date.parse(session.desde);
  return Number.isFinite(age) && age >= 0 && age <= MAX_AGE ? session : null;
}
