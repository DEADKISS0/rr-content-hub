/**
 * Datos de máquina en palabras de persona.
 *
 * Santiago, 2026-12-14: la trazabilidad mostraba «2026-12-14T04:52:11.000Z ·
 * santiago@…» y etiquetas entre corchetes. Eso es el registro crudo de la base,
 * no algo que se lea. Estas dos funciones son puras y no tocan el dato guardado:
 * solo cambian cómo se pinta.
 */
const FORMATO = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota',
});

/** «14 dic, 5:05 a. m.» Si no es una fecha válida, devuelve el texto tal cual. */
export function fechaHumana(valor: string | null | undefined): string {
  if (!valor) return '';
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return valor;
  return FORMATO.format(d);
}

/**
 * Quién hizo algo, sin correos. `actor_label` llega como «correo · Rol» o solo
 * el correo: se queda la parte antes de la arroba, con mayúscula, y el rol.
 */
export function actorHumano(valor: string | null | undefined): string {
  if (!valor) return 'Alguien del equipo';
  return valor
    .split(' · ')
    .map((parte) => {
      const t = parte.trim();
      if (!t.includes('@')) return t;
      const usuario = t.split('@')[0].replace(/[0-9._-]+/g, ' ').trim();
      return usuario ? usuario.charAt(0).toUpperCase() + usuario.slice(1) : 'Alguien del equipo';
    })
    .filter(Boolean)
    .join(' · ');
}
