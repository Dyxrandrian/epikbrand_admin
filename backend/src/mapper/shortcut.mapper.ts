import type { SavedView } from '../entities/saved-view.entity.js';

export const toSavedView = (view: SavedView, viewerId: string) => ({
  id: view.id,
  resource: view.resource,
  name: view.name,
  config: view.config,
  is_shared: view.isShared,
  is_default: view.isDefault,
  is_owner: view.ownerId === viewerId,
  owner: view.owner ? { id: view.owner.id, name: view.owner.name } : null,
  created_at: view.createdAt,
});