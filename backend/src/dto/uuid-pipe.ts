import { ParseIntPipe, ParseUUIDPipe } from '@nestjs/common';
import { ValidationFailedException } from '../exceptions/index.js';
import type { ShortcutEntityType } from '../enums/shortcut.enums.js';
import { SHORTCUT_ENTITY_TYPES } from '../enums/shortcut.enums.js';
import type { PipeTransform } from '@nestjs/common';
import { IMPORT_TYPES } from '../enums/import.enums.js';
import type { ImportType } from '../enums/import.enums.js'; 

export const uuidPipe = (field: string) =>
  new ParseUUIDPipe({
    exceptionFactory: () =>
      new ValidationFailedException([
        { field, reason: 'isUuid', message: `${field} doit être un UUID valide.` },
      ]),
  });

export const intPipe = (field: string) =>
  new ParseIntPipe({
    exceptionFactory: () =>
      new ValidationFailedException([
        { field, reason: 'isInt', message: `${field} doit être un entier.` },
      ]),
  });

export class ShortcutTypePipe implements PipeTransform<string, ShortcutEntityType> {
  transform(value: string): ShortcutEntityType {
    if (!(SHORTCUT_ENTITY_TYPES as readonly string[]).includes(value)) {
      throw new ValidationFailedException([
        {
          field: 'entityType',
          reason: 'invalidEntityType',
          message: `entityType doit être l'un de : ${SHORTCUT_ENTITY_TYPES.join(', ')}.`,
        },
      ]);
    }
    return value as ShortcutEntityType;
  }
}

export class ImportTypePipe implements PipeTransform<string, ImportType> {
  transform(value: string): ImportType {
    if (!(IMPORT_TYPES as readonly string[]).includes(value)) {
      throw new ValidationFailedException([
        { field: 'type', reason: 'invalidImportType', message: `type doit être l'un de : ${IMPORT_TYPES.join(', ')}.` },
      ]);
    }
    return value as ImportType;
  }
}