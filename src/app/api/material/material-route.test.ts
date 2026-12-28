import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { RoleKey } from '@/lib/flow';

/**
 * Contrato de las tres rutas de material (T3 · S4/S5).
 *
 * Se ejecutan los handlers reales con cookie, rol, base y storage falsos: sin
 * red, sin Supabase y sin Drive reales. Lo que se mide es la frontera de
 * seguridad y el orden de los efectos (store -> link -> auditoría).
 */

vi.hoisted(() => {
  process.env.HUB_SECRET ||= 'secreto-de-pruebas-con-mas-de-32-caracteres';
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'clave-de-pruebas';
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'clave-anonima-de-pruebas';
  process.env.RR_HUB_AUTOMATION_TOKEN ||= 'token-de-pruebas';
  delete process.env.HUB_CATALOGO_VISIBLE;
  delete process.env.NEXT_PUBLIC_HUB_DEMO;
});

vi.mock('server-only', () => ({}));
vi.mock('@/lib/quien-es', () => ({ quienEs: vi.fn() }));
vi.mock('@/lib/project-guard', () => ({ rolEnProyecto: vi.fn() }));
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }));

type Fila = Record<string, unknown>;

type Escritura = { tabla: string; modo: string; datos: unknown };

type OpcionesServicio = {
  proyectos?: Fila[];
  auditoria?: Fila[];
  insertError?: { message: string } | null;
  uploadError?: { message: string } | null;
  signError?: { message: string } | null;
  signedUrl?: string;
  orden?: string[];
  escrituras?: Escritura[];
  subidas?: Array<{ ruta: string; bytes: Uint8Array; opciones: unknown }>;
};

function servicioFalso({
  proyectos = [{ id: 'proj-c2ls', slug: 'c2ls' }],
  auditoria = [],
  insertError = null,
  uploadError = null,
  signError = null,
  signedUrl = 'https://storage.example/firmado?token=firma',
  orden = [],
  escrituras = [],
  subidas = [],
}: OpcionesServicio = {}) {
  const from = (tabla: string) => {
    const filtros: Array<{ col: string; valor: unknown }> = [];
    let modo = 'select';
    let datosEscritura: unknown;

    const resolver = () => {
      if (modo === 'insert') {
        escrituras.push({ tabla, modo, datos: datosEscritura });
        orden.push(`insert:${tabla}`);
        return { data: null, error: insertError };
      }
      let filas = tabla === 'rr_hub_projects' ? [...proyectos] : tabla === 'rr_hub_audit_log' ? [...auditoria] : [];
      for (const filtro of filtros) {
        filas = filas.filter((fila) => fila[filtro.col] === filtro.valor);
      }
      return { data: filas, error: null };
    };

    const primera = (resultado: { data: unknown; error: unknown }) => {
      const data = Array.isArray(resultado.data) ? resultado.data[0] ?? null : resultado.data;
      return { data, error: resultado.error };
    };

    const cadena = {
      select: () => cadena,
      eq: (col: string, valor: unknown) => {
        filtros.push({ col, valor });
        return cadena;
      },
      order: () => cadena,
      limit: () => cadena,
      insert: (datos: unknown) => {
        modo = 'insert';
        datosEscritura = datos;
        return cadena;
      },
      maybeSingle: async () => primera(resolver()),
      then: (listo: (valor: unknown) => unknown, fallo?: (error: unknown) => unknown) =>
        Promise.resolve(resolver()).then(listo, fallo),
    };
    return cadena;
  };

  const storage = {
    from: (bucket: string) => {
      orden.push(`storage:${bucket}`);
      return {
        upload: async (ruta: string, bytes: Uint8Array, opciones: unknown) => {
          orden.push('upload');
          subidas.push({ ruta, bytes, opciones });
          return { error: uploadError };
        },
        createSignedUrl: async () => {
          orden.push('sign');
          return signError
            ? { data: null, error: signError }
            : { data: { signedUrl }, error: null };
        },
      };
    },
  };

  return { cliente: { from, storage } as never, escrituras, orden, subidas };
}

const SESION = { nombre: 'Ana Editor', email: 'ana@equipo.co', proyecto: 'c2ls' };

const MATERIAL = {
  id: 'mat-1',
  nombre: 'c2ls_pieza_2026-11-18.png',
  mimeType: 'image/png',
  cliente: 'c2ls',
  persona: 'mallory@evil.test',
};

const PNG_BASE64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');

async function importarRuta() {
  return import('./[accion]/route');
}

function prepararAutorizacion(
  rol: RoleKey | 'sin_rol' = 'editor',
  sesion: typeof SESION | null = SESION,
) {
  return (async () => {
    const { quienEs } = await import('@/lib/quien-es');
    const { rolEnProyecto } = await import('@/lib/project-guard');
    vi.mocked(quienEs).mockResolvedValue(sesion);
    vi.mocked(rolEnProyecto).mockResolvedValue({
      rol,
      email: sesion?.email ?? null,
      puedeEscribir: rol !== 'sin_rol' && rol !== 'client_approver' && rol !== 'client_viewer',
      puedeAprobar: rol === 'owner' || rol === 'client_approver',
      via: sesion ? 'session' : 'sin-sesion',
    });
  })();
}

async function conServicio(opciones: OpcionesServicio = {}) {
  const { createServiceClient } = await import('@/lib/supabase/service');
  const falso = servicioFalso(opciones);
  vi.mocked(createServiceClient).mockResolvedValue(falso.cliente);
  return falso;
}

async function postear(accion: string, cuerpo: unknown, headers: Record<string, string> = {}) {
  const { POST } = await importarRuta();
  const request = new NextRequest(`http://localhost/api/material/${accion}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(cuerpo),
  });
  const respuesta = await POST(request, { params: Promise.resolve({ accion }) });
  return { respuesta, json: await respuesta.json() };
}

async function pedirAuditoria(query = '') {
  const { GET } = await importarRuta();
  const request = new NextRequest(`http://localhost/api/material/auditoria${query}`, {
    method: 'GET',
  });
  const respuesta = await GET(request);
  return { respuesta, json: await respuesta.json() };
}

beforeEach(() => {
  delete process.env.NEXT_PUBLIC_HUB_DEMO;
  delete process.env.HUB_CATALOGO_VISIBLE;
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.NEXT_PUBLIC_HUB_DEMO;
  delete process.env.HUB_CATALOGO_VISIBLE;
  vi.resetModules();
});

describe('escrituras anónimas y autorización canónica', () => {
  it('rechaza registrar y entregar sin sesión, sin escribir ni tocar storage', async () => {
    await prepararAutorizacion('editor', null);
    const falso = await conServicio({ orden: [] });
    await importarRuta();

    const registrar = await postear('registrar', {
      evento: 'subida',
      material: MATERIAL,
      bytes: PNG_BASE64,
    });
    expect(registrar.respuesta.status).toBe(401);
    expect(registrar.json.error).toMatch(/Entra con el código de tu cliente/);

    const entregar = await postear('entregar', { material: MATERIAL, bytes: PNG_BASE64 });
    expect(entregar.respuesta.status).toBe(401);
    expect(entregar.json.error).toMatch(/Entra con el código de tu cliente/);

    expect(falso.escrituras).toEqual([]);
    expect(falso.subidas).toEqual([]);
    expect(falso.orden).toEqual([]);
  });

  it('un rol de solo lectura no escribe aunque el cuerpo diga owner', async () => {
    await prepararAutorizacion('client_viewer');
    const falso = await conServicio();
    await importarRuta();

    const registrar = await postear('registrar', {
      evento: 'subida',
      material: MATERIAL,
      role: 'owner',
      persona: 'Dirección',
    });
    expect(registrar.respuesta.status).toBe(403);
    expect(registrar.json.error).toMatch(/Tu rol no puede trabajar con el material/);

    const entregar = await postear('entregar', { material: MATERIAL, bytes: PNG_BASE64 });
    expect(entregar.respuesta.status).toBe(403);
    expect(falso.escrituras).toEqual([]);
    expect(falso.subidas).toEqual([]);
  });

  it('rechaza un cliente del cuerpo distinto al de la sesión', async () => {
    await prepararAutorizacion('editor');
    const falso = await conServicio();
    await importarRuta();

    for (const accion of ['registrar', 'entregar'] as const) {
      const cuerpo =
        accion === 'registrar'
          ? { evento: 'subida', material: { ...MATERIAL, cliente: 'mas-marcas' } }
          : { material: { ...MATERIAL, cliente: 'mas-marcas' }, bytes: PNG_BASE64 };
      const { respuesta, json } = await postear(accion, cuerpo);
      expect(respuesta.status, accion).toBe(403);
      expect(json.error, accion).toBe('Ese material es de otro cliente. Entra con su código.');
    }
    expect(falso.escrituras).toEqual([]);
    expect(falso.subidas).toEqual([]);
  });
});

describe('POST /api/material/registrar', () => {
  it('rechaza eventos distintos de subida/registro y metadata fuera de límites', async () => {
    await prepararAutorizacion('editor');
    const falso = await conServicio();
    await importarRuta();

    for (const evento of ['entrega', 'otro', '', undefined]) {
      const { respuesta } = await postear('registrar', { evento, material: MATERIAL });
      expect(respuesta.status, String(evento)).toBe(400);
    }
    for (const material of [
      { ...MATERIAL, id: '' },
      { ...MATERIAL, id: 'x'.repeat(65) },
      { ...MATERIAL, nombre: 'x'.repeat(201) },
      { ...MATERIAL, cliente: 'x'.repeat(81) },
      { ...MATERIAL, detalle: 'x'.repeat(501) },
    ]) {
      const { respuesta } = await postear('registrar', { evento: 'subida', material });
      expect(respuesta.status).toBe(400);
    }
    expect(falso.escrituras).toEqual([]);
  });

  it('inserta el payload de auditoría con actor de sesión, cliente canónico y sin token/bytes/persona del cuerpo', async () => {
    await prepararAutorizacion('editor');
    const falso = await conServicio();
    await importarRuta();

    const { respuesta, json } = await postear(
      'registrar',
      {
        evento: 'registro',
        material: {
          ...MATERIAL,
          persona: 'mallory@evil.test',
          detalle: 'edición guardada',
        },
        persona: 'mallory@evil.test',
        role: 'owner',
        cuentaGoogle: 'ana.google@example.com',
        token: 'token-que-no-va',
        bytes: PNG_BASE64,
      },
      { authorization: 'Bearer token-bearer-secreto' },
    );

    expect(respuesta.status).toBe(200);
    expect(json).toEqual({ ok: true, id: 'mat-1', evento: 'registro' });
    expect(falso.escrituras).toHaveLength(1);
    const escritura = falso.escrituras[0];
    expect(escritura.tabla).toBe('rr_hub_audit_log');
    expect(escritura.modo).toBe('insert');
    const payload = escritura.datos as Record<string, unknown>;
    expect(payload).toMatchObject({
      tabla: 'rr_hub_material',
      op: 'INSERT',
      row_id: 'mat-1',
      antes: null,
      despues: {
        evento: 'registro',
        materialId: 'mat-1',
        nombre: MATERIAL.nombre,
        cliente: 'c2ls',
        persona: 'Ana Editor (ana@equipo.co)',
        cuentaGoogle: 'ana.google@example.com',
        detalle: 'edición guardada',
      },
    });
    const serializado = JSON.stringify(payload);
    expect(serializado).not.toContain('token-bearer-secreto');
    expect(serializado).not.toContain('token-que-no-va');
    expect(serializado).not.toContain(PNG_BASE64);
    expect(serializado).not.toContain('mallory@evil.test');
  });

  it('acepta subida y usa el cliente de la sesión aunque el material no traiga cliente', async () => {
    await prepararAutorizacion('editor');
    const falso = await conServicio();
    await importarRuta();

    const { respuesta, json } = await postear('registrar', {
      evento: 'subida',
      material: { id: 'mat-2', nombre: 'pieza.jpg', cliente: null },
    });
    expect(respuesta.status).toBe(200);
    expect(json).toEqual({ ok: true, id: 'mat-2', evento: 'subida' });
    const payload = falso.escrituras[0].datos as { despues: { cliente: string; cuentaGoogle: null } };
    expect(payload.despues.cliente).toBe('c2ls');
    expect(payload.despues.cuentaGoogle).toBeNull();
  });

  it('no responde éxito si la auditoría no se pudo escribir', async () => {
    await prepararAutorizacion('editor');
    const falso = await conServicio({ insertError: { message: 'fallo de auditoría' } });
    await importarRuta();

    const { respuesta, json } = await postear('registrar', {
      evento: 'subida',
      material: MATERIAL,
    });
    expect(respuesta.status).toBe(500);
    expect(json.error).toMatch(/No se pudo registrar la acción en la auditoría/);
    expect(falso.escrituras).toHaveLength(1);
  });
});

describe('POST /api/material/entregar', () => {
  it('rechaza bytes vacíos o ausentes sin subir ni auditar', async () => {
    await prepararAutorizacion('editor');
    const falso = await conServicio();
    await importarRuta();

    for (const bytes of ['', undefined, null]) {
      const { respuesta, json } = await postear('entregar', { material: MATERIAL, bytes });
      expect(respuesta.status, String(bytes)).toBe(400);
      expect(json.error).toBe('La versión final llegó vacía.');
    }
    expect(falso.subidas).toEqual([]);
    expect(falso.escrituras).toEqual([]);
  });

  it('rechaza un tipo que no es imagen o bytes que no son imagen sin tocar storage', async () => {
    await prepararAutorizacion('editor');
    const falso = await conServicio();
    await importarRuta();

    const video = await postear('entregar', {
      material: { ...MATERIAL, mimeType: 'video/mp4' },
      bytes: PNG_BASE64,
    });
    expect(video.respuesta.status).toBe(415);

    const falsoPng = await postear('entregar', {
      material: MATERIAL,
      bytes: Buffer.from('no es una imagen').toString('base64'),
    });
    expect(falsoPng.respuesta.status).toBe(400);
    expect(falsoPng.json.error).toBe('Eso no es una imagen, aunque se le diga que lo es.');

    expect(falso.subidas).toEqual([]);
    expect(falso.escrituras).toEqual([]);
  });

  it('si falla la subida privada no escribe evento de entrega ni devuelve URL', async () => {
    await prepararAutorizacion('editor');
    const falso = await conServicio({ uploadError: { message: 'storage caído' } });
    await importarRuta();

    const { respuesta, json } = await postear('entregar', {
      material: MATERIAL,
      bytes: PNG_BASE64,
    });
    expect(respuesta.status).toBe(500);
    expect(json.error).toMatch(/No se pudo guardar la versión final/);
    expect(json.enlace).toBeUndefined();
    expect(falso.escrituras).toEqual([]);
    expect(falso.orden).not.toContain('sign');
  });

  it('si falla la firma del enlace no escribe evento de entrega ni inventa URL', async () => {
    await prepararAutorizacion('editor');
    const falso = await conServicio({ signError: { message: 'no se pudo firmar' } });
    await importarRuta();

    const { respuesta, json } = await postear('entregar', {
      material: MATERIAL,
      bytes: PNG_BASE64,
    });
    expect(respuesta.status).toBe(500);
    expect(json.error).toBe('El archivo se guardó, pero no se pudo firmar el enlace.');
    expect(json.enlace).toBeUndefined();
    expect(falso.escrituras).toEqual([]);
    expect(falso.orden).toContain('upload');
    expect(falso.orden).toContain('sign');
  });

  it('registra la entrega solo después de subir y firmar, sin guardar token ni bytes', async () => {
    await prepararAutorizacion('editor');
    const falso = await conServicio({ orden: [] });
    await importarRuta();

    const { respuesta, json } = await postear(
      'entregar',
      {
        material: { ...MATERIAL, persona: 'mallory@evil.test' },
        bytes: PNG_BASE64,
        cuentaGoogle: 'ana.google@example.com',
        token: 'token-que-no-va',
      },
      { authorization: 'Bearer token-bearer-secreto' },
    );

    expect(respuesta.status).toBe(200);
    expect(json).toMatchObject({
      ok: true,
      ruta: 'c2ls/entregas/mat-1/c2ls_pieza_2026-11-18.png',
      enlace: 'https://storage.example/firmado?token=firma',
      demo: false,
    });
    expect(typeof json.vence).toBe('string');
    expect(json.minutos).toBeGreaterThan(0);

    const posicion = (marca: string) => falso.orden.findIndex((item) => item === marca || item.startsWith(marca));
    expect(posicion('upload')).toBeGreaterThan(-1);
    expect(posicion('sign')).toBeGreaterThan(posicion('upload'));
    expect(posicion('insert:rr_hub_audit_log')).toBeGreaterThan(posicion('sign'));

    expect(falso.subidas).toHaveLength(1);
    expect(Buffer.from(falso.subidas[0].bytes).toString('base64')).toBe(PNG_BASE64);
    expect(falso.escrituras).toHaveLength(1);
    const payload = falso.escrituras[0].datos as Record<string, unknown>;
    expect(payload).toMatchObject({
      tabla: 'rr_hub_material',
      op: 'INSERT',
      row_id: 'mat-1',
      despues: {
        evento: 'entrega',
        materialId: 'mat-1',
        nombre: MATERIAL.nombre,
        cliente: 'c2ls',
        persona: 'Ana Editor (ana@equipo.co)',
        cuentaGoogle: 'ana.google@example.com',
      },
    });
    const serializado = JSON.stringify(payload);
    expect(serializado).not.toContain('token-bearer-secreto');
    expect(serializado).not.toContain('token-que-no-va');
    expect(serializado).not.toContain(PNG_BASE64);
    expect(serializado).not.toContain('mallory@evil.test');
  });

  it('en demo conserva el enlace marcado como demo y audita en memoria sin escribir Supabase', async () => {
    vi.stubEnv('NEXT_PUBLIC_HUB_DEMO', 'true');
    vi.resetModules();
    await prepararAutorizacion('editor');
    const falso = await conServicio({ orden: [] });
    await importarRuta();

    const { respuesta, json } = await postear('entregar', {
      material: MATERIAL,
      bytes: PNG_BASE64,
    });
    expect(respuesta.status).toBe(200);
    expect(json.demo).toBe(true);
    expect(json.enlace).toMatch(/^https:\/\/ejemplo\.local\/entrega-demo\/mat-1/);
    expect(falso.subidas).toEqual([]);
    expect(falso.escrituras).toEqual([]);

    // GET en demo devuelve las filas de la memoria demo, sin tocar Supabase.
    const auditoria = await pedirAuditoria();
    expect(auditoria.respuesta.status).toBe(200);
    expect(auditoria.json.eventos).toHaveLength(1);
    expect(auditoria.json.eventos[0]).toMatchObject({
      evento: 'entrega',
      materialId: 'mat-1',
      cliente: 'c2ls',
      persona: 'Ana Editor (ana@equipo.co)',
    });
  });
});

describe('GET /api/material/auditoria', () => {
  const filasAuditoria = [
    {
      id: 'a1',
      at: '2026-11-18T10:00:00.000Z',
      tabla: 'rr_hub_material',
      row_id: 'mat-1',
      despues: { evento: 'subida', materialId: 'mat-1', nombre: 'uno.jpg', cliente: 'c2ls', persona: 'Ana' },
    },
    {
      id: 'a2',
      at: '2026-11-18T11:00:00.000Z',
      tabla: 'rr_hub_material',
      row_id: 'mat-2',
      despues: { evento: 'entrega', materialId: 'mat-2', nombre: 'dos.jpg', cliente: 'mas-marcas', persona: 'Luis' },
    },
  ];

  it('rechaza una lectura anónima en vivo sin escribir', async () => {
    await prepararAutorizacion('editor', null);
    const falso = await conServicio({ auditoria: filasAuditoria });
    await importarRuta();

    const { respuesta, json } = await pedirAuditoria();
    expect(respuesta.status).toBe(401);
    expect(json.error).toMatch(/Entra con el código de tu cliente/);
    expect(falso.escrituras).toEqual([]);
  });

  it('un editor autorizado ve todas las filas de todos los clientes, sin escribir', async () => {
    await prepararAutorizacion('editor');
    const falso = await conServicio({ auditoria: filasAuditoria });
    await importarRuta();

    const { respuesta, json } = await pedirAuditoria();
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get('cache-control')).toBe('no-store');
    expect(json.eventos.map((evento: { materialId: string }) => evento.materialId)).toEqual([
      'mat-1',
      'mat-2',
    ]);
    expect(json.eventos.map((evento: { cliente: string }) => evento.cliente)).toEqual([
      'c2ls',
      'mas-marcas',
    ]);
    expect(falso.escrituras).toEqual([]);
  });

  it('un rol fuera de PUEDE_EDITAR no lee la auditoría de material', async () => {
    await prepararAutorizacion('client_viewer');
    await conServicio({ auditoria: filasAuditoria });
    await importarRuta();

    const { respuesta } = await pedirAuditoria();
    expect(respuesta.status).toBe(403);
  });
});
