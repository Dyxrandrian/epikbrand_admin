import { act, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { reportReachable, reportUnreachable } from '@/api/connectivity';
import { renderWithProviders } from '@/testing/render';
import { ConnectionBanner } from './connection-banner';

describe('bandeau de perte de connexion', () => {
  it('annonce la perte puis le retour de la connexion au serveur', async () => {
    renderWithProviders(<ConnectionBanner />);
    expect(screen.queryByText(/connexion/i)).not.toBeInTheDocument();

    act(() => reportUnreachable());
    expect(screen.getByText('Connexion au serveur perdue.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeEnabled();

    act(() => reportReachable());
    expect(screen.getByText('Connexion rétablie')).toBeVisible();
  });

  it('distingue l’absence de réseau', () => {
    renderWithProviders(<ConnectionBanner />);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByText('Connexion perdue : vous êtes hors ligne.')).toBeVisible();
  });
});
