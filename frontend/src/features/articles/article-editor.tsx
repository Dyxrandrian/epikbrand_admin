import '@blocknote/shadcn/style.css';
import { useMemo } from 'react';
import { BlockNoteSchema, defaultBlockSpecs, type PartialBlock } from '@blocknote/core';
import { fr } from '@blocknote/core/locales';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/shadcn';
import { useTranslation } from 'react-i18next';
import { checkUpload, signedLink, uploadFile } from '@/features/files';
import { useTheme } from '@/theme/use-theme';
import type { ArticleBlocks } from './articles-api';

/*
 * Blocs acceptés par le serveur (article-blocks.ts) : ni fichier, ni audio, ni vidéo, ni liste
 * repliable. L'image n'est proposée qu'une fois l'article créé (elle doit lui être jointe).
 */
const {
  paragraph,
  heading,
  bulletListItem,
  numberedListItem,
  checkListItem,
  quote,
  codeBlock,
  table,
  divider,
  image,
} = defaultBlockSpecs;
const textBlocks = {
  paragraph,
  heading,
  bulletListItem,
  numberedListItem,
  checkListItem,
  quote,
  codeBlock,
  table,
  divider,
};
const schemaWithImages = BlockNoteSchema.create({ blockSpecs: { ...textBlocks, image } });
const schemaWithoutImages = BlockNoteSchema.create({ blockSpecs: textBlocks });

/** Adresse privée d'un fichier (/api/v1/files/<id>/content) → identifiant. */
const PRIVATE_FILE = /\/files\/([0-9a-f-]{36})\/content$/;

export interface ArticleEditorProps {
  initialContent: ArticleBlocks | undefined;
  /** Article déjà créé : les images peuvent y être jointes. Absent : pas de bloc image. */
  articleId?: string;
  editable: boolean;
  onChange?: (content: ArticleBlocks) => void;
  /** Libellé accessible de la zone d'édition. */
  label: string;
}

/**
 * Éditeur BlockNote. Les images privées s'affichent via un lien signé de 5 minutes (R15) :
 * jamais de jeton dans l'adresse d'une image.
 */
export default function ArticleEditor({
  initialContent,
  articleId,
  editable,
  onChange,
  label,
}: ArticleEditorProps) {
  const { t } = useTranslation();
  const { resolvedTheme } = useTheme();
  const withImages = Boolean(articleId);
  const content = useMemo(
    () =>
      initialContent && initialContent.length > 0
        ? (initialContent as unknown as PartialBlock[])
        : undefined,
    [initialContent],
  );

  const editor = useCreateBlockNote(
    {
      schema: withImages ? schemaWithImages : schemaWithoutImages,
      dictionary: fr,
      // La zone de saisie elle-même porte le nom (lecteurs d'écran, R30).
      domAttributes: { editor: { 'aria-label': label } },
      initialContent: content,
      resolveFileUrl: async (url) => {
        const id = PRIVATE_FILE.exec(url)?.[1];
        return id ? signedLink(id, true) : url;
      },
      uploadFile: articleId
        ? async (file) => {
            if (!file.type.startsWith('image/')) throw new Error(t('articles.editor.imagesOnly'));
            const problem = checkUpload(file, 'attachment', t);
            if (problem) throw new Error(problem);
            const stored = await uploadFile({
              file,
              purpose: 'attachment',
              parent: { kind: 'article', id: articleId },
            });
            if (!stored.url) throw new Error(t('articles.editor.uploadFailed'));
            return stored.url;
          }
        : undefined,
    },
    [withImages, articleId],
  );

  return (
    <section
      aria-label={label}
      className="min-h-64 rounded-md border border-border bg-background py-3"
    >
      <BlockNoteView
        editor={editor}
        editable={editable}
        theme={resolvedTheme}
        onChange={() => onChange?.(editor.document as unknown as ArticleBlocks)}
      />
    </section>
  );
}
