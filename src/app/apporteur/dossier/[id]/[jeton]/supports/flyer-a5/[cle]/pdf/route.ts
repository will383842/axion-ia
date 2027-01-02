// Un FLYER À REMPLIR au nom de la personne, en PDF : nom, téléphone et QR posés sur le fond déposé.
//
// `/apporteur/dossier/<id>/<jeton>/supports/flyer-a5/<clé>/pdf[?sortie=imprimeur][&dl=1]`.
// Mêmes gardes que les flyers : lien personnel valide, dossier signé, hors mode restreint, lien d'exemple exclu,
// interrupteur des fiches, NOUVEL espace ; et `APPORTEUR_FLYERS_A5_ENABLED`. Clé inconnue : 404 neutre. Sans
// téléphone au dossier, le nom prend sa place. Fond absent ou illisible, ni téléphone ni nom écrivable : « pas
// disponible », jamais un flyer vide. Jamais en cache partagé, jamais indexé, nom de fichier neutre.

import { getClientIp } from "@/lib/client-ip";
import { dispositionDemandee } from "@/lib/content-disposition";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { assurerCodeCarte, urlCarte } from "@/features/apporteurs-reseau/carte-code";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { cleFondFlyerA5, lirePdfPrive } from "@/features/apporteurs-reseau/documents-prives";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { nomFlyer, telephoneFlyer } from "@/features/apporteurs-reseau/supports/flyers-2027/modele";
import { assemblerFlyerA5 } from "@/features/apporteurs-reseau/supports/flyers-a5/assemblage";
import { flyersA5Actifs } from "@/features/apporteurs-reseau/supports/flyers-a5/interrupteur";
import { flyerA5 } from "@/features/apporteurs-reseau/supports/flyers-a5/modele";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";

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
const indisponible = (): Response => texte("Ce document n'est pas disponible.", 404);

export async function GET(
  requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string; cle: string }> },
): Promise<Response> {
  const { id, jeton, cle } = await params;
  if (!flyersA5Actifs() || !supportsFichesActifs() || !espaceV10Pour(id)) return introuvable();
  // Liste blanche AVANT tout accès : une clé inconnue ne coûte ni débit ni base.
  const flyer = flyerA5(cle);
  if (!flyer) return introuvable();
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  const debit = await checkRateLimit(`apporteur-dossier:flyer-a5:${ip ?? "sans-ip"}`, {
    limit: 20,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) return texte("Trop de demandes", 429);
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return introuvable();
  try {
    const dossier = await lireDossierParLien(id, jeton);
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return introuvable();
    const telephone = telephoneFlyer(dossier.telephone) ?? "";
    const code = await assurerCodeCarte(dossier.id);
    if (!code) return introuvable();
    const fond = await lirePdfPrive(cleFondFlyerA5(flyer.cle), `fond du flyer ${flyer.cle}`);
    if (!fond) return indisponible();
    const sortie =
      new URL(requete.url).searchParams.get("sortie") === "imprimeur" ? "imprimeur" : "bureau";
    let octets: Uint8Array;
    try {
      octets = await assemblerFlyerA5(
        flyer,
        fond,
        { nom: nomFlyer(dossier.prenom, dossier.nom), telephone, urlQr: urlCarte(code) },
        sortie,
      );
    } catch (err) {
      console.error(
        `[flyer-a5-pdf] document non fabriqué (« ${flyer.cle} »)`,
        nomErreurNeutre(err),
      );
      return indisponible();
    }
    const nomFichier = `axion-ia-flyer-${flyer.cle}${sortie === "imprimeur" ? "-imprimeur" : ""}.pdf`;
    return new Response(octets as Uint8Array<ArrayBuffer>, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${dispositionDemandee(requete.url)}; filename="${nomFichier}"`,
        "Content-Length": String(octets.byteLength),
        ...ENTETES_PRIVES,
      },
    });
  } catch (err) {
    console.error(`[flyer-a5-pdf] en échec (« ${flyer.cle} »)`, nomErreurNeutre(err));
    return introuvable();
  }
}
