# Estrategia Five: fases de implementación y verificación

1. **Árbol editable para una marca.** Dentro de Estrategia: segmento al detal o al por mayor → dolor → idea. Cambiar estado, editar y quitar cualquier fila (con confirmación) y guardar por revisión. La marca de prueba inicia con una plantilla editable cargada a la misma base, no escrita en el navegador. Si se quitan todos los datos, se puede cargar una plantilla de nuevo o crear un segmento.
2. **Asistente y pruebas.** Añadir el progreso de cinco pasos sobre los datos de fase 1, y las pruebas y métricas internas de RR.
3. **Mapa y kanban.** React Flow y Dagre sobre los mismos registros, sin duplicar el estado ni crear otra página.
4. **Integraciones.** Conversión idempotente en una pieza existente del flujo RR, indicadores de estrategia en Tablero y agenda/calendario en Plan.

La base relacional se instala con `20261210_hub_strategy_relations.sql` y el árbol con `20261210_hub_strategy_tree.sql`. Ambas son aditivas en las bases sin el esquema previo. El árbol conserva el borrador por marca, archiva al quitar y registra el actor y la revisión. El cliente con permiso y RR pueden coeditar su marca. No se modifica la navegación ni la pantalla de aprobaciones.

El enlace de revisión debe abrir `/pesquera-estrategia-qa/estrategia` en un preview del proyecto Five. Las variables `HUB_FIVE_STRATEGY_QA*` solo tienen objetivo Preview y solo esta compilación las utiliza; nunca se comparte ni se registra un secreto. El runtime falla cerrado si la base no es la de pruebas. Las rutas de publicación y de integraciones no funcionan en ese preview. No introducir datos reales en la marca ficticia. Probar dos sesiones y una recarga antes de enviar el enlace. Producción requiere aprobación posterior.
