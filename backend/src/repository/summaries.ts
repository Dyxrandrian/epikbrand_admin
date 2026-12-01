export interface SummaryViewer {
  id: string;
  /** Admin ou manager : voit toute l'entreprise. */
  privileged: boolean;
}

export interface SummaryOptions {
  /** Résolution d'objets connus (favoris, récents). */
  ids?: readonly string[];
  /** Recherche texte. */
  q?: string;
  limit: number;
}

export interface ClientSummary { id: string; companyName: string; contactName: string | null; email: string | null }
export interface ProjectSummary { id: string; title: string; status: string; clientName: string | null }
export interface TaskSummary { id: string; title: string; status: string; priority: string; projectTitle: string | null }
export interface InvoiceSummary {
  id: string; invoiceNumber: string | null; type: string; status: string;
  totalTtc: string; currency: string; clientName: string | null;
}
export interface ExpenseSummary { id: string; title: string; supplierName: string; amountTtc: string; status: string }
export interface ArticleSummary { id: string; title: string; sectionName: string | null }
export interface UserSummary { id: string; name: string; email: string; jobTitle: string | null; isActive: boolean }
export interface FileSummary {
  id: string; fileName: string; fileType: string; fileSize: string; purpose: string;
  taskId: string | null; projectId: string | null; articleId: string | null;
}