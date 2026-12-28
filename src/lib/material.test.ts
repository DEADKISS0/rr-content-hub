import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  MAX_BYTES_ENTREGA_BASE64,
  decodificarEntregaBase64,
  eventoRegistrable,
  payloadDeEvento,
  validarCuentaGoogle,
  validarMetaMaterial,
} from './material-server';

/**
 * Reglas puras del material (S4/S5).
 *
 * La ruta es la única que escribe en `rr_hub_audit_log`; aquí se prueban las
 * decisiones que se pueden medir sin red ni base: qué evento se registra, qué
 * metadata es válida, que el cliente canónico salga de la sesión y que ni el
 * token ni los bytes entren en el payload de auditoría.
 */

describe('eventoRegistrable', () => {
  it('solo acepta subida y registro', () => {
    expect(eventoRegistrable('subida')).toBe('subida');
    expect(eventoRegistrable('registro')).toBe('registro');
    for (const invalido of ['entrega', 'SUBIDA', '', null, undefined, 3, {}]) {
      expect(eventoRegistrable(invalido), String(invalido)).toBeNull();
    }
  });
});

describe('validarMetaMaterial', () => {
  const sesion = 'c2ls';
  const material = {
    id: 'mat-1',
    nombre: 'c2ls_pieza_2026-11-18.jpg',
    mimeType: 'image/png',
    cliente: 'c2ls',
    detalle: 'subida de prueba',
  };

  it('acepta metadata acotada y deriva el cliente de la sesión', () => {
    expect(validarMetaMaterial(material, sesion)).toEqual({
      ok: true,
      meta: {
        id: 'mat-1',
        nombre: 'c2ls_pieza_2026-11-18.jpg',
        mimeType: null,
        cliente: 'c2ls',
        detalle: 'subida de prueba',
      },
    });

    // El panel puede mandar el cliente en null cuando el nombre no lo dice:
    // el cliente autoritativo sigue siendo el de la cookie.
    const sinCliente = validarMetaMaterial({ ...material, cliente: null, detalle: null }, sesion);
    expect(sinCliente.ok && sinCliente.meta.cliente).toBe('c2ls');
  });

  it('rechaza metadata faltante o fuera de límites', () => {
    for (const malo of [
      null,
      undefined,
      [],
      {},
      { ...material, id: '' },
      { ...material, id: 'x'.repeat(65) },
      { ...material, nombre: '   ' },
      { ...material, nombre: 'x'.repeat(201) },
      { ...material, cliente: 123 },
      { ...material, cliente: 'x'.repeat(81) },
      { ...material, detalle: 'x'.repeat(501) },
    ]) {
      const resultado = validarMetaMaterial(malo, sesion);
      expect(resultado.ok, JSON.stringify(malo)).toBe(false);
    }
  });

  it('rechaza un cliente distinto al de la sesión con 403', () => {
    const resultado = validarMetaMaterial({ ...material, cliente: 'mas-marcas' }, sesion);
    expect(resultado).toEqual({
      ok: false,
      status: 403,
      error: 'Ese material es de otro cliente. Entra con su código.',
    });
  });

  it('para entrega exige un tipo de imagen permitido', () => {
    const sinMime = validarMetaMaterial({ ...material, mimeType: '' }, sesion, { requiereMime: true });
    expect(sinMime.ok).toBe(false);
    expect(!sinMime.ok && sinMime.status).toBe(400);

    const video = validarMetaMaterial({ ...material, mimeType: 'video/mp4' }, sesion, { requiereMime: true });
    expect(video.ok).toBe(false);
    expect(!video.ok && video.status).toBe(415);

    const imagen = validarMetaMaterial({ ...material, mimeType: 'IMAGE/PNG' }, sesion, { requiereMime: true });
    expect(imagen.ok && imagen.meta.mimeType).toBe('image/png');
  });
});

describe('validarCuentaGoogle', () => {
  it('acepta vacío o una cuenta acotada como metadata', () => {
    expect(validarCuentaGoogle(undefined)).toEqual({ ok: true, valor: null });
    expect(validarCuentaGoogle(null)).toEqual({ ok: true, valor: null });
    expect(validarCuentaGoogle('   ')).toEqual({ ok: true, valor: null });
    expect(validarCuentaGoogle(' persona@ejemplo.com ')).toEqual({
      ok: true,
      valor: 'persona@ejemplo.com',
    });
  });

  it('rechaza cuentas no textuales o demasiado largas', () => {
    expect(validarCuentaGoogle({}).ok).toBe(false);
    expect(validarCuentaGoogle('x'.repeat(201)).ok).toBe(false);
  });
});

describe('decodificarEntregaBase64', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');

  it('devuelve los bytes de una imagen', () => {
    const resultado = decodificarEntregaBase64(png);
    expect(resultado.ok).toBe(true);
    expect(resultado.ok && Buffer.from(resultado.bytes).subarray(0, 4).toString('hex')).toBe('89504e47');
  });

  it('rechaza vacío y valores que no son texto', () => {
    for (const vacio of ['', null, undefined, 42, {}]) {
      const resultado = decodificarEntregaBase64(vacio);
      expect(resultado.ok).toBe(false);
      expect(!resultado.ok && resultado.status).toBe(400);
    }
    expect(MAX_BYTES_ENTREGA_BASE64).toBeGreaterThan(50 * 1024 * 1024);
  });
});

describe('payloadDeEvento', () => {
  it('solo guarda los campos del evento: nunca token ni bytes', () => {
    const entrada = {
      evento: 'subida' as const,
      materialId: 'mat-1',
      nombre: 'pieza.jpg',
      cliente: 'c2ls',
      persona: 'Ana (ana@equipo.co)',
      cuentaGoogle: 'ana@gmail.com',
      detalle: 'ok',
      token: 'token-secreto',
      bytes: 'U0VDUkVU',
    };
    const payload = payloadDeEvento(entrada as never);
    const serializado = JSON.stringify(payload);
    expect(serializado).not.toContain('token-secreto');
    expect(serializado).not.toContain('U0VDUkVU');
    expect(payload).toEqual({
      tabla: 'rr_hub_material',
      op: 'INSERT',
      row_id: 'mat-1',
      antes: null,
      despues: {
        evento: 'subida',
        materialId: 'mat-1',
        nombre: 'pieza.jpg',
        cliente: 'c2ls',
        persona: 'Ana (ana@equipo.co)',
        cuentaGoogle: 'ana@gmail.com',
        detalle: 'ok',
      },
    });
  });
});

describe('contrato del panel', () => {
  it('deja de ignorar el error del servidor cuando falla registrar', () => {
    const panel = readFileSync(join(process.cwd(), 'src/components/material-panel.tsx'), 'utf8');
    const llamadas = [...panel.matchAll(/fetch\('\/api\/material\/registrar'/g)];
    expect(llamadas.length).toBe(2);
    for (const llamada of llamadas) {
      const bloque = panel.slice(llamada.index, llamada.index + 450);
      expect(bloque).toMatch(/if \(!respuestaRegistro\.ok\)/);
      expect(bloque).toContain('setError(');
    }
  });
});
