/** N'accepte qu'un chemin interne : bloque `//evil.com` et `https://…` (redirection ouverte). */
export function safeRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')
    ? value
    : undefined;
}
