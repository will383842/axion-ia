// Les PIÈCES JOINTES de l'e-mail « après notre échange » (chantier e-mail après l'échange, 2026-12-08).
//
//   · l'affiche du challenge du MOIS, si un challenge est en cours, que l'espace l'affiche et que
//     ses textes passent le filtre des formules de pression ;
//   · UN PDF de 3 pages « Axion-IA.com-Rejoindre-le-reseau.pdf » (fiche « Devenir apporteur
//     d'affaires » recto-verso + « Comment ça se passe ») ;
//   · la fiche des commissions et la fiche Loi IA du kit (`ANNEXES_APRES_ECHANGE`).
// Ni le livret ni le guide de démarrage : ils partent avec le contrat.
//
// 🔑 Le worker n'accepte que des clés R2. Les PDF fabriqués ici sont donc déposés sur R2 à
// `documents-apporteurs/generes/<nom>-<12 premiers hex du sha256>.pdf` — le contenu commun à tous
// les candidats est mis en cache par son empreinte, jamais redéposé s'il est déjà là. L'APERÇU ne
// dépose RIEN (il dit seulement ce qui serait joint).
//
// 🔑 Toute pièce est FACULTATIVE et cette fonction ne LÈVE JAMAIS : R2 en panne, moteur PDF en
// échec, annexe absente → la pièce est omise (journalisée) et l'e-mail part avec le reste. Le
// gabarit ne promet que les pièces réellement jointes (`piecesJointes`).
//
// ⚠️ Aucun `server-only` : module appelé par une action de la console. Journaux sans donnée
// personnelle : identifiants de pièce seulement.

import { createHash } from "node:crypto";

import { enteteObjetR2, isR2Configured, uploadToR2 } from "@/lib/r2-storage";
import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { lireEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { modeleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import {
  nomFichierAffiche,
  rendreAffichePdf,
} from "@/features/apporteurs-reseau/challenge-affiche-pdf";
import { rendreFichesRejoindrePdf } from "@/features/apporteurs-reseau/fiches-rejoindre-pdf";
import { NOM_FICHIER_REJOINDRE } from "@/features/apporteurs-reseau/fiches-rejoindre-textes";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import {
  TAILLE_MAX_PIECES_OCTETS,
  etatDesAnnexes,
  type PieceJointe,
} from "@/features/apporteurs-reseau/documents-joints";
import { PREFIXE_DOCUMENTS_APPORTEURS } from "@/features/apporteurs-reseau/documents-prives";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";

/** Les documents du kit joints à cet e-mail (ids réels de `DOCUMENTS_ANNEXES`). */
export const ANNEXES_APRES_ECHANGE = ["fiche-commissions", "fiche-loi-ia"] as const;

/** Identifiants des pièces, tels que le gabarit les lit (`piecesJointes`). */
export const PIECE_REJOINDRE = "rejoindre-le-reseau";
export const PIECE_AFFICHE = "affiche-challenge";

const PDF = "application/pdf";

export interface PiecesApresEchange {
  /** Ce que le worker joindra (clés R2, toutes facultatives). */
  attachments: PieceJointe[];
  /** Identifiants des pièces jointes, pour le gabarit (`piecesJointes`). */
  ids: string[];
  /** Ce qui manque, en clair pour la console (« Non joint : … »). Vide si tout est joint. */
  manques: string[];
}

/** `documents-apporteurs/generes/<base>-<sha256 sur 12 hex>.pdf` : l'empreinte du CONTENU. */
function cleGeneree(base: string, octets: Buffer): string {
  const sha = createHash("sha256").update(octets).digest("hex").slice(0, 12);
  return `${PREFIXE_DOCUMENTS_APPORTEURS}generes/${base}-${sha}.pdf`;
}

/** Toutes les chaînes d'un objet, à plat : le filtre des formules les lit toutes. */
function chaines(v: unknown, sortie: string[] = []): string[] {
  if (typeof v === "string") sortie.push(v);
  else if (Array.isArray(v)) for (const x of v) chaines(x, sortie);
  else if (v && typeof v === "object") for (const x of Object.values(v)) chaines(x, sortie);
  return sortie;
}

/**
 * Dépose le PDF s'il n'est pas déjà sur R2 (clé = empreinte du contenu). `null` : la pièce n'est
 * pas joignable (R2 absent ou en panne) — elle est omise. L'aperçu (`deposer: false`) ne touche à
 * rien : il suppose le dépôt possible dès que R2 est configuré.
 */
async function deposerSiBesoin(
  cle: string,
  octets: Buffer,
  deposer: boolean,
  libelle: string,
): Promise<boolean> {
  try {
    if (!isR2Configured()) return false;
    if (!deposer) return true;
    const present = await enteteObjetR2(cle);
    if (present && present.taille > 0) return true;
    await uploadToR2(cle, octets, PDF);
    return true;
  } catch (err) {
    console.warn(`[apres-echange] ${libelle} : dépôt sur R2 impossible, pièce non jointe`);
    signalerErreurReseau(`après l'échange : ${libelle} non déposé sur R2`, err);
    return false;
  }
}

export async function piecesApresEchange(opts: {
  /** `true` à l'envoi réel (dépose sur R2) ; `false` pour l'aperçu (ne dépose rien). */
  pourEnvoi: boolean;
  maintenant?: Date;
}): Promise<PiecesApresEchange> {
  const maintenant = opts.maintenant ?? new Date();
  const attachments: PieceJointe[] = [];
  const ids: string[] = [];
  const manques: string[] = [];
  let octets = 0;

  // 1. L'affiche du challenge du mois — seulement si l'espace l'affiche et si ses textes passent.
  try {
    // Niveaux allumés : l'affiche s'adresse à un apporteur sous contrat, un candidat ne la reçoit pas.
    if (challengesEspaceActifs() && !challengesPaliersActifs()) {
      // `null` : pièce jointe à un candidat, jamais un challenge réservé.
      const vue = await lireEncartChallenge(jourParis(maintenant), null);
      if (vue && !vue.suspendu) {
        const modele = modeleAffiche(vue);
        const refuse = [vue.titre, ...chaines(modele)].some(
          (t) => formulesInterdites(t).length > 0,
        );
        if (refuse) {
          console.warn(
            "[apres-echange] affiche du challenge refusée par le filtre des formules : non jointe",
          );
          manques.push("l'affiche du challenge (texte refusé par le filtre)");
        } else {
          const pdf = await rendreAffichePdf(modele);
          const nom = nomFichierAffiche(vue.debutLe);
          const cle = cleGeneree(nom.replace(/\.pdf$/, ""), pdf);
          if (
            octets + pdf.length <= TAILLE_MAX_PIECES_OCTETS &&
            (await deposerSiBesoin(cle, pdf, opts.pourEnvoi, "affiche du challenge"))
          ) {
            attachments.push({ filename: nom, r2Key: cle, contentType: PDF, facultative: true });
            ids.push(PIECE_AFFICHE);
            octets += pdf.length;
          } else {
            manques.push("l'affiche du challenge");
          }
        }
      }
    }
  } catch (err) {
    console.warn("[apres-echange] affiche du challenge illisible : non jointe");
    signalerErreurReseau("après l'échange : affiche du challenge", err);
    manques.push("l'affiche du challenge");
  }

  // 2. Le PDF « Rejoindre le réseau » (3 pages, commun à tous).
  try {
    const pdf = await rendreFichesRejoindrePdf();
    const cle = cleGeneree(NOM_FICHIER_REJOINDRE.replace(/\.pdf$/, ""), pdf);
    if (
      octets + pdf.length <= TAILLE_MAX_PIECES_OCTETS &&
      (await deposerSiBesoin(cle, pdf, opts.pourEnvoi, "fiches Rejoindre le réseau"))
    ) {
      attachments.push({
        filename: NOM_FICHIER_REJOINDRE,
        r2Key: cle,
        contentType: PDF,
        facultative: true,
      });
      ids.push(PIECE_REJOINDRE);
      octets += pdf.length;
    } else {
      manques.push("les fiches « Rejoindre le réseau »");
    }
  } catch (err) {
    console.warn(
      "[apres-echange] fiches Rejoindre le réseau : fabrication impossible, non jointes",
    );
    signalerErreurReseau("après l'échange : fiches Rejoindre le réseau", err);
    manques.push("les fiches « Rejoindre le réseau »");
  }

  // 3. Les deux fiches du kit : seulement celles qui existent sur R2 et tiennent dans le poids.
  try {
    // `signalerAbsence: false` pour l'aperçu : une simple consultation n'alerte pas Sentry.
    const etats = await etatDesAnnexes(octets, opts.pourEnvoi, ANNEXES_APRES_ECHANGE);
    for (const e of etats) {
      if (e.etat === "presente") {
        attachments.push({
          filename: e.doc.nomFichier,
          r2Key: e.cleR2,
          contentType: PDF,
          facultative: true,
        });
        ids.push(e.doc.id);
      } else {
        manques.push(e.doc.libelleConsole);
      }
    }
  } catch (err) {
    console.warn("[apres-echange] annexes du kit illisibles : non jointes");
    signalerErreurReseau("après l'échange : annexes du kit", err);
    manques.push("la fiche des commissions", "la fiche Loi IA");
  }

  return { attachments, ids, manques };
}
