# Variables de entorno del Content Hub

> `.env*` está en `.gitignore` (línea 34), **incluido `.env.example`**. Eso
> significa que este fichero NO sale del repositorio: nadie más —ni otro
> clon, ni otro portátil— sabe qué variables existen. Por eso la lista vive
> aquí, en un markdown que sí se versiona.

## `HUB_CATALOGO_VISIBLE`

**Qué decide:** qué clientes aparecen en la portada, en el selector y en el
menú.

**Valor actual:** `wundeer,candilejas`

**Por qué existe (Santiago, 2026-10-04):** «solo quiero que dejes a wundeer y
candilejas».

MEDIDO en la base:

```
boga       0 piezas   sin access_code
satiro     0 piezas   sin access_code
```

Los dos salían como tarjetas con 0 piezas: se veían, se pulsaban y no abrían
nada. Un cliente que no se puede abrir no es una opción, es un error de
pantalla.

**Lo que NO hace:** no borra nada. Las ideas, los anuncios y la trazabilidad de
esos clientes siguen en la base, intactos. Solo se apartan de la pantalla.

**Cómo se revierte:** vaciar la variable. La guarda en `data.ts` es
`CATALOGO_VISIBLE.length === 0 ? todosLosProyectos : filtrados`, así que sin
valor se ven todos.

**Por qué tiene guarda:** sin ella, la lista vacía deja la portada respondiendo
200 con «Todavía no hay clientes» mientras los cuatro están dados de alta. Ya
pasó el 2026-10-02, MEDIDO en producción. El filtro falla hacia «que se vea de
más», nunca hacia «que no se vea nada»: un cliente escondido sin querer deja de
existir para quien debería verlo.

**Por qué del entorno y no una constante en el código:** antes existía
`CLIENTES_CONOCIDOS = ['wundeer', 'candilejas']` escrita a mano, y por eso Boga
y Satiro salían con candado. Exponer un cliente nuevo tenía que ser abrir el
fichero. Ya había fallado una vez.

**Dónde se aplica:** `getClientesDeLaPersona` en `src/lib/data.ts`, sobre el
catálogo, antes de decidir qué cliente queda abierto y cuál cerrado.

## Dónde se define en cada entorno

| Entorno | Dónde | Estado |
|---|---|---|
| local | `rr-content-hub/.env.local` | puesta |
| Vercel | Project Settings → Environment Variables | **hay que ponerla** |
| `.env.example` | el repo | no sale: está en `.gitignore` |

## El resto de las variables

Siguen igual y ninguna se documenta aquí porque ninguna contiene un valor que
se pueda leer del repo: viven todas en el panel de Vercel y en `.env.local`.
Las que se usan:

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
NEXT_PUBLIC_SITE_URL
NEXT_PUBLIC_AUTH_ENABLED
NEXT_PUBLIC_STORAGE_BUCKET
HUB_CATALOGO_VISIBLE
```

Cualquier valor sensible se representa como `[REDACTED]`.
