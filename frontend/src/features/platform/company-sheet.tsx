import { useState } from 'react';
import { Ban, ExternalLink, PlayCircle, Save } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { isApiError } from '@/api/api-error';
import { errorMessage } from '@/api/error-message';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { Field } from '@/components/forms/field';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useAuthStore } from '@/features/auth';
import { formatBytes, formatDateTime, formatRelative } from '@/lib/format';
import {
  companyHost,
  companyOrigin,
  SLUG_PATTERN,
  useUpdateCompany,
  type PlatformCompany,
} from './platform-api';
import { CompanyAdmins } from './company-admins';

/** Fiche d'une entreprise dans la console : identité, suivi, suspension et invitation. */
export function CompanySheet({
  company,
  onOpenChange,
}: {
  company: PlatformCompany | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={company !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto data-[side=right]:sm:max-w-lg">
        {company ? <CompanyDetail key={company.id} company={company} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function CompanyDetail({ company }: { company: PlatformCompany }) {
  const { t } = useTranslation();
  const ownCompanyId = useAuthStore((s) => s.profile?.company_id);
  const update = useUpdateCompany();
  const [name, setName] = useState(company.name);
  const [slug, setSlug] = useState(company.slug);
  const [slugError, setSlugError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'suspend' | 'activate' | 'slug' | null>(null);
  const suspended = company.status === 'suspended';
  const own = company.id === ownCompanyId;
  const dirty = name.trim() !== company.name || slug.trim() !== company.slug;
  const slugValid = SLUG_PATTERN.test(slug.trim()) && !slug.includes('--');

  const save = (body: { name?: string; slug?: string; status?: 'active' | 'suspended' }) =>
    update.mutate(
      { id: company.id, body },
      {
        onSuccess: (next) => {
          setConfirm(null);
          setName(next.name);
          setSlug(next.slug);
          toast.success(
            body.status === 'suspended'
              ? t('platform.sheet.suspended', { name: next.name })
              : body.status === 'active'
                ? t('platform.sheet.activated', { name: next.name })
                : t('platform.sheet.saved'),
          );
        },
        onError: (error) => {
          setConfirm(null);
          if (isApiError(error) && error.is('SLUG_UNAVAILABLE')) setSlugError(error.message);
          else toast.error(errorMessage(error, t));
        },
      },
    );

  const submitIdentity = () => {
    setSlugError(null);
    if (!slugValid) {
      setSlugError(t('platform.form.slugRule'));
      return;
    }
    if (slug.trim() !== company.slug) setConfirm('slug');
    else save({ name: name.trim() });
  };

  return (
    <>
      <SheetHeader className="border-b border-border">
        <div className="flex items-center gap-2">
          <SheetTitle>{company.name}</SheetTitle>
          {suspended ? (
            <StatusBadge tone="danger">{t('platform.status.suspended')}</StatusBadge>
          ) : (
            <StatusBadge tone="success">{t('platform.status.active')}</StatusBadge>
          )}
        </div>
        <SheetDescription className="flex flex-wrap items-center gap-2">
          <span className="font-mono">{companyHost(company.slug)}</span>
          <a
            href={`${companyOrigin(company.slug)}/login`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-primary hover:underline"
          >
            {t('platform.sheet.openWorkspace')}
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </SheetDescription>
      </SheetHeader>

      <div className="space-y-6 p-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <Info label={t('platform.fields.members')}>
            {t('platform.members', { active: company.users_active, total: company.users_total })}
          </Info>
          <Info label={t('platform.fields.storage')}>
            {formatBytes(company.storage_used_bytes)} / {formatBytes(company.storage_quota_bytes)}
          </Info>
          <Info label={t('platform.fields.lastActivity')}>
            {company.last_activity_at
              ? formatRelative(company.last_activity_at)
              : t('platform.never')}
          </Info>
          <Info label={t('platform.fields.createdAt')}>{formatDateTime(company.created_at)}</Info>
          <Info label={t('platform.fields.currency')}>{company.default_currency}</Info>
          <Info label={t('platform.fields.timezone')}>{company.timezone}</Info>
          {company.suspended_at ? (
            <Info label={t('platform.fields.suspendedAt')}>
              {formatDateTime(company.suspended_at)}
            </Info>
          ) : null}
        </dl>

        <CompanyAdmins companyId={company.id} />

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{t('platform.sheet.identity')}</h3>
          <Field label={t('platform.fields.name')}>
            {(control) => (
              <Input
                {...control}
                value={name}
                maxLength={100}
                onChange={(e) => setName(e.target.value)}
              />
            )}
          </Field>
          <Field
            label={t('platform.fields.slug')}
            error={slugError ?? undefined}
            description={t('platform.sheet.slugWarning')}
          >
            {(control) => (
              <Input
                {...control}
                value={slug}
                maxLength={40}
                spellCheck={false}
                className="font-mono"
                onChange={(e) => {
                  setSlugError(null);
                  setSlug(e.target.value.toLowerCase());
                }}
              />
            )}
          </Field>
          <Button
            size="sm"
            disabled={!dirty || !name.trim() || update.isPending}
            onClick={submitIdentity}
          >
            <Save aria-hidden />
            {t('platform.sheet.save')}
          </Button>
        </section>

        <section className="space-y-2 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">{t('platform.sheet.access')}</h3>
          <p className="text-sm text-muted-foreground">
            {suspended ? t('platform.sheet.suspendedHint') : t('platform.sheet.activeHint')}
          </p>
          {suspended ? (
            <Button variant="outline" size="sm" onClick={() => setConfirm('activate')}>
              <PlayCircle aria-hidden />
              {t('platform.sheet.activate')}
            </Button>
          ) : (
            <Button
              variant="destructive"
              size="sm"
              disabled={own}
              title={own ? t('platform.sheet.ownCompany') : undefined}
              onClick={() => setConfirm('suspend')}
            >
              <Ban aria-hidden />
              {t('platform.sheet.suspend')}
            </Button>
          )}
          {own ? (
            <p className="text-xs text-muted-foreground">{t('platform.sheet.ownCompany')}</p>
          ) : null}
        </section>
      </div>

      <ConfirmDialog
        open={confirm === 'suspend'}
        onOpenChange={(open) => setConfirm(open ? 'suspend' : null)}
        title={t('platform.sheet.suspendTitle', { name: company.name })}
        description={t('platform.sheet.suspendDescription')}
        confirmLabel={t('platform.sheet.suspend')}
        tone="destructive"
        onConfirm={() => save({ status: 'suspended' })}
      />
      <ConfirmDialog
        open={confirm === 'activate'}
        onOpenChange={(open) => setConfirm(open ? 'activate' : null)}
        title={t('platform.sheet.activateTitle', { name: company.name })}
        description={t('platform.sheet.activateDescription')}
        confirmLabel={t('platform.sheet.activate')}
        onConfirm={() => save({ status: 'active' })}
      />
      <ConfirmDialog
        open={confirm === 'slug'}
        onOpenChange={(open) => setConfirm(open ? 'slug' : null)}
        title={t('platform.sheet.slugTitle')}
        description={t('platform.sheet.slugDescription', {
          from: companyHost(company.slug),
          to: companyHost(slug.trim()),
        })}
        confirmLabel={t('platform.sheet.save')}
        onConfirm={() => save({ name: name.trim(), slug: slug.trim() })}
      />
    </>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate">{children}</dd>
    </div>
  );
}
