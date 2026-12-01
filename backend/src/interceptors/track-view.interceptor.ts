import { Injectable } from '@nestjs/common';
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { tap } from 'rxjs';
import type { Observable } from 'rxjs';
import type { AuthenticatedRequest } from '../security/authenticated-user.js';
import { RecentViewService } from '../services/shortcuts/recent-view.service.js';
import { TRACK_VIEW_KEY } from './track-view.decorator.js';
import type { TrackViewOptions } from './track-view.decorator.js';

@Injectable()
export class TrackViewInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly recents: RecentViewService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const options = this.reflector.get<TrackViewOptions | undefined>(TRACK_VIEW_KEY, context.getHandler());
    if (!options) return next.handle();

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    // tap ne s'exécute que si le contrôleur a répondu sans erreur
    return next.handle().pipe(
      tap(() => {
        const userId = request.user?.id;
        const entityId = request.params[options.param];
        if (userId && typeof entityId === 'string') this.recents.track(userId, options.type, entityId);
      }),
    );
  }
}