// Les IMAGES du kit réseaux (bannières ordinateur et mobile, photo de profil), RÉSERVÉES aux apporteurs sous
// contrat signé : `/apporteur/dossier/<id>/<jeton>/supports/kit-reseaux/<pièce>/png[?accord=f|m][&dl=1]`.
// Même garde que les fiches PDF : lien personnel valide, dossier signé, hors mode restreint, lien d'exemple
// exclu, interrupteur `APPORTEUR_KIT_RESEAUX_ENABLED`, LISTE BLANCHE des pièces. Tout autre cas : 404 neutre.
// Jamais en cache partagé, jamais indexée, nom de fichier neutre. Palette : prune pour « elle », vert pour
// « lui », neutre sinon (page hors ligne). Le logo officiel n'est jamais modifié.

import { CONSULTATION, ENREGISTREMENT, enTeteContentDisposition } from "@/lib/content-disposition";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { lireContexteCarte } from "@/features/apporteurs-reseau/carte-visite-donnees";
import { clePalette } from "@/features/apporteurs-reseau/carte-visite-palettes";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { rendreKitPng } from "@/features/apporteurs-reseau/supports/kit-reseaux-visuels";
import { pieceKit } from "@/features/apporteurs-reseau/supports/kit-reseaux-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENTETES_PRIVES = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
} as const;

const introuvable = (): Response =>
  new Response("Page introuvable.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...ENTETES_PRIVES },
  });

const limite = (): Response =>
  new Response("Trop de demandes", {
    status: 429,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...ENTETES_PRIVES },
  });

export async function GET(
  requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string; piece: string }> },
): Promise<Response> {
  const { id, jeton, piece: brute } = await params;
  if (!kitReseauxActif()) return introuvable();
  // Liste blanche AVANT tout accès : une pièce inconnue ne coûte ni débit ni base.
  const piece = pieceKit(brute);
  if (!piece) return introuvable();
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  const debit = await checkRateLimit(`apporteur-dossier:kit-reseaux:${ip ?? "sans-ip"}`, {
    limit: 20,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) return limite();
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return introuvable();
  try {
    const q = new URL(requete.url).searchParams;
    const dossier = await lireDossierParLien(id, jeton);
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return introuvable();
    const ctx = await lireContexteCarte(dossier.id);
    const accord = ctx.accordPage === "n" ? (q.get("accord") === "f" ? "f" : "m") : ctx.accordPage;
    const octets = await rendreKitPng(
      piece,
      { prenom: dossier.prenom, nom: dossier.nom },
      clePalette(ctx.pageEnLigne, ctx.palette),
      accord,
    );
    return new Response(new Uint8Array(octets), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(octets.length),
        "Content-Disposition": enTeteContentDisposition(
          q.get("dl") === "1" ? ENREGISTREMENT : CONSULTATION,
          `axion-ia-${piece}.png`,
        ),
        ...ENTETES_PRIVES,
      },
    });
  } catch (err) {
    console.error(`[kit-reseaux-png] rendu en échec (pièce « ${piece} »)`, nomErreurNeutre(err));
    return introuvable();
  }
}
