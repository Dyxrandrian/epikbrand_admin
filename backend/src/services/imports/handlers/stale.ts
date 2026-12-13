import { BusinessRuleException, ErrorCode } from '../../../exceptions/index.js';

/** Les données ont changé entre la prévisualisation et la validation. */
export const stale = (what: string): BusinessRuleException =>
  new BusinessRuleException(
    `${what} : relancez la prévisualisation avant de valider.`,
    ErrorCode.IMPORT_STALE,
  );