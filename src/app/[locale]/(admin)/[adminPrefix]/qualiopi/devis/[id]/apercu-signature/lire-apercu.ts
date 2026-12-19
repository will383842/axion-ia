/**
 * Aperçu ADMINISTRATEUR de la page de signature d'un devis — LECTURE SEULE.
 *
 * Construit les propriétés de `PieceSignatureForm` telles que le client les verrait, sans jeton,
 * sans lien, sans e-mail et sans aucune écriture : uniquement des `findUnique` et des lectures de
 * configuration.
 *
 * - devis émis : la PHOTO figée avec la pièce (`DocumentGenere.metadata.renderData.data`), comme
 *   `lireDevisASigner` ;
 * - devis brouillon : la photo calculée à la volée par la MÊME fonction que l'envoi
 *   (`donneesPdfDevis`), jamais persistée.
 */

import { CGV_VERSION, CGV_VERSION_LIBELLE } from "@/content/cgv-version";
import { prisma } from "@/lib/prisma";
import { lienTelechargement } from "@/lib/content-disposition";
import { estEmailSimple } from "@/lib/email-simple";
import type { PieceSignatureFormProps } from "@/components/portail/PieceSignatureForm";
import { devisSignableParFormules } from "@/server/qualiopi/devis/choix-signature";
import { presenterOffre } from "@/server/qualiopi/devis/choix-affichage";
import { formulesActives } from "@/server/qualiopi/devis/interrupteur-formules";
import { sha256Offre } from "@/server/qualiopi/devis/offre-calculs";
import { offreDevisV1 } from "@/server/qualiopi/devis/offre-devis";
import { urlPdfDevisEmis } from "@/server/qualiopi/devis/console-chaine-devis";
import {
  OffreDevisInvalideError,
  SELECT_DEVIS_POUR_PDF,
  donneesPdfDevis,
  lireContextePdfDevis,
} from "@/server/qualiopi/documents/donnees-pdf-devis";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import {
  statutBloquantDevis,
  eur,
  formaterDateValiditeCommePdf,
  lireDateValiditeImprimee,
} from "@/server/qualiopi/documents/signature/devis-signature-queries";
import {
  MENTION_VERSION_DEVIS,
  CONTACT_PAR_DEFAUT,
  mentionCompleteDevisV1,
} from "@/server/qualiopi/documents/signature/mentions-devis";
import {
  lirePhotoDevis,
  photoDevis,
  totauxDepuisPhoto,
  type PhotoDevis,
} from "@/server/qualiopi/documents/signature/photo-devis";
import { mentionTva } from "@/server/qualiopi/legal/tva";

const LIBELLE_STATUT_BLOQUANT = {
  deja_accepte: "déjà accepté",
  expire: "lien expiré",
  refuse: "refusé",
  brouillon: "devis pas encore émis (aucun lien n'existe)",
} as const;

export type ApercuSignature =
  { ok: true; props: PieceSignatureFormProps } | { ok: false; titre: string; detail: string };

/** Jeton factice : le formulaire en exige un, aucune action n'est appelée en mode aperçu. */
const JETON_APERCU = "apercu";

export async function lireApercuSignature(
  devisId: string,
  options: { peutOuvrirPdf: boolean },
): Promise<ApercuSignature | null> {
  const devis = await prisma.devis.findUnique({
    where: { id: devisId },
    select: {
      ...SELECT_DEVIS_POUR_PDF,
      id: true,
      clientId: true,
      offreSha256: true,
      documentGenereId: true,
      documentGenere: { select: { numero: true, metadata: true } },
    },
  });
  if (devis === null) return null;

  const brouillon = devis.statut === "brouillon";
  let photo: PhotoDevis | null;
  if (brouillon) {
    try {
      const contexte = await lireContextePdfDevis({ clientId: devis.clientId });
      const lu = photoDevis.safeParse(donneesPdfDevis(devis, contexte, new Date()));
      photo = lu.success ? lu.data : null;
    } catch (err) {
      if (err instanceof OffreDevisInvalideError) {
        return { ok: false, titre: "Aperçu impossible", detail: err.message };
      }
      throw err;
    }
  } else {
    photo = lirePhotoDevis(devis.documentGenere?.metadata);
  }

  // Devis à formules : l'offre est présentée comme sur la page publique ; le récapitulatif
  // calculé par le serveur n'est pas appelé en aperçu.
  let offreAffichee: ReturnType<typeof presenterOffre> | null = null;
  let statutClient = "devis signable";
  if (devis.offre != null) {
    if (!(await formulesActives(undefined, { clientId: devis.clientId }))) {
      return {
        ok: false,
        titre: "Aperçu impossible",
        detail: "Les devis à formules sont désactivés pour ce client : le client ne verrait rien.",
      };
    }
    const offre = offreDevisV1.safeParse(devis.offre);
    if (!offre.success) {
      return { ok: false, titre: "Aperçu impossible", detail: "L'offre du devis est illisible." };
    }
    offreAffichee = presenterOffre(offre.data);
    // Mêmes contrôles que `/portail/signer/[token]` (ordre inclus) : date, puis empreinte.
    if (!devisSignableParFormules(devis, new Date())) {
      statutClient = "lien expiré (date de validité dépassée)";
    } else if (devis.offreSha256 == null || sha256Offre(offre.data) !== devis.offreSha256) {
      statutClient = "offre modifiée (« ce devis ne peut pas être affiché »)";
    }
  }
  const bloquant = statutBloquantDevis(devis.statut);
  if (bloquant !== null) statutClient = LIBELLE_STATUT_BLOQUANT[bloquant];
  if (photo === null && offreAffichee === null) {
    return {
      ok: false,
      titre: "Aperçu impossible",
      detail:
        "La photo de la pièce est absente ou illisible : le client verrait « ce devis ne peut pas être affiché ».",
    };
  }

  const identite = await getOrganismeIdentite();
  const totaux = photo !== null ? totauxDepuisPhoto(photo) : null;
  const emailContact = (identite.email ?? "").trim();
  const mentions = mentionCompleteDevisV1(
    {
      numeroDevis: devis.numero,
      prestataire: identite.raisonSociale,
      contact: estEmailSimple(emailContact) ? emailContact : CONTACT_PAR_DEFAUT,
    },
    offreAffichee !== null,
  );

  const pdfUrl = brouillon
    ? `/api/qualiopi/devis/${devis.id}/apercu`
    : urlPdfDevisEmis({ statut: devis.statut, documentGenereId: devis.documentGenereId });

  const props: PieceSignatureFormProps = {
    apercu: true,
    token: JETON_APERCU,
    numero: devis.documentGenere?.numero ?? devis.numero,
    numeroDevis: devis.numero,
    pieceLibelle: "devis",
    pieceLibelleDefini: "le devis",
    dateValiditeLisible: formaterDateValiditeCommePdf(devis.dateValidite),
    dateValiditeImprimee: lireDateValiditeImprimee(devis.documentGenere?.metadata),
    organismeNom: identite.raisonSociale,
    organismeEmail: identite.email ?? "",
    clientRaisonSociale: photo?.client?.raisonSociale ?? devis.client.raisonSociale,
    signataireNom: "Signataire désigné à l'envoi du lien",
    signataireQualite: null,
    ...(photo !== null && totaux !== null
      ? {
          lignes: photo.lignes.map((l) => ({
            designation: l.designation,
            quantite: l.quantite,
            prixUnitaireHtLisible: eur(l.prixUnitaireHtCents),
            totalHtLisible: eur(Math.round(l.quantite * l.prixUnitaireHtCents)),
          })),
          totalHtLisible: eur(totaux.totalHtCents),
          totalTtcLisible: eur(totaux.totalTtcCents),
          mentionTva: mentionTva(photo.regimeTva),
          conditionsParticulieres: photo.conditionsParticulieres?.trim()
            ? photo.conditionsParticulieres
            : null,
          phrasePrimaute: photo.phrasePrimaute?.trim() ? photo.phrasePrimaute : null,
        }
      : {}),
    pdfUrl: options.peutOuvrirPdf ? pdfUrl : null,
    mentions,
    mentionVersion: MENTION_VERSION_DEVIS,
    cgv: {
      version: CGV_VERSION,
      libelle: CGV_VERSION_LIBELLE,
      href: "/fr/conditions-generales",
      pdfHref: lienTelechargement("/api/cgv"),
    },
    ...(offreAffichee !== null ? { formules: { offre: offreAffichee } } : {}),
    ...(offreAffichee !== null ? { declaration: true as const, avecCode: true } : {}),
    apercuStatut: `Le client verrait : ${statutClient}`,
  };
  return { ok: true, props };
}
