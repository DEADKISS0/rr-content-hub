import {
  PUEDE_BORRAR,
  PUEDE_COMENTAR,
  PUEDE_EDITAR,
  PUEDE_ESCRIBIR_GUION,
  ROLE_KEYS,
  type RoleKey,
} from './flow';

/**
 * Etiquetas y capacidades visibles de los roles del hub.
 *
 * La autoridad sigue siendo `flow.ts` (`ROLE_KEYS` y las listas `PUEDE_*`).
 * Este módulo solo traduce esos valores canónicos a texto para la interfaz y
 * expone helpers que preguntan exactamente por las mismas listas, para que la
 * pantalla no invente permisos que el servidor va a rechazar.
 *
 * No existen `creative` ni `client_editor`: nunca fueron roles reales de
 * `rr_hub_access`. Un valor desconocido se presenta como `sin_rol` y no hereda
 * capacidades.
 */
export type RolVisible = RoleKey | 'sin_rol';

export const ROLE_ETIQUETAS: Record<RolVisible, string> = {
  owner: 'Dirección del proyecto',
  creator: 'Creativa — propone y ejecuta',
  camera: 'Cámara — encuadre y luz',
  model: 'Modelo — en cámara',
  editor: 'Edición — guion y montaje',
  publisher: 'Publicación — publica y cierra',
  media_buyer: 'Medios — pauta y campañas',
  client_approver: 'Cliente — aprueba o rechaza',
  client_viewer: 'Cliente — solo lectura',
  sin_rol: 'Sin rol en este proyecto',
};

export const ROLE_CAPACIDADES: Record<RolVisible, readonly string[]> = {
  owner: [
    'Crear y editar piezas',
    'Subir archivos y adjuntar entregas de Drive',
    'Escribir y versionar el guion',
    'Mover cualquier estado, invitar y cambiar roles',
    'Aprobar o rechazar ideas y guiones',
    'Archivar ideas (quitar del tablero)',
    'Comentar en el hilo',
  ],
  creator: [
    'Crear y editar piezas',
    'Subir archivos y adjuntar entregas de Drive',
    'Escribir y versionar el guion',
    'Mover estados',
    'Comentar en el hilo',
  ],
  camera: [
    'Crear y editar piezas',
    'Subir archivos y adjuntar entregas de Drive',
    'Comentar en el hilo',
  ],
  model: [
    'Crear y editar piezas',
    'Subir archivos y adjuntar entregas de Drive',
    'Comentar en el hilo',
  ],
  editor: [
    'Crear y editar piezas',
    'Subir archivos y adjuntar entregas de Drive',
    'Escribir y versionar el guion',
    'Mover estados',
    'Comentar en el hilo',
  ],
  publisher: [
    'Crear y editar piezas',
    'Subir archivos y adjuntar entregas de Drive',
    'Mover estados',
    'Comentar en el hilo',
  ],
  media_buyer: [
    'Crear y editar piezas',
    'Subir archivos y adjuntar entregas de Drive',
    'Mover estados',
    'Comentar en el hilo',
  ],
  client_approver: [
    'Aprobar o rechazar ideas y guiones',
    'Comentar en el hilo',
  ],
  client_viewer: [
    'Leer ideas y fichas',
    'Comentar en el hilo',
  ],
  sin_rol: [],
};

function esRoleKey(valor: unknown): valor is RoleKey {
  return typeof valor === 'string' && (ROLE_KEYS as readonly string[]).includes(valor);
}

export function normalizarRolVisible(role: string | null | undefined): RolVisible {
  if (esRoleKey(role)) return role;
  if (role === 'sin_rol') return 'sin_rol';
  return 'sin_rol';
}

export function etiquetaDeRol(role: string | null | undefined): string {
  return ROLE_ETIQUETAS[normalizarRolVisible(role)];
}

export function capacidadesDeRol(role: string | null | undefined): readonly string[] {
  return ROLE_CAPACIDADES[normalizarRolVisible(role)];
}

export function esRolEditable(role: unknown): role is RoleKey {
  return typeof role === 'string' && (PUEDE_EDITAR as readonly string[]).includes(role);
}

export function puedeEscribirGuion(role: unknown): role is RoleKey {
  return typeof role === 'string' && (PUEDE_ESCRIBIR_GUION as readonly string[]).includes(role);
}

export function puedeComentar(role: unknown): role is RoleKey {
  return typeof role === 'string' && (PUEDE_COMENTAR as readonly string[]).includes(role);
}

export function puedeBorrarRol(role: unknown): role is RoleKey {
  return typeof role === 'string' && (PUEDE_BORRAR as readonly string[]).includes(role);
}
