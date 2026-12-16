import { BellRing } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/error-message';
import { Section } from '@/components/section';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Checkbox } from '@/components/ui/checkbox';
import {
  useNotificationPreferences,
  useUpdatePreference,
  type NotificationPreference,
} from './notifications-api';

type Channel = 'in_app' | 'email';
const CHANNELS: readonly Channel[] = ['in_app', 'email'];

/** Préférences par type et par canal ; chaque case est enregistrée dès qu'elle change. */
export function NotificationPreferences() {
  const { t } = useTranslation();
  const preferences = useNotificationPreferences();
  const update = useUpdatePreference();
  const items = preferences.data ?? [];

  const toggle = (pref: NotificationPreference, channel: Channel, value: boolean) =>
    update.mutate(
      { type: pref.type, [channel]: value },
      {
        onSuccess: () => toast.success(t('notifications.preferences.saved')),
        onError: (error) => toast.error(errorMessage(error, t)),
      },
    );

  return (
    <Section
      title={t('notifications.preferences.title')}
      description={t('notifications.preferences.description')}
    >
      {preferences.isPending ? <LoadingState rows={6} /> : null}
      {preferences.isError ? (
        <ErrorState error={preferences.error} onRetry={() => void preferences.refetch()} />
      ) : null}
      {preferences.isSuccess && items.length === 0 ? (
        <EmptyState icon={BellRing} title={t('notifications.preferences.empty')} />
      ) : null}
      {items.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{t('notifications.preferences.title')}</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t('notifications.preferences.event')}
                </th>
                {CHANNELS.map((channel) => (
                  <th key={channel} scope="col" className="w-32 px-2 py-2 text-center font-medium">
                    {t(`notifications.preferences.channels.${channel}` as const)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((pref) => (
                <tr key={pref.type}>
                  <th scope="row" className="py-3 pr-4 text-left font-normal">
                    <span className="block font-medium text-foreground">{pref.label}</span>
                    <span className="block text-xs text-muted-foreground">{pref.description}</span>
                  </th>
                  {CHANNELS.map((channel) => (
                    <td key={channel} className="px-2 py-3 text-center">
                      <Checkbox
                        checked={pref[channel]}
                        aria-label={t('notifications.preferences.toggle', {
                          event: pref.label,
                          channel: t(`notifications.preferences.channels.${channel}` as const),
                        })}
                        onCheckedChange={(checked) => toggle(pref, channel, checked === true)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Section>
  );
}
