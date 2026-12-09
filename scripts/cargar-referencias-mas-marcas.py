#!/usr/bin/env python3
"""Carga las 12 referencias de MÁS MARCAS como ideas internas en votación.

Uso:
    python3 scripts/cargar-referencias-mas-marcas.py            # solo informa
    python3 scripts/cargar-referencias-mas-marcas.py --aplicar  # escribe y verifica

La fuente es `odd/mas-marcas-referencias/payload.json`, derivado del documento
`REFERENTES_VIDEO.md` (corte 2026-12-09). Cada URL es una idea distinta, con
una sola referencia, en `voting`. La carga se limita al proyecto `mas-marcas`,
omite URLs ya presentes en ese proyecto y es idempotente por lote.
"""

import json
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PAYLOAD = RAIZ / "odd" / "mas-marcas-referencias" / "payload.json"
PROYECTO_REF = "ntgtvtzbjwotuwkiflar"
SLUG = "mas-marcas"
BATCH = "mas-marcas-referentes-2026-12-09"
BATCH_2 = BATCH + "-b"
CAMPOS_PAYLOAD = ("indice", "titulo", "descripcion", "objetivo", "categoria", "plataforma", "url")
CAMPOS_SQL = CAMPOS_PAYLOAD + ("lote", "indice_lote")


def literal(valor):
    """Literal SQL de texto; la consulta va como argumento, nunca por shell."""
    return "'" + str(valor).replace("'", "''") + "'"


def lote_de(indice):
    """El CHECK de la tabla permite índices 0..9; 12 caben en dos lotes."""
    if indice <= 10:
        return BATCH, indice - 1
    return BATCH_2, indice - 11


def leer_payload():
    datos = json.loads(PAYLOAD.read_text(encoding="utf-8"))
    if datos.get("slug") != SLUG or datos.get("batch_key") != BATCH:
        raise SystemExit("El payload no apunta a mas-marcas / al lote esperado.")
    refs = datos.get("referencias", [])
    if len(refs) != 12:
        raise SystemExit(f"El payload tiene {len(refs)} referencias; se esperaban 12.")
    if [r.get("indice") for r in refs] != list(range(1, 13)):
        raise SystemExit("Los índices del payload deben ser 1..12, sin huecos.")
    urls = [r.get("url", "") for r in refs]
    if len(set(urls)) != 12 or not all(u.startswith("https://") for u in urls):
        raise SystemExit("Las 12 URLs deben ser únicas y HTTPS.")
    for ref in refs:
        if any(not ref.get(campo) for campo in CAMPOS_PAYLOAD):
            raise SystemExit(f"Referencia {ref.get('indice')} incompleta.")
    return datos


def sql(query):
    resultado = subprocess.run(
        [
            "supabase", "db", "query",
            "--linked", "--project-ref", PROYECTO_REF,
            "--output-format", "json", query,
        ],
        cwd=RAIZ,
        capture_output=True,
        text=True,
        timeout=90,
    )
    salida = resultado.stdout.strip()
    inicio = salida.find("{")
    if resultado.returncode or inicio < 0:
        detalle = salida[:500] if inicio >= 0 else (resultado.stderr or salida).strip()[:500]
        raise SystemExit(f"SQL falló: {detalle}")
    datos, _ = json.JSONDecoder().raw_decode(salida[inicio:])
    if isinstance(datos, dict) and datos.get("_tag") == "Error":
        raise SystemExit(f"SQL falló: {datos.get('error')}")
    return datos.get("rows", datos)


def filas_valores(refs):
    filas = []
    for ref in refs:
        lote, indice_lote = lote_de(ref["indice"])
        valores = {**ref, "lote": lote, "indice_lote": indice_lote}
        filas.append(
            "(" + ", ".join(
                str(valores[c]) if c in ("indice", "indice_lote") else literal(valores[c])
                for c in CAMPOS_SQL
            ) + ")"
        )
    return ",\n    ".join(filas)


def ctes(refs):
    return f"""
with proyecto as (
  select id from rr_hub_projects where slug = {literal(SLUG)}
),
existente as (
  select distinct u.url
  from rr_hub_ideas i
  cross join lateral jsonb_array_elements_text(i.reference_urls) as u(url)
  where i.project_id = (select id from proyecto)
),
entradas({", ".join(CAMPOS_SQL)}) as (
  values
    {filas_valores(refs)}
),
base as (
  select coalesce(max(replace(code, 'O', '')::int), 0) as ultimo
  from rr_hub_ideas i
  where i.project_id = (select id from proyecto)
    and i.content_type = 'organic'
    and i.code ~ '^O[0-9]+$'
),
nuevas as (
  select e.*, b.ultimo + row_number() over (order by e.indice) as numero
  from entradas e
  cross join base b
  where not exists (select 1 from existente x where x.url = e.url)
    and not exists (
      select 1 from rr_hub_ideas i
      where i.project_id = (select id from proyecto)
        and i.automation_batch_key = e.lote
        and i.automation_batch_index = e.indice_lote
    )
)
"""


def sql_plan(refs):
    return ctes(refs) + """
select count(*)::int as a_insertar,
       coalesce(string_agg('O' || numero::text, ', ' order by indice), '') as codigos
from nuevas;
"""


def sql_aplicar(refs):
    return ctes(refs).rstrip() + ",\n" + """
insertadas as (
  insert into rr_hub_ideas (
    project_id, code, title, description, objective, content_type, category,
    origen, status, priority, reference_urls, automation_batch_key,
    automation_batch_index
  )
  select (select id from proyecto),
         'O' || n.numero::text,
         n.titulo, n.descripcion, n.objetivo,
         'organic', n.categoria, 'asistente', 'voting', 'normal',
         jsonb_build_array(n.url),
         n.lote, n.indice_lote
  from nuevas n
  on conflict do nothing
  returning id, automation_batch_key as lote, automation_batch_index as indice_lote,
          reference_urls->>0 as url
),
eventos as (
  insert into rr_hub_events (idea_id, from_status, to_status, comment, actor_label)
  select i.id, null, 'voting',
         'Referencia de video verificada: ' || n.plataforma || ' · ' || n.url,
         'importador · referentes video 2026-12-09'
  from insertadas i
  join nuevas n on n.lote = i.lote and n.indice_lote = i.indice_lote
)
select count(*)::int as insertadas from insertadas;
"""


def sql_verificar(refs):
    return f"""
with proyecto as (
  select id from rr_hub_projects where slug = {literal(SLUG)}
),
entradas({", ".join(CAMPOS_SQL)}) as (
  values
    {filas_valores(refs)}
)
select
  (select count(*)::int from rr_hub_projects where slug = {literal(SLUG)}) as proyectos,
  (select count(*)::int from rr_hub_ideas
     where project_id = (select id from proyecto)) as ideas,
  (select count(*)::int from rr_hub_ideas
     where project_id = (select id from proyecto) and status = 'voting') as voting,
  (select count(*)::int from rr_hub_ideas
     where project_id = (select id from proyecto)
       and automation_batch_key in ({literal(BATCH)}, {literal(BATCH_2)})) as lote,
  (select count(*)::int from (
     select distinct u.url
     from rr_hub_ideas i
     cross join lateral jsonb_array_elements_text(i.reference_urls) as u(url)
     where i.project_id = (select id from proyecto)
   ) u) as urls_unicas,
  (select count(*)::int from rr_hub_ideas i
     cross join lateral jsonb_array_elements_text(i.reference_urls) as u(url)
     where i.project_id = (select id from proyecto)
       and not exists (select 1 from entradas e where e.url = u.url)) as fuera_de_lista,
  (select count(*)::int from rr_hub_events e
     join rr_hub_ideas i on i.id = e.idea_id
     where i.project_id = (select id from proyecto)
       and i.automation_batch_key in ({literal(BATCH)}, {literal(BATCH_2)})
       and e.to_status = 'voting') as eventos;
"""


def resumen_clientes():
    filas = sql("""
      select p.slug, count(i.id)::int as ideas
      from rr_hub_projects p
      left join rr_hub_ideas i on i.project_id = p.id
      group by p.slug order by p.slug
    """)
    return {fila["slug"]: fila["ideas"] for fila in filas}


def main():
    aplicar = "--aplicar" in sys.argv[1:]
    datos = leer_payload()
    refs = datos["referencias"]

    proyectos = sql(f"select count(*)::int as n from rr_hub_projects where slug = {literal(SLUG)}")
    if proyectos[0]["n"] != 1:
        raise SystemExit(f"Se esperaba un proyecto '{SLUG}'; hay {proyectos[0]['n']}.")

    antes = resumen_clientes()
    plan = sql(sql_plan(refs))[0]
    print(f"Proyecto: {SLUG} · ideas antes: {antes.get(SLUG, 0)} · a insertar: {plan['a_insertar']}")
    if plan["codigos"]:
        print(f"Códigos previstos: {plan['codigos']}")

    if not aplicar:
        print("Nada escrito. Para cargar y verificar: --aplicar")
        return

    if plan["a_insertar"]:
        escritas = sql(sql_aplicar(refs))[0]["insertadas"]
        print(f"Ideas insertadas: {escritas}")

    verificacion = sql(sql_verificar(refs))[0]
    despues = resumen_clientes()
    otros_antes = {k: v for k, v in antes.items() if k != SLUG}
    otros_despues = {k: v for k, v in despues.items() if k != SLUG}
    esperado = {
        "proyectos": 1,
        "ideas": 12,
        "voting": 12,
        "lote": 12,
        "urls_unicas": 12,
        "fuera_de_lista": 0,
        "eventos": 12,
    }
    print("Verificación:")
    print(json.dumps(verificacion, ensure_ascii=False, indent=2))
    print(f"Otros clientes sin cambios: {otros_antes == otros_despues}")

    fallos = [k for k, v in esperado.items() if verificacion.get(k) != v]
    if otros_antes != otros_despues:
        fallos.append("otros_clientes")
    if fallos:
        raise SystemExit("VERIFICACIÓN FALLÓ: " + ", ".join(fallos))
    print("VERIFICACIÓN OK: 12 referencias en voting, solo en mas-marcas.")


if __name__ == "__main__":
    main()
