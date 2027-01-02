// L'APERÇU d'un flyer à remplir (image WebP, zone de contact vide), lu sur le stockage privé.
//
// `/apporteur/dossier/<id>/<jeton>/supports/flyer-a5/<clé>/apercu/<recto|verso>`.
// Mêmes gardes que le PDF : lien personnel valide, dossier signé, hors mode restreint, lien d'exemple exclu,
// interrupteur des fiches, NOUVEL espace ; et `APPORTEUR_FLYERS_A5_ENABLED`. Clé ou face inconnue : 404 neutre.
// Cache privé court, jamais partagé, jamais indexé. L'image ne porte rien de la personne : elle est servie même
// sans téléphone au dossier.

import { getClientIp } from "@/lib/client-ip";
import { getObjectBufferR2, isR2Configured } from "@/lib/r2-storage";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { cleApercuFlyerA5, FACES_APERCU_A5 } from "@/features/apporteurs-reseau/documents-prives";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { flyersA5Actifs } from "@/features/apporteurs-reseau/supports/flyers-a5/interrupteur";
import { flyerA5 } from "@/features/apporteurs-reseau/supports/flyers-a5/modele";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENTETES_COMMUNS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
} as const;

const texte = (corps: string, status: number): Response =>
  new Response(corps, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "private, no-store",
      ...ENTETES_COMMUNS,
    },
  });
const introuvable = (): Response => texte("Page introuvable.", 404);

export async function GET(
  _requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string; cle: string; face: string }> },
): Promise<Response> {
  const { id, jeton, cle, face: demandee } = await params;
  if (!flyersA5Actifs() || !supportsFichesActifs() || !espaceV10Pour(id)) return introuvable();
  // Listes blanches AVANT tout accès : une clé ou une face inconnue ne coûte ni débit, ni base, ni stockage.
  const flyer = flyerA5(cle);
  const face = FACES_APERCU_A5.find((f) => f === demandee);
  if (!flyer || !face) return introuvable();
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  // Un tiroir montre jusqu'à huit vignettes : la limite est plus haute que celle des PDF.
  const debit = await checkRateLimit(`apporteur-dossier:flyer-a5-apercu:${ip ?? "sans-ip"}`, {
    limit: 300,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) return texte("Trop de demandes", 429);
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return introuvable();
  try {
    const dossier = await lireDossierParLien(id, jeton);
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return introuvable();
    if (!isR2Configured()) return introuvable();
    const image = await getObjectBufferR2(cleApercuFlyerA5(flyer.cle, face));
    if (
      !image ||
      image.subarray(0, 4).toString("latin1") !== "RIFF" ||
      image.subarray(8, 12).toString("latin1") !== "WEBP"
    )
      return introuvable();
    return new Response(image as Uint8Array<ArrayBuffer>, {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(image.byteLength),
        "Cache-Control": "private, max-age=300",
        ...ENTETES_COMMUNS,
      },
    });
  } catch (err) {
    console.error(`[flyer-a5-apercu] en échec (« ${flyer.cle} »)`, nomErreurNeutre(err));
    return introuvable();
  }
}
