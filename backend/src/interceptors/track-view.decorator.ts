import { SetMetadata } from '@nestjs/common';
import type { RecentEntityType } from '../enums/shortcut.enums.js';

export const TRACK_VIEW_KEY = 'trackView';

export interface TrackViewOptions {
  type: RecentEntityType;
  /** Nom du paramètre de l'URL qui porte l'identifiant (« id » par défaut). */
  param: string;
}

/**
 * À poser sur une route GET /…/:id : la consultation est enregistrée automatiquement, seulement
 * si la lecture a réussi (jamais pour une fiche invisible ou inexistante).
 */
export const TrackView = (type: RecentEntityType, param = 'id') =>
  SetMetadata(TRACK_VIEW_KEY, { type, param } satisfies TrackViewOptions);