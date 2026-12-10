# Estrategia de Five · preparación de producción
El mapa de fases 1 y 2 usa una sesión de Supabase Auth verificada y la fila de acceso de la marca. No usa los perfiles ficticios de Preview ni la sesión histórica del selector. El área antigua permanece mientras el piloto esté apagado. En el mapa piloto, las cifras de RR se filtran en la base y la API, y la edición de cliente no puede archivar una rama con pruebas privadas registradas. No se precargan resultados ficticios.
 
Antes de activar:
1. Añadir únicamente la URL exacta de regreso de Google, sin reemplazar otras URLs. RR cuenta con edición dentro de Estrategia; los clientes solo en las marcas asignadas.
2. Comprobar el proyecto de Supabase por ID y aplicar solo los cuatro cambios aditivos en este orden: `relations`, `tree`, `canvas`, `phase_two`. Esquema de fases 1 y 2, sin rellenar datos ni agregar enlaces a Piezas. Registrar su aplicación.
3. Habilitar `HUB_STRATEGY_ENABLED=1` y `HUB_STRATEGY_SCOPE=all` en Five, no en otros proyectos. Enviar el enlace exacto de Estrategia y verificar con cuenta autorizada que el guardado se conserva.
4. Comprobar sesión anónima, cuenta inactiva, cliente autorizado, RR autorizado y una cuenta de otra marca. No ampliar a otras marcas hasta que estos puntos estén verificados.
 
Retirar el indicador o volver al despliegue estable si hay problemas. No borrar las tablas ni los datos al revertir.
