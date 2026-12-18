import { describe, expect, it } from 'vitest';
import { resolveApiUrl } from './api-url';

const page = (hostname: string) => ({ hostname, origin: `https://${hostname}` });
const online = { dev: false, platformDomain: 'tupleo-demo.pages.dev' };

describe('adresse de l’API', () => {
  it('relais : chaque espace appelle sa propre origine', () => {
    const configured = 'https://tupleo-demo.pages.dev/api/v1/';
    expect(resolveApiUrl(configured, page('tupleo-demo.pages.dev'), online)).toBe(
      'https://tupleo-demo.pages.dev/api/v1',
    );
    expect(resolveApiUrl(configured, page('epikbrand.tupleo-demo.pages.dev'), online)).toBe(
      'https://epikbrand.tupleo-demo.pages.dev/api/v1',
    );
  });
  it('API sur son propre domaine : adresse configurée', () => {
    expect(
      resolveApiUrl('https://api.tupleo.app/api/v1', page('epikbrand.tupleo.app'), {
        dev: false,
        platformDomain: 'tupleo.app',
      }),
    ).toBe('https://api.tupleo.app/api/v1');
  });
  it('développement : toujours l’origine de la page (proxy de Vite)', () => {
    expect(
      resolveApiUrl('http://localhost:3000/api/v1', page('epikbrand.localhost'), {
        dev: true,
        platformDomain: 'localhost',
      }),
    ).toBe('https://epikbrand.localhost/api/v1');
  });
});
