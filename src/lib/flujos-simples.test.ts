import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allowedTransitions, ROLE_KEYS, STATUS_ORDER, type RoleKey } from '@/lib/flow';
import { BOARD_COLUMNS } from '@/lib/queues';
import { posicionDeColumna, proximoPaso } from '@/lib/flujos-simples';

/**
 * Dos mejoras de LECTURA del flujo (spec S4): el encabezado de columnas del
 * tablero dice cuántas columnas hay de verdad, y cada tarjeta muestra un único
 * «PRÓXIMO PASO» derivado del motor.
 *
 * El riesgo de las dos es el mismo: un número o un texto escrito a mano que se
 * separa de la fuente. `/04` con cinco columnas es exactamente ese fallo. Por
 * eso el próximo paso NO se calcula en el componente: sale de un helper puro
 * que pregunta a `allowedTransitions(role, status)`, la misma autoridad que
 * pinta los botones de la ficha y que valida la transición en la API.
 */

const RAIZ = join(__dirname, '..', '..');
const leer = (rel: string) => readFileSync(join(RAIZ, rel), 'utf8');
/**
 * El código sin comentarios, como en `board-drag.test.ts`: lo que se fija es
 * lo que el tablero PIDE y PINTA, no lo que su historia cuenta en un comentario
 * (acá mismo se explica que antes decía `/ 04`).
 */
const mapa = () =>
  leer('src/components/project-map.tsx')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

describe('el próximo paso sale del motor de flujo, uno solo', () => {
  it('devuelve la primera acción que el motor permite a ese rol', () => {
    // `internal_review` ofrece dos salidas al equipo (votación o ir directo al
    // cliente). Se muestra UNA: la primera del motor, en el orden en que el
    // motor las escribe. Inventar un orden propio sería una segunda tabla.
    const enRevision = 'internal_review';
    const aVotacion = 'voting';
    expect(proximoPaso('owner', enRevision)).toEqual({ to: aVotacion, label: 'ABRIR VOTACIÓN' });
    // Si hay dos y se devolvieran las dos, la tarjeta tendría dos «PRÓXIMO
    // PASO» y volvería a duplicar los botones.
    expect(allowedTransitions('owner', enRevision).length).toBeGreaterThan(1);
  });

  it('quien decide es el rol, no el estado', () => {
    // `pending_approval` es del cliente: el equipo no ve un paso ahí, y el
    // visitante de solo lectura tampoco. Es el mismo `role` que llega del
    // servidor, no uno elegido en el navegador.
    const alCliente = 'pending_approval';
    const aprobada = 'approved';
    expect(proximoPaso('client_approver', alCliente)).toEqual({ to: aprobada, label: 'APROBAR IDEA' });
    expect(proximoPaso('client_viewer', alCliente)).toBeNull();
    expect(proximoPaso('editor', alCliente)).toBeNull();
  });

  it('sin movimiento válido devuelve null, no un texto de relleno', () => {
    // La tarjeta no muestra nada: un «PRÓXIMO PASO: esperando» sería inventar
    // un estado que el motor no tiene.
    const cerrada = 'closed';
    const publicada = 'published';
    expect(proximoPaso('owner', cerrada)).toBeNull();
    expect(proximoPaso('client_viewer', publicada)).toBeNull();
    // Un rol que no existe en `flow.ts` (cookie vieja, errata) no mueve nada.
    expect(proximoPaso('robot', cerrada)).toBeNull();
    // Y un estado que ya no está en la tabla de transiciones no rompe el
    // render: devuelve null, como `destinoDelDrop`.
    expect(proximoPaso('owner', 'estado-que-ya-no-existe')).toBeNull();
  });

  it('para todo rol y todo estado es UNA de las transiciones permitidas', () => {
    // Aserto de propiedad, sin listas escritas a mano: si el helper inventara
    // un texto, o eligiera una transición que el rol no tiene, esto lo corta.
    for (const role of ROLE_KEYS) {
      for (const status of STATUS_ORDER) {
        const paso = proximoPaso(role, status);
        const permitidas = allowedTransitions(role as RoleKey, status);
        if (!permitidas.length) {
          expect(paso, `${role} en ${status}`).toBeNull();
          continue;
        }
        // La forma que ve la tarjeta: destino y etiqueta, sin la nota interna.
        expect(paso, `${role} en ${status}`).toEqual({ to: permitidas[0].to, label: permitidas[0].label });
      }
    }
  });
});

describe('el encabezado de columnas cuenta las columnas que se pintan', () => {
  it('la posición se arma con el total que recibe, sin números fijos', () => {
    // La forma que tenía el tablero: `/ 04` escrito a mano con cinco columnas
    // derivadas de `BOARD_COLUMNS`. Con el total como argumento no hay forma
    // de volver a desincronizarse.
    expect(posicionDeColumna(0, BOARD_COLUMNS.length)).toBe('01 / 05');
    expect(posicionDeColumna(2, 4)).toBe('03 / 04');
    expect(posicionDeColumna(0, 1)).toBe('01 / 01');
  });

  it('el tablero imprime esa posición y ya no escribe `/ 04`', () => {
    const fuente = mapa();
    expect(fuente).toMatch(/posicionDeColumna\(/);
    // El `/ 04` fijo es el fallo que este test fija: con cinco columnas
    // decía cuatro, y con el filtro de una sola fase seguía diciendo cuatro.
    expect(fuente).not.toMatch(/\/\s*04/);
    // El total tiene que ser el de las columnas RENDERIZADAS: con una fase
    // filtrada se pinta una columna y el encabezado dice «/ 01».
    expect(fuente).toMatch(/columnas\.length/);
  });
});

describe('cada tarjeta muestra un único PRÓXIMO PASO', () => {
  it('lo pide al helper y no lo calcula en el componente', () => {
    const fuente = mapa();
    // Una sola llamada: una tarjeta, un bloque.
    expect(fuente.match(/proximoPaso\(/g)?.length).toBe(1);
    // La etiqueta aparece una sola vez en todo el archivo.
    expect(fuente.match(/PRÓXIMO PASO/g)?.length).toBe(1);
    // Y la regla NO se duplica acá: el componente no habla con el motor.
    expect(fuente).not.toMatch(/allowedTransitions/);
    // Se pinta la etiqueta que devolvió el motor, no un texto propio.
    expect(fuente).toMatch(/\{paso\.label\}/);
    // Sin transición válida no hay bloque: `null` no pinta nada.
    expect(fuente).toMatch(/\{paso && \(/);
  });

  it('sigue leyendo el estado de la tarjeta, que es el real u optimista', () => {
    // `idea.status` es el del override optimista del tablero: si el próximo
    // paso se calculara con otro estado, diría una acción que ya no aplica.
    const fuente = mapa();
    expect(fuente).toMatch(/proximoPaso\(activeRole, idea\.status\)/);
  });
});

describe('lo que ya funcionaba sigue igual', () => {
  it('el agarre táctil conserva votos, enlaces y alternativa por botón', () => {
    const fuente = mapa();
    expect(fuente).toMatch(/onPointerDown=/);
    expect(fuente).toMatch(/<button[\s\S]{0,300}onClick=\{\(\) => void movePiece\(/);
    expect(fuente).toMatch(/contenedorClase="relative z-10"/);
    expect(fuente).toMatch(/href=\{`\/\$\{projectSlug\}\/ideas\/\$\{idea\.id\}`\}/);
    // El próximo paso es LECTURA, no una acción más: si fuera un botón
    // repetiría los que ya están.
    expect(fuente).not.toMatch(/<button[^>]{0,200}paso\./);
  });
});
