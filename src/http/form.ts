/**
 * Lê um campo de texto do corpo. Campo ausente, repetido ou de outro tipo vira
 * texto vazio. Remove o caractere nulo, que o PostgreSQL não aceita.
 */
export function formField(body: unknown, name: string): string {
  if (typeof body !== 'object' || body === null) return '';
  const value = (body as Record<string, unknown>)[name];
  return typeof value === 'string' ? value.replaceAll('\0', '') : '';
}
