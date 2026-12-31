// La CHARTE DE MARQUE, RÉSERVÉE aux apporteurs sous contrat signé (2026-10-09).
//
// `/apporteur/dossier/<apporteurId>/<jeton>/charte` : la page HTML autonome (6 feuilles A4,
// enregistrable en PDF par le navigateur), seulement pour un lien personnel valide d'une fiche
// signée et dans le réseau — même contrôle que la page des outils. Sinon : 404 neutre, sans
// rien dire du cas, avec deux sorties identiques pour tous (l'accueil de CE lien, et
// « Retrouver mon espace »). Jamais en cache partagé, jamais indexée.

import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { CHARTE_HTML } from "@/features/apporteurs-reseau/charte-de-marque-html";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

export const dynamic = "force-dynamic";

const ENTETES_PRIVES = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
} as const;

/** La même page dans tous les cas. `encodeURIComponent` ne laisse passer ni guillemet ni chevron. */
function pageIntrouvable(id: string, jeton: string): string {
  const accueil = `/apporteur/dossier/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}`;
  const lien = (href: string, texte: string) =>
    `<p><a href="${href}" style="display:inline-block;padding:14px 0">${texte}</a></p>`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page introuvable — Axion-IA.com</title></head><body style="font-family:system-ui,sans-serif;font-size:18px;margin:0;padding:24px"><main><h1>Page introuvable.</h1>${lien(accueil, "Retour à mon espace")}${lien("/apporteur/dossier/retrouver", "Retrouver mon espace")}</main></body></html>`;
}

export async function GET(
  _requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string }> },
): Promise<Response> {
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  // Plafond large : un usage normal ne l'atteint pas. Une panne du compteur laisse passer.
  const debit = await checkRateLimit(`apporteur-dossier:charte:${ip ?? "sans-ip"}`, {
    limit: 60,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) {
    return new Response("Trop de demandes. Réessayez dans quelques minutes.", {
      status: 429,
      headers: { "Content-Type": "text/plain; charset=utf-8", ...ENTETES_PRIVES },
    });
  }
  const { id, jeton } = await params;
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierParLien(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") {
    return new Response(pageIntrouvable(id, jeton), {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8", ...ENTETES_PRIVES },
    });
  }
  return new Response(CHARTE_HTML, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", ...ENTETES_PRIVES },
  });
}
