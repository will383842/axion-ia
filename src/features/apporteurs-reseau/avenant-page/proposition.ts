/**
 * Avenant « Demandes reçues par votre page » (E9a) — la CONSOLE : lecture de l'état, proposition, retrait
 * d'une proposition. Aucun e-mail : l'avenant se lit dans l'espace (rubrique « Ma page » et « Demandes reçues
 * par ma page »), jamais par message. Interrupteur `equipe.fenetre_declaration_page` : éteint, « Proposer »
 * est refusé ; il ne retire JAMAIS un avenant accepté.
 *
 * ⚠️ Aucun `server-only` (les tests l'importent). Aucun nom ni donnée d'apporteur dans les journaux.
 */

import { prisma } from "@/lib/prisma";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { STATUTS_JURIDIQUES } from "@/lib/statut-juridique";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { versionSignee } from "../avenant/console";
import { lireDossier } from "../donnees";
import { dateFrancaise, valeursDuContrat } from "../signature-regles";
import {
  AvenantPageErreur,
  creerPropositionPage,
  lireAvenantPage,
  changerStatutPage,
  type LigneAvenantPage,
} from "./depot";
import { avenantPageEligible } from "./eligibilite";
import { remplirTexteAvenantPage, sha256Texte } from "./texte";
import { TEXTE_AVENANT_PAGE_V2, VERSION_AVENANT_PAGE_V2 } from "./texte-v2";

export type RetourAvenantPage = { ok: true; message: string } | { ok: false; message: string };

export const MESSAGE_FONCTION_ETEINTE = "Fonction éteinte.";

/** « société par actions simplifiée au capital de 1 000 €, SIREN …, dont le siège est … » (identité de la Société). */
export function identiteDeLaSociete(): string {
  const i = IDENTITE_LEGALE;
  const siren = i.siren.replace(/(\d{3})(?=\d)/g, "$1 ");
  return `société par actions simplifiée au capital de 1 000 €, SIREN ${siren}, dont le siège est ${i.rue}, ${i.complement}, ${i.codePostal} ${i.ville}`;
}

function libelleStatut(valeur: string): string {
  return STATUTS_JURIDIQUES.find((s) => s.valeur === valeur)?.libelle ?? valeur;
}

export interface AvenantPageConsoleVue {
  /** `equipe.fenetre_declaration_page` allumé : « Proposer » est possible. */
  fonctionAllumee: boolean;
  /** `equipe.avenant_page_v2` allumé : « Proposer la version 2 » est possible. */
  fonctionV2Allumee?: boolean;
  eligible: boolean;
  /** La ligne la plus récente (tout statut), ou `null`. */
  ligne: LigneAvenantPage | null;
}

export async function lireAvenantPageConsole(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<AvenantPageConsoleVue | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { id: true, statut: true, signatureApporteur: true },
  });
  if (!a) return null;
  const [fonctionAllumee, fonctionV2Allumee, eligible, ligne] = await Promise.all([
    interrupteurEquipeActif(CLES_EQUIPE.fenetreDeclarationPage),
    interrupteurEquipeActif(CLES_EQUIPE.avenantPageV2),
    avenantPageEligible(a, maintenant),
    lireAvenantPage(apporteurId),
  ]);
  return { fonctionAllumee, fonctionV2Allumee, eligible, ligne };
}

/** Crée la ligne « propose » (une seule ligne active par apporteur). Aucun e-mail. */
export async function proposerAvenantPage(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<RetourAvenantPage> {
  return proposer(apporteurId, maintenant, false);
}

/**
 * Propose la VERSION 2 (`demandes-page-v2`), derrière `equipe.avenant_page_v2` (éteint par défaut). Elle se range en
 * `propose_v2` : une v1 acceptée reste en vigueur tant que la v2 n'est pas acceptée, puis la v2 la remplace.
 */
export async function proposerAvenantPageV2(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<RetourAvenantPage> {
  return proposer(apporteurId, maintenant, true);
}

async function proposer(
  apporteurId: string,
  maintenant: Date,
  v2: boolean,
): Promise<RetourAvenantPage> {
  const cle = v2 ? CLES_EQUIPE.avenantPageV2 : CLES_EQUIPE.fenetreDeclarationPage;
  if (!(await interrupteurEquipeActif(cle))) {
    return { ok: false, message: MESSAGE_FONCTION_ETEINTE };
  }
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { id: true, statut: true, signatureApporteur: true, signeParSocieteAt: true },
  });
  if (!a) return { ok: false, message: "Apporteur inconnu." };
  if (!(await avenantPageEligible(a, maintenant))) {
    return { ok: false, message: "Cet apporteur n'est pas éligible à cet avenant." };
  }
  const dossier = await lireDossier(apporteurId);
  const version = versionSignee(a.signatureApporteur);
  if (!dossier || !version || !a.signeParSocieteAt) {
    return { ok: false, message: "Dossier ou version signée illisible." };
  }
  const v = valeursDuContrat(dossier, maintenant);
  let texte: string;
  try {
    texte = remplirTexteAvenantPage(
      {
        societeIdentite: identiteDeLaSociete(),
        apporteurPartie: v.denomination ?? v.identite,
        apporteurStatut: libelleStatut(v.statutJuridique),
        apporteurSiren: v.siren,
        versionSignee: version,
        dateContresignature: dateFrancaise(a.signeParSocieteAt),
        // Un dossier sans contresignature archivée garde une mention explicite plutôt qu'un champ vide.
        contratSigneSha256: dossier.contratSigneSha256 ?? "empreinte non disponible",
      },
      v2 ? TEXTE_AVENANT_PAGE_V2 : undefined,
    );
  } catch {
    return {
      ok: false,
      message: "Le texte de l'avenant n'a pas pu être rempli : dossier incomplet.",
    };
  }
  try {
    await creerPropositionPage({
      apporteurId,
      texte,
      texteSha256: sha256Texte(texte),
      proposeAt: maintenant,
      ...(v2 ? { version: VERSION_AVENANT_PAGE_V2 } : {}),
    });
  } catch (err) {
    if (err instanceof AvenantPageErreur && err.code === "deja_actif") {
      return { ok: false, message: "Un avenant est déjà actif pour cet apporteur." };
    }
    throw err;
  }
  return { ok: true, message: "Avenant proposé : il se lit dans l'espace de la personne." };
}

/** Retire une proposition encore en attente (`propose` → `retire`). Un avenant accepté ne se retire jamais. */
export async function retirerPropositionAvenantPage(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<RetourAvenantPage> {
  const ligne = await lireAvenantPage(apporteurId);
  if (!ligne || (ligne.statut !== "propose" && ligne.statut !== "propose_v2")) {
    return { ok: false, message: "Aucune proposition en attente à retirer." };
  }
  try {
    await changerStatutPage(ligne.id, ligne.statut, "retire", { maintenant });
  } catch (err) {
    if (err instanceof AvenantPageErreur) {
      return { ok: false, message: "Aucune proposition en attente à retirer." };
    }
    throw err;
  }
  return { ok: true, message: "Proposition retirée : vous pouvez la refaire." };
}
