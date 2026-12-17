import { describe, expect, it } from 'vitest';
import { safeRedirect } from './safe-redirect';

describe('safeRedirect (pas de redirection ouverte)', () => {
  it('garde un chemin interne', () => {
    expect(safeRedirect('/invoices?status=draft')).toBe('/invoices?status=draft');
  });
  it.each(['//evil.test', 'https://evil.test', '/\\evil.test', 'javascript:alert(1)', 42, null])(
    'refuse %s',
    (value) => {
      expect(safeRedirect(value)).toBeUndefined();
    },
  );
});
