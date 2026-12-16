import type { ReactNode } from 'react';

/** Mise en page commune d'une page de l'application : titre, description, actions, contenu. */
export function Page({
  title,
  description,
  actions,
  wide = false,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  /** Pages denses (tableaux de bord) : occupent la largeur d'un grand écran. */
  wide?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={`mx-auto w-full ${wide ? 'max-w-[96rem]' : 'max-w-6xl'} space-y-6 px-4 py-6 sm:px-6 lg:px-8`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}
