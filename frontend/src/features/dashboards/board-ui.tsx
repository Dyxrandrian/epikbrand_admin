import type { ReactNode } from 'react';
import { Link, type LinkProps } from '@tanstack/react-router';
import { mediaUrl } from '@/api/media-url';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

/** Grille des widgets : 12 colonnes sur grand écran, une seule sur mobile. */
export function BoardGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 lg:grid-cols-6 xl:grid-cols-12">{children}</div>;
}

/** Largeur d'un widget dans la grille. */
export const SPAN = {
  third: 'lg:col-span-3 xl:col-span-4',
  quarter: 'lg:col-span-3 xl:col-span-3',
  half: 'lg:col-span-6 xl:col-span-6',
  wide: 'lg:col-span-6 xl:col-span-6',
  twoThirds: 'lg:col-span-6 xl:col-span-8',
  full: 'lg:col-span-6 xl:col-span-12',
} as const;

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function PersonAvatar({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  return (
    <Avatar size="sm">
      {avatarUrl ? <AvatarImage src={mediaUrl(avatarUrl)} alt="" /> : null}
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}

/** Petite liste de lignes cliquables (alertes, activité récente). */
export function ItemList({
  items,
  empty,
}: {
  items: {
    key: string;
    title: ReactNode;
    meta?: ReactNode;
    aside?: ReactNode;
    to?: LinkProps['to'];
    params?: LinkProps['params'];
    href?: string;
  }[];
  empty: string;
}) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="-mx-2 flex flex-col">
      {items.map((item) => {
        const body = (
          <>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm">{item.title}</span>
              {item.meta ? (
                <span className="truncate text-xs text-muted-foreground">{item.meta}</span>
              ) : null}
            </span>
            {item.aside ? (
              <span className="shrink-0 text-right text-sm tabular-nums">{item.aside}</span>
            ) : null}
          </>
        );
        const className = cn(
          'flex items-center justify-between gap-3 rounded-md px-2 py-1.5',
          (item.to || item.href) &&
            'outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring',
        );
        return (
          <li key={item.key}>
            {item.to ? (
              <Link to={item.to} params={item.params} className={className}>
                {body}
              </Link>
            ) : item.href ? (
              // Lien venant du serveur (notification) : chemin interne de l'application
              <Link to={item.href as LinkProps['to']} className={className}>
                {body}
              </Link>
            ) : (
              <div className={className}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Rangée de petits chiffres sous un chiffre principal. */
export function MiniStats({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="truncate font-medium whitespace-nowrap tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
