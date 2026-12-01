import { Body, Controller, Delete, Get, HttpCode, Param, Put } from '@nestjs/common';
import { UpdateShortcutsDto } from '../../dto/shortcuts/keyboard-shortcuts.dto.js';
import { CurrentUser } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { KeyboardShortcutsService } from '../../services/shortcuts/keyboard-shortcuts.service.js';

// Chemin « me/shortcuts » : distinct de MeController (« me »), aucune collision de route
@Controller('me/shortcuts')
export class KeyboardShortcutsController {
  constructor(private readonly shortcuts: KeyboardShortcutsService) {}

  /** Liste par défaut du serveur, avec mes personnalisations. */
  @Get()
  list(@CurrentUser() viewer: AuthenticatedUser) {
    return this.shortcuts.list(viewer);
  }

  /** { action: touches } ; null remet l'action à sa valeur par défaut. */
  @Put()
  update(@CurrentUser() viewer: AuthenticatedUser, @Body() dto: UpdateShortcutsDto) {
    return this.shortcuts.update(viewer, dto);
  }

  /** Réinitialise tous mes raccourcis. */
  @Delete()
  reset(@CurrentUser() viewer: AuthenticatedUser) {
    return this.shortcuts.reset(viewer);
  }

  @HttpCode(204)
  @Delete(':action')
  resetOne(@CurrentUser() viewer: AuthenticatedUser, @Param('action') action: string) {
    return this.shortcuts.resetOne(viewer, action);
  }
}