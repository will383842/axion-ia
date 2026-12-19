import "server-only";

/**
 * Les FICHES CLIENT jointes en PDF à l'e-mail « questionnaire avant audit » (2026-12-18).
 *
 * Will coche, dans la console, les fiches du catalogue qu'il veut joindre. Chaque PDF est la VERSION
 * CLIENT de la fiche, SANS apporteur (ni nom, ni téléphone, ni e-mail, ni QR, ni phrase de statut) :
 * ce sont les mêmes fonctions de rendu que la route apporteur `supports/fiche/[cle]/pdf`, appelées
 * avec `modeleFicheClient` / `modeleAfficheClient`.
 *
 * Règles :
 *   · la liste vient du CATALOGUE (audience client, validée par Will, hors « prochaine-etape ») :
 *     jamais de liste écrite à la main ;
 *   · une clé hors de cette liste blanche est ignorée (jamais une erreur qui dirait ce qui existe) ;
 *   · le PDF est rendu UNE FOIS par version du site puis gardé dans R2 sous une clé immuable
 *     (`supports-client/v1/<BUILD_SHA>/<clé>.pdf`) : l'e-mail ne porte qu'une clé R2, jamais un
 *     binaire dans Redis ;
 *   · la somme des tailles est bornée AVANT toute réservation d'envoi.
 */

import { createHash } from "node:crypto";

import { MessagePourWill } from "@/features/dossier-client/message-affichable";
import { enteteObjetR2, isR2Configured, uploadToR2 } from "@/lib/r2-storage";
import { rendreAfficheJourneeIaPdf } from "@/features/apporteurs-reseau/supports/affiche-journee-ia-pdf";
import {
  CLE_AFFICHE_JOURNEE_IA,
  modeleAfficheClient,
} from "@/features/apporteurs-reseau/supports/affiche-journee-ia";
import {
  CATALOGUE_FICHES,
  CLE_FICHE_TRANSFORMER_STRUCTURE,
  type SupportCatalogue,
} from "@/features/apporteurs-reseau/supports/catalogue";
import { modeleFicheTransformerClient } from "@/features/apporteurs-reseau/supports/fiche-transformer-structure";
import { rendreFicheTransformerStructurePdf } from "@/features/apporteurs-reseau/supports/fiche-transformer-structure-pdf";
import { textesDeLaFiche } from "@/features/apporteurs-reseau/supports/fiches";
import { rendreFichePdf } from "@/features/apporteurs-reseau/supports/fiche-prospect-pdf";
import { modeleFicheClient } from "@/features/apporteurs-reseau/supports/modele-fiche";

/** Plafond cumulé des pièces jointes (7 Mio) : sous celui du worker d'e-mails (10 Mio, base64 compris). */
export const LIMITE_PJ_QUESTIONNAIRE_OCTETS = 7 * 1_048_576;

/** La fiche exclue : « la prochaine étape » se remet en main propre après un échange. */
const CLE_EXCLUE = "prochaine-etape";

export interface FicheJoignable {
  readonly cle: string;
  readonly id: string;
  readonly titre: string;
  readonly detail: string;
}

export interface PieceJointePreparee {
  readonly filename: string;
  readonly r2Key: string;
  readonly contentType: "application/pdf";
  readonly taille: number;
  readonly titre: string;
}

function estJoignable(f: SupportCatalogue): boolean {
  return f.audience === "client" && f.valideeParWill && f.cle !== CLE_EXCLUE;
}

/** Le titre de l'affiche, sans « à mon nom » : la version client n'est au nom de personne. */
function titreClient(f: SupportCatalogue): string {
  return f.cle === CLE_AFFICHE_JOURNEE_IA ? "La Journée IA : l'affiche" : f.titre;
}

/** Les fiches que Will peut joindre, dans l'ordre du catalogue (dérivées, jamais recopiées). */
export const FICHES_JOIGNABLES: readonly FicheJoignable[] = CATALOGUE_FICHES.filter(
  estJoignable,
).map((f) => ({
  cle: f.cle,
  id: f.id,
  titre: titreClient(f),
  detail: f.pages === 2 ? `${f.format} recto-verso` : `${f.format} 1 page`,
}));

const CLES_AUTORISEES: ReadonlySet<string> = new Set(FICHES_JOIGNABLES.map((f) => f.cle));

/** Liste blanche : clés inconnues ignorées, doublons retirés, ordre du catalogue. */
export function clesValides(brutes: readonly unknown[]): string[] {
  const demandees = new Set(brutes.filter((c): c is string => typeof c === "string"));
  return FICHES_JOIGNABLES.map((f) => f.cle).filter((c) => demandees.has(c));
}

/** Le PDF d'une fiche en version client (sans apporteur), en sortie « bureau » (A4 exact). */
export async function rendreFicheClient(cle: string): Promise<Buffer> {
  if (!CLES_AUTORISEES.has(cle)) throw new Error("fiche non jointe");
  if (cle === CLE_AFFICHE_JOURNEE_IA) {
    return rendreAfficheJourneeIaPdf(modeleAfficheClient(), "bureau");
  }
  if (cle === CLE_FICHE_TRANSFORMER_STRUCTURE) {
    return rendreFicheTransformerStructurePdf(modeleFicheTransformerClient(), "bureau");
  }
  const textes = textesDeLaFiche(cle);
  if (!textes) throw new Error("fiche sans texte");
  return rendreFichePdf(modeleFicheClient(textes), "bureau");
}

/** La version du site : un nouveau déploiement re-rend les fiches ; hors déploiement, empreinte du code. */
function versionDuSite(): string {
  const sha = (process.env["BUILD_SHA"] ?? "").trim();
  if (sha !== "" && sha !== "dev") return sha.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 64);
  const empreinte = createHash("sha256")
    .update(JSON.stringify(CATALOGUE_FICHES.map((f) => [f.cle, f.titre])))
    .digest("hex")
    .slice(0, 16);
  return `dev-${empreinte}`;
}

function cleR2(cle: string): string {
  return `supports-client/v1/${versionDuSite()}/${cle}.pdf`;
}

/** Les rendus en cours : deux demandes simultanées de la même fiche n'en font qu'un. */
// Une entrée par fiche et par version (catalogue borné) : on la remet à `undefined` au lieu de la
// retirer, ce qui garde le cliquet RGPD 39-5 (aucun `.delete(` dans src/) sans fuite de mémoire.
const EN_COURS = new Map<string, Promise<{ r2Key: string; taille: number }> | undefined>();

async function assurerDansR2(cle: string): Promise<{ r2Key: string; taille: number }> {
  const r2Key = cleR2(cle);
  const deja = EN_COURS.get(r2Key);
  if (deja) return deja;
  const p = (async () => {
    const tete = await enteteObjetR2(r2Key);
    if (tete !== null && tete.taille > 0) return { r2Key, taille: tete.taille };
    const octets = await rendreFicheClient(cle);
    await uploadToR2(r2Key, octets, "application/pdf");
    return { r2Key, taille: octets.byteLength };
  })();
  EN_COURS.set(r2Key, p);
  try {
    return await p;
  } finally {
    // Libérée aussi en cas d'échec : la demande suivante retente au lieu de rejouer l'erreur.
    if (EN_COURS.get(r2Key) === p) EN_COURS.set(r2Key, undefined);
  }
}

/**
 * Prépare les pièces jointes : rend (ou relit dans R2) chaque fiche, vérifie la limite cumulée.
 * Refus clair (`MessagePourWill`) si R2 n'est pas configuré ou si la somme dépasse la limite.
 */
export async function preparerPiecesJointes(
  cles: readonly string[],
): Promise<PieceJointePreparee[]> {
  const valides = clesValides(cles);
  if (valides.length === 0) return [];
  if (!isR2Configured()) {
    throw new MessagePourWill(
      "Le stockage des fichiers n'est pas configuré ici : les fiches ne peuvent pas être jointes. Décochez-les pour envoyer sans pièce jointe.",
    );
  }
  const pieces: PieceJointePreparee[] = [];
  for (const cle of valides) {
    const f = FICHES_JOIGNABLES.find((x) => x.cle === cle);
    if (!f) continue;
    const { r2Key, taille } = await assurerDansR2(cle);
    pieces.push({
      filename: `axion-ia-com-${cle}.pdf`,
      r2Key,
      contentType: "application/pdf",
      taille,
      titre: f.titre,
    });
  }
  const total = pieces.reduce((s, p) => s + p.taille, 0);
  if (total > LIMITE_PJ_QUESTIONNAIRE_OCTETS) {
    throw new MessagePourWill(
      `Les fiches cochées pèsent ${(total / 1_048_576).toFixed(1).replace(".", ",")} Mo : au plus ${LIMITE_PJ_QUESTIONNAIRE_OCTETS / 1_048_576} Mo sont acceptés. Décochez une ou plusieurs fiches.`,
    );
  }
  return pieces;
}

export interface FichesPourApercu {
  readonly joignables: readonly FicheJoignable[];
  /** Clés cochées (liste blanche). */
  readonly cochees: readonly string[];
  /** Les pièces telles qu'elles partiraient (titre, taille) ; vide si rien n'est coché ou en cas de refus. */
  readonly pieces: ReadonlyArray<{ titre: string; taille: number }>;
  /** Le refus à montrer à Will (R2 absent, trop lourd, rendu en échec) ; l'aperçu reste affiché sans pièces. */
  readonly erreur: string | null;
}

const enTableau = (v: string | string[] | undefined): string[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

/**
 * Ce que la page de la console sait des fiches jointes, lu dans l'adresse (`pa_fiches=1` + `pa_fiche=<clé>`).
 * SANS la sentinelle `pa_fiches=1`, tout est coché (première ouverture) ; avec elle, seules les cases
 * cochées comptent (aucune case = aucune pièce jointe).
 */
export async function piecesPourApercu(
  sp: Readonly<Record<string, string | string[] | undefined>>,
): Promise<FichesPourApercu> {
  const cochees =
    sp["pa_fiches"] === "1"
      ? clesValides(enTableau(sp["pa_fiche"]))
      : FICHES_JOIGNABLES.map((f) => f.cle);
  try {
    const pieces = await preparerPiecesJointes(cochees);
    return {
      joignables: FICHES_JOIGNABLES,
      cochees,
      pieces: pieces.map((p) => ({ titre: p.titre, taille: p.taille })),
      erreur: null,
    };
  } catch (e) {
    const message =
      e instanceof MessagePourWill
        ? e.message
        : "Les fiches n'ont pas pu être préparées : décochez-les ou réessayez.";
    return { joignables: FICHES_JOIGNABLES, cochees, pieces: [], erreur: message };
  }
}
