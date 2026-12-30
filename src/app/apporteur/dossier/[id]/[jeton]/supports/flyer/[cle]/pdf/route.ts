// Un FLYER 2027 (ou le dépliant) au nom de la personne, en PDF (deux faces).
//
// `/apporteur/dossier/<id>/<jeton>/supports/flyer/<clé>/pdf[?sortie=imprimeur|bureau][&dl=1]`.
// Même garde que les fiches : lien personnel valide, dossier signé, hors mode restreint, lien d'exemple exclu,
// interrupteur des fiches ; en plus, le NOUVEL espace pour cette personne. Clé inconnue, flyer à prix, pas de
// téléphone au dossier : 404 neutre. Le dépliant (`depliant`) demande en plus le réglage du kit et celui des
// flyers à prix. Jamais en cache partagé, jamais indexé, nom de fichier neutre.

import { getClientIp } from "@/lib/client-ip";
import { dispositionDemandee } from "@/lib/content-disposition";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { assurerCodeCarte, urlCarte } from "@/features/apporteurs-reseau/carte-code";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import {
  DEPLIANT,
  flyerVisible,
  nomFlyer,
  telephoneFlyer,
} from "@/features/apporteurs-reseau/supports/flyers-2027/modele";
import { rendreFlyerPdf } from "@/features/apporteurs-reseau/supports/flyers-2027/rendu/pdf";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";
import { flyersPrixActifs } from "@/features/apporteurs-reseau/supports/interrupteur-flyers-prix";
import { kitImprimerActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-imprimer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENTETES_PRIVES = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
} as const;

const texte = (corps: string, status: number): Response =>
  new Response(corps, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...ENTETES_PRIVES },
  });
const introuvable = (): Response => texte("Page introuvable.", 404);

export async function GET(
  requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string; cle: string }> },
): Promise<Response> {
  const { id, jeton, cle } = await params;
  if (!supportsFichesActifs() || !espaceV10Pour(id)) return introuvable();
  // Liste blanche AVANT tout accès : une clé inconnue ou cachée ne coûte ni débit ni base.
  const flyer =
    cle === DEPLIANT.cle
      ? kitImprimerActif() && flyersPrixActifs()
        ? DEPLIANT
        : null
      : flyerVisible(cle, flyersPrixActifs());
  if (!flyer) return introuvable();
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  const debit = await checkRateLimit(`apporteur-dossier:flyer:${ip ?? "sans-ip"}`, {
    limit: 20,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) return texte("Trop de demandes", 429);
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return introuvable();
  try {
    const q = new URL(requete.url).searchParams;
    const dossier = await lireDossierParLien(id, jeton);
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return introuvable();
    const telephone = telephoneFlyer(dossier.telephone);
    if (!telephone) return introuvable();
    const code = await assurerCodeCarte(dossier.id);
    if (!code) return introuvable();
    const sortie = q.get("sortie") === "imprimeur" ? "imprimeur" : "bureau";
    const octets = await rendreFlyerPdf(
      flyer,
      { nom: nomFlyer(dossier.prenom, dossier.nom), telephone, urlQr: urlCarte(code) },
      sortie,
    );
    const nomFichier = `axion-ia-${flyer === DEPLIANT ? "" : "flyer-"}${flyer.cle}${sortie === "imprimeur" ? "-imprimeur" : ""}.pdf`;
    return new Response(new Uint8Array(octets), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${dispositionDemandee(requete.url)}; filename="${nomFichier}"`,
        ...ENTETES_PRIVES,
      },
    });
  } catch (err) {
    console.error(`[flyer-pdf] rendu en échec (flyer « ${flyer.cle} »)`, nomErreurNeutre(err));
    return introuvable();
  }
}
