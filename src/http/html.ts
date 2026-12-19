/** Trecho de HTML já seguro. Só `html` e `raw` o produzem. */
export class Html {
  readonly value: string;

  constructor(value: string) {
    this.value = value;
  }

  toString(): string {
    return this.value;
  }
}

export type HtmlValue = Html | string | number | null | undefined | false | readonly HtmlValue[];

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function render(value: HtmlValue): string {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof Html) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  return String(value).replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char);
}

/** Template que escapa toda interpolação. `null`, `undefined` e `false` somem. */
export function html(strings: TemplateStringsArray, ...values: HtmlValue[]): Html {
  let result = strings[0] ?? '';
  values.forEach((value, index) => {
    result += render(value) + (strings[index + 1] ?? '');
  });
  return new Html(result);
}

/** Insere texto sem escapar. Nunca use com dado vindo de fora. */
export function raw(value: string): Html {
  return new Html(value);
}
