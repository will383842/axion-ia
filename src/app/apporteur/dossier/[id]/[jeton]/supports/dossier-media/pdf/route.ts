// Le DOSSIER MÉDIA à son nom : `/apporteur/dossier/<id>/<jeton>/supports/dossier-media/pdf?accord=1[&dl=1]`.
// Même garde que les fiches (lien personnel valide, dossier signé, hors mode restreint, lien d'exemple exclu),
// plus `APPORTEUR_GUIDES_ENABLED` et l'ACCORD de la personne (`accord=1`, case cochée). Tout le reste : 404
// neutre. Jamais en cache partagé, jamais indexé. Rien n'est envoyé ni écrit.

import { getClientIp } from "@/lib/client-ip";
import { CONSULTATION, ENREGISTREMENT, enTeteContentDisposition } from "@/lib/content-disposition";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { identiteCarteDe } from "@/features/apporteurs-reseau/carte-visite";
import { lireContexteCarte } from "@/features/apporteurs-reseau/carte-visite-donnees";
import { apparenceCarte } from "@/features/apporteurs-reseau/carte-visite-palettes";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { lireModeleDossierMedia } from "@/features/apporteurs-reseau/supports/guides/dossier-media";
import { rendreDossierMediaPdf } from "@/features/apporteurs-reseau/supports/guides/rendu/dossier-media";
import { guidesActifs } from "@/features/apporteurs-reseau/supports/interrupteur-guides";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENTETES_PRIVES = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
  "Content-Type": "text/plain; charset=utf-8",
} as const;

const introuvable = (): Response =>
  new Response("Page introuvable.", { status: 404, headers: ENTETES_PRIVES });

export async function GET(
  requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string }> },
): Promise<Response> {
  const { id, jeton } = await params;
  if (!guidesActifs()) return introuvable();
  const q = new URL(requete.url).searchParams;
  if (q.get("accord") !== "1") return introuvable();
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  const debit = await checkRateLimit(`apporteur-dossier:dossier-media:${ip ?? "sans-ip"}`, {
    limit: 20,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) {
    return new Response("Trop de demandes", { status: 429, headers: ENTETES_PRIVES });
  }
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return introuvable();
  try {
    const dossier = await lireDossierParLien(id, jeton);
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return introuvable();
    const ctx = await lireContexteCarte(dossier.id);
    const identite = identiteCarteDe(dossier);
    const modele = await lireModeleDossierMedia({
      id: dossier.id,
      ...identite,
      accord: apparenceCarte(ctx, null).accord,
    });
    const octets = await rendreDossierMediaPdf(modele);
    return new Response(new Uint8Array(octets), {
      status: 200,
      headers: {
        ...ENTETES_PRIVES,
        "Content-Type": "application/pdf",
        "Content-Disposition": enTeteContentDisposition(
          q.get("dl") === "1" ? ENREGISTREMENT : CONSULTATION,
          "dossier-media-axion-ia-com.pdf",
        ),
      },
    });
  } catch (err) {
    console.error("[dossier-media] rendu en échec", nomErreurNeutre(err));
    return introuvable();
  }
}
