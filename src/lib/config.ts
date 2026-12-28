import { z } from 'zod';

/**
 * Configuración centralizada del RR Content Hub.
 *
 * Antes cada archivo parseaba `process.env` a su manera: la misma variable
 * se dividía por comas en tres sitios, se recortaba en otros, y en uno se
 * olvidaba el `filter(Boolean)`. Eso es tres definiciones que se
 * desincronizan, y ya pasó: `SUPER_ADMIN_EMAILS` tenía un `filter(Boolean)`
 * en `admin-guard.ts` pero no en `project-guard.ts`, y un espacio al final
 * del env dejaba pasar a alguien que no existía.
 *
 * Zod obliga a que el tipo sea EXACTAMENTE el que dice: si la variable no
 * está, si no es string, o si el split da algo raro, el parseo dice dónde
 * y por qué. No es defensa contra un atacante — es defensa contra un
 * despliegue con la variable mal escrita.
 */

function envStr(name: string): string {
  const value = process.env[name];
  if (value === undefined) return '';
  return value;
}

function splitCsv(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Los tres clientes activos confirmados (S2, 2026-11-18).
 *
 * Es el catálogo por defecto, y también el contrato cuando la variable de
 * entorno no está o viene vacía. Antes el default era «lista vacía = todo
 * visible»; eso exponía clientes que ya no son clientes actuales y convertía un
 * entorno mal copiado en una fuga. La variable sigue mandando cuando se define
 * con contenido: un despliegue puede fijar otro catálogo explícitamente.
 */
export const CATALOGO_CLIENTES_ACTIVOS = [
  'c2ls',
  'mas-marcas',
  'pesquera-oro-del-mar',
] as const;

const catalogoEntorno = splitCsv(envStr('HUB_CATALOGO_VISIBLE'));
const catalogoEfectivo: string[] = catalogoEntorno.length > 0
  ? catalogoEntorno
  : [...CATALOGO_CLIENTES_ACTIVOS];

const configSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  HUB_CATALOGO_VISIBLE: z.array(z.string()).default([...CATALOGO_CLIENTES_ACTIVOS]),
  SUPER_ADMIN_EMAILS: z.array(z.string()).default([]),
  RR_HUB_AUTOMATION_TOKEN: z.string().min(1),
  HUB_E2E_STATE: z.string().optional(),
});

const raw = {
  SUPABASE_SERVICE_ROLE_KEY: envStr('SUPABASE_SERVICE_ROLE_KEY'),
  NEXT_PUBLIC_SUPABASE_URL: envStr('NEXT_PUBLIC_SUPABASE_URL'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: envStr('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
  HUB_CATALOGO_VISIBLE: catalogoEfectivo,
  SUPER_ADMIN_EMAILS: splitCsv(envStr('SUPER_ADMIN_EMAILS')),
  RR_HUB_AUTOMATION_TOKEN: envStr('RR_HUB_AUTOMATION_TOKEN'),
  HUB_E2E_STATE: envStr('HUB_E2E_STATE') || undefined,
};

const parsed = configSchema.safeParse(raw);

export const hubConfig = parsed.success
  ? parsed.data
  : (parsed.error.issues.forEach((issue) => {
      // eslint-disable-next-line no-console
      console.error(`[hub-config] ${issue.path.join('.')}: ${issue.message}`);
    }),
    // En desarrollo/demo se devuelve lo que venga para no bloquear el arranque.
    // En producción el log es visible y el proceso sigue; la ruta que necesite
    // una variable faltante responde 503.
    raw as z.infer<typeof configSchema>);

/**
 * El catálogo efectivo: la variable explícita si trae contenido, o los tres
 * clientes activos por defecto. Siempre es una lista cerrada.
 */
export function clientesDelCatalogo(): readonly string[] {
  return hubConfig.HUB_CATALOGO_VISIBLE;
}

/**
 * ¿Está este slug en el catálogo visible?
 *
 * Falla cerrado: un slug vacío, ausente o fuera de la lista no pasa. Si
 * `HUB_CATALOGO_VISIBLE` no está configurado se usa el contrato de tres
 * clientes activos (`CATALOGO_CLIENTES_ACTIVOS`), nunca «todo visible».
 */
export function catalogoIncluye(slug: string): boolean {
  if (typeof slug !== 'string' || slug.trim() === '') return false;
  const lista = hubConfig.HUB_CATALOGO_VISIBLE;
  return lista.includes(slug.trim().toLowerCase());
}

/**
 * ¿Este correo es super-admin por configuración?
 */
export function esSuperAdmin(email: string): boolean {
  return hubConfig.SUPER_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}
