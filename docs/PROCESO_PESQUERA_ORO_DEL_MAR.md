# Proceso operativo · Pesquera Oro del Mar

Este documento define el contrato de una ejecución programada: **una sola
idea completa y cargable**. No ejecuta el workflow ni cambia Supabase.

## Cadena de control

```mermaid
flowchart LR
  A[Disparador semanal\nMar 14:00 America/Bogota] --> B[SEO\nInvestigación]
  B --> C{Referencias y hechos\nverificables?}
  C -- No --> X[Detener\nReportar BLOCKED]
  C -- Sí --> D[SEO\nBorrador de una idea]
  D --> E{Crítico Diseño\nAprobación de completitud?}
  E -- No --> F[SEO\nCorregir una vez]
  F --> E
  E -- Sí --> G[Automatización\nPOST /api/ideas]
  G --> H{201 + ficha\ncompleta?}
  H -- No --> Y[No publicar resumen\nReportar FAIL]
  H -- Sí --> I[Automatización\nResumen con ID y evidencia]
```

## Puertas obligatorias

| Nodo | Responsable | Entrada | Control verificable | Entregable |
| --- | --- | --- | --- | --- |
| Disparador | Workflow | Hora programada | Martes 14:00 `America/Bogota`; una ejecución por ventana | `run_id` |
| Investigación | Agente SEO | Brief del cliente | Cada URL responde, es http(s), contiene la pieza o fuente atribuible y la afirmación usada queda citada | 2–5 URLs y matriz hecho→URL |
| Borrador | Agente SEO | Referencias verificadas | Título, objetivo, categoría, descripción, guion, briefs de cámara/talento/edición y CTA no vacíos | Objeto de idea único |
| Crítica | Crítico Diseño | Objeto de idea | Rechaza si falta un campo, si el guion no es ejecutable o si la referencia solo es una URL sin prueba | Dictamen `PASS` o lista de correcciones |
| Carga | Automatización | Dictamen PASS | `POST /api/ideas` devuelve 201; conserva `script` y todas las referencias | `idea.id`, `code`, estado |
| Verificación | Automatización | Respuesta de carga | Consulta la ficha/registro y compara campos enviados; debe existir `v1` del guion | Evidencia de carga |
| Notificación | Automatización | Evidencia de carga | Incluye ID, título, enlaces de referencia y resultado; nunca afirma hechos no verificados | Resumen de ejecución |

## Reglas de rechazo

- URL inaccesible, redirección no relacionada, contenido eliminado o sin atribución: `BLOCKED`; no se sustituye por una referencia inventada.
- Hecho sin cita directa o fuente primaria/atribuble: se elimina del guion o se marca como hipótesis para revisión humana.
- Más de una idea: se rechaza el lote completo antes de llamar a la API; el workflow produce una sola ficha por ejecución.
- Cualquier respuesta distinta de `201`, ausencia de `script_content`/versión `v1`, o discrepancia de campos: `FAIL`; no se envía resumen de éxito.

## Contrato de carga

```json
{
  "project_slug": "<slug-verificado>",
  "title": "…",
  "description": "…",
  "objective": "…",
  "category": "…",
  "reference_urls": ["https://…"],
  "camera_brief": "…",
  "talent_brief": "…",
  "edit_brief": "…",
  "script": "…"
}
```

La automatización debe enviar `x-rr-origen: asistente` y la clave autorizada.
No debe inventar `thumbnail_url` ni asumir que una URL sintácticamente válida
es una fuente verificada: la verificación ocurre antes de la carga.

## Evidencia mínima de QA

1. Ejecución en entorno local o simulada, sin escribir producción.
2. Un solo POST medido con respuesta 201 (cuando exista entorno aislado).
3. Lectura posterior de la ficha: campos, referencias y versión `v1` presentes.
4. Prueba negativa: referencia no verificable bloquea antes del POST.
5. Adjuntar ruta de workflow, salida de pruebas y estado `PASS`, `FAIL` o `BLOCKED`.

## Acceso y exportación de n8n para auditoría (sin ejecutar)

**Estado al 2026-11-24:** este checkout no contiene un export, URL, ID ni
credencial de n8n; tampoco hay historial Git con `n8n`. Por tanto no se puede
certificar que el workflow real haya pasado de diez a una idea por ejecución.

La persona que administra n8n debe entregar uno de estos artefactos de solo
lectura, sin pulsar *Execute*, *Test step*, *Activate* ni *Save*:

| Vía | Responsable | Acción de solo lectura | Entregable verificable |
| --- | --- | --- | --- |
| UI de n8n | Administrador n8n | Abrir el workflow de Pesquera, usar el menú `…` → **Download/Export** y descargar su JSON | Archivo `pesquera-oro-del-mar-n8n.json`, fecha, ID y estado activo/inactivo |
| API de n8n | Administrador n8n | Con una clave de lectura, consultar `GET /api/v1/workflows/{id}` contra la URL autorizada | JSON completo y encabezado/fecha de obtención, sin ejecutar nodos |
| Repositorio de automatización | Dueño del repositorio | Compartir el archivo versionado y su hash de commit | Ruta, commit y JSON/YAML íntegro |

No se deben compartir claves, cookies ni tokens en este documento ni por chat.
El administrador puede guardar el export en la carpeta acordada del proyecto y
compartir únicamente su ruta y hash SHA-256.

### Lista de auditoría del export

| Control | Evidencia que debe existir | Resultado aceptable |
| --- | --- | --- |
| Identidad | `id`, `name`, `active`, zona horaria y trigger | Corresponde inequívocamente a Pesquera y programa martes 14:00 `America/Bogota` |
| Cardinalidad | Nodo posterior al generador y cuerpo del POST | Exactamente un objeto de idea; no hay lote, split ni bucle que escriba más de una |
| Datos mínimos | Mapeo de `title`, `description`, `objective`, `category`, referencias, tres briefs y `script` | Todos los campos llegan a `/api/ideas` |
| Verificación de fuentes | Nodos de comprobación y ramas de error | Cada hecho se asocia a URL verificable; un fallo termina en `BLOCKED` antes del POST |
| Autorización | Referencia a credencial por nombre, no su valor | Credencial autorizada para el destino correcto, sin secreto expuesto |
| Resultado | Manejo de respuesta HTTP y registro | Solo `201` permite el resumen; otro código queda `FAIL` con evidencia |

La auditoría termina en `PASS` únicamente cuando el export permite comprobar
todas las filas. Sin ese artefacto el estado sigue siendo `BLOCKED`, no
“pendiente de confirmar”.
