import { z } from 'zod';

/* Le contrat décrit ces réponses comme des objets libres : formes tirées du backend
   (services/shortcuts) et vérifiées à la réception (R9). */

export const FAVORITE_TYPES = [
  'project',
  'client',
  'task',
  'article',
  'invoice',
  'dashboard',
] as const;

export const searchItemSchema = z.object({
  id: z.string(),
  type: z.string(),
  title: z.string(),
  subtitle: z.string().nullish(),
  link: z.string(),
  status: z.string().nullish(),
});

export const searchSchema = z.object({
  q: z.string(),
  partial: z.boolean(),
  total_results: z.number(),
  groups: z.array(
    z.object({
      type: z.string(),
      label: z.string(),
      count: z.number(),
      items: z.array(searchItemSchema),
    }),
  ),
});

export const favoriteSchema = z.object({
  entity_type: z.enum(FAVORITE_TYPES),
  entity_id: z.string(),
  title: z.string(),
  subtitle: z.string().nullish(),
  link: z.string(),
  position: z.number(),
});

export const favoritesSchema = z.object({ total: z.number(), items: z.array(favoriteSchema) });

export const dashboardFavoriteSchema = z.array(
  z.object({ id: z.string(), key: z.string(), title: z.string(), is_favorite: z.boolean() }),
);

export const recentViewSchema = z.object({
  entity_type: z.string(),
  entity_id: z.string(),
  title: z.string(),
  subtitle: z.string().nullish(),
  link: z.string(),
  viewed_at: z.string(),
});

export const resumeSchema = z.object({
  entity_type: z.string(),
  entity_id: z.string(),
  title: z.string(),
  subtitle: z.string().nullish(),
  link: z.string(),
  source: z.string(),
  last_activity_at: z.string(),
});

export const quickActionSchema = z.object({
  key: z.string(),
  label: z.string(),
  description: z.string().nullish(),
  fixed: z.record(z.string(), z.unknown()).default({}),
  defaults: z.record(z.string(), z.unknown()).default({}),
  context_applied: z.boolean().default(false),
});

export const quickActionsSchema = z.object({ actions: z.array(quickActionSchema) });

export const viewConfigSchema = z.object({
  filters: z.record(z.string(), z.unknown()).optional(),
  sort: z.string().optional(),
  columns: z.array(z.string()).optional(),
  per_page: z.number().optional(),
});

export const savedViewSchema = z.object({
  id: z.string(),
  resource: z.string(),
  name: z.string(),
  config: viewConfigSchema,
  is_shared: z.boolean(),
  is_default: z.boolean(),
  is_owner: z.boolean(),
  owner: z.object({ id: z.string(), name: z.string() }).nullish(),
});

export const viewResourceSchema = z.array(
  z.object({
    resource: z.string(),
    filters: z.array(z.object({ name: z.string(), kind: z.string() })),
    sort: z.array(z.string()),
  }),
);
