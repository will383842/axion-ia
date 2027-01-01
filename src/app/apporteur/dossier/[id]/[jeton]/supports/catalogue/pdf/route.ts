// Le CATALOGUE 2027 (48 pages), avec le nom, le téléphone et le QR de la personne en page 48.
//
// `/apporteur/dossier/<id>/<jeton>/supports/catalogue/pdf[?sortie=imprimeur][&dl=1]`.
// Même garde que les flyers : lien personnel valide, dossier signé, hors mode restreint, lien d'exemple exclu,
// interrupteur des fiches, NOUVEL espace ; et `APPORTEUR_CATALOGUE_2027_ENABLED`. Sans téléphone, le document
// reste servi. Fond absent ou illisible : 404 neutre. Jamais en cache partagé, jamais indexé.

import { getClientIp } from "@/lib/client-ip";
import { dispositionDemandee } from "@/lib/content-disposition";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { SITE_URL } from "@/lib/site-url";
import { assurerCodeCarte, urlCarte } from "@/features/apporteurs-reseau/carte-code";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { CLE_R2_CATALOGUE_2027, lirePdfPrive } from "@/features/apporteurs-reseau/documents-prives";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { assemblerCatalogue } from "@/features/apporteurs-reseau/supports/catalogue-2027/assemblage";
import { catalogue2027Actif } from "@/features/apporteurs-reseau/supports/catalogue-2027/interrupteur";
import { CLE_R2_CATALOGUE_2027_IMPRIMEUR } from "@/features/apporteurs-reseau/supports/catalogue-2027/modele";
import { nomFlyer, telephoneFlyer } from "@/features/apporteurs-reseau/supports/flyers-2027/modele";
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

export async function GET(
  requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string }> },
): Promise<Response> {
  const { id, jeton } = await params;
  if (!catalogue2027Actif() || !supportsFichesActifs() || !espaceV10Pour(id)) return introuvable();
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  const debit = await checkRateLimit(`apporteur-dossier:catalogue:${ip ?? "sans-ip"}`, {
    limit: 10,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) return texte("Trop de demandes", 429);
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return introuvable();
  try {
    const dossier = await lireDossierParLien(id, jeton);
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return introuvable();
    const sortie =
      new URL(requete.url).searchParams.get("sortie") === "imprimeur" ? "imprimeur" : "bureau";
    const fond = await lirePdfPrive(
      sortie === "imprimeur" ? CLE_R2_CATALOGUE_2027_IMPRIMEUR : CLE_R2_CATALOGUE_2027,
      "catalogue 2027",
    );
    if (!fond) return introuvable();
    // Sans code de carte (table absente, panne) : le QR mène à l'adresse publique.
    const code = await assurerCodeCarte(dossier.id).catch(() => null);
    const octets = await assemblerCatalogue(
      fond,
      {
        nom: nomFlyer(dossier.prenom, dossier.nom),
        telephone: telephoneFlyer(dossier.telephone),
        urlQr: code ? urlCarte(code) : SITE_URL,
      },
      sortie,
    );
    const nomFichier = `axion-ia-catalogue-2027${sortie === "imprimeur" ? "-imprimeur" : ""}.pdf`;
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
    console.error("[catalogue-pdf] assemblage en échec", nomErreurNeutre(err));
    return introuvable();
  }
}
