// Adresse de l'aperçu d'un job (relecture dans la console). Module PUR (lu aussi par le proxy).

export const SEGMENT_APERCU_CONTENU = "apercu-contenu";

/** Chemin de l'aperçu, signé par le jeton (`createPreviewToken`). */
export function cheminApercuContenu(jobId: string, jeton: string): string {
  return `/fr/${SEGMENT_APERCU_CONTENU}/${encodeURIComponent(jobId)}?t=${encodeURIComponent(jeton)}`;
}

const RE_APERCU = /^\/(?:fr|en)\/apercu-contenu\/[^/]+\/?$/;

/** Vrai pour la page d'aperçu : framable par la console (même origine), jamais en cache ni indexée. */
export function estApercuContenu(pathname: string): boolean {
  return RE_APERCU.test(pathname);
}

/** En-têtes de la page d'aperçu (posés par le proxy, qui l'emporte sur `next.config`). */
export const ENTETES_APERCU_CONTENU: Readonly<Record<string, string>> = {
  "X-Frame-Options": "SAMEORIGIN",
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};
