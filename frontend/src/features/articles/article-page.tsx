import { useState } from 'react';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { Archive, ArchiveRestore, Download, History, Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { errorMessage } from '@/api/error-message';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DataTablePagination } from '@/components/data/data-table-pagination';
import { Page } from '@/components/page';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useCan } from '@/features/auth';
import { FavoriteButton } from '@/features/shortcuts';
import { formatDate, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  fetchArticleMarkdown,
  useArchiveArticle,
  useArticle,
  useArticleVersion,
  useArticleVersions,
  useDeleteArticle,
  useRestoreVersion,
  type ArticleDetail,
} from './articles-api';
import { LazyArticleEditor } from './lazy-editor';

const route = getRouteApi('/app/articles/$articleId');

/** Lecture d'un article : contenu, export Markdown, historique (managers), archivage (admin). */
export function ArticlePage() {
  const { t } = useTranslation();
  const { articleId } = route.useParams();
  const article = useArticle(articleId);

  if (article.isPending) {
    return (
      <Page title={t('articles.title')}>
        <LoadingState />
      </Page>
    );
  }
  if (article.isError) {
    return (
      <Page title={t('articles.title')}>
        <ErrorState error={article.error} onRetry={() => void article.refetch()} />
      </Page>
    );
  }
  return <ArticleView article={article.data} />;
}

function ArticleView({ article }: { article: ArticleDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canEdit = useCan('PATCH /articles/{id}');
  const canHistory = useCan('GET /articles/{id}/versions');
  const canArchive = useCan('POST /articles/{id}/archive');
  const canDelete = useCan('DELETE /articles/{id}');
  const archive = useArchiveArticle();
  const remove = useDeleteArticle();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirm, setConfirm] = useState<'archive' | 'restore' | 'delete' | null>(null);
  const [exporting, setExporting] = useState(false);
  const archived = Boolean(article.archived_at);

  const exportMarkdown = async () => {
    setExporting(true);
    try {
      const blob = await fetchArticleMarkdown(article.id);
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = `${slugify(article.title) || 'article'}.md`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(href);
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setExporting(false);
    }
  };

  const place = [article.section?.name, article.category?.name].filter(Boolean).join(' › ');

  return (
    <Page
      title={article.title}
      description={place}
      actions={
        <div className="flex flex-wrap gap-2">
          <FavoriteButton type="article" id={article.id ?? ''} />
          <Button variant="outline" onClick={() => void exportMarkdown()} disabled={exporting}>
            <Download />
            {t('articles.actions.export')}
          </Button>
          {canHistory ? (
            <Button variant="outline" onClick={() => setHistoryOpen(true)}>
              <History />
              {t('articles.actions.history')}
            </Button>
          ) : null}
          {canArchive ? (
            <Button variant="outline" onClick={() => setConfirm(archived ? 'restore' : 'archive')}>
              {archived ? <ArchiveRestore /> : <Archive />}
              {archived ? t('articles.actions.restore') : t('articles.actions.archive')}
            </Button>
          ) : null}
          {canDelete && archived ? (
            <Button variant="outline" onClick={() => setConfirm('delete')}>
              <Trash2 />
              {t('articles.actions.delete')}
            </Button>
          ) : null}
          {canEdit && !archived ? (
            <Button asChild>
              <Link to="/articles/$articleId/edit" params={{ articleId: article.id }}>
                <Pencil />
                {t('articles.actions.edit')}
              </Link>
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {archived ? (
          <Badge variant="secondary">
            {t('articles.archivedOn', { date: formatDate(article.archived_at ?? '') })}
          </Badge>
        ) : null}
        <span>
          {article.updated_by
            ? t('articles.updatedBy', {
                person: article.updated_by.name,
                date: formatDateTime(article.updated_at),
              })
            : t('articles.updatedAt', { date: formatDateTime(article.updated_at) })}
        </span>
        <span aria-hidden>·</span>
        <span>{t('articles.versionLabel', { version: article.version })}</span>
      </div>
      {article.content.length === 0 ? (
        <EmptyState title={t('articles.emptyContent')} />
      ) : (
        <LazyArticleEditor
          key={article.version}
          articleId={article.id}
          initialContent={article.content}
          editable={false}
          label={article.title}
        />
      )}
      {canHistory ? (
        <HistorySheet article={article} open={historyOpen} onOpenChange={setHistoryOpen} />
      ) : null}
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={
          confirm ? t(`articles.confirm.${confirm}Title` as const, { title: article.title }) : ''
        }
        description={confirm ? t(`articles.confirm.${confirm}Description` as const) : undefined}
        confirmLabel={confirm ? t(`articles.actions.${confirm}` as const) : ''}
        tone={confirm === 'restore' ? 'default' : 'destructive'}
        onConfirm={async () => {
          if (confirm === 'delete') {
            await remove.mutateAsync(article.id);
            toast.success(t('articles.confirm.deleted', { title: article.title }));
            await navigate({ to: '/articles', replace: true });
          } else if (confirm) {
            await archive.mutateAsync({ id: article.id, archive: confirm === 'archive' });
            toast.success(
              t(confirm === 'archive' ? 'articles.confirm.archived' : 'articles.confirm.restored', {
                title: article.title,
              }),
            );
          }
        }}
      />
    </Page>
  );
}

/** Nom de fichier lisible à partir du titre. */
function slugify(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

/* ---------- Historique et restauration ---------- */

function HistorySheet({
  article,
  open,
  onOpenChange,
}: {
  article: ArticleDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const versions = useArticleVersions(article.id, page, open);
  const [selected, setSelected] = useState<number | null>(null);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t('articles.history.title')}</SheetTitle>
          <SheetDescription>
            {t('articles.history.description', { version: article.version })}
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-3 px-4 pb-4">
          {versions.isPending ? (
            <LoadingState />
          ) : versions.isError ? (
            <ErrorState error={versions.error} onRetry={() => void versions.refetch()} />
          ) : versions.data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('articles.history.empty')}</p>
          ) : (
            <>
              <ol className="divide-y divide-border rounded-md border border-border">
                {versions.data.items.map((version) => {
                  const current = version.version === article.version;
                  return (
                    <li key={version.version}>
                      <button
                        type="button"
                        onClick={() => setSelected(version.version)}
                        className={cn(
                          'flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
                          current && 'bg-accent/50',
                        )}
                      >
                        <span className="flex w-full items-center justify-between gap-2 font-medium">
                          <span>{t('articles.versionLabel', { version: version.version })}</span>
                          {current ? (
                            <Badge variant="secondary">{t('articles.history.current')}</Badge>
                          ) : null}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {version.title}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(version.created_at)}
                          {version.edited_by ? ` · ${version.edited_by.name}` : ''}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <DataTablePagination meta={versions.data.meta} onPageChange={setPage} />
            </>
          )}
        </div>
      </SheetContent>
      {selected !== null ? (
        <VersionDialog article={article} version={selected} onClose={() => setSelected(null)} />
      ) : null}
    </Sheet>
  );
}

function VersionDialog({
  article,
  version,
  onClose,
}: {
  article: ArticleDetail;
  version: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const detail = useArticleVersion(article.id, version);
  const restore = useRestoreVersion();
  const articleQuery = useArticle(article.id);
  const [confirming, setConfirming] = useState(false);
  const current = version === article.version;

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{detail.data?.title ?? t('articles.versionLabel', { version })}</DialogTitle>
          <DialogDescription>
            {t('articles.versionLabel', { version })}
            {detail.data
              ? ` · ${formatDateTime(detail.data.created_at)}${detail.data.edited_by ? ` · ${detail.data.edited_by.name}` : ''}`
              : ''}
          </DialogDescription>
        </DialogHeader>
        {detail.isPending ? (
          <LoadingState />
        ) : detail.isError ? (
          <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
        ) : (
          <LazyArticleEditor
            articleId={article.id}
            initialContent={detail.data.content}
            editable={false}
            label={t('articles.versionLabel', { version })}
          />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('articles.history.close')}
          </Button>
          {current ? null : (
            <Button disabled={!detail.data} onClick={() => setConfirming(true)}>
              {t('articles.history.restore')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('articles.history.restoreTitle', { version })}
        description={t('articles.history.restoreDescription', { current: article.version })}
        confirmLabel={t('articles.history.restore')}
        onConfirm={async () => {
          try {
            const restored = await restore.mutateAsync({
              id: article.id,
              version,
              current: article.version,
            });
            toast.success(
              t('articles.history.restored', { version, next: restored.version }),
              restored.dropped_images
                ? {
                    description: t('articles.history.droppedImages', {
                      count: restored.dropped_images,
                    }),
                  }
                : undefined,
            );
            onClose();
          } catch (error) {
            // Version modifiée entre-temps : on recharge, l'erreur reste affichée dans le dialogue.
            void articleQuery.refetch();
            throw error;
          }
        }}
      />
    </Dialog>
  );
}
