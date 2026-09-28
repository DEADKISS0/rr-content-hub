"""Carga anuncios de ejemplo en la biblioteca, para probarla de verdad.

Uso: seed-biblioteca.py [--wipe]

Por que existe: una biblioteca vacía no se puede probar. Los cuatro anuncios
son de las marcas y campañas que RR Aliados maneja de verdad, con links
publicos de ejemplo, y NO SIMULAN resultados: las cifras de `metrics_note` van
marcadas como de ejemplo para que nadie las tome por un dato medido.

Se puede volver a ejecutar: el `upsert` es por `name` dentro del proyecto, y el
nombre es lo unico que una persona reconoceria como "el mismo anuncio".
"""

import json
import pathlib
import sys
import urllib.error
import urllib.request

REF = "ntgtvtzbjwotuwkiflar"
MCP_TOKEN = pathlib.Path.home() / ".hermes/mcp-tokens/supabase.json"

ANUNCIOS = [
    {
        "name": "Navidad 2026 · Balota",
        "platform": "Instagram",
        "format": "REEL",
        "external_url": "https://www.instagram.com/reel/EjemploNavidad2026/",
        "cover_url": None,
        "objective": "Vender la colección de fin de año mostrando la textura del tejido en movimiento.",
        "copy_text": "Navidad que se lleva puesto. Tejido que abraza.",
        "brand": "B.U.C.M.",
        "audience": "Mujeres 25-40 · Medellín y Bogotá",
        "metrics_note": "Ejemplo de ficha, sin cifras reales. La ROAS se carga cuando exista el reporte de la campaña.",
        "active": True,
    },
    {
        "name": "Rebajas 2026 · Video 15s",
        "platform": "TikTok",
        "format": "VIDEO",
        "external_url": "https://www.tiktok.com/@ejemplo/video/EjemploRebajas2026/",
        "cover_url": None,
        "objective": "Bajar el costo de adquisición con un video corto de precio y cierre directo.",
        "copy_text": "Rebajas hasta el 40%. Sin preguntas.",
        "brand": "M.A.T",
        "audience": "Jóvenes 18-30",
        "metrics_note": "Ejemplo de ficha, sin cifras reales.",
        "active": True,
    },
    {
        "name": "Día de la madre · Ramo",
        "platform": "Facebook",
        "format": "CARRUSEL",
        "external_url": "https://www.facebook.com/ejemplo/posts/EjemploMadre2026",
        "cover_url": None,
        "objective": "Sustentar el posicionamiento de ramo con un carrusel de proceso, no de producto.",
        "copy_text": "Un ramo que dura más que la fecha.",
        "brand": "Seasonal",
        "audience": "Mujeres 30-50",
        "metrics_note": "Ejemplo de ficha, sin cifras reales.",
        "active": True,
    },
    {
        "name": "Campaign 2025 · Legacy (no vigente)",
        "platform": "Instagram",
        "format": "FOTO",
        "external_url": "https://www.instagram.com/p/EjemploLegacy2025/",
        "cover_url": None,
        "objective": "Archivo de la campaña de 2025, conservada como referencia de tono.",
        "copy_text": None,
        "brand": "B.U.C.M.",
        "audience": None,
        "metrics_note": "Ejemplo de ficha, sin cifras reales.",
        # No vigente a propósito: sirve para comprobar que la biblioteca avisa
        # en vez de esconderlo. Un histórico que desaparece no es un histórico.
        "active": False,
    },
]


def management(query: str) -> str:
    tok = json.loads(MCP_TOKEN.read_text())["access_token"]
    req = urllib.request.Request(
        f"https://api.supabase.com/v1/projects/{REF}/database/query",
        data=json.dumps({"query": query}).encode(),
        method="POST",
        headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        return resp.read().decode()


def esc(valor) -> str:
    if valor is None:
        return "null"
    return "'" + str(valor).replace("'", "''") + "'"


def main() -> int:
    if "--wipe" in sys.argv:
        print("borrados:", management("delete from public.rr_hub_ad_library;"))

    proyecto = json.loads(management(
        "select id, slug from public.rr_hub_projects where slug = 'wundeer';"
    ))
    if not proyecto:
        print("no existe el proyecto wundeer")
        return 1
    pid = proyecto[0]["id"]
    print(f"proyecto wundeer = {pid}\n")

    for a in ANUNCIOS:
        cols = ["project_id", "name", "platform", "format", "external_url", "cover_url",
                "objective", "copy_text", "brand", "audience", "metrics_note", "active"]
        vals = [f"'{pid}'"] + [
            esc(a["name"]), esc(a["platform"]), esc(a["format"]),
            esc(a["external_url"]), esc(a["cover_url"]), esc(a["objective"]),
            esc(a["copy_text"]), esc(a["brand"]), esc(a["audience"]),
            esc(a["metrics_note"]), "true" if a["active"] else "false",
        ]
        sql = (
            f"insert into public.rr_hub_ad_library ({', '.join(cols)}) "
            f"values ({', '.join(vals)}) "
            f"on conflict do nothing returning name;"
        )
        # `on conflict do nothing` no protege sin un indice unico: se limpia
        # antes lo que hubiera con ese nombre, para que el script sea
        # reejecutable y no acumule duplicados en cada corrida.
        management(
            f"delete from public.rr_hub_ad_library "
            f"where project_id = '{pid}' and name = {esc(a['name'])};"
        )
        res = management(sql)
        print(f"  {a['name']:<38} {'vigente' if a['active'] else 'NO VIGENTE'}  {res}")

    print("\nVERIFICACION en la base:")
    print(management(
        f"select name, platform, format, active, "
        f"(external_url like 'http%') as con_link "
        f"from public.rr_hub_ad_library order by active desc, name;"
    ))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
