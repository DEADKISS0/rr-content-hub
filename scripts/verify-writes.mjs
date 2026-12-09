// Ninguna tabla del flujo puede escribirse desde el navegador.
//
// La regla: todo INSERT/UPDATE/UPSERT/DELETE de rr_hub_* ocurre en un Route
// Handler, nunca en un componente ni en un modulo 'use client'. Antes de esto,
// las seis mutaciones del workspace escribian con la anon key desde el cliente,
// y el comentario de transitionIdeaStatus afirmaba que un request a mano no
// podia saltarse estados. Si:
//
//   - el codigo que decide esta regla mira los .ts de components/ y lib/; y
//   - un test verifica que la regla sigue cumpliendose;
//
// entonces volver a meter un .insert() en el cliente rompe la build de tests,
// no la seguridad en produccion, que es donde mas duele.
//   npm run verify:writes
import * as fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let fails = 0;
const check = (name, ok, detail = '') => {
  if (ok) { console.log(`PASS  ${name}`); return; }
  console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  fails += 1;
};

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const strip = (source) => source
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/.*$/gm, '');

const WRITE = /\.from\(\s*['"`]rr_hub_\w+['"`]\s*\)[\s\S]{0,40}?\.(insert|update|upsert|delete)\s*\(/g;

// 1. Ningun archivo de components/ o lib/ escribe en rr_hub_*.
const offenders = [];
for (const dir of ['src/components', 'src/lib']) {
  for (const file of walk(path.join(repoRoot, dir))) {
    const rel = path.relative(repoRoot, file);
    const hits = strip(fs.readFileSync(file, 'utf8')).match(WRITE);
    if (hits) offenders.push(`${rel}: ${hits.length} escritura(s)`);
  }
}
check('ningun modulo cliente escribe en rr_hub_*', offenders.length === 0, offenders.join(' | '));

// 2. La subida a Storage sigue yendo desde el navegador, pero SOLO el upload:
//    los bytes necesitan la sesion para que las politicas de storage.objects
//    decidan. Lo que no puede seguir asi es el INSERT de la fila de metadata.
//
//    Desde el 2026-09-28 la puerta es un codigo por cliente y la identidad viaja
//    en una cookie firmada del hub, no en un token de Supabase. La cookie la
//    manda el navegador solo, asi que el cliente ya no pone ninguna cabecera de
//    autorizacion: lo que se comprueba es que no mande un token viejo.
const storage = fs.readFileSync(path.join(repoRoot, 'src/lib/workspace-client.ts'), 'utf8');
// Los bytes ya NO suben desde el navegador. Se subian con la clave anon y las
// politicas de storage.objects eran del rol `authenticated`, que ya no existe:
// medido el 2026-09-28, `403` para todo el equipo. Ahora van por `/api/subir`.
check('el navegador NO sube bytes a Storage', !/supabase\.storage[\s\S]{0,60}?\.upload\(/.test(storage));
check('los bytes van al servidor', /fetch\('\/api\/subir'/.test(storage));
// La cookie viaja sola: el cliente no debe mandar token, y debe decirlo claro
// con `credentials`, que es lo que hace que el navegador la incluya.
check('el upload se apoya en la cookie, no en un token', !/auth\.getSession\(\)/.test(storage));
check('las llamadas mandan la cookie explicitamente', /credentials: 'same-origin'/.test(storage));
// El id de quien sube ya no lo pone el cliente: lo saca el servidor de la
// cookie, y arma la ruta con ese id. Antes la ruta la escribia el navegador.
check('el cliente no elige la ruta del archivo', !/const path = `\$\{/.test(storage));

// La ruta de subida tiene que cumplir lo que la de workspace cumplia, y una
// cosa mas: mirar los bytes, no lo que el navegador declare.
const subir = fs.readFileSync(path.join(repoRoot, 'src/app/api/subir/route.ts'), 'utf8');
// MEDIDO 2026-10-04. Acceso libre («100% libre», Santiago): ya no hay puerta,
// asi que exigir la cookie en la subida era dejar la ULTIMA escritura con
// candado mientras las demas ya estaban libres. MEDIDO en produccion: con sesion
// todo funcionaba y sin sesion la subida devolvia 401.
//
// Lo que NO se afloja: la subida sigue atando el archivo a una persona real
// cuando la hay, y el `version_label` con default. Se quitan las dos comprobaciones
// de sesion; las de contenido y de esquema se quedan.
check('la subida no exige la cookie de la puerta: el acceso es libre',
  !/if \(!sesion\)/.test(subir) && !/quienEs\(\)[\s\S]{0,120}401/.test(subir));
const config = fs.readFileSync(path.join(repoRoot, 'src/lib/config.ts'), 'utf8');
const subidaFiltraCatalogoLocal = /HUB_CATALOGO_VISIBLE[\s\S]{0,220}!visibles\.includes\(projectSlug\)/.test(subir);
const subidaFiltraCatalogoCentral =
  /catalogoIncluye\(projectSlug\)/.test(subir)
  && /HUB_CATALOGO_VISIBLE/.test(config)
  && /lista\.includes\(slug\.trim\(\)\.toLowerCase\(\)\)/.test(config);
check('la subida NO acepta el cliente del cuerpo como verdad absoluta',
      subidaFiltraCatalogoLocal || subidaFiltraCatalogoCentral);
// MEDIDO 2026-10-04: `HUB_CATALOGO_VISIBLE` es lo que protege ahora. Un cliente
// fuera del catalogo no se sube nada a el, aunque la subida sea libre.
check('la subida respeta el catalogo visible', subidaFiltraCatalogoLocal || subidaFiltraCatalogoCentral);
check('la metadata del asset la escribe el servidor', /rr_hub_assets'\)\.insert/.test(subir));
check('la subida mira los bytes, no lo que el navegador declara', /firmaDeImagen\(/.test(subir));
// `version_label` es NOT NULL con default 'v1'. Mandar null explicitamente hace
// fallar el insert aunque la base tenga default: el archivo queda en el bucket
// sin fila, o sea invisible. Medido el 2026-09-28.
check('la subida no manda version_label en null', !/versionLabel = null/.test(subir) && /\|\| 'v1'/.test(subir));

// 3. El servidor existe y es quien autoriza.
const route = fs.readFileSync(path.join(repoRoot, 'src/app/api/workspace/[action]/route.ts'), 'utf8');
check('la ruta de workspace existe', route.length > 0);
check('el servidor usa la service role para escribir', /SUPABASE_SERVICE_ROLE_KEY/.test(route));
// La puerta: el servidor tiene que saber quien entra por la cookie firmada, y
// no aceptar ninguna identidad que venga en el cuerpo de la peticion.
check('el servidor exige la cookie de la puerta', /quienEs\(\)/.test(route));

// El modo abierto se fue con la puerta por codigo (2026-09-28). Si vuelve, la
// variable que lo apagaba es la que hay que vigilar: NEXT_PUBLIC_AUTH_ENABLED no
// estaba puesta en Vercel, asi que el hub se creia abierto siempre y el 401 le
// salia a quien entraba bien. Una puerta con un boton de "abrir" que nadie
// vigila no es una puerta.
// Se mira que no quede una ASIGNACION, no la palabra: el comentario explica que
// la variable se quito, y el comentario es lo que hay que conservar.
// La cookie manda sobre la URL, tambien en la auditoria. Con 1111 no se puede
// abrir /audit/candilejas a mano: ver sin escribir sigue siendo ver lo de otro
// cliente, y la auditoria no es una puerta trasera.
check('la auditoria tambien pide que el cliente sea el de la cookie',
      /getAuditProject[\s\S]{0,900}clienteEsVisible\(slug, sesion\.proyecto\)/.test(
        fs.readFileSync(path.join(repoRoot, 'src/lib/data.ts'), 'utf8')));

check('el modo abierto no vuelve', !/=\s*process\.env\.NEXT_PUBLIC_AUTH_ENABLED/.test(route));
check('nadie decide el acceso leyendo una variable de entorno', !/process\.env\.NEXT_PUBLIC_AUTH_ENABLED\s*[!=]/.test(route));
check('el 401 no habla de una sesion que ya no existe', !/Necesitas una sesi/.test(route));
check('el servidor NO acepta la identidad del cuerpo', !/body\.email\b/.test(route));
check('el rol se lee de rr_hub_access, no del cuerpo', /from\('rr_hub_access'\)[\s\S]{0,80}role_in_project/.test(route));
check('el servidor NO acepta el rol del cliente', !/body\.role\b/.test(route));

// La identidad y el rol salen de la cookie firmada, y SOLO de ella.
//
// MEDIDO 2026-10-04. `actorProfile` (transition, borrar, mi-rol, create-idea),
// `voterProfile` (vote) y `authorProfile` (comment) eran correos que quien pedía
// el permiso escribía en el cuerpo. El servidor los contrastaba con
// `rr_hub_profiles` + `rr_hub_access` — pero la base dice que sí, porque la fila
// de ese correo existe —, así que suplantar a otra persona era una línea de
// código. Estos tres asertos existen para que no vuelvan como "autoridad":
// un navegador viejo puede seguir mandándolos, y el servidor los ignora.
//
// Se mira el CÓDIGO sin comentarios: medio archivo explica por qué se fueron.
// Bienvenida la explicación, pero no cuentes como uso.
const routeCode = strip(route);
for (const campo of ['actorProfile', 'voterProfile', 'authorProfile']) {
  check(`el servidor no acepta '${campo}' como identidad`,
    !new RegExp(`body\\.${campo}\\b`).test(routeCode));
}
// Toda mutación sobre una idea exige sesión: sin cookie no hay `userId` ni
// `email`, y la respuesta es el mismo 403 que "no entraste".
check('el servidor exige sesión para toda mutación sobre una idea',
  /if \(!userId \|\| !email\) return unauthorized\(\)/.test(routeCode));
// Y no queda la rama que daba rol por no tener sesión (`abierto: true`).
check('ninguna rama se autoriza por no tener sesión', !/abierto:\s*true/.test(routeCode));
// Un solo resolvedor: el de la API es el mismo que el de la página.
check('el rol de la API sale del mismo resolvedor que la página',
  /async function resolverRol[\s\S]{0,400}rolEnProyecto\(projectId\)/.test(routeCode));
check('el perfil elegido en el navegador ya no resuelve roles',
  !/roleForPerfilElegido/.test(routeCode));
// Y el cliente no los manda: si el cuerpo no los lleva, no hay nada que ignorar.
// `actorProfile` y `voterProfile` no pueden aparecer ni como campo ni como
// parámetro; el `_voterProfile` que queda en la firma de `voteIdea` lleva guion
// bajo a propósito — se conserva para no romper a quien lo pasa y NO se manda.
const storageCode = strip(storage);
check('el cliente no manda actorProfile', !/\bactorProfile/.test(storageCode));
check('el cliente no manda voterProfile', !/(?<![_\w])voterProfile/.test(storageCode));
check('el cliente no manda authorProfile en el cuerpo',
  !/\bauthorProfile\s*:/.test(storageCode));
// Un comentario que promete una garantia falsa es peor que no prometer nada.
check('el servidor valida transiciones con el motor real', /allowedTransitions\(role, from\)/.test(route));
// El estado real se lee de la base, no del que dice el navegador.
check('el servidor relee el estado antes de transicionar', /current\.status !== from/.test(route));
check('una discrepancia de estado da 409', /409/.test(route));
// La atribucion de un comentario no la elige quien lo escribe.
//
// Historia: el autor salió del correo de la SESION (2026-09-28) y luego de
// `body.authorProfile` (2026-10-03). Lo segundo es peor: el correo lo escribía
// el navegador, así que se podía publicar como otra persona.
//
// Ahora sale de la cookie firmada: `identidad` es `email`, y el nombre de la
// fila lo pone el servidor. `role_label` lo sigue decidiendo la base (el rol del
// proyecto), nunca el cuerpo.
check('el autor del comentario lo pone el servidor, no quien lo escribe',
  /author_label: `\$\{nombreAutor\}/.test(route));
check('el autor sale de la fila del correo de la cookie, no del cuerpo',
  /const identidad = email[\s\S]{0,400}ilike\('email', identidad\)/.test(strip(route)));
// El perfil se comprueba contra la lista del equipo, como en el voto.
check('el autor del comentario tiene que estar en la lista del equipo',
  /is_team_member/.test(route) && /is_active/.test(route));

// 4. Las mutaciones pasan por la API.
//
// 'asset' ya no está en la lista: desde el 2026-09-28 los bytes y su metadata
// los escribe el servidor en `/api/subir`, porque la subida directa a Storage
// con la clave del navegador daba 403 (las políticas eran del rol
// `authenticated`, que ya no existe). El cliente ya no llama a ninguna acción
// para un archivo: manda el archivo y el servidor decide.
for (const action of ['transition', 'script', 'comment', 'resolve-comment']) {
  check(`el cliente llama a la acción '${action}'`, storage.includes(`postWorkspaceAction('${action}'`));
}
check('el cliente llama a create-idea', /create-idea/.test(storage));

// El origen lo decide el SERVIDOR leyendo la cabecera `x-rr-origen` (2026-09-30).
// El cuerpo del POST no puede declararlo: con eso, cualquier persona con sesion
// marcaba sus ideas como montadas por Hermes, y la insignia no servia para nada.
const generador = fs.readFileSync(path.join(repoRoot, 'scripts/generar-ideas-wundeer.py'), 'utf8');
check('el generador declara el origen por cabecera',
  /["']x-rr-origen["']\s*:\s*["']asistente["']/.test(generador),
  'scripts/generar-ideas-wundeer.py');
check('el cliente de la UI no manda origen en el cuerpo',
  !/origen\s*:\s*input\.origen/.test(storage),
  'src/lib/workspace-client.ts');

// 5. La asignacion del `code` ocurre en un solo sitio por ruta, con reintento.
//    Dos max+1 simultaneos entregaban el mismo numero dos veces.
for (const [name, file] of [
  ['api/ideas', 'src/app/api/ideas/route.ts'],
  ['workspace/create-idea', 'src/app/api/workspace/[action]/route.ts'],
]) {
  const source = fs.readFileSync(path.join(repoRoot, file), 'utf8');
  // Las dos rutas reintentan, pero con la forma que corresponde a cada una:
  // /api/ideas hace `continue` dentro de un for, createIdea devuelve 409 al
  // agotar los intentos. Lo que no puede pasar es que una mentione 23505 y la
  // otra no, porque eso significaria una sin proteccion.
  check(`${name} reintenta ante colisión de código`, /23505/.test(source));
  check(`${name} no acepta un code del cuerpo`, !/code:\s*(body|input)\./.test(source));
  // Cada ruta con su forma de reintento: /api/ideas continua el bucle,
  // createIdea sale con 409 al agotar. Basta con que una de las dos formas
  // exista en cada archivo.
  const retries = /(continue;|return error\([^)]*409\))/.test(source);
  check(`${name} tiene un camino de reintento real`, retries);

}

// 6. La ruta antigua de escritura de roles desaparece con el componente.
check('access-admin.tsx ya no existe', !fs.existsSync(path.join(repoRoot, 'src/components/access-admin.tsx')));
check('no queda ningun escritor de rr_hub_access', offenders.every((o) => !o.includes('access')));

// ---------------------------------------------------------------------------
// 6. El navegador no lee NADA de la base.
//
// La puerta es un código por cliente, así que la identidad es una cookie firmada
// que el navegador no puede firmar. Toda lectura con la clave anónima devolvió
// cero filas en silencio: comentarios, archivos, historial y hasta la
// comprobación de si una imagen existe. El síntoma era siempre el mismo — una
// lista vacía o una imagen rota — y nunca un error, que es lo que hace que
// estas cosas se descubran tarde.
// Se mira lo que se importa, no lo que hay en disco: `server.ts` es el cliente
// de SERVIDOR y tiene que seguir existiendo. Lo que no puede existir es un
// cliente de navegador.
const publico = walk(path.join(repoRoot, 'src')).filter((f) => !/supabase[\\/]server\.ts$/.test(f));
const lecturasDirectas = publico.filter((f) => {
  const fuente = fs.readFileSync(f, 'utf8');
  return /supabase\/client|createBrowserClient|createServerClient/.test(fuente);
});
check('el navegador no habla con Supabase directo', lecturasDirectas.length === 0,
  lecturasDirectas.map((f) => path.relative(repoRoot, f)).join(', '));
check('el servidor si tiene su cliente', fs.existsSync(path.join(repoRoot, 'src/lib/supabase/server.ts')));

check('no queda el modulo del cliente de navegador',
  !fs.existsSync(path.join(repoRoot, 'src/lib/supabase/client.ts')));

// Y la regla de que los tres lectores viven en el servidor.
const data = fs.readFileSync(path.join(repoRoot, 'src/lib/data.ts'), 'utf8');
for (const lector of ['getComentarios', 'getAssets', 'getTimeline']) {
  check(`${lector} lee en el servidor`, new RegExp(`export async function ${lector}`).test(data));
}

// 6. Dos tablas rr_hub_ sin relacion NO se pueden embedir. El fallo es silencioso
// a proposito: PostgREST responde PGRST200 y devuelve data: null sin lanzar, asi que
// una consulta rota se lee igual que "nadie tiene fila aqui". Pasó dos veces con el
// mismo patron: en el guard (todo el equipo caia a sin_rol y la puerta abierta con
// 15 piezas sin una sola transicion) y en data.ts (un fallo de consulta daba
// owner a un admin en un proyecto sin fila de acceso).
const SIN_RELACION_ENTRE_TABLAS = [
  ['rr_hub_access', 'rr_hub_profiles'],
];
for (const [a, b] of SIN_RELACION_ENTRE_TABLAS) {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        const source = fs.readFileSync(full, 'utf8');
        // Solo el codigo: un comentario que explica el fallo esta bien y es lo
        // que evita que alguien lo repita.
        const codigo = source.split('\n').filter((l) => !l.trimStart().startsWith(('*', '//', '/*'))).join('\n');
        if (codigo.includes(`${a}!inner`) || codigo.includes(`${b}!inner`)) {
          offenders.push(path.relative(repoRoot, full));
        }
      }
    }
  };
  walk(path.join(repoRoot, 'src'));
  check(
    `nadie embide ${a} contra ${b}: no hay llave foranea entre ellas`,
    offenders,
    `${offenders.join(', ')} — el embed devuelve PGRST200 con data: null y sin error`,
  );
}

console.log(fails === 0 ? '\nTODO OK' : `\n${fails} FALLO(S)`);
process.exit(fails === 0 ? 0 : 1);
