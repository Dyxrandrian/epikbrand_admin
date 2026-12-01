import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FavoritesController } from '../controller/shortcuts/favorites.controller.js';
import { KeyboardShortcutsController } from '../controller/shortcuts/keyboard-shortcuts.controller.js';
import { NavigationController } from '../controller/shortcuts/navigation.controller.js';
import { QuickActionsController } from '../controller/shortcuts/quick-actions.controller.js';
import { RecentController } from '../controller/shortcuts/recent.controller.js';
import { SavedViewsController } from '../controller/shortcuts/saved-views.controller.js';
import { SearchController } from '../controller/shortcuts/search.controller.js';
import { Client } from '../entities/client.entity.js';
import { Favorite } from '../entities/favorite.entity.js';
import { RecentView } from '../entities/recent-view.entity.js';
import { SavedView } from '../entities/saved-view.entity.js';
import { UserPreferences } from '../entities/user-preferences.entity.js';
import { User } from '../entities/user.entity.js';
import { TrackViewInterceptor } from '../interceptors/track-view.interceptor.js';
import { ClientRepository } from '../repository/client.repository.js';
import { FavoriteRepository } from '../repository/favorite.repository.js';
import { NavigationCountersRepository } from '../repository/navigation-counters.repository.js';
import { RecentViewRepository } from '../repository/recent-view.repository.js';
import { SavedViewRepository } from '../repository/saved-view.repository.js';
import { ShortcutPreferencesRepository } from '../repository/shortcut-preferences.repository.js';
import { UserRepository } from '../repository/user.repository.js';
import { EntityResolverService } from '../services/shortcuts/entity-resolver.service.js';
import { FavoritesService } from '../services/shortcuts/favorites.service.js';
import { GlobalSearchService } from '../services/shortcuts/global-search.service.js';
import { KeyboardShortcutsService } from '../services/shortcuts/keyboard-shortcuts.service.js';
import { NavigationCountersService } from '../services/shortcuts/navigation-counters.service.js';
import { QuickActionsService } from '../services/shortcuts/quick-actions.service.js';
import { RecentViewService } from '../services/shortcuts/recent-view.service.js';
import { SavedViewService } from '../services/shortcuts/saved-view.service.js';
import { ArticlesModule } from './articles.module.js';
import { CompanyModule } from './company.module.js';
import { ExpensesModule } from './expenses.module.js';
import { FilesModule } from './files.module.js';
import { InvoicesModule } from './invoices.module.js';
import { ProjectsModule } from './projects.module.js';
import { TasksModule } from './tasks.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Favorite, RecentView, SavedView, UserPreferences, Client, User]),
    CompanyModule,
    ProjectsModule,
    TasksModule,
    InvoicesModule,
    ExpensesModule,
    ArticlesModule,
    FilesModule,
  ],
  controllers: [
    SearchController,
    QuickActionsController,
    FavoritesController,
    RecentController,
    SavedViewsController,
    KeyboardShortcutsController,
    NavigationController,
  ],
  providers: [
    ClientRepository,
    UserRepository,
    FavoriteRepository,
    RecentViewRepository,
    SavedViewRepository,
    ShortcutPreferencesRepository,
    NavigationCountersRepository,
    EntityResolverService,
    GlobalSearchService,
    QuickActionsService,
    FavoritesService,
    RecentViewService,
    SavedViewService,
    KeyboardShortcutsService,
    NavigationCountersService,
    { provide: APP_INTERCEPTOR, useClass: TrackViewInterceptor },
  ],
})
export class ShortcutsModule {}