export type ScriptReadBlock = { heading: string | null; text: string };

const SCENE = /^(?:#{1,4}\s+)?(?:(?:bloque|escena|toma|plano|secci[oó]n)[ \t]+\d+[\p{L}]?(?:[ \t]*[.:—–-][ \t]*.*|[ \t]+.*)?|(?:\[\s*)?\d{1,2}:\d{2}\s*(?:[–—-]\s*\d{1,2}:\d{2})?(?:\s*\])?(?:[ \t]+.*)?|(?:gancho|hook|desarrollo|cierre|llamada a la acci[oó]n|cta)\s*[:—–-]?\s*)$/iu;

const TIMED_LINE = /^((?:\d{1,2}:)?\d{1,2}\s*[–—-]\s*(?:\d{1,2}:)?\d{1,2})\s*\|\s*(.*)$/u;
const PLAN_NAMES = '(?:plan de (?:producci[oó]n|rodaje)|producci[oó]n(?:,\\s*locaci[oó]n\\s+y\\s+reparto)?|rodaje|locaci[oó]n|ubicaci[oó]n|casting|reparto|talento|postproducci[oó]n|posproducci[oó]n|edici[oó]n|alternativa(?:\\s+(?:de\\s+)?ia)?|ia(?:\\s*\\/\\s*alternativa)?|inteligencia artificial)';
const NOTES = new RegExp('^(?:#{1,4}\\s+)?(' + PLAN_NAMES + '\\s*:)\\s*(.*)$', 'iu');
const SECTION_HEADING = new RegExp('^(?:#{1,4}\\s+)?' + PLAN_NAMES + '$', 'iu');
const INLINE_TRACK = /\s+(?=(?:c[aá]mara|visual|audio|voz(?: en off)?|locuci[oó]n|pregunta|texto en pantalla|sfx)\s*:)/giu;

export function scriptBlockType(heading: string | null): 'scene' | 'plan' | 'intro' {
  if (!heading) return 'intro';
  return SECTION_HEADING.test(heading.replace(/:\s*$/, '')) ? 'plan' : 'scene';
}

export function scriptTrackLines(text: string, scene: boolean): string[] {
  return text.split('\n').flatMap(line => scene ? line.split(INLINE_TRACK) : [line]);
}

export function scriptReadBlocks(value: string): ScriptReadBlock[] {
  const result: ScriptReadBlock[] = [];
  let heading: string | null = null;
  let lines: string[] = [];
  const flush = () => {
    const text = lines.join('\n').trim();
    if (heading || text) result.push({ heading, text });
  };
  for (const line of value.replace(/\r\n?/g, '\n').split('\n')) {
    const inline = line.trim().match(TIMED_LINE) ?? line.trim().match(NOTES);
    if (inline) {
      flush();
      heading = inline[1];
      lines = inline[2] ? [inline[2]] : [];
    } else if (SCENE.test(line.trim()) || SECTION_HEADING.test(line.trim())) {
      flush();
      heading = line.trim();
      lines = [];
    } else {
      lines.push(line);
    }
  }
  flush();
  return result;
}

/** Solo enlaces directos a una sección de un Google Doc; esto no concede acceso. */
export function scriptDriveReference(value: string): { text: string; url: string | null } {
  let url: string | null = null;
  const body: string[] = [];
  for (const line of value.replace(/\r\n?/g, '\n').split('\n')) {
    const candidate = line.match(/^\s*Referencia de guion:\s*(https:\/\/docs\.google\.com\/document\/d\/[A-Za-z0-9_-]+\/edit#heading=h\.[A-Za-z0-9_-]+)\s*$/iu);
    if (candidate && !url) {
      url = candidate[1];
    } else {
      body.push(line);
    }
  }
  return { text: url ? body.join('\n') : value, url };
}
