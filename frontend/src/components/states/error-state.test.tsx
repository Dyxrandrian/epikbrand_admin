import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, CLIENT_ERROR_CODES } from '@/api/api-error';
import { renderWithProviders } from '@/testing/render';
import { ErrorState } from './error-state';

describe('ErrorState (R29 : une erreur propose toujours de réessayer)', () => {
  it('affiche le message et relance', async () => {
    const onRetry = vi.fn();
    const error = ApiError.transport(CLIENT_ERROR_CODES.network, new TypeError('fetch failed'));
    const { user } = renderWithProviders(<ErrorState error={error} onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
