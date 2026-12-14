/**
 * Google Picker y Google Identity Services, desde el navegador.
 *
 * Todo lo que necesita el DOM vive aquí, y no en `src/lib/drive.ts`, que es
 * lógica pura y se puede probar en Node.
 *
 * POR QUÉ EL TOKEN SE PIDE EN EL NAVEGADOR Y NO EN EL SERVIDOR
 *
 * El alcance es `drive.file`: la persona da permiso sobre los archivos que
 * el hub cree o que ella elija. Para pedirlo hace falta que Google le muestre
 * la pantalla de consentimiento, y esa pantalla solo se puede abrir en el
 * navegador de la persona. El token que vuelve se queda en memoria, en el
 * navegador, y se manda en la cabecera `Authorization` de cada llamada al
 * proxy del hub. El hub NO lo guarda: no hay token en la base, ni en una
 * cookie, ni en un archivo.
 *
 * NUNCA se borra un archivo de Drive ni se cambian sus permisos: este módulo
 * solo pide lectura de lo elegido y permiso para crear archivos nuevos.
 */

import { SCOPE_DRIVE_FILE, URL_SCRIPT_GSI, URL_SCRIPT_PICKER, idDriveValido } from '@/lib/drive';

type GoogleWindow = Window & {
  google?: {
    picker?: any;
    accounts?: any;
  };
};

/**
 * Carga un script una sola vez.
 * Si ya está, se resuelve de inmediato: dos veces el mismo script en la
 * página hace que el Picker se abra dos veces.
 */
function cargarScript(src: string, id: string): Promise<void> {
  if (typeof document === 'undefined') return Promise.reject(new Error('No hay navegador.'));
  const existente = document.getElementById(id) as HTMLScriptElement | null;
  if (existente) {
    if (existente.dataset.cargado === '1') return Promise.resolve();
    return new Promise((resolver, rechazar) => {
      existente.addEventListener('load', () => resolver(), { once: true });
      existente.addEventListener('error', () => rechazar(new Error(`No se pudo cargar ${src}`)), { once: true });
    });
  }
  return new Promise((resolver, rechazar) => {
    const script = document.createElement('script');
    script.id = id;
    script.src = src;
    script.async = true;
    script.defer = true;
    script.addEventListener(
      'load',
      () => {
        script.dataset.cargado = '1';
        resolver();
      },
      { once: true },
    );
    script.addEventListener('error', () => rechazar(new Error(`No se pudo cargar ${src}`)), { once: true });
    document.head.appendChild(script);
  });
}

export function cargarScriptPicker(): Promise<void> {
  return cargarScript(URL_SCRIPT_PICKER, 'rr-hub-google-picker');
}

export function cargarScriptGsi(): Promise<void> {
  return cargarScript(URL_SCRIPT_GSI, 'rr-hub-google-gsi');
}

/**
 * Pide un token con el alcance `drive.file`.
 *
 * `prompt: ''` hace que Google NO muestre el selector de cuenta: la persona
 * ya tiene una sesión de Google abierta y el consentimiento es el que se pide.
 * La cuenta que Google use es la suya; el hub no la elige.
 */
export async function pedirTokenDrive(clientId: string): Promise<string> {
  await cargarScriptGsi();
  const ventana = window as GoogleWindow;
  const cuentas = ventana.google?.accounts;
  if (!cuentas?.oauth2?.initTokenClient) {
    throw new Error('Google no cargó el módulo de identidad. Revisa la llave y el identificador del cliente OAuth.');
  }
  return new Promise((resolver, rechazar) => {
    const cliente = cuentas.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE_DRIVE_FILE,
      callback: (respuesta: { access_token?: string; error?: string }) => {
        if (respuesta.error || !respuesta.access_token) {
          rechazar(new Error(respuesta.error ?? 'No se consiguió permiso para Drive.'));
          return;
        }
        resolver(respuesta.access_token);
      },
    });
    cliente.requestAccessToken({ prompt: '' });
  });
}

export type CarpetaElegida = { id: string; nombre: string };

/**
 * Las carpetas de EJEMPLO que sirve el hub sin credenciales de Google.
 *
 * `material-demo.ts` las nombra con el prefijo `demo-` justamente para que se
 * puedan distinguir de un id real de Drive. Se reconoce por el prefijo y no
 * importando la lista de fixtures a este módulo: el panel es un componente de
 * cliente, y meterle los archivos de ejemplo al bundle por una comparación de
 * cadena no tiene sentido.
 */
const PREFIJO_DEMO = 'demo-';

/** ¿Este texto es un id de carpeta de ejemplo y no una carpeta real? */
function esCarpetaDemo(id: string): boolean {
  return id.startsWith(PREFIJO_DEMO);
}

/**
 * El id de Drive de una carpeta REAL, o `null`.
 *
 * Se valida porque el id va a parar a una URL y a la consulta del Picker: uno
 * con comillas o espacios armaría otra ruta. Y se descartan las carpetas de
 * ejemplo, porque un fixture presentado como carpeta del cliente es una
 * mentira en pantalla: el cliente no tiene carpeta todavía.
 */
export function idRealDeDrive(id: unknown): string | null {
  if (typeof id !== 'string') return null;
  const limpio = id.trim();
  if (!limpio || esCarpetaDemo(limpio) || !idDriveValido(limpio)) return null;
  return limpio;
}

/** Una carpeta real con su enlace: el único caso en el que la UI enseña un link. */
export type CarpetaVinculada = {
  tipo: 'carpeta' | 'shared-drive';
  id: string;
  url: string;
};

/**
 * La carpeta del cliente según lo que la base guarda.
 *
 * La carpeta propia gana sobre la unidad compartida: la unidad es el contenedor
 * y la carpeta es el sitio donde está el material del cliente, así que enlazar
 * el contenedor cuando hay carpeta enseña un sitio menos útil. Sin ninguna de
 * las dos, devuelve `null` y la pantalla dice «sin carpeta asignada» en vez de
 * armar un enlace a la nada.
 */
export function carpetaDelCliente(
  drive: { drive_folder_id?: string | null; drive_shared_drive_id?: string | null } | null | undefined,
): CarpetaVinculada | null {
  const carpeta = idRealDeDrive(drive?.drive_folder_id);
  if (carpeta) return { tipo: 'carpeta', id: carpeta, url: `https://drive.google.com/drive/folders/${carpeta}` };
  const shared = idRealDeDrive(drive?.drive_shared_drive_id);
  if (shared) return { tipo: 'shared-drive', id: shared, url: `https://drive.google.com/drive/folders/${shared}` };
  return null;
}

/** La carpeta con la que el Picker abre, o `null` para la raíz. Sale de `carpetaDelCliente`:
 *  un cliente vinculado solo por la unidad compartida también abre el Picker ahí (R4-001). */
export function carpetaPadreDelPicker(
  drive: { drive_folder_id?: string | null; drive_shared_drive_id?: string | null } | null | undefined,
): string | null {
  return carpetaDelCliente(drive)?.id ?? null;
}

/**
 * Abre el Google Picker para elegir UNA CARPETA.
 *
 * `setSelectFolderEnabled(true)` + `setIncludeFolders(true)` es lo que hace
 * que se puedan elegir carpetas y no solo archivos. `setOAuthToken` conecta el
 * picker con el token `drive.file`, así que el Picker solo ve lo que la
 * persona autorizó: no se le enseña el Drive entero.
 *
 * `carpetaPadreId` (Fase 1) abre el Picker DENTRO de la carpeta del cliente en
 * vez de en la raíz del Drive de la persona. Es una ayuda, no un permiso: el
 * alcance sigue siendo `drive.file`, así que el Picker muestra lo que la
 * persona ya autorizó y nada más. Si el id no viene, o no es un id real de
 * Drive, el Picker se abre como siempre: en la raíz.
 */
export async function abrirPickerCarpeta({
  apiKey,
  token,
  titulo = 'Elige la carpeta de Drive',
  carpetaPadreId = null,
}: {
  apiKey: string;
  token: string;
  titulo?: string;
  carpetaPadreId?: string | null;
}): Promise<CarpetaElegida | null> {
  await cargarScriptPicker();
  const ventana = window as GoogleWindow;
  const picker = ventana.google?.picker;
  if (!picker) throw new Error('El Google Picker no cargó.');

  return new Promise((resolver) => {
    const vista = new picker.DocsView(picker.DocsView.ViewId.FOLDERS)
      .setIncludeFolders(true)
      .setSelectFolderEnabled(true)
      .addScope(SCOPE_DRIVE_FILE);

    const padre = idRealDeDrive(carpetaPadreId);
    if (padre) vista.setParent(padre);

    const constructor = new picker.PickerBuilder()
      .addView(vista)
      .setOAuthToken(token)
      .setDeveloperKey(apiKey)
      .setTitle(titulo)
      .setCallback((datos: { action: string; docs?: { id: string; name?: string }[] }) => {
        if (datos.action === picker.Action.PICKED && datos.docs?.[0]?.id) {
          resolver({ id: datos.docs[0].id, nombre: datos.docs[0].name ?? 'Carpeta' });
          return;
        }
        if (datos.action === picker.Action.CANCEL) {
          resolver(null);
          return;
        }
        // `Action.DOCS` y compañía: no pasó nada.
        resolver(null);
      })
      .build();

    constructor.setVisible(true);
  });
}
