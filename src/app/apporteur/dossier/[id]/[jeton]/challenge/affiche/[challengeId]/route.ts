// L'AFFICHE A4 d'un challenge, RÉSERVÉE aux apporteurs sous contrat signé.
//
// `/apporteur/dossier/<id>/<jeton>/challenge/affiche/<challengeId>` : HTML autonome, une feuille.
// Même garde que le règlement : interrupteur de l'espace, identifiant valide, lien personnel
// valide, dossier signé, hors mode restreint, lien d'exemple exclu, challenge lisible. Tout autre
// cas : 404 neutre, sans rien dire du cas. Jamais en cache partagé, jamais indexée.

import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import { modeleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import { afficheHtml } from "@/features/apporteurs-reseau/challenge-affiche-html";
import { lireAfficheChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";

export const dynamic = "force-dynamic";

const ENTETES_PRIVES = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const introuvable = (): Response =>
  new Response("Page introuvable.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...ENTETES_PRIVES },
  });

export async function GET(
  _requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string; challengeId: string }> },
): Promise<Response> {
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  // Plafond large : un usage normal ne l'atteint pas. Une panne du compteur laisse passer.
  const debit = await checkRateLimit(`apporteur-dossier:affiche:${ip ?? "sans-ip"}`, {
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
  const { id, jeton, challengeId } = await params;
  if (!challengesEspaceActifs()) return introuvable();
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE || !UUID.test(challengeId)) return introuvable();
  try {
    const dossier = await lireDossierParLien(id, jeton);
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return introuvable();
    // Réservé : seulement avec sa période à elle, et ses dates.
    const vue = await lireAfficheChallenge(
      challengeId,
      jourParis(new Date()),
      false,
      false,
      dossier.id,
    );
    if (!vue) return introuvable();
    return new Response(afficheHtml(modeleAffiche(vue)), {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8", ...ENTETES_PRIVES },
    });
  } catch (err) {
    signalerErreurReseau("challenge : affiche", err);
    return introuvable();
  }
}
