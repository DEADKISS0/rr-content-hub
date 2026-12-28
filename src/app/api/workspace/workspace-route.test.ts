import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { RoleKey } from '@/lib/flow';

/**
 * Contrato de la ruta /api/workspace/[action] para T4/T5 (S4):
 *  - update limpia campos de texto con cadena vacía explícita, sin tocar omitidos,
 *    sin aceptar columnas arbitrarias y rechazando título vacío con 400.
 *  - borrar sigue siendo la ruta interna compatible, pero archiva/quite del tablero,
 *    conserva historial, mantiene owner-only + estados permitidos y audita.
 */

vi.hoisted(() => {
  process.env.HUB_SECRET ||= 'secreto-de-pruebas-con-mas-de-32-caracteres';
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'clave-de-pruebas';
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'clave-anonima-de-pruebas';
});

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/quien-es', () => ({ quienEs: vi.fn() }));
vi.mock('@/lib/project-guard', () => ({ rolEnProyecto: vi.fn() }));
vi.mock('@/lib/config', () => ({ catalogoIncluye: () => true }));

import { createClient } from '@supabase/supabase-js';
import { quienEs } from '@/lib/quien-es';
import { rolEnProyecto } from '@/lib/project-guard';
import { POST } from './[action]/route';

type Fila = Record<string, unknown>;

type OpcionesCliente = {
  idea?: Fila | null;
  perfil?: Fila | null;
  proyecto?: Fila | null;
};

function clienteFalso({
  idea = { id: 'idea-1', status: 'draft', title: 'Pieza X', archived_at: null, project_id: 'proj-1' },
  perfil = { id: 'user-1', email: 'ana@equipo.co', full_name: 'Ana', is_team_member: true, is_active: true },
  proyecto = { id: 'proj-1', slug: 'c2ls' },
}: OpcionesCliente = {}) {
  const updates: Array<{ tabla: string; datos: Record<string, unknown>; filtros: Fila[] }> = [];
  const inserts: Array<{ tabla: string; datos: unknown }> = [];
  const deletes: string[] = [];

  const from = (tabla: string) => {
    const filtros: Fila[] = [];
    let modo = 'select';
    let selectCampos = '';
    let payload: unknown;

    const resolver = () => {
      if (modo === 'update') {
        updates.push({ tabla, datos: payload as Record<string, unknown>, filtros: [...filtros] });
        if (tabla === 'rr_hub_ideas' && payload && typeof payload === 'object' && 'archived_at' in payload) {
          return {
            data: { id: idea?.id ?? 'idea-1', archived_at: (payload as Fila).archived_at },
            error: null,
          };
        }
        return { data: null, error: null };
      }
      if (modo === 'insert') {
        inserts.push({ tabla, datos: payload });
        return { data: null, error: null };
      }
      if (tabla === 'rr_hub_profiles') return { data: perfil, error: null };
      if (tabla === 'rr_hub_projects') return { data: proyecto, error: null };
      if (tabla === 'rr_hub_ideas') {
        if (selectCampos.includes('project:rr_hub_projects')) {
          return { data: proyecto ? { project: proyecto } : null, error: null };
        }
        if (selectCampos.includes('archived_at')) return { data: idea, error: null };
        if (selectCampos.includes('project_id')) return { data: idea, error: null };
      }
      return { data: null, error: null };
    };

    const primera = (resultado: { data: unknown; error: unknown }) => ({
      data: Array.isArray(resultado.data) ? resultado.data[0] ?? null : resultado.data,
      error: resultado.error,
    });

    const cadena = {
      select: (campos = '') => {
        selectCampos = campos;
        return cadena;
      },
      update: (datos: unknown) => {
        modo = 'update';
        payload = datos;
        return cadena;
      },
      insert: (datos: unknown) => {
        modo = 'insert';
        payload = datos;
        return cadena;
      },
      eq: (col: string, valor: unknown) => {
        filtros.push({ col, op: 'eq', valor });
        return cadena;
      },
      ilike: (col: string, valor: unknown) => {
        filtros.push({ col, op: 'ilike', valor });
        return cadena;
      },
      is: (col: string, valor: unknown) => {
        filtros.push({ col, op: 'is', valor });
        return cadena;
      },
      maybeSingle: async () => primera(resolver()),
      delete: () => {
        deletes.push(tabla);
        throw new Error('delete no permitido en esta ruta');
      },
      then: (listo: (valor: unknown) => unknown, fallo?: (error: unknown) => unknown) =>
        Promise.resolve(resolver()).then(listo, fallo),
    };
    return cadena;
  };

  return { cliente: { from } as never, updates, inserts, deletes };
}

function preparar(rol: RoleKey, fake = clienteFalso()) {
  vi.mocked(quienEs).mockResolvedValue({
    email: 'ana@equipo.co',
    nombre: 'Ana',
    proyecto: 'c2ls',
  });
  vi.mocked(rolEnProyecto).mockResolvedValue({
    rol,
    email: 'ana@equipo.co',
    puedeEscribir: rol !== 'client_approver' && rol !== 'client_viewer',
    puedeAprobar: rol === 'owner' || rol === 'client_approver',
    via: 'session',
  });
  vi.mocked(createClient).mockReturnValue(fake.cliente);
  return fake;
}

async function accion(action: string, body: unknown) {
  const request = new NextRequest(`http://localhost/api/workspace/${action}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const respuesta = await POST(request);
  if (!respuesta) throw new Error('La ruta no devolvió respuesta.');
  return { respuesta, json: await respuesta.json() };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('workspace update: limpiar campos explícitamente', () => {
  it('vacía los cinco textos y mantiene limpiables referencias, fecha y enlace', async () => {
    const fake = preparar('editor');

    const { respuesta, json } = await accion('update', {
      ideaId: 'idea-1',
      description: '',
      objective: '',
      camera_brief: '',
      talent_brief: '',
      edit_brief: '',
      referenceUrls: [],
      dueAt: '',
      publishedUrl: null,
    });

    expect(respuesta.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.actualizado).toEqual(
      expect.arrayContaining([
        'description',
        'objective',
        'camera_brief',
        'talent_brief',
        'edit_brief',
        'reference_urls',
        'due_at',
        'published_url',
      ]),
    );
    expect(fake.updates).toHaveLength(1);
    const cambios = fake.updates[0].datos;
    for (const campo of ['description', 'objective', 'camera_brief', 'talent_brief', 'edit_brief']) {
      expect(cambios[campo], campo).toBeNull();
    }
    expect(cambios.reference_urls).toEqual([]);
    expect(cambios.due_at).toBeNull();
    expect(cambios.published_url).toBeNull();
    expect(fake.deletes).toEqual([]);
  });

  it('dueAt null y publishedUrl cadena vacía también limpian', async () => {
    const fake = preparar('editor');

    const { respuesta } = await accion('update', {
      ideaId: 'idea-1',
      title: 'Título corregido',
      dueAt: null,
      publishedUrl: '',
    });

    expect(respuesta.status).toBe(200);
    const cambios = fake.updates[0].datos;
    expect(cambios.title).toBe('Título corregido');
    expect(cambios.due_at).toBeNull();
    expect(cambios.published_url).toBeNull();
  });

  it('los campos omitidos no se convierten en borrados', async () => {
    const fake = preparar('editor');

    const { respuesta } = await accion('update', {
      ideaId: 'idea-1',
      title: 'Solo cambio el título',
    });

    expect(respuesta.status).toBe(200);
    const cambios = fake.updates[0].datos;
    expect(Object.keys(cambios).sort()).toEqual(['title', 'updated_at']);
    expect(cambios.description).toBeUndefined();
    expect(cambios.objective).toBeUndefined();
    expect(cambios.camera_brief).toBeUndefined();
  });

  it('un título vacío se rechaza con 400 claro y no escribe nada', async () => {
    const fake = preparar('editor');

    for (const title of ['', '   ', null]) {
      const { respuesta, json } = await accion('update', {
        ideaId: 'idea-1',
        title,
        description: 'algo',
      });
      expect(respuesta.status, String(title)).toBe(400);
      expect(json.error).toMatch(/título/i);
      expect(json.error).toMatch(/vacío|vacía/i);
    }
    expect(fake.updates).toEqual([]);
  });

  it('no acepta columnas arbitrarias fuera de la lista blanca', async () => {
    const fake = preparar('editor');

    const soloAjenas = await accion('update', {
      ideaId: 'idea-1',
      status: 'published',
      project_id: 'otro',
      code: 'Z99',
      created_by: 'otro-user',
    });
    expect(soloAjenas.respuesta.status).toBe(400);
    expect(soloAjenas.json.error).toBe('No hay nada que actualizar.');
    expect(fake.updates).toEqual([]);

    const conTitulo = await accion('update', {
      ideaId: 'idea-1',
      title: 'Título válido',
      status: 'published',
      project_id: 'otro',
      code: 'Z99',
    });
    expect(conTitulo.respuesta.status).toBe(200);
    expect(Object.keys(fake.updates[0].datos).sort()).toEqual(['title', 'updated_at']);
  });
});

describe('workspace comment: autorización por rol canónico', () => {
  const perfilCliente = {
    id: 'user-cliente',
    email: 'cliente@estudio.co',
    full_name: 'Cliente Uno',
    is_team_member: false,
    is_active: true,
  };

  function prepararComentario(rol: RoleKey, perfil = perfilCliente) {
    return preparar(
      rol,
      clienteFalso({
        perfil,
        idea: { id: 'idea-1', status: 'draft', title: 'Pieza X', archived_at: null, project_id: 'proj-1' },
      }),
    );
  }

  it('acepta el comentario de un perfil no-equipo con rol client_viewer o client_approver', async () => {
    for (const rol of ['client_approver', 'client_viewer'] as const) {
      const fake = prepararComentario(rol);

      const { respuesta, json } = await accion('comment', {
        ideaId: 'idea-1',
        body: 'Comentario del cliente',
        authorProfile: 'otro@equipo.co',
      });

      expect(respuesta.status, rol).toBe(200);
      expect(json.success, rol).toBe(true);
      expect(fake.inserts, rol).toHaveLength(1);
      const insert = fake.inserts[0];
      expect(insert.tabla, rol).toBe('rr_hub_comments');
      expect(insert.datos, rol).toEqual(
        expect.objectContaining({
          idea_id: 'idea-1',
          body: 'Comentario del cliente',
          role_label: expect.any(String),
          author_label: expect.stringContaining('Cliente Uno'),
        }),
      );
      expect((insert.datos as Fila).author_label).not.toContain('otro@equipo.co');
      expect((insert.datos as Fila).role_label).not.toBe('EQUIPO');
    }
  });

  it('rechaza un rol que no pertenece a PUEDE_COMENTAR aunque el perfil esté activo', async () => {
    const fake = prepararComentario('creative' as RoleKey, {
      ...perfilCliente,
      is_team_member: true,
    });

    const { respuesta } = await accion('comment', {
      ideaId: 'idea-1',
      body: 'No debería guardarse',
    });

    expect(respuesta.status).toBe(403);
    expect(fake.inserts).toEqual([]);
  });

  it('rechaza un perfil inactivo aunque su rol pueda comentar', async () => {
    const fake = prepararComentario('client_viewer', {
      ...perfilCliente,
      is_active: false,
    });

    const { respuesta } = await accion('comment', {
      ideaId: 'idea-1',
      body: 'No debería guardarse',
    });

    expect(respuesta.status).toBe(403);
    expect(fake.inserts).toEqual([]);
  });

  it('rechaza un perfil sin acceso al proyecto (rol sin_rol)', async () => {
    const fake = prepararComentario('sin_rol' as RoleKey, {
      ...perfilCliente,
      is_team_member: true,
    });

    const { respuesta } = await accion('comment', {
      ideaId: 'idea-1',
      body: 'No debería guardarse',
    });

    expect(respuesta.status).toBe(403);
    expect(fake.inserts).toEqual([]);
  });
});

describe('workspace borrar: archivar sin borrado físico', () => {
  it('owner archiva un borrador con .is(archived_at, null), conserva historial y audita', async () => {
    const fake = preparar('owner');

    const { respuesta, json } = await accion('borrar', { ideaId: 'idea-1' });

    expect(respuesta.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.archivada).toBe(true);
    expect(json.borrada).toBeUndefined();
    expect(json.mensaje).toMatch(/archiv|fuera del tablero/i);
    expect(json.mensaje).not.toMatch(/borrad/i);

    expect(fake.updates).toHaveLength(1);
    const update = fake.updates[0];
    expect(update.datos.archived_by).toBe('user-1');
    expect(typeof update.datos.archived_at).toBe('string');
    expect(update.filtros).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ col: 'id', op: 'eq', valor: 'idea-1' }),
        expect.objectContaining({ col: 'archived_at', op: 'is', valor: null }),
      ]),
    );
    expect(fake.deletes).toEqual([]);

    expect(fake.inserts).toHaveLength(1);
    const evento = fake.inserts[0];
    expect(evento.tabla).toBe('rr_hub_events');
    expect(evento.datos).toEqual(
      expect.objectContaining({
        idea_id: 'idea-1',
        from_status: 'draft',
        to_status: 'draft',
        actor_id: 'user-1',
      }),
    );
    expect((evento.datos as Fila).comment).toMatch(/archivad|quitad.*tablero/i);
    expect((evento.datos as Fila).comment).not.toMatch(/borrada/i);
    expect((evento.datos as Fila).actor_label).toContain('ana@equipo.co');
  });

  it('solo owner puede archivar', async () => {
    const fake = preparar('creator');

    const { respuesta, json } = await accion('borrar', { ideaId: 'idea-1' });

    expect(respuesta.status).toBe(403);
    expect(json.error).toMatch(/Dirección/i);
    expect(json.error).toMatch(/archiv/i);
    expect(fake.updates).toEqual([]);
    expect(fake.inserts).toEqual([]);
  });

  it('respeta los estados permitidos y no archiva una pieza publicada', async () => {
    const fake = preparar(
      'owner',
      clienteFalso({
        idea: { id: 'idea-1', status: 'published', title: 'Pieza publicada', archived_at: null },
      }),
    );

    const { respuesta, json } = await accion('borrar', { ideaId: 'idea-1' });

    expect(respuesta.status).toBe(409);
    expect(json.error).toMatch(/archiv|borrador|revisión interna/i);
    expect(json.error).not.toMatch(/se borra/i);
    expect(fake.updates).toEqual([]);
    expect(fake.inserts).toEqual([]);
  });

  it('si ya estaba archivada responde sin duplicar actualización ni evento', async () => {
    const fake = preparar(
      'owner',
      clienteFalso({
        idea: {
          id: 'idea-1',
          status: 'draft',
          title: 'Pieza X',
          archived_at: '2026-10-01T00:00:00.000Z',
        },
      }),
    );

    const { respuesta, json } = await accion('borrar', { ideaId: 'idea-1' });

    expect(respuesta.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.yaArchivada).toBe(true);
    expect(json.mensaje).toMatch(/fuera del tablero/i);
    expect(fake.updates).toEqual([]);
    expect(fake.inserts).toEqual([]);
  });
});
