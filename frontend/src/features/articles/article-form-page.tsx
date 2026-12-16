import { useCallback, useEffect, useRef, useState, type BaseSyntheticEvent } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { getRouteApi, Link, useBlocker, useNavigate } from '@tanstack/react-router';
import { AlertTriangle, ArrowLeft, Eye, ImagePlus } from 'lucide-react';
import { Controller, useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { errorMessage } from '@/api/error-message';
import { isApiError } from '@/api/api-error';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { Page } from '@/components/page';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatDateTime } from '@/lib/format';
import {
  fetchArticle,
  useArticle,
  useCategoryOptions,
  useCreateArticle,
  useSectionOptions,
  useUpdateArticle,
  type ArticleBlocks,
  type ArticleDetail,
  type CreateArticleInput,
} from './articles-api';
import { LazyArticleEditor } from './lazy-editor';

const newRoute = getRouteApi('/app/articles/new');
const editRoute = getRouteApi('/app/articles/$articleId/edit');

const NO_CATEGORY = '__none__';

function useArticleSchema() {
  const { t } = useTranslation();
  return z.object({
    title: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .max(200, t('forms.tooLong', { max: 200 })),
    section_id: z.string().min(1, t('forms.required')),
    category_id: z.string(),
  });
}
type ArticleValues = z.infer<ReturnType<typeof useArticleSchema>>;

const toApiContent = (content: ArticleBlocks) => content as CreateArticleInput['content'];
const toCategory = (value: string) => (value === NO_CATEGORY ? null : value);

/* ---------- Création ---------- */

/** Création : pas d'image tant que l'article n'existe pas (elle doit lui être jointe). */
export function ArticleCreatePage() {
  const { t } = useTranslation();
  const search = newRoute.useSearch();
  const navigate = useNavigate();
  const create = useCreateArticle();
  const schema = useArticleSchema();
  const form = useForm<ArticleValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      section_id: search.section_id ?? '',
      category_id: search.category_id ?? NO_CATEGORY,
    },
  });
  const content = useRef<ArticleBlocks>([]);
  const [contentDirty, setContentDirty] = useState(false);
  const [notify, setNotify] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const createArticle = async (values: ArticleValues) => {
    setFormError(null);
    try {
      const article = await create.mutateAsync({
        title: values.title.trim(),
        section_id: values.section_id,
        category_id: toCategory(values.category_id),
        content: toApiContent(content.current),
        notify,
      });
      toast.success(t('articles.form.created'), { description: t('articles.form.imagesNow') });
      await navigate({
        to: '/articles/$articleId/edit',
        params: { articleId: article.id },
        replace: true,
        ignoreBlocker: true,
      });
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  };
  // handleSubmit appelé dans l'événement : la saisie (réf.) n'est lue qu'à l'envoi.
  const submit = (event: BaseSyntheticEvent) => void form.handleSubmit(createArticle)(event);

  const dirty = form.formState.isDirty || contentDirty;

  return (
    <Page title={t('articles.form.createTitle')} actions={<BackLink to="list" />}>
      <form onSubmit={submit} noValidate className="space-y-6">
        <FormError message={formError} />
        <MetaFields form={form} />
        <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          <ImagePlus className="size-4 shrink-0" aria-hidden />
          {t('articles.form.imagesAfterCreate')}
        </p>
        <LazyArticleEditor
          initialContent={undefined}
          editable
          label={t('articles.fields.content')}
          onChange={(blocks) => {
            content.current = blocks;
            setContentDirty(true);
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Checkbox
              id="article-notify"
              checked={notify}
              onCheckedChange={(checked) => setNotify(checked === true)}
            />
            <Label htmlFor="article-notify" className="font-normal">
              {t('articles.form.notify')}
            </Label>
          </div>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? t('actions.working') : t('articles.form.create')}
          </Button>
        </div>
      </form>
      <LeaveGuard dirty={dirty} />
    </Page>
  );
}

/* ---------- Modification ---------- */

export function ArticleEditPage() {
  const { t } = useTranslation();
  const { articleId } = editRoute.useParams();
  const article = useArticle(articleId);

  if (article.isError) {
    return (
      <Page title={t('articles.form.editTitle')}>
        <ErrorState error={article.error} onRetry={() => void article.refetch()} />
      </Page>
    );
  }
  if (!article.data) {
    return (
      <Page title={t('articles.form.editTitle')}>
        <LoadingState />
      </Page>
    );
  }
  // Le formulaire ne lit ces données qu'à sa création : un rafraîchissement du cache n'écrase pas la saisie.
  return <ArticleEditForm key={article.data.id} initial={article.data} />;
}

function ArticleEditForm({ initial }: { initial: ArticleDetail }) {
  const { t } = useTranslation();
  const update = useUpdateArticle();
  const schema = useArticleSchema();
  const form = useForm<ArticleValues>({
    resolver: zodResolver(schema),
    defaultValues: valuesOf(initial),
  });
  /** Version sur laquelle la saisie repose : envoyée au serveur, qui refuse si elle a changé. */
  const [base, setBase] = useState(initial);
  const content = useRef<ArticleBlocks>(initial.content);
  const [contentDirty, setContentDirty] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [editorContent, setEditorContent] = useState(initial.content);
  const [conflict, setConflict] = useState<ArticleDetail | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dirty = form.formState.isDirty || contentDirty;

  const send = useCallback(
    async (version: number) => {
      const values = form.getValues();
      setFormError(null);
      setSaving(true);
      try {
        const saved = await update.mutateAsync({
          id: initial.id,
          body: {
            version,
            title: values.title.trim(),
            section_id: values.section_id,
            category_id: toCategory(values.category_id),
            content: toApiContent(content.current),
          },
        });
        setBase(saved);
        setConflict(null);
        setContentDirty(false);
        form.reset(valuesOf(saved));
        toast.success(t('articles.form.saved', { version: saved.version }));
      } catch (error) {
        if (isApiError(error) && error.code === 'VERSION_CONFLICT') {
          // La saisie reste intacte (formulaire et éditeur) : on lit seulement la version du serveur.
          try {
            setConflict(await fetchArticle(initial.id));
          } catch (readError) {
            setFormError(errorMessage(readError, t));
          }
        } else {
          setFormError(applyApiErrorToForm(form, error, t));
        }
      } finally {
        setSaving(false);
      }
    },
    [form, initial.id, t, update],
  );

  // Le bouton principal repart de la version de base ; écraser une autre version est un choix explicite.
  const save = (event?: BaseSyntheticEvent) =>
    void form.handleSubmit(() => send(base.version))(event);
  const overwrite = () =>
    void form.handleSubmit(() => send(conflict ? conflict.version : base.version))();

  // Ctrl+S / Cmd+S enregistre sans quitter l'éditeur.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const takeServer = (server: ArticleDetail) => {
    form.reset(valuesOf(server));
    content.current = server.content;
    setEditorContent(server.content);
    setEditorKey((key) => key + 1);
    setBase(server);
    setConflict(null);
    setContentDirty(false);
  };

  return (
    <Page
      title={t('articles.form.editTitle')}
      description={t('articles.form.editDescription', {
        version: base.version,
        date: formatDateTime(base.updated_at),
      })}
      actions={
        <div className="flex flex-wrap gap-2">
          <BackLink to="article" articleId={initial.id} />
        </div>
      }
    >
      <form onSubmit={save} noValidate className="space-y-6">
        <FormError message={formError} />
        {conflict ? (
          <ConflictPanel
            server={conflict}
            pending={saving}
            onOverwrite={overwrite}
            onTakeServer={() => takeServer(conflict)}
          />
        ) : null}
        <MetaFields form={form} />
        <LazyArticleEditor
          key={editorKey}
          articleId={initial.id}
          initialContent={editorContent}
          editable
          label={t('articles.fields.content')}
          onChange={(blocks) => {
            content.current = blocks;
            setContentDirty(true);
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">{t('articles.form.shortcut')}</p>
          <Button type="submit" disabled={saving}>
            {saving ? t('actions.working') : t('actions.save')}
          </Button>
        </div>
      </form>
      <LeaveGuard dirty={dirty} />
    </Page>
  );
}

function valuesOf(article: ArticleDetail): ArticleValues {
  return {
    title: article.title,
    section_id: article.section_id,
    category_id: article.category_id ?? NO_CATEGORY,
  };
}

/* ---------- Conflit de version ---------- */

function ConflictPanel({
  server,
  pending,
  onOverwrite,
  onTakeServer,
}: {
  server: ArticleDetail;
  pending: boolean;
  onOverwrite: () => void;
  onTakeServer: () => void;
}) {
  const { t } = useTranslation();
  const [viewing, setViewing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  return (
    <div
      role="alert"
      className="space-y-3 rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 text-sm"
    >
      <p className="flex items-start gap-2 font-medium">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
        {t('articles.conflict.title', {
          person: server.updated_by?.name ?? t('articles.conflict.someone'),
          version: server.version,
          date: formatDateTime(server.updated_at),
        })}
      </p>
      <p className="text-muted-foreground">{t('articles.conflict.kept')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setViewing(true)}>
          <Eye />
          {t('articles.conflict.view')}
        </Button>
        <Button type="button" size="sm" disabled={pending} onClick={onOverwrite}>
          {t('articles.conflict.overwrite')}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(true)}>
          {t('articles.conflict.takeServer')}
        </Button>
      </div>
      <Dialog open={viewing} onOpenChange={setViewing}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{server.title}</DialogTitle>
            <DialogDescription>
              {t('articles.conflict.serverVersion', { version: server.version })}
            </DialogDescription>
          </DialogHeader>
          <LazyArticleEditor
            articleId={server.id}
            initialContent={server.content}
            editable={false}
            label={t('articles.conflict.serverVersion', { version: server.version })}
          />
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('articles.conflict.takeServerTitle')}
        description={t('articles.conflict.takeServerDescription')}
        confirmLabel={t('articles.conflict.takeServer')}
        tone="destructive"
        onConfirm={onTakeServer}
      />
    </div>
  );
}

/* ---------- Champs communs ---------- */

function MetaFields({ form }: { form: UseFormReturn<ArticleValues> }) {
  const { t } = useTranslation();
  const sections = useSectionOptions();
  const categories = useCategoryOptions();
  const errors = form.formState.errors;
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <Field label={t('articles.fields.title')} error={errors.title?.message} required>
        {(control) => <Input {...control} autoComplete="off" {...form.register('title')} />}
      </Field>
      <Controller
        control={form.control}
        name="section_id"
        render={({ field }) => (
          <Field label={t('articles.fields.section')} error={errors.section_id?.message} required>
            {(control) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger {...control} className="w-full">
                  <SelectValue placeholder={t('articles.form.sectionPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {(sections.data ?? []).map((section) => (
                    <SelectItem key={section.id} value={section.id ?? ''}>
                      {section.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="category_id"
        render={({ field }) => (
          <Field label={t('articles.fields.category')} error={errors.category_id?.message}>
            {(control) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger {...control} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_CATEGORY}>{t('articles.form.noCategory')}</SelectItem>
                  {(categories.data ?? []).map((category) => (
                    <SelectItem key={category.id} value={category.id ?? ''}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        )}
      />
    </div>
  );
}

function BackLink(props: { to: 'list' } | { to: 'article'; articleId: string }) {
  const { t } = useTranslation();
  return (
    <Button asChild variant="outline">
      {props.to === 'list' ? (
        <Link to="/articles">
          <ArrowLeft />
          {t('articles.backToList')}
        </Link>
      ) : (
        <Link to="/articles/$articleId" params={{ articleId: props.articleId }}>
          <ArrowLeft />
          {t('articles.form.backToArticle')}
        </Link>
      )}
    </Button>
  );
}

/** Avertit avant de quitter la page (navigation interne ou fermeture de l'onglet) avec une saisie non enregistrée. */
function LeaveGuard({ dirty }: { dirty: boolean }) {
  const { t } = useTranslation();
  const blocker = useBlocker({
    shouldBlockFn: () => dirty,
    enableBeforeUnload: dirty,
    withResolver: true,
  });
  return (
    <AlertDialog
      open={blocker.status === 'blocked'}
      onOpenChange={(open) => {
        if (!open && blocker.status === 'blocked') blocker.reset();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('articles.form.leaveTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('articles.form.leaveDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('articles.form.stay')}</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => (blocker.status === 'blocked' ? blocker.proceed() : undefined)}
          >
            {t('articles.form.leave')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
