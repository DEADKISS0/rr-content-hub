"""Pruebas enfocadas del cargador de referencias de MÁS MARCAS."""

import importlib.util
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
RUTA = RAIZ / "scripts" / "cargar-referencias-mas-marcas.py"
especificacion = importlib.util.spec_from_file_location("cargar_referencias_mas_marcas", RUTA)
modulo = importlib.util.module_from_spec(especificacion)
especificacion.loader.exec_module(modulo)

URLS = [
    "https://www.tiktok.com/@palorosas.t",
    "https://www.tiktok.com/@benedicta_tienda/video/7597515283573525780",
    "https://www.instagram.com/reel/DKIuHovMoEg/",
    "https://www.tiktok.com/@dra.elbachimarro/video/7664795334333238549",
    "https://www.youtube.com/watch?v=3PYtK5EwoIA",
    "https://www.tiktok.com/@magnocosmetics",
    "https://www.instagram.com/blush_maquillaje/",
    "https://www.tiktok.com/@harumiglobal",
    "https://www.tiktok.com/@mileyramoshair",
    "https://www.tiktok.com/@byfuturecosmetics",
    "https://www.youtube.com/watch?v=qZtRDtElHtM",
    "https://www.youtube.com/watch?v=4jdvxJH1jyw",
]


class CargadorMasMarcasTest(unittest.TestCase):
    def setUp(self):
        self.datos = modulo.leer_payload()
        self.refs = self.datos["referencias"]

    def test_payload_tiene_las_12_urls_del_corte(self):
        self.assertEqual([r["url"] for r in self.refs], URLS)
        self.assertEqual([r["indice"] for r in self.refs], list(range(1, 13)))

    def test_el_plan_no_toca_otros_clientes(self):
        sql = modulo.sql_plan(self.refs) + modulo.sql_aplicar(self.refs) + modulo.sql_verificar(self.refs)
        for slug in ("wundeer", "candilejas", "boga", "satiro"):
            self.assertNotIn(slug, sql.lower())
        self.assertIn("'mas-marcas'", sql)

    def test_el_sql_respeta_dedupe_voting_y_una_referencia(self):
        plan = modulo.sql_plan(self.refs)
        aplicar = modulo.sql_aplicar(self.refs)
        verificar = modulo.sql_verificar(self.refs)
        for url in URLS:
            self.assertEqual(plan.count(url), 1, f"URL duplicada en el plan: {url}")
        self.assertEqual(plan.count("not exists"), 2)
        self.assertIn("status = 'voting'", verificar)
        self.assertIn("'voting', 'normal'", aplicar)
        self.assertIn("jsonb_build_array(n.url)", aplicar)
        self.assertIn("on conflict do nothing", aplicar)
        self.assertIn("automation_batch_key", aplicar)

    def test_literal_escapa_comillas(self):
        self.assertEqual(modulo.literal("O'Reilly"), "'O''Reilly'")

    def test_los_lotes_respetan_el_check_0_a_9(self):
        indices = [modulo.lote_de(i)[1] for i in range(1, 13)]
        self.assertEqual(indices, list(range(10)) + [0, 1])
        self.assertTrue(all(0 <= i <= 9 for i in indices))


if __name__ == "__main__":
    unittest.main()
