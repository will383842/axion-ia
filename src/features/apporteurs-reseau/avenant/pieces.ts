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
import { NOM_AVENANT_JOINT, NOM_CONTRAT_2_8_JOINT, NOM_PREUVE_JOINTE } from "./noms-pieces";
import type { PreuveAvenant } from "./acceptation-regles";

const PDF = "application/pdf";

export { NOM_AVENANT_JOINT, NOM_CONTRAT_2_8_JOINT, NOM_PREUVE_JOINTE };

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

class ContratAccepteIntrouvable extends Error {
  constructor() {
    super("contrat 2.8 accepté absent et texte déployé différent");
  }
}

/** Clé déterministe du PDF du contrat 2.8 accepté (l'empreinte est dans le nom). */
export function cleContratAvenant(apporteurId: string, texteContratSha256: string): string {
  return `apporteurs/${apporteurId}/contrat-2.8-${texteContratSha256.slice(0, 16)}.pdf`;
}

/** Clé déterministe du certificat de preuve de l'acceptation. */
export function clePreuveAvenant(
  apporteurId: string,
  ligneId: string,
  texteRempliSha256: string,
): string {
  return `apporteurs/${apporteurId}/preuve-avenant-${ligneId}-${texteRempliSha256.slice(0, 16)}.pdf`;
}

/**
 * Au clic d'acceptation : pose le PDF du contrat 2.8 dont l'empreinte vient d'être vérifiée égale
 * à celle du texte déployé. Au mieux : un échec ne bloque pas l'acceptation (l'enregistrement
 * retentera tant que le texte déployé porte encore la même empreinte). Ne lève jamais.
 */
export async function poserContratAccepte(
  apporteurId: string,
  texteContratSha256: string,
  versionCible: string,
): Promise<void> {
  try {
    if (!isR2Configured() || texteContratSha256 !== empreinte(CONTRAT_V2_MARKDOWN)) return;
    await assurer(
      cleContratAvenant(apporteurId, texteContratSha256),
      () => rendreContratAvenantPdf({ texte: CONTRAT_V2_MARKDOWN, version: versionCible }),
      texteContratSha256,
      apporteurId,
    );
  } catch (err) {
    signalerErreurReseau("avenant : contrat 2.8 non conservé au clic", err);
  }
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
  if (preuve.texteContratSha256 !== ligne.texteContratSha256)
    return refus("empreinte du contrat 2.8 différente de celle de la preuve");

  try {
    const tailleAvenant = await taille(ligne.pdfCle);
    if (tailleAvenant === null) return refus("PDF de l'avenant introuvable ou vide");

    // Le PDF du contrat accepté est posé AU CLIC d'acceptation (`poserContratAccepte`) : un
    // contrat corrigé et déployé ensuite ne bloque plus l'enregistrement. Le texte déployé ne sert
    // à le rendre qu'à défaut, et seulement s'il porte encore l'empreinte acceptée.
    const cleContrat = cleContratAvenant(apporteurId, ligne.texteContratSha256);
    const tailleContrat = await assurer(
      cleContrat,
      async () => {
        if (ligne.texteContratSha256 !== empreinte(CONTRAT_V2_MARKDOWN))
          throw new ContratAccepteIntrouvable();
        return rendreContratAvenantPdf({ texte: CONTRAT_V2_MARKDOWN, version: ligne.versionCible });
      },
      ligne.texteContratSha256,
      apporteurId,
    );
    if (tailleContrat === null) return refus("contrat 2.8 introuvable ou vide");

    const clePreuve = clePreuveAvenant(apporteurId, ligne.id, preuve.texteRempliSha256);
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
    if (err instanceof ContratAccepteIntrouvable) {
      signalerErreurReseau("avenant : pièces de l'e-mail d'enregistrement", err);
      return {
        ok: false,
        message:
          "Acceptation NON enregistrée : le contrat 2.8 a été corrigé depuis l'acceptation et le PDF du texte accepté n'avait pas été conservé. Rien n'est parti ; l'équipe technique est alertée et doit rétablir ce texte exact avant l'enregistrement (ne retentez pas avant).",
      };
    }
    signalerErreurReseau("avenant : pièces de l'e-mail d'enregistrement", err);
    return {
      ok: false,
      message:
        "Acceptation NON enregistrée : les pièces de l'e-mail n'ont pas pu être préparées (stockage ou génération en panne). Rien n'est parti ; l'équipe technique est alertée. Réessayez ensuite.",
    };
  }
}
