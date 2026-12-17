export const USER_AUDIT_FIELDS = [
  'name',
  'email',
  'role',
  'isActive',
  'isVerified',
  'jobTitle',
  'matricule',
] as const;

// `bio` est volontairement absente : texte long, tronqué par l'audit, non sensible.
export const COMPANY_AUDIT_FIELDS = [
  'name',
  'brandColor',
  'websiteUrl',
  'address',
  'phone',
  'taxInfo',
  'nif',
  'stat',
  'rcs',
  'bankName', 
  'bankAccountHolder', 
  'bankAccountNumber', 
  'bankSwift', 
  'mobileMoneyDetails'
] as const;

export const COMPANY_SETTINGS_AUDIT_FIELDS = [
  'defaultCurrency',
  'defaultVatRate',
  'timezone',
] as const;

export const LEAVE_TYPE_AUDIT_FIELDS = ['name', 'defaultAnnualDays'] as const;
export const ARTICLE_CATEGORY_AUDIT_FIELDS = ['name', 'slug'] as const;
export const ARTICLE_SECTION_AUDIT_FIELDS = ['name', 'slug'] as const;
export const STRUCTURE_ELEMENT_TYPE_AUDIT_FIELDS = ['name', 'slug'] as const;
export const EXPENSE_CATEGORY_AUDIT_FIELDS = ['name', 'description'] as const;
export const LABEL_AUDIT_FIELDS = ['name', 'color'] as const;

export const CLIENT_AUDIT_FIELDS = [
  'companyName',
  'contactName',
  'email',
  'phone',
  'address',
  'nif',
  'stat',
] as const;

export const PROJECT_AUDIT_FIELDS = [
  'title',
  'clientId',
  'budgetHt',
  'status',
  'deadline',
] as const;

export const INVOICE_AUDIT_FIELDS = [
  'type',
  'status',
  'invoiceNumber',
  'clientId',
  'projectId',
  'sourceDocumentId',
  'issueDate',
  'dueDate',
  'validUntil',
  'currency',
  'vatRate',
  'discountType',
  'discountValue',
  'subtotalHt',
  'discountAmount',
  'totalHt',
  'totalVat',
  'totalTtc',
  'amountPaid',
  'creditedTotal',
  'sentAt',
  'paidAt',
  'paymentMethod',
  'acceptedAt',
  'rejectedAt',
] as const;

export const INVOICE_PAYMENT_AUDIT_FIELDS = [
  'invoiceId',
  'amount',
  'paidAt',
  'method',
  'reference',
] as const;

export const EXPENSE_AUDIT_FIELDS = [
  'title',
  'supplierName',
  'categoryId',
  'projectId',
  'userId',
  'amountHt',
  'vatAmount',
  'amountTtc',
  'status',
  'isRecurring',
  'recurrence',
  'parentExpenseId',
  'expenseDate',
  'dueDate',
  'paidAt',
  'paymentMethod',
  'receiptUrl',
  'validatedAt',
  'validatedById',
] as const;

export const LEAVE_REQUEST_AUDIT_FIELDS = [
  'userId',
  'leaveTypeId',
  'startDate',
  'endDate',
  'startHalfDay',
  'endHalfDay',
  'daysCount',
  'status',
  'reviewedById',
  'reviewedAt',
  'reviewComment',
] as const;

export const TRAINING_REQUEST_AUDIT_FIELDS = [
  'userId',
  'trainingName',
  'status',
  'reviewedById',
  'reviewedAt',
  'reviewComment',
] as const;

export const SALARY_AUDIT_FIELDS = [
  'userId',
  'month',
  'status',
  'paymentDate',
  'paymentMethod',
  'baseSalary',
  'dependentsCount',
  'grossSalary',
  'totalDeductions',
  'netSalary',
] as const;

export const PAYROLL_RULE_AUDIT_FIELDS = [
  'code',
  'label',
  'itemType',
  'ruleType',
  'baseKind',
  'rate',
  'fixedAmount',
  'baseCap',
  'roundingStep',
  'brackets',
  'familyReduction',
  'minimumAmount',
  'reducesTaxableIncome',
  'position',
  'effectiveFrom',
  'effectiveTo',
  'isActive',
] as const;

export const ARTICLE_AUDIT_FIELDS = ['title', 'sectionId', 'categoryId', 'archivedAt'] as const;