import { mediaUrl } from '@/api/media-url';
import { legibleOn, readableOn } from './brand-color';
import type { WorkspaceBranding } from './workspace-store';

const STYLE_ID = 'workspace-brand';
const DEFAULT_TITLE = 'Tupleo';
const DEFAULT_ICON = '/brand/tupleo_icone.svg';

/** Nom affiché de l'application d'un espace : « EpikBrand Admin ». */
export function brandTitle(branding: WorkspaceBranding): string {
  return `${branding.name} Admin`;
}

/** Fond des pages claires et sombres (tokens.css) : la couleur y est ajustée pour rester lisible. */
const LIGHT_BG = '#ffffff';
const DARK_BG = '#0f172a';
const SIDEBAR_BG = '#1e293b';

/**
 * Habille la page aux couleurs de l'espace : variables CSS (boutons, liens, focus, panneau de
 * connexion), titre de l'onglet et icône. Sans habillage, tout revient à Tupleo.
 */
export function applyBranding(branding: WorkspaceBranding | null): void {
  document.getElementById(STYLE_ID)?.remove();
  document.title = branding ? brandTitle(branding) : DEFAULT_TITLE;
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) icon.href = (branding?.logo_url && mediaUrl(branding.logo_url)) || DEFAULT_ICON;

  const color = branding?.brand_color;
  if (!color) return;
  const light = legibleOn(color, LIGHT_BG);
  const dark = legibleOn(color, DARK_BG);
  const sidebar = legibleOn(color, SIDEBAR_BG);
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
:root {
  --primary: ${light}; --primary-foreground: ${readableOn(light)}; --ring: ${light};
  --sidebar-primary: ${sidebar}; --sidebar-primary-foreground: ${readableOn(sidebar)};
  --brand-panel: ${color}; --brand-panel-foreground: ${readableOn(color)};
}
.dark {
  --primary: ${dark}; --primary-foreground: ${readableOn(dark)}; --ring: ${dark};
}`;
  document.head.append(style);
}
