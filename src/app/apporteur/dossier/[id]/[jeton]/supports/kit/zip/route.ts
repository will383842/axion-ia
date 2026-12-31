// « TOUT TÉLÉCHARGER » : le kit à imprimer de la personne en un seul dossier compressé.
//
// `/apporteur/dossier/<id>/<jeton>/supports/kit/zip[?accord=f|m]` → `imprimeur/` et `chez-moi/`, noms numérotés.
// Mêmes gardes que le PDF d'un flyer, plus les réglages du kit, des flyers à prix et de la carte ; débit propre.
// Rendus l'un après l'autre. JAMAIS de dossier incomplet : un PDF en échec renvoie à la page, qui le dit. Lien
// invalide, réglage éteint ou pas de téléphone : 404 neutre. Aucun nom de fichier ne porte de donnée personnelle.

import JSZip from "jszip";

import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { assurerCodeCarte, urlCarte } from "@/features/apporteurs-reseau/carte-code";
import { identiteCarteDe, modeleCarte } from "@/features/apporteurs-reseau/carte-visite";
import { lireContexteCarte } from "@/features/apporteurs-reseau/carte-visite-donnees";
import { apparenceCarte } from "@/features/apporteurs-reseau/carte-visite-palettes";
import { rendreCartePdf } from "@/features/apporteurs-reseau/carte-visite-pdf";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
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
import {
  DOCUMENTS_KIT,
  FLYERS_DU_KIT,
  NOM_DOSSIER_ZIP,
} from "@/features/apporteurs-reseau/supports/kit-imprimer/documents";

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
  if (
    !kitImprimerActif() ||
    !flyersPrixActifs() ||
    !supportsFichesActifs() ||
    !carteVisiteActive() ||
    !espaceV10Pour(id)
  )
    return introuvable();
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  // Neuf PDF par demande : plus serré que les PDF seuls.
  const debit = await checkRateLimit(`apporteur-dossier:kit-zip:${ip ?? "sans-ip"}`, {
    limit: 5,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) return texte("Trop de demandes", 429);
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return introuvable();
  // Posé après la vérification du lien : avant elle, aucune redirection.
  let retourErreur: string | null = null;
  try {
    const dossier = await lireDossierParLien(id, jeton);
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return introuvable();
    const telephone = telephoneFlyer(dossier.telephone);
    if (!telephone) return introuvable();
    retourErreur = `/apporteur/dossier/${encodeURIComponent(dossier.id)}/${encodeURIComponent(jeton)}/supports?kit=erreur#bien-imprimer`;
    const code = await assurerCodeCarte(dossier.id);
    if (!code) throw new Error("code de carte absent");

    const zip = new JSZip();
    const ajouter = (
      dossierZip: "imprimeur" | "chez-moi",
      fichier: string,
      octets: Buffer,
    ): void => {
      zip.file(`${NOM_DOSSIER_ZIP}/${dossierZip}/${fichier}.pdf`, octets);
    };

    const contexte = await lireContexteCarte(dossier.id);
    const a = apparenceCarte(contexte, new URL(requete.url).searchParams.get("accord"));
    const carte = modeleCarte(identiteCarteDe(dossier), {
      palette: a.cle,
      accord: a.accord,
      pageEnLigne: contexte.pageEnLigne,
      urlQr: urlCarte(code),
    });
    // Chez l'imprimeur : avec le fond perdu. Chez soi : au format fini, prête à couper.
    ajouter("imprimeur", DOCUMENTS_KIT.carte.fichier, await rendreCartePdf(carte, "complet"));
    ajouter(
      "chez-moi",
      DOCUMENTS_KIT.carte.fichier,
      await rendreCartePdf(carte, "complet", "fini"),
    );

    const modele = {
      nom: nomFlyer(dossier.prenom, dossier.nom),
      telephone,
      urlQr: urlCarte(code),
    };
    for (const cle of FLYERS_DU_KIT) {
      const flyer = cle === DEPLIANT.cle ? DEPLIANT : flyerVisible(cle, true);
      if (!flyer) throw new Error("flyer du kit absent");
      const fichier = DOCUMENTS_KIT[cle].fichier;
      ajouter("imprimeur", fichier, await rendreFlyerPdf(flyer, modele, "imprimeur"));
      ajouter("chez-moi", fichier, await rendreFlyerPdf(flyer, modele, "bureau"));
    }

    // STORE : les PDF sont déjà compressés.
    const octets = await zip.generateAsync({ type: "uint8array", compression: "STORE" });
    return new Response(octets as Uint8Array<ArrayBuffer>, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${NOM_DOSSIER_ZIP}.zip"`,
        ...ENTETES_PRIVES,
      },
    });
  } catch (err) {
    console.error("[kit-zip] dossier en échec", nomErreurNeutre(err));
    return retourErreur
      ? new Response(null, {
          status: 303,
          headers: { Location: retourErreur, ...ENTETES_PRIVES },
        })
      : introuvable();
  }
}
