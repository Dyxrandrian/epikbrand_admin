import type { Company } from '../entities/company.entity.js';
import type { CompanyUsage } from '../repository/company.repository.js';

export function toCompanyProfile(company: Company, includeBank: boolean) {
  return {
    id: company.id,
    name: company.name,
    logo_url: company.logoUrl,
    brand_color: company.brandColor,
    cover_url: company.coverUrl,
    bio: company.bio,
    website_url: company.websiteUrl,
    address: company.address,
    phone: company.phone,
    tax_info: company.taxInfo,
    nif: company.nif,
    stat: company.stat,
    rcs: company.rcs,
    ...(includeBank
      ? {
        bank_name: company.bankName,
        bank_account_holder: company.bankAccountHolder,
        bank_account_number: company.bankAccountNumber,
        bank_swift: company.bankSwift,
        mobile_money_details: company.mobileMoneyDetails,
        invoice_footer: company.invoiceFooter,
      }
      : {}),
    created_at: company.createdAt,
  };
}

/** Habillage public d'un espace : de quoi dessiner sa page de connexion, rien de plus. */
export function toWorkspaceBranding(company: Company) {
  return {
    slug: company.slug,
    name: company.name,
    logo_url: company.logoUrl,
    brand_color: company.brandColor,
    status: company.status,
  };
}

export function toCompanySettings(company: Company) {
  return {
    default_currency: company.defaultCurrency,
    default_vat_rate: Number(company.defaultVatRate),
    timezone: company.timezone,
  };
}

export function toCompanyUsage(usage: CompanyUsage, quotaBytes: number) {
  const quota = Number(quotaBytes);
  return {
    active_users: usage.activeUsers,
    total_users: usage.totalUsers,
    storage_used_bytes: usage.storageUsedBytes,
    storage_quota_bytes: quota,
    storage_used_percent:
      quota > 0 ? Math.round((usage.storageUsedBytes / quota) * 1000) / 10 : null,
  };
}