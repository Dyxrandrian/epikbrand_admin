import { useState } from 'react';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/api-error';
import { renderWithProviders } from '@/testing/render';
import { ConfirmDialog } from './confirm-dialog';

function Harness({ onConfirm }: { onConfirm: () => Promise<unknown> }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <p>{open ? 'ouvert' : 'fermé'}</p>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Supprimer la facture FAC-2026-0001 ?"
        confirmLabel="Supprimer"
        tone="destructive"
        onConfirm={onConfirm}
      />
    </>
  );
}

describe('ConfirmDialog (R34 : confirmer en nommant l’objet)', () => {
  it('nomme l’objet et se ferme une fois l’action réussie', async () => {
    const onConfirm = vi.fn(async () => {});
    const { user } = renderWithProviders(<Harness onConfirm={onConfirm} />);

    expect(screen.getByRole('alertdialog', { name: /FAC-2026-0001/ })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Supprimer' }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText('fermé')).toBeInTheDocument());
  });

  it('reste ouvert et affiche l’erreur si l’action échoue', async () => {
    const onConfirm = vi.fn(async () => {
      throw new ApiError({ status: 409, code: 'INVALID_STATE', message: 'Facture déjà payée.' });
    });
    const { user } = renderWithProviders(<Harness onConfirm={onConfirm} />);

    await user.click(screen.getByRole('button', { name: 'Supprimer' }));

    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByText('ouvert')).toBeInTheDocument();
  });
});
