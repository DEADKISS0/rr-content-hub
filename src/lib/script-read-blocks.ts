export type ScriptReadBlock = { heading: string | null; text: string };

const SCENE = /^(?:#{1,4}\s+)?(?:(?:bloque|escena|toma|plano|secci[oó]n)[ \t]+\d+[\p{L}]?(?:[ \t]*[.:—–-][ \t]*.*|[ \t]+.*)?|(?:\[\s*)?\d{1,2}:\d{2}\s*(?:[–—-]\s*\d{1,2}:\d{2})?(?:\s*\])?(?:[ \t]+.*)?|(?:gancho|hook|desarrollo|cierre|llamada a la acci[oó]n|cta)\s*[:—–-]?\s*)$/iu;

const TIMED_LINE = /^((?:\d{1,2}:)?\d{1,2}\s*[–—-]\s*(?:\d{1,2}:)?\d{1,2})\s*\|\s*(.*)$/u;
const NOTES = /^((?:rodaje|alternativa|posproducci[oó]n)\s*:)\s*(.*)$/iu;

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
    } else if (SCENE.test(line.trim())) {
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
