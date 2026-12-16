import {
  BookOpen,
  Building2,
  FileText,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  Paperclip,
  Receipt,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  client: Building2,
  project: FolderKanban,
  task: ListChecks,
  invoice: FileText,
  expense: Receipt,
  article: BookOpen,
  user: UserRound,
  file: Paperclip,
  dashboard: LayoutDashboard,
};

/** Icône d'un type d'objet (recherche, favoris, récents). */
export function EntityIcon({ type, className }: { type: string; className?: string }) {
  const Icon = ICONS[type] ?? FileText;
  return <Icon className={className} aria-hidden />;
}
