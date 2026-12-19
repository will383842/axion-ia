/**
 * Document HTML complet de la page « QR code inactif » v2027 (la route est un gestionnaire, sans layout).
 * `noindex, nofollow`, polices du système (aucun chargement de police pour une page de secours).
 */
import { renderToStaticMarkup } from "react-dom/server";

import { PageQrInactif } from "./PageQrInactif";
import { TITRE } from "./contenu-2027";

export function htmlQrInactif(): string {
  return `<!doctype html>${renderToStaticMarkup(
    <html lang="fr">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex, nofollow" />
        <title>{TITRE}</title>
      </head>
      <body style={{ margin: 0 }}>
        <PageQrInactif />
      </body>
    </html>,
  )}`;
}
