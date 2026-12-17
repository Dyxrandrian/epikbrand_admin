/**
 * Pages du module, chargées à la demande par le routeur (R35) : second point d'entrée public,
 * à n'importer que via `lazyRouteComponent(() => import('@/features/articles/pages'), …)`.
 */
export { ArticleCreatePage } from './article-form-page';
export { ArticleEditPage } from './article-form-page';
export { ArticlePage } from './article-page';
export { ArticlesPage } from './articles-page';
