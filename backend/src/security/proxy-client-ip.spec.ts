import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { proxyClientIp } from './proxy-client-ip.js';

const run = (headers: Record<string, string>) => {
  const request = { ip: '10.0.0.1', headers } as unknown as Request;
  const next = vi.fn();
  proxyClientIp('secret-partage')(request, {} as Response, next);
  expect(next).toHaveBeenCalledTimes(1);
  return request;
};

describe('adresse du visiteur derrière le relais', () => {
  it('prend l’adresse transmise par le relais authentifié, et retire le secret', () => {
    const request = run({ 'x-proxy-secret': 'secret-partage', 'x-proxy-client-ip': '203.0.113.7' });
    expect(request.ip).toBe('203.0.113.7');
    expect(request.headers).not.toHaveProperty('x-proxy-secret');
  });

  it('accepte une adresse IPv6', () => {
    const request = run({ 'x-proxy-secret': 'secret-partage', 'x-proxy-client-ip': '2001:db8::1' });
    expect(request.ip).toBe('2001:db8::1');
  });

  it.each([
    ['secret absent', { 'x-proxy-client-ip': '203.0.113.7' }],
    ['secret faux', { 'x-proxy-secret': 'autre', 'x-proxy-client-ip': '203.0.113.7' }],
    ['adresse illisible', { 'x-proxy-secret': 'secret-partage', 'x-proxy-client-ip': 'abc' }],
    ['adresse absente', { 'x-proxy-secret': 'secret-partage' }],
  ])('garde l’adresse de la connexion : %s', (_name, headers) => {
    expect(run(headers as Record<string, string>).ip).toBe('10.0.0.1');
  });
});
