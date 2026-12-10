import { isQaBrand } from './strategy/qa-brands';
import { strategyQaEnvironment, strategyQaRequested } from './strategy/qa-environment';
import { z } from 'zod';
import { PUEDE_EDITAR, ROLE_KEYS, type RoleKey } from './flow';

export function workshopPermission(role: string) {
  const team = PUEDE_EDITAR.includes(role as RoleKey);
  return { read: ROLE_KEYS.includes(role as RoleKey), write: team || role === 'client_approver', team };
}

export function workshopEnabled(env: Record<string, string | undefined>, projectSlug?: string) {
  if (strategyQaRequested(env)) return !!strategyQaEnvironment(env) && isQaBrand(projectSlug);
  if (env.HUB_STRATEGY_ENABLED !== '1') return false;
  if (env.HUB_STRATEGY_PILOT_SLUG && env.HUB_STRATEGY_PILOT_SLUG !== projectSlug) return false;
  if (env.VERCEL_ENV === 'preview') {
    const ref = env.HUB_BOARD_PREVIEW_DB_REF;
    return !!ref && env.NEXT_PUBLIC_SUPABASE_URL === `https://${ref}.supabase.co`;
  }
  return true;
}

const name = z.string().trim().min(1).max(160);
const id = z.uuid();
const revision = z.number().int().min(0).max(1_000_000);
const entry = z.strictObject({
  id,
  channel: z.enum(['detal', 'mayorista', 'otro']),
  audience: name,
  pain: z.string().trim().max(600),
  idea: z.string().trim().max(600),
}).refine(row => !row.idea || !!row.pain, 'Agrega un dolor antes de proponer la idea.');
export const strategyDraft = z.strictObject({
  revision,
  entries: z.array(entry).max(100),
}).refine(input => new Set(input.entries.map(x => x.id)).size === input.entries.length, 'Hay entradas repetidas.');
export type StrategyDraft = z.infer<typeof strategyDraft>;
