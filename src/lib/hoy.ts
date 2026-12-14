/**
 * Vista HOY (Fase 2, auditoría 2): «¿qué me toca a mí, ahora?».
 *
 * El tablero responde «dónde está todo». Esta vista responde otra pregunta, la
 * que se hace cada mañana: de todo lo abierto, qué depende de MÍ, qué tengo que
 * hacer primero y qué está esperando a otra persona.
 *
 * Con el acceso abierto todos entran como `owner`, así que el rol del servidor
 * no sirve para separar el trabajo. Por eso la persona elige su FUNCIÓN (cámara,
 * edición, cliente…) y la vista se arma con el motor de flujo: quién actúa en
 * cada estado sale de `STATUS_OWNERS` y de `esEsperaDelCliente`, nunca de una
 * lista escrita aquí.
 */
import { STATUS_OWNERS, esEsperaDelCliente, esTerminal, statusMeta, type RoleKey, type WorkflowStatus } from './flow';

export type Funcion = 'todo' | 'creativa' | 'camara' | 'edicion' | 'publicacion' | 'cliente';

export const FUNCIONES: readonly { key: Funcion; label: string; rol: RoleKey; ayuda: string }[] = [
  { key: 'todo', label: 'TODO', rol: 'owner', ayuda: 'Ves lo de todo el equipo.' },
  { key: 'creativa', label: 'CREATIVA', rol: 'creator', ayuda: 'Ideas, ajustes y guiones.' },
  { key: 'camara', label: 'CÁMARA', rol: 'camera', ayuda: 'Rodaje y crudo.' },
  { key: 'edicion', label: 'EDICIÓN', rol: 'editor', ayuda: 'Montaje y cortes.' },
  { key: 'publicacion', label: 'PUBLICACIÓN', rol: 'publisher', ayuda: 'Revisión final y salida.' },
  { key: 'cliente', label: 'CLIENTE', rol: 'client_approver', ayuda: 'Lo que espera tu decisión.' },
];

export const LLAVE_FUNCION = 'rr_mi_funcion';

export function esFuncion(valor: unknown): valor is Funcion {
  return FUNCIONES.some((f) => f.key === valor);
}

export function rolDeFuncion(funcion: Funcion): RoleKey {
  return FUNCIONES.find((f) => f.key === funcion)?.rol ?? 'owner';
}

/** ¿Esta función mueve la pieza en este estado? */
export function leToca(status: string, funcion: Funcion): boolean {
  if (esTerminal(status)) return false;
  if (funcion === 'cliente') return esEsperaDelCliente(status);
  const duenos = STATUS_OWNERS[status as WorkflowStatus] ?? [];
  if (funcion === 'todo') return duenos.length > 0;
  return duenos.includes(rolDeFuncion(funcion));
}

export type PiezaHoy = {
  id: string;
  status: string;
  due_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  priority?: string | null;
};

export type ItemHoy<T> = {
  pieza: T;
  /** Días hasta la salida. Negativo: vencida. `null`: sin fecha. */
  venceEn: number | null;
  /** Días sin actividad. */
  quieta: number | null;
  /** Por qué está donde está, en palabras: «Venció hace 2 días», «Prioridad alta». */
  motivos: string[];
  /** Quién tiene la pelota, cuando no eres tú. */
  espera: string;
};

export type PlanHoy<T> = {
  primero: ItemHoy<T>[];
  teToca: ItemHoy<T>[];
  esperando: ItemHoy<T>[];
};

const DIA = 86_400_000;

function diaUtc(iso: string): number | null {
  const t = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).getTime();
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function diasEntre(desde: string | null | undefined, ahora: Date): number | null {
  if (!desde) return null;
  const a = diaUtc(desde);
  if (a === null) return null;
  const hoy = Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate());
  return Math.round((a - hoy) / DIA);
}

/** Cuántos días antes de la salida una pieza pasa a «primero». */
export const DIAS_DE_AVISO = 2;
/** Cuántos días quieta para decir que está trabada. */
export const DIAS_QUIETA = 7;

function motivosDe(venceEn: number | null, quieta: number | null, alta: boolean): string[] {
  const motivos: string[] = [];
  if (venceEn !== null) {
    if (venceEn < 0) motivos.push(`Venció hace ${-venceEn} ${-venceEn === 1 ? 'día' : 'días'}`);
    else if (venceEn === 0) motivos.push('Sale hoy');
    else if (venceEn === 1) motivos.push('Sale mañana');
    else if (venceEn <= 7) motivos.push(`Sale en ${venceEn} días`);
  }
  if (alta) motivos.push('Prioridad alta');
  if (quieta !== null && quieta >= DIAS_QUIETA) motivos.push(`${quieta} días sin moverse`);
  return motivos;
}

/**
 * Arma el día de una función. Puro: recibe `ahora` para que los tests no
 * dependan del reloj.
 */
export function planDeHoy<T extends PiezaHoy>(piezas: readonly T[], funcion: Funcion, ahora: Date = new Date()): PlanHoy<T> {
  const plan: PlanHoy<T> = { primero: [], teToca: [], esperando: [] };
  for (const pieza of piezas) {
    if (esTerminal(pieza.status)) continue;
    const venceEn = diasEntre(pieza.due_at, ahora);
    const desde = diasEntre(pieza.updated_at ?? pieza.created_at, ahora);
    const quieta = desde === null ? null : Math.max(0, -desde);
    const alta = pieza.priority === 'high';
    const item: ItemHoy<T> = {
      pieza, venceEn, quieta,
      motivos: motivosDe(venceEn, quieta, alta),
      espera: statusMeta(pieza.status).who,
    };
    if (!leToca(pieza.status, funcion)) plan.esperando.push(item);
    else if ((venceEn !== null && venceEn <= DIAS_DE_AVISO) || alta) plan.primero.push(item);
    else plan.teToca.push(item);
  }
  const orden = (a: ItemHoy<T>, b: ItemHoy<T>) =>
    (a.venceEn ?? Infinity) - (b.venceEn ?? Infinity)
    || Number(b.pieza.priority === 'high') - Number(a.pieza.priority === 'high')
    || (b.quieta ?? 0) - (a.quieta ?? 0);
  plan.primero.sort(orden);
  plan.teToca.sort(orden);
  plan.esperando.sort((a, b) => (b.quieta ?? 0) - (a.quieta ?? 0));
  return plan;
}
