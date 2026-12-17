import { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { errorMessage } from '@/api/error-message';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { HEX_COLOR, legibleOn, loadWorkspace, readableOn } from '@/features/workspace';
import { useUpdateCompany } from './company-api';

const TUPLEO_COLOR = '#2563eb';

/**
 * Couleur principale de l'espace (marque blanche) : boutons, liens et panneau de connexion.
 * Une couleur trop claire ou trop sombre est ajustée à l'affichage pour rester lisible.
 */
export function BrandColorBlock({
  value,
  disabled,
}: {
  value: string | null | undefined;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const update = useUpdateCompany();
  const [draft, setDraft] = useState(value ?? '');
  const normalized = draft.trim().toLowerCase();
  const valid = normalized === '' || HEX_COLOR.test(normalized);
  const color = HEX_COLOR.test(normalized) ? normalized : TUPLEO_COLOR;
  const shown = legibleOn(color, '#ffffff');
  const adjusted = HEX_COLOR.test(normalized) && shown !== color;
  const dirty = (normalized || null) !== (value ?? null);

  const save = (next: string | null) =>
    update.mutate(
      { brand_color: next },
      {
        onSuccess: (company) => {
          setDraft(company.brand_color ?? '');
          toast.success(next ? t('company.brand.saved') : t('company.brand.reset'));
          void loadWorkspace(); // l'espace ouvert se rhabille aussitôt
        },
        onError: (error) => toast.error(errorMessage(error, t)),
      },
    );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={t('company.brand.picker')}
          value={color}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          className="h-9 w-12 cursor-pointer rounded-md border border-input bg-transparent p-1 disabled:cursor-not-allowed"
        />
        <Input
          aria-label={t('company.brand.hex')}
          value={draft}
          placeholder={TUPLEO_COLOR}
          maxLength={7}
          spellCheck={false}
          disabled={disabled}
          aria-invalid={!valid}
          className="w-28 font-mono"
          onChange={(e) => setDraft(e.target.value)}
        />
      </div>
      {valid ? null : <p className="text-xs text-destructive">{t('company.brand.invalid')}</p>}

      <div className="flex flex-wrap items-center gap-3 rounded-md border border-border p-3">
        <span
          className="rounded-md px-3 py-1.5 text-sm font-medium"
          style={{ background: shown, color: readableOn(shown) }}
        >
          {t('company.brand.sampleButton')}
        </span>
        <span className="text-sm font-medium underline" style={{ color: shown }}>
          {t('company.brand.sampleLink')}
        </span>
      </div>
      {adjusted ? (
        <p className="text-xs text-muted-foreground">{t('company.brand.adjusted')}</p>
      ) : null}

      {disabled ? null : (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={!dirty || !valid || update.isPending}
            onClick={() => save(normalized || null)}
          >
            <Save aria-hidden />
            {t('company.brand.save')}
          </Button>
          {value ? (
            <Button
              size="sm"
              variant="outline"
              disabled={update.isPending}
              onClick={() => save(null)}
            >
              <RotateCcw aria-hidden />
              {t('company.brand.useDefault')}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
