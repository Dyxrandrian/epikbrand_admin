import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQueries } from '@tanstack/react-query';
import { CheckCircle2, Circle, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/client';
import { unwrap, unwrapPage } from '@/api/unwrap';
import { Button } from '@/components/ui/button';
import { useAuthStore, useCan } from '@/features/auth';
import { companyKeys } from '@/features/company';

type StepKey =
  'logo' | 'contact' | 'legal' | 'bank' | 'brand' | 'team' | 'client' | 'project' | 'invoice';

interface Step {
  key: StepKey;
  done: boolean;
  to: string;
}

const STORAGE_PREFIX = 'tupleo.onboarding.dismissed.';

function readDismissed(companyId: string | null | undefined): boolean {
  if (!companyId) return false;
  try {
    return localStorage.getItem(STORAGE_PREFIX + companyId) === '1';
  } catch {
    return false;
  }
}

const filled = (value: string | null | undefined) =>
  typeof value === 'string' && value.trim() !== '';

/** Nombre d'éléments d'une liste, sans en charger plus d'un. */
const countKey = (resource: 'clients' | 'projects' | 'invoices') =>
  [resource, 'list', 'onboarding-count'] as const; // invalidée avec les listes du module

/**
 * Premiers pas de l'entreprise, pour l'administrateur : chaque étape se coche d'elle-même d'après
 * les données réelles (profil, équipe, premiers éléments). Masquable ; disparaît une fois tout fait.
 */
export function OnboardingChecklist() {
  const canSetUp = useCan('PATCH /company');
  if (!canSetUp) return null;
  return <Checklist />;
}

function Checklist() {
  const { t } = useTranslation();
  const companyId = useAuthStore((s) => s.profile?.company_id);
  const [dismissed, setDismissed] = useState(() => readDismissed(companyId));

  const [company, usage, clients, projects, invoices] = useQueries({
    queries: [
      { queryKey: companyKeys.profile(), queryFn: async () => unwrap(await api.GET('/company')) },
      {
        queryKey: companyKeys.usage(),
        queryFn: async () => unwrap(await api.GET('/company/usage')),
      },
      {
        queryKey: countKey('clients'),
        queryFn: async () =>
          unwrapPage(await api.GET('/clients', { params: { query: { per_page: 1 } } })).meta
            .total ?? 0,
      },
      {
        queryKey: countKey('projects'),
        queryFn: async () =>
          unwrapPage(await api.GET('/projects', { params: { query: { per_page: 1 } } })).meta
            .total ?? 0,
      },
      {
        queryKey: countKey('invoices'),
        queryFn: async () =>
          unwrapPage(await api.GET('/invoices', { params: { query: { per_page: 1 } } })).meta
            .total ?? 0,
      },
    ],
  });

  if (dismissed) return null;
  // Rien d'affiché tant que tout n'est pas connu (pas de liste qui se coche sous les yeux),
  // ni en cas d'erreur : ces premiers pas sont une aide, pas un écran à part entière.
  if (!company.data || !usage.data || clients.data === undefined) return null;
  if (projects.data === undefined || invoices.data === undefined) return null;

  const profile = company.data;
  const steps: Step[] = [
    { key: 'logo', done: filled(profile.logo_url), to: '/company' },
    { key: 'contact', done: filled(profile.address) && filled(profile.phone), to: '/company' },
    { key: 'legal', done: filled(profile.nif) || filled(profile.stat), to: '/company' },
    {
      key: 'bank',
      done: filled(profile.bank_account_number) || filled(profile.mobile_money_details),
      to: '/company',
    },
    { key: 'brand', done: filled(profile.brand_color), to: '/company' },
    { key: 'team', done: (usage.data.total_users ?? 0) > 1, to: '/users' },
    { key: 'client', done: clients.data > 0, to: '/clients' },
    { key: 'project', done: projects.data > 0, to: '/projects' },
    { key: 'invoice', done: invoices.data > 0, to: '/invoices/new' },
  ];
  const doneCount = steps.filter((step) => step.done).length;
  if (doneCount === steps.length) return null;

  const dismiss = () => {
    try {
      if (companyId) localStorage.setItem(STORAGE_PREFIX + companyId, '1');
    } catch {
      /* stockage indisponible : masqué pour cette visite seulement */
    }
    setDismissed(true);
  };

  const next = steps.find((step) => !step.done);

  return (
    <section
      aria-labelledby="onboarding-title"
      className="mb-6 rounded-lg border border-border bg-card p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="onboarding-title" className="text-base font-semibold">
            {t('onboarding.title')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t('onboarding.progress', { count: doneCount, total: steps.length })}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          aria-label={t('onboarding.dismiss')}
          title={t('onboarding.dismiss')}
          onClick={dismiss}
        >
          <X aria-hidden />
        </Button>
      </div>

      <progress
        value={doneCount}
        max={steps.length}
        aria-label={t('onboarding.progressLabel')}
        className="mt-3 block h-1.5 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
      />

      <ol className="mt-4 grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((step) => (
          <li key={step.key}>
            <Link
              to={step.to}
              className="flex items-start gap-2 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              {step.done ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
              ) : (
                <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <span
                className={step.done ? 'text-muted-foreground line-through' : 'text-foreground'}
              >
                <span className="sr-only">
                  {step.done ? t('onboarding.doneSr') : t('onboarding.todoSr')}
                </span>{' '}
                {t(`onboarding.steps.${step.key}` as const)}
                {step === next ? ' ' : null}
                {step === next ? (
                  <span className="mt-0.5 block text-xs font-medium text-primary">
                    <span className="sr-only">—</span> {t('onboarding.next')}
                  </span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
