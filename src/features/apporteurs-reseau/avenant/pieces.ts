/**
 * Avenant 2.8 — les PIÈCES de l'e-mail « Votre acceptation est enregistrée ».
 *
 * L'e-mail dit « ci-joint l'avenant, le contrat 2.8 et la preuve de votre acceptation » : les trois
 * documents sont donc réellement joints, dans la version EXACTEMENT acceptée (mêmes empreintes que
 * la preuve), et EXIGÉS (jamais `facultative`) : le worker refuse d'envoyer si l'une manque.
 *
 *   · l'avenant : le PDF posé sur R2 au clic de l'apporteur (`pdfCle`, texte rempli + certificat) ;
 *   · le contrat 2.8 : rendu du texte dont l'empreinte est celle de la preuve (refus si le contrat
 *     déployé a changé) ;
 *   · la preuve : le certificat d'acceptation, issu de la preuve JSON archivée.
 *
 * Contrat 2.8 et preuve sont posés sur R2 à une clé déterministe (empreinte dans le nom) : un
 * second appel (clic refait après un échec) réutilise l'objet existant. Une pièce introuvable,
 * vide, trop lourde ou un stockage en panne : `ok: false`, rien ne part et une alerte est levée.
 *
 * ⚠️ Journaux sans donnée personnelle : jamais de clé R2 (elle porte l'identifiant du dossier).
 */

import { enteteObjetR2, isR2Configured, uploadToR2 } from "@/lib/r2-storage";

import { empreinte } from "../contrat-pdf";
import { CONTRAT_V2_MARKDOWN } from "../contrat-v2";
import { TAILLE_MAX_PIECES_OCTETS, type PieceJointe } from "../documents-joints";
import { signalerErreurReseau } from "../signaler";
import { rendreContratAvenantPdf, rendrePreuveAvenantPdf } from "./acceptation-pdf";
import { sha256Texte } from "./console-texte";
import type { PreuveAvenant } from "./acceptation-regles";

const PDF = "application/pdf";

export const NOM_AVENANT_JOINT = "Avenant-contrat-apporteur-Axion-IA.pdf";
export const NOM_CONTRAT_2_8_JOINT = "Contrat-apporteur-Axion-IA-version-2.8.pdf";
export const NOM_PREUVE_JOINTE = "Preuve-acceptation-avenant-Axion-IA.pdf";

export interface LigneAvenantPourPieces {
  id: string;
  pdfCle: string | null;
  texteAvenantSha256: string;
  texteContratSha256: string;
  versionDepart: string;
  versionCible: string;
  preuve: unknown;
}

export type PiecesAvenant = { ok: true; pieces: PieceJointe[] } | { ok: false; message: string };

const refus = (detail: string): PiecesAvenant => {
  signalerErreurReseau(
    "avenant : pièces de l'e-mail d'enregistrement",
    new Error(`pièces de l'avenant non assemblées : ${detail}`),
  );
  return {
    ok: false,
    message: `Acceptation NON enregistrée : les pièces de l'e-mail ne sont pas toutes disponibles (${detail}). Rien n'est parti ; l'équipe technique est alertée. Réessayez ensuite.`,
  };
};

function estPreuve(v: unknown): v is PreuveAvenant {
  if (typeof v !== "object" || v === null) return false;
  const p = v as Partial<PreuveAvenant>;
  return (
    Array.isArray(p.cases) &&
    typeof p.accepteAt === "string" &&
    typeof p.texteAvenantSha256 === "string" &&
    typeof p.texteRempli === "string" &&
    typeof p.texteRempliSha256 === "string" &&
    typeof p.texteContratSha256 === "string"
  );
}

/** Taille d'un objet R2 non vide, sinon `null` (absent, vide, stockage en panne : jamais de levée). */
async function taille(cle: string): Promise<number | null> {
  try {
    const e = await enteteObjetR2(cle);
    return e && e.taille > 0 ? e.taille : null;
  } catch {
    return null;
  }
}

/** Pose le PDF à sa clé s'il n'y est pas déjà (clé déterministe : même contenu), rend sa taille. */
async function assurer(
  cle: string,
  rendre: () => Promise<Buffer>,
  sha256: string,
  apporteurId: string,
): Promise<number | null> {
  const existante = await taille(cle);
  if (existante !== null) return existante;
  const pdf = await rendre();
  if (pdf.byteLength === 0) return null;
  await uploadToR2(cle, pdf, PDF, { sha256, apporteurId });
  return await taille(cle);
}

export async function piecesDeLAvenantEnregistre(
  apporteurId: string,
  ligne: LigneAvenantPourPieces,
): Promise<PiecesAvenant> {
  if (!isR2Configured()) return refus("stockage non configuré");
  if (!ligne.pdfCle) return refus("PDF de l'avenant absent");
  if (!estPreuve(ligne.preuve)) return refus("preuve d'acceptation illisible");
  const preuve = ligne.preuve;

  // Les trois documents doivent porter les empreintes de ce que l'apporteur a réellement accepté.
  if (preuve.texteAvenantSha256 !== ligne.texteAvenantSha256)
    return refus("empreinte de l'avenant différente de celle de la preuve");
  if (!ligne.pdfCle.includes(ligne.texteAvenantSha256.slice(0, 8)))
    return refus("PDF de l'avenant d'une autre version");
  if (preuve.texteRempliSha256 !== sha256Texte(preuve.texteRempli))
    return refus("texte de l'avenant altéré");
  if (
    preuve.texteContratSha256 !== ligne.texteContratSha256 ||
    ligne.texteContratSha256 !== empreinte(CONTRAT_V2_MARKDOWN)
  )
    return refus("le contrat 2.8 déployé n'est plus celui qui a été accepté");

  try {
    const tailleAvenant = await taille(ligne.pdfCle);
    if (tailleAvenant === null) return refus("PDF de l'avenant introuvable ou vide");

    const cleContrat = `apporteurs/${apporteurId}/contrat-2.8-${ligne.texteContratSha256.slice(0, 16)}.pdf`;
    const tailleContrat = await assurer(
      cleContrat,
      () => rendreContratAvenantPdf({ texte: CONTRAT_V2_MARKDOWN, version: ligne.versionCible }),
      ligne.texteContratSha256,
      apporteurId,
    );
    if (tailleContrat === null) return refus("contrat 2.8 introuvable ou vide");

    const clePreuve = `apporteurs/${apporteurId}/preuve-avenant-${ligne.id}-${preuve.texteRempliSha256.slice(0, 16)}.pdf`;
    const taillePreuve = await assurer(
      clePreuve,
      () =>
        rendrePreuveAvenantPdf({
          versionDepart: ligne.versionDepart,
          versionCible: ligne.versionCible,
          preuve,
        }),
      preuve.texteRempliSha256,
      apporteurId,
    );
    if (taillePreuve === null) return refus("preuve introuvable ou vide");

    if (tailleAvenant + tailleContrat + taillePreuve > TAILLE_MAX_PIECES_OCTETS)
      return refus("pièces trop lourdes pour un e-mail");

    return {
      ok: true,
      pieces: [
        { filename: NOM_AVENANT_JOINT, r2Key: ligne.pdfCle, contentType: PDF },
        { filename: NOM_CONTRAT_2_8_JOINT, r2Key: cleContrat, contentType: PDF },
        { filename: NOM_PREUVE_JOINTE, r2Key: clePreuve, contentType: PDF },
      ],
    };
  } catch (err) {
    signalerErreurReseau("avenant : pièces de l'e-mail d'enregistrement", err);
    return {
      ok: false,
      message:
        "Acceptation NON enregistrée : les pièces de l'e-mail n'ont pas pu être préparées (stockage ou génération en panne). Rien n'est parti ; l'équipe technique est alertée. Réessayez ensuite.",
    };
  }
}
