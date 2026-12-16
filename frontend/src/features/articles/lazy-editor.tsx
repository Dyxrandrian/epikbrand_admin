import { lazy, Suspense } from 'react';
import { LoadingState } from '@/components/states/loading-state';
import type { ArticleEditorProps } from './article-editor';

/* L'éditeur (BlockNote, ProseMirror) est chargé seulement quand un article s'affiche. */
const ArticleEditor = lazy(() => import('./article-editor'));

export function LazyArticleEditor(props: ArticleEditorProps) {
  return (
    <Suspense fallback={<LoadingState />}>
      <ArticleEditor {...props} />
    </Suspense>
  );
}
