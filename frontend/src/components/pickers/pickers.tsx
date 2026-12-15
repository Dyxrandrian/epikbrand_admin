import { useTranslation } from 'react-i18next';
import { api } from '@/api/client';
import { unwrap, unwrapPage } from '@/api/unwrap';
import { EntityPicker, type EntityPickerProps, type PickerOption } from './entity-picker';

const PAGE = 20;

/* Personne : nom et poste. Un collaborateur reçoit l'annuaire, qui contient aussi ces champs (R18). */

async function searchUsers(q: string): Promise<PickerOption[]> {
  const { items } = unwrapPage(
    await api.GET('/users', { params: { query: { q: q || undefined, per_page: PAGE } } }),
  );
  return items.map((user) => ({
    id: user.id ?? '',
    label: user.name ?? '',
    description: user.job_title,
  }));
}

async function resolveUser(id: string): Promise<PickerOption> {
  const user = unwrap(await api.GET('/users/{id}', { params: { path: { id } } }));
  return { id, label: user.name ?? '', description: user.job_title };
}

export function UserPicker(props: EntityPickerProps) {
  const { t } = useTranslation();
  return (
    <EntityPicker
      {...props}
      entity="users"
      search={searchUsers}
      resolve={resolveUser}
      placeholder={props.placeholder ?? t('pickers.user.placeholder')}
      searchPlaceholder={t('pickers.user.search')}
      emptyText={t('pickers.user.empty')}
    />
  );
}

/* Client : raison sociale et contact. */

async function searchClients(q: string): Promise<PickerOption[]> {
  const { items } = unwrapPage(
    await api.GET('/clients', { params: { query: { q: q || undefined, per_page: PAGE } } }),
  );
  return items.map((client) => ({
    id: client.id ?? '',
    label: client.company_name ?? '',
    description: client.contact_name,
  }));
}

async function resolveClient(id: string): Promise<PickerOption> {
  const client = unwrap(await api.GET('/clients/{id}', { params: { path: { id } } }));
  return { id, label: client.company_name ?? '', description: client.contact_name };
}

export function ClientPicker(props: EntityPickerProps) {
  const { t } = useTranslation();
  return (
    <EntityPicker
      {...props}
      entity="clients"
      search={searchClients}
      resolve={resolveClient}
      placeholder={props.placeholder ?? t('pickers.client.placeholder')}
      searchPlaceholder={t('pickers.client.search')}
      emptyText={t('pickers.client.empty')}
    />
  );
}

/* Projet : titre et client ; un collaborateur ne trouve que ses projets (filtré par le serveur). */

async function searchProjects(q: string): Promise<PickerOption[]> {
  const { items } = unwrapPage(
    await api.GET('/projects', {
      params: { query: { q: q || undefined, per_page: PAGE, include: ['client'] } },
    }),
  );
  return items.map((project) => ({
    id: project.id ?? '',
    label: project.title ?? '',
    description: clientName(project.client),
  }));
}

async function resolveProject(id: string): Promise<PickerOption> {
  const project = unwrap(await api.GET('/projects/{id}', { params: { path: { id } } }));
  return { id, label: project.title ?? '' };
}

/** `client` est un objet libre dans le contrat : on lit `company_name` s'il est présent. */
function clientName(client: unknown): string | undefined {
  if (typeof client !== 'object' || client === null || !('company_name' in client))
    return undefined;
  return typeof client.company_name === 'string' ? client.company_name : undefined;
}

export function ProjectPicker(props: EntityPickerProps) {
  const { t } = useTranslation();
  return (
    <EntityPicker
      {...props}
      entity="projects"
      search={searchProjects}
      resolve={resolveProject}
      placeholder={props.placeholder ?? t('pickers.project.placeholder')}
      searchPlaceholder={t('pickers.project.search')}
      emptyText={t('pickers.project.empty')}
    />
  );
}
