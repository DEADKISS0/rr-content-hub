import { crearSesion, leerSesion } from '@/lib/hub-session';
import { strategyQaEnvironment } from '@/lib/strategy/qa-environment';

export const QA_PROFILES = {
  cliente: 'qa-estrategia-cliente@example.invalid',
  rr: 'qa-estrategia-rr@example.invalid',
} as const;
const HEADER = 'x-five-strategy-qa';
const MAX_AGE = 2 * 60 * 60 * 1000;

export function signStrategyQaSession(profile: keyof typeof QA_PROFILES, nombre: string) {
  const qa = strategyQaEnvironment();
  if (!qa) return null;
  return crearSesion({email:QA_PROFILES[profile],nombre,proyecto:qa.slug}).valor;
}

export function readStrategyQaSession(request: Request, projectSlug: string) {
  const qa = strategyQaEnvironment();
  if (!qa || projectSlug !== qa.slug || request.headers.get('sec-fetch-site') === 'cross-site') return null;
  const token = request.headers.get(HEADER);
  if (!token || token.length > 1000) return null;
  const session = leerSesion(token);
  if (!session || session.proyecto !== qa.slug || !Object.values(QA_PROFILES).some(x=>x===session.email)) return null;
  const age = Date.now() - Date.parse(session.desde);
  return Number.isFinite(age) && age >= 0 && age <= MAX_AGE ? session : null;
}
