/**
 * Avenant 2.8 (lot S3) — la CONSOLE : éligibilité, proposition, relance, enregistrement.
 *
 * S'appuie sur `depot.ts` (S1, transitions et écritures) et sur `envois.ts` (S4, gabarits
 * « apporteur-avenant-propose / -relance / -enregistre »). Toute écriture est conditionnée au
 * statut lu (aucune course ne passe deux fois) et tout envoi est tracé dans l'historique des
 * e-mails par `envoyer()`. Rien ne part sans un clic humain : ce module n'est appelé que par les
 * actions serveur de la console (`console-actions.ts`).
 *
 * ⚠️ Aucun `server-only` (les tests l'importent, comme `depot.ts`). Aucun nom ni donnée
 * d'apporteur dans les journaux.
 */

import { estDossierEssai, estDossierEssaiPoseParLEquipe, SIREN_SOCIETE } from "../dossier-essai";
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { getObjectBufferR2 } from "@/lib/r2-storage";

import { envoyer, type EnvoiApporteur } from "../envois";

type PieceJointe = NonNullable<EnvoiApporteur["attachments"]>[number];
import { urlDossier } from "../jeton";
import { entrepriseApporteurBloquee } from "../registre-apporteur-actif";
import { signalerErreurReseau } from "../signaler";
import { contrat2_11Actif } from "../interrupteur-contrat-2-11";
import { contrat2_12Actif } from "../interrupteur-contrat-2-12";
import { contrat2_13Actif } from "../interrupteur-contrat-2-13";
import { versionAuMoins, versionNormalisee } from "../regle-attribution";
import {
  AvenantErreur,
  STATUTS_ACTIFS,
  STATUTS_EN_COURS,
  avenantActif,
  creerProposition,
  lireAvenantsEnregistres,
  type StatutAvenant,
} from "./depot";
import {
  TEXTE_AVENANT_2_8,
  TEXTE_AVENANT_SHA256,
  TEXTE_CONTRAT_SHA256,
  VERSION_AVENANT_CIBLE,
} from "./console-texte";
import {
  TEXTE_AVENANT_2_11,
  TEXTE_AVENANT_2_11_SHA256,
  TEXTE_CONTRAT_2_11_SHA256,
} from "./texte-avenant-2-11";
import {
  TEXTE_AVENANT_2_12,
  TEXTE_AVENANT_2_12_SHA256,
  TEXTE_CONTRAT_2_12_SHA256,
} from "./texte-avenant-2-12";
import {
  TEXTE_AVENANT_2_13,
  TEXTE_AVENANT_2_13_SHA256,
  TEXTE_CONTRAT_2_13_SHA256,
} from "./texte-avenant-2-13";
import { avenantPourVersion, versionEnVigueur, type AvenantAProposer } from "./cible";
import { cleFicheDeLaPreuve, ficheEnService } from "./fiche-acceptee";
import type { PieceAvenant } from "./noms-pieces";
import { cleContratDeLaLigne, clePreuveAvenant, piecesDeLAvenantEnregistre } from "./pieces";

// ── Éligibilité ──────────────────────────────────────────────────────────

export { SIREN_SOCIETE, estDossierEssai };

/** La version canonique signée par l'apporteur (champ `version` de sa signature archivée), ou `null`. */
export function versionSignee(signature: unknown): string | null {
  if (typeof signature !== "object" || signature === null || Array.isArray(signature)) return null;
  return versionNormalisee((signature as { version?: unknown }).version);
}

export interface ApporteurAvenant {
  statut: string;
  signeParSocieteAt: Date | null;
  resilieAt: Date | null;
  siren: string | null;
  signatureApporteur: unknown;
  noteInterne?: string | null;
}

/** Dossier d'essai marqué par l'équipe (note interne). */
const essaiDeLEquipe = (a: { noteInterne?: string | null }) =>
  estDossierEssaiPoseParLEquipe({ noteInterne: a.noteInterne ?? null });

/**
 * Peut-on proposer l'avenant 2.8 à cet apporteur ? Actif (`signe`), contresigné, version
 * signée strictement antérieure à 2.8, non résilié, et pas un dossier d'essai.
 */
export function estEligibleAvenant(a: ApporteurAvenant): boolean {
  if (a.statut !== "signe") return false;
  if (!a.signeParSocieteAt) return false;
  if (a.resilieAt) return false;
  const v = versionSignee(a.signatureApporteur);
  if (v === null) return false;
  if (versionAuMoins(a.signatureApporteur, VERSION_AVENANT_CIBLE)) return false;
  if (estDossierEssai(a.siren)) return false;
  return true;
}

/**
 * Contrat 2.11 ALLUMÉ : l'avenant à proposer à cet apporteur (n° 1, n° 2, n° 3 si le 2.12 est allumé, ou n° 4 si le 2.13 est allumé), d'après la version EN VIGUEUR
 * (`cible.ts`), ou `null`. Mêmes conditions d'état que `estEligibleAvenant` (signé, contresigné, non résilié, pas un
 * dossier d'essai). Éteint, la console garde `estEligibleAvenant`, inchangée.
 */
export function avenantEligible(
  a: ApporteurAvenant,
  avenantsEnregistres: unknown,
  maintenant: Date,
): { avenant: AvenantAProposer; versionDepart: string } | null {
  if (a.statut !== "signe" || !a.signeParSocieteAt || a.resilieAt) return null;
  // Geste à l'unité : permis sur un dossier d'essai MARQUÉ par l'équipe (« tous » les exclut).
  if (estDossierEssai(a.siren) && !essaiDeLEquipe(a)) return null;
  const depart = versionEnVigueur(
    versionSignee(a.signatureApporteur),
    avenantsEnregistres,
    maintenant,
  );
  const avenant = avenantPourVersion(depart, true, contrat2_12Actif(), contrat2_13Actif());
  return avenant && depart ? { avenant, versionDepart: depart } : null;
}

/** Les textes et empreintes d'une proposition, par avenant. */
function textesDe(avenant: AvenantAProposer) {
  if (avenant.numero === 4) {
    return {
      texteAvenant: TEXTE_AVENANT_2_13,
      texteAvenantSha256: TEXTE_AVENANT_2_13_SHA256,
      texteContratSha256: TEXTE_CONTRAT_2_13_SHA256,
    };
  }
  if (avenant.numero === 3) {
    return {
      texteAvenant: TEXTE_AVENANT_2_12,
      texteAvenantSha256: TEXTE_AVENANT_2_12_SHA256,
      texteContratSha256: TEXTE_CONTRAT_2_12_SHA256,
    };
  }
  return avenant.numero === 2
    ? {
        texteAvenant: TEXTE_AVENANT_2_11,
        texteAvenantSha256: TEXTE_AVENANT_2_11_SHA256,
        texteContratSha256: TEXTE_CONTRAT_2_11_SHA256,
      }
    : {
        texteAvenant: TEXTE_AVENANT_2_8,
        texteAvenantSha256: TEXTE_AVENANT_SHA256,
        texteContratSha256: TEXTE_CONTRAT_SHA256,
      };
}

/** Contrat 2.11 allumé : la cible de l'apporteur, lue avec ses avenants enregistrés. */
async function eligibiliteAllumee(a: ApporteurAvenantLu, maintenant: Date) {
  const enregistres = await lireAvenantsEnregistres([a.id]);
  return avenantEligible(a, enregistres.get(a.id) ?? null, maintenant);
}

/** La relance n'est possible qu'à J+14 après la proposition, une seule fois. */
export const RELANCE_AVENANT_APRES_JOURS = 14;

export function relancePossible(
  proposeAt: Date,
  relanceAt: Date | null,
  maintenant: Date,
): boolean {
  if (relanceAt) return false;
  return (
    proposeAt.getTime() + RELANCE_AVENANT_APRES_JOURS * 24 * 3600 * 1000 <= maintenant.getTime()
  );
}

// ── Lecture ──────────────────────────────────────────────────────────────

const CHAMPS_APPORTEUR = {
  // L'identifiant sert au lien de l'e-mail : sans lui, l'envoi plante après l'écriture de la ligne.
  id: true,
  statut: true,
  signeParSocieteAt: true,
  resilieAt: true,
  siren: true,
  signatureApporteur: true,
  noteInterne: true,
  prenom: true,
  nom: true,
  email: true,
  versionLien: true,
  creeAt: true,
} as const;

type ApporteurAvenantLu = {
  id: string;
  statut: string;
  signeParSocieteAt: Date | null;
  resilieAt: Date | null;
  siren: string | null;
  signatureApporteur: unknown;
  noteInterne?: string | null;
  prenom: string;
  nom: string;
  email: string;
  versionLien: number;
};

async function lireApporteur(apporteurId: string): Promise<ApporteurAvenantLu | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: CHAMPS_APPORTEUR,
  });
  return (a as ApporteurAvenantLu | null) ?? null;
}

export interface LigneAvenantConsole {
  id: string;
  statut: StatutAvenant;
  /** Version que la ligne met en place (« 2.8 » : avenant n° 1 ; « 2.11 » : n° 2 ; « 2.12 » : n° 3 ; « 2.13 » : n° 4). */
  versionCible: string;
  proposeAt: Date;
  relanceAt: Date | null;
  accepteAt: Date | null;
  enregistreAt: Date | null;
  aPreuve: boolean;
  pdfCle: string | null;
}

export interface AvenantConsoleVue {
  eligibilite: boolean;
  versionSignee: string | null;
  /** La ligne la plus récente (tout statut), ou `null` si aucun avenant n'a été proposé. */
  ligne: LigneAvenantConsole | null;
  relancePossible: boolean;
  enregistrable: boolean;
  /**
   * Contrat 2.11 allumé seulement : l'avenant que « Proposer » mettrait en place (n° 1 ou n° 2), ou `null`.
   * Absent (éteint) : la fiche garde ses libellés d'avant.
   */
  aProposer?: AvenantAProposer | null;
  /**
   * Contrat 2.11 allumé seulement : le dernier avenant ENREGISTRÉ, quand ce n'est pas la ligne la plus récente (un
   * n° 1 enregistré puis un n° 2 en cours). Absent (éteint, ou rien d'enregistré avant la ligne) : libellés d'avant.
   */
  precedentEnregistre?: { versionCible: string; enregistreAt: Date } | null;
}

/** L'état de l'avenant d'un apporteur, pour le bloc « Avenant 2.8 » de la fiche. */
export async function lireAvenantPourLaConsole(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<AvenantConsoleVue | null> {
  const a = await lireApporteur(apporteurId);
  if (!a) return null;
  const ligne = await prisma.apporteurAvenant.findFirst({
    where: { apporteurId },
    orderBy: { numero: "desc" },
  });
  // Contrat 2.11 allumé : la cible se lit sur la version EN VIGUEUR (avenants enregistrés compris), et une ligne
  // enregistrée n'empêche plus de proposer l'avenant suivant (seule une ligne EN COURS l'empêche).
  const allume = contrat2_11Actif();
  const cible = allume ? await eligibiliteAllumee(a, maintenant) : null;
  const enCours = (st: string) => (STATUTS_EN_COURS as readonly string[]).includes(st);
  // Allumé : la version réellement en vigueur est celle du dernier avenant enregistré, que la ligne la plus récente
  // (un n° 2 proposé) ne doit pas masquer.
  const precedent =
    allume && ligne !== null && ligne.statut !== "enregistre"
      ? await prisma.apporteurAvenant.findFirst({
          where: { apporteurId, statut: "enregistre", NOT: { id: ligne.id } },
          orderBy: { numero: "desc" },
        })
      : null;
  return {
    ...(allume
      ? {
          aProposer: ligne !== null && enCours(ligne.statut) ? null : (cible?.avenant ?? null),
          precedentEnregistre:
            precedent?.enregistreAt != null
              ? { versionCible: precedent.versionCible, enregistreAt: precedent.enregistreAt }
              : null,
        }
      : {}),
    eligibilite: allume ? cible !== null : estEligibleAvenant(a),
    versionSignee: versionSignee(a.signatureApporteur),
    ligne: ligne
      ? {
          id: ligne.id,
          statut: ligne.statut as StatutAvenant,
          versionCible: ligne.versionCible,
          proposeAt: ligne.proposeAt,
          relanceAt: ligne.relanceAt,
          accepteAt: ligne.accepteAt,
          enregistreAt: ligne.enregistreAt,
          aPreuve: ligne.preuve != null,
          pdfCle: ligne.pdfCle,
        }
      : null,
    relancePossible: ligne
      ? ligne.statut === "propose" &&
        !relanceEteinte(ligne.versionCible) &&
        relancePossible(ligne.proposeAt, ligne.relanceAt, maintenant)
      : false,
    enregistrable: ligne?.statut === "accepte",
  };
}

/** La colonne « Avenant » de la liste « Actifs » : une entrée par apporteur actif. */
export async function lireAvenantsDesApporteurs(
  ids: readonly string[],
  maintenant: Date = new Date(),
): Promise<Record<string, { statut: StatutAvenant; relancePossible: boolean }>> {
  if (ids.length === 0) return {};
  const lignes = await prisma.apporteurAvenant.findMany({
    where: { apporteurId: { in: [...ids] }, statut: { in: [...STATUTS_ACTIFS] } },
    select: {
      apporteurId: true,
      statut: true,
      versionCible: true,
      proposeAt: true,
      relanceAt: true,
    },
    // Deux lignes possibles par apporteur (n° 1 enregistré, n° 2 en cours), même interrupteur éteint. La ligne EN
    // COURS l'emporte, puis la plus récente : lues dans cet ordre, la première vue par apporteur est gardée.
    orderBy: { numero: "desc" as const },
  });
  const rang = (st: string) => ((STATUTS_EN_COURS as readonly string[]).includes(st) ? 0 : 1);
  lignes.sort((x, y) => rang(x.statut) - rang(y.statut));
  const sortie: Record<string, { statut: StatutAvenant; relancePossible: boolean }> = {};
  for (const l of lignes) {
    if (sortie[l.apporteurId]) continue;
    sortie[l.apporteurId] = {
      statut: l.statut as StatutAvenant,
      relancePossible:
        l.statut === "propose" &&
        !relanceEteinte(l.versionCible) &&
        relancePossible(l.proposeAt, l.relanceAt, maintenant),
    };
  }
  return sortie;
}

/**
 * Les apporteurs éligibles, pour l'APERÇU de « Proposer à tous les éligibles » (lecture seule).
 *
 * Contrat 2.11 allumé : `numero` choisit UN avenant (1 à 4) ; seuls les apporteurs dont l'avenant à proposer est
 * celui-là sont rendus (jamais un mélange des deux), et une ligne ENREGISTRÉE n'exclut plus (seule une ligne en cours
 * exclut). Sans `numero`, allumé : aucun. Éteint : la lecture d'avant, `numero` ignoré.
 */
export async function lireEligiblesAvenant(
  numero?: 1 | 2 | 3 | 4,
  maintenant: Date = new Date(),
): Promise<Array<{ id: string; nom: string; versionSignee: string }>> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return [];
  if (contrat2_11Actif()) return lireEligiblesAllume(numero, maintenant);
  const lignes = await prisma.apporteurReseau.findMany({
    where: { statut: "signe", signeParSocieteAt: { not: null }, resilieAt: null },
    orderBy: [{ creeAt: "asc" }, { id: "asc" }],
    select: { ...CHAMPS_APPORTEUR, id: true },
  });
  if (lignes.length === 0) return [];
  // « Proposer à tous » ne doit pas reproposer un avenant déjà EN COURS : un apporteur qui a
  // déjà une ligne active (proposé, accepté ou enregistré) est exclu de l'aperçu. La table
  // `apporteur_avenants` n'a pas de relation Prisma (pas de clé étrangère) : on lit à part.
  const dejaActifs = await prisma.apporteurAvenant.findMany({
    where: {
      apporteurId: { in: lignes.map((l) => l.id) },
      statut: { in: [...STATUTS_ACTIFS] },
    },
    select: { apporteurId: true },
  });
  const aExclure = new Set(dejaActifs.map((l) => l.apporteurId));
  const sorties: Array<{ id: string; nom: string; versionSignee: string }> = [];
  for (const l of lignes) {
    if (aExclure.has(l.id)) continue;
    if (essaiDeLEquipe(l) || !estEligibleAvenant(l)) continue;
    sorties.push({
      id: l.id,
      nom: `${decryptPii(l.prenom) ?? ""} ${decryptPii(l.nom) ?? ""}`.trim() || "(sans nom)",
      versionSignee: versionSignee(l.signatureApporteur) ?? "",
    });
  }
  return sorties;
}

/**
 * Une pièce de l'avenant (le PDF de l'avenant, le contrat 2.8 accepté ou la preuve d'acceptation),
 * servie à la console si elle existe. Toujours lue sur la ligne ACTIVE de l'apporteur demandé, avec
 * des clés dérivées de son identifiant : jamais la pièce d'un autre apporteur.
 */
export async function lirePdfAvenant(
  apporteurId: string,
  quel: PieceAvenant = "avenant",
  /** Contrat 2.11 allumé : une ligne précise de CET apporteur (« Mes documents » liste chaque avenant enregistré). */
  ligneId?: string,
): Promise<Buffer | null> {
  const ligne = ligneId
    ? await prisma.apporteurAvenant.findFirst({
        where: { id: ligneId, apporteurId, statut: { in: [...STATUTS_ACTIFS] } },
      })
    : await avenantActif(apporteurId);
  if (!ligne) return null;
  if (quel === "avenant") return ligne.pdfCle ? getObjectBufferR2(ligne.pdfCle) : null;
  if (quel === "contrat") return getObjectBufferR2(cleContratDeLaLigne(apporteurId, ligne));
  if (quel === "fiche") {
    const cle = cleFicheDeLaPreuve(ligne.preuve);
    return cle ? getObjectBufferR2(cle) : null;
  }
  const sha = (ligne.preuve as { texteRempliSha256?: unknown } | null)?.texteRempliSha256;
  if (typeof sha !== "string") return null;
  return getObjectBufferR2(clePreuveAvenant(apporteurId, ligne.id, sha));
}

/** La version que met en place la ligne lue par `lirePdfAvenant` (nom du fichier servi), ou `null`. */
export async function versionCibleDeLaPiece(
  apporteurId: string,
  ligneId?: string,
): Promise<string | null> {
  const ligne = ligneId
    ? await prisma.apporteurAvenant.findFirst({
        where: { id: ligneId, apporteurId, statut: { in: [...STATUTS_ACTIFS] } },
      })
    : await avenantActif(apporteurId);
  return ligne?.versionCible ?? null;
}

/** `lireEligiblesAvenant`, contrat 2.11 allumé. `versionSignee` porte ici la version EN VIGUEUR (départ). */
async function lireEligiblesAllume(
  numero: 1 | 2 | 3 | 4 | undefined,
  maintenant: Date,
): Promise<Array<{ id: string; nom: string; versionSignee: string }>> {
  if (numero !== 1 && numero !== 2 && numero !== 3 && numero !== 4) return [];
  if (numero === 3 && !contrat2_12Actif()) return [];
  if (numero === 4 && !contrat2_13Actif()) return [];
  const lignes = await prisma.apporteurReseau.findMany({
    where: { statut: "signe", signeParSocieteAt: { not: null }, resilieAt: null },
    orderBy: [{ creeAt: "asc" }, { id: "asc" }],
    select: { ...CHAMPS_APPORTEUR, id: true },
  });
  if (lignes.length === 0) return [];
  const ids = lignes.map((l) => l.id);
  const enCours = await prisma.apporteurAvenant.findMany({
    where: { apporteurId: { in: ids }, statut: { in: [...STATUTS_EN_COURS] } },
    select: { apporteurId: true },
  });
  const aExclure = new Set(enCours.map((l) => l.apporteurId));
  // Avenants n° 2, 3 et 4 : « Proposer à tous » n'inclut pas un apporteur qui a décliné ce même avenant (l'équipe
  // peut encore le lui proposer un par un). Avenant n° 1 : inchangé.
  if (numero !== 1) {
    const declines = await prisma.apporteurAvenant.findMany({
      where: {
        apporteurId: { in: ids },
        statut: "decline",
        versionCible: { 2: "2.11", 3: "2.12", 4: "2.13" }[numero],
      },
      select: { apporteurId: true },
    });
    for (const d of declines) aExclure.add(d.apporteurId);
  }
  const enregistres = await lireAvenantsEnregistres(ids);
  const sorties: Array<{ id: string; nom: string; versionSignee: string }> = [];
  for (const l of lignes) {
    // « Proposer à tous » : aucun dossier d'essai, quel que soit son SIREN.
    if (aExclure.has(l.id) || estDossierEssai(l.siren) || essaiDeLEquipe(l)) continue;
    const e = avenantEligible(l, enregistres.get(l.id) ?? null, maintenant);
    if (!e || e.avenant.numero !== numero) continue;
    sorties.push({
      id: l.id,
      nom: `${decryptPii(l.prenom) ?? ""} ${decryptPii(l.nom) ?? ""}`.trim() || "(sans nom)",
      versionSignee: e.versionDepart,
    });
  }
  return sorties;
}

// ── Écritures ────────────────────────────────────────────────────────────

export type RetourAvenant = { ok: true; message: string } | { ok: false; message: string };

/** « 15 décembre 2026 », en toutes lettres (jour de Paris). */
export function dateEffetEnToutesLettres(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

type GabaritAvenant =
  "apporteur-avenant-propose" | "apporteur-avenant-relance" | "apporteur-avenant-enregistre";

/**
 * Ce que `envoyer` reçoit pour un e-mail d'avenant. UNE seule construction, partagée par l'envoi
 * et par l'aperçu : l'aperçu montre exactement la charge qui partirait.
 */
function preparerEmailAvenant(
  a: ApporteurAvenantLu,
  gabarit: GabaritAvenant,
  extra: Record<string, unknown> = {},
  jobId?: string,
  attachments?: PieceJointe[],
  /** Contrat 2.11 allumé : la version en vigueur (départ) et la version cible de l'avenant. Éteint : absent. */
  versions?: { depart: string; cible: string },
) {
  const lien = urlDossier(a.id, a.versionLien);
  const version = versions ? versions.depart : versionSignee(a.signatureApporteur);
  const payload: Record<string, unknown> = {
    ...(version ? { versionSignee: version } : {}),
    prenom: decryptPii(a.prenom) ?? "",
    // Repli sûr (AGENTS.md, « RÈGLE SYMÉTRIQUE ») : un worker qui ne connaît pas encore
    // ces trois noms rend `apporteur-lien-espace`, qui lit `lien` + `origine`.
    gabaritRepli: "apporteur-lien-espace",
    ...(lien ? { lienAvenant: `${lien}/avenant`, lien } : {}),
    origine: "console",
    ...(versions ? { versionCible: versions.cible } : {}),
    ...extra,
  };
  return {
    gabarit,
    destinataire: decryptPii(a.email) ?? "",
    entityType: "ApporteurReseau" as const,
    entityId: a.id,
    ...(jobId ? { jobId } : {}),
    ...(attachments ? { attachments } : {}),
    payload,
  };
}

async function envoyerEmailAvenant(
  a: ApporteurAvenantLu,
  gabarit: GabaritAvenant,
  extra: Record<string, unknown> = {},
  jobId?: string,
  attachments?: PieceJointe[],
  versions?: { depart: string; cible: string },
) {
  return envoyer(preparerEmailAvenant(a, gabarit, extra, jobId, attachments, versions));
}

/**
 * Les versions d'une ligne lue, pour la charge de l'e-mail : lues SUR LA LIGNE, sans condition
 * d'interrupteur. Une ligne n° 1 (cible 2.8) garde exactement la charge d'avant.
 */
function versionsDeLaLigne(ligne: { versionDepart: string; versionCible: string }) {
  return ligne.versionCible === "2.8"
    ? undefined
    : { depart: ligne.versionDepart, cible: ligne.versionCible };
}

const MESSAGE_RELANCE_2_11_ETEINT =
  "La relance de l'avenant n° 2 (contrat 2.11) n'est pas possible tant que ce contrat n'est pas ouvert.";
const MESSAGE_RELANCE_2_12_ETEINT =
  "La relance de l'avenant n° 3 (contrat 2.12) n'est pas possible tant que ce contrat n'est pas ouvert.";

const MESSAGE_RELANCE_2_13_ETEINT =
  "La relance de l'avenant n° 4 (contrat 2.13) n'est pas possible tant que ce contrat n'est pas ouvert.";

/** Le refus de relance d'une ligne dont le contrat n'est pas ouvert, ou `null`. */
function relanceEteinte(versionCible: string): string | null {
  if (versionCible === "2.11" && !contrat2_11Actif()) return MESSAGE_RELANCE_2_11_ETEINT;
  if (versionCible === "2.12" && !contrat2_12Actif()) return MESSAGE_RELANCE_2_12_ETEINT;
  if (versionCible === "2.13" && !contrat2_13Actif()) return MESSAGE_RELANCE_2_13_ETEINT;
  return null;
}

/** Avenant n° 4 : sans la fiche jointe, la page ne laisse ni lire ni accepter. Aucun e-mail ne doit y mener. */
const MESSAGE_FICHE_ABSENTE =
  "La fiche des commissions n'est pas enregistrée ou est introuvable : l'avenant n° 4 ne pourrait pas être accepté. Rien n'a été envoyé. Déposez la fiche, puis recommencez.";

export async function ficheManquante(versionCible: string): Promise<string | null> {
  return versionCible === "2.13" && (await ficheEnService()) === null
    ? MESSAGE_FICHE_ABSENTE
    : null;
}

const MESSAGE_RELANCE_RESILIE = "Cet apporteur est résilié : l'avenant ne peut plus être relancé.";
const MESSAGE_ENREGISTREMENT_RESILIE =
  "Cet apporteur est résilié : l'acceptation ne peut pas être enregistrée.";

/** La résiliation ne retire pas la ligne d'avenant : les gestes qui écrivent à l'apporteur la contrôlent. */
function estResilie(a: { statut: string; resilieAt: Date | null }): boolean {
  return a.statut === "resilie" || Boolean(a.resilieAt);
}

/** Refus clair quand la version montrée à l'écran n'est plus celle qui partirait au clic. */
export const MESSAGE_VERSION_CHANGEE =
  "L'avenant en vigueur a changé depuis l'aperçu : rien n'a été envoyé. Rouvrez l'aperçu avant de confirmer.";

const DEPOSE_SANS_EMAIL = "déposé dans son espace, aucun e-mail envoyé.";

export type GesteAvenant = "proposer" | "relancer" | "retirer";

export type ApercuAvenant =
  | {
      ok: true;
      geste: GesteAvenant;
      /** L'e-mail tel qu'il partirait (masqué côté serveur) ; `null` quand aucun e-mail ne part. */
      email: Awaited<ReturnType<typeof import("../apercu-envoi").apercu>> | null;
      /** Phrases simples sur ce que le geste fait. */
      lignes: string[];
      /** La version cible de l'avenant montrée à l'aperçu : renvoyée telle quelle au clic (refus si elle a changé). */
      versionCible: string;
    }
  | { ok: false; message: string };

/**
 * Aperçu AVANT le geste : les mêmes contrôles que le geste, le même e-mail, et rien n'est écrit ni
 * mis en file. `apercu-envoi` est chargé à la demande : il importe `server-only`, et ce module est
 * aussi lu hors de Next.
 */
export async function apercuAvenant(
  apporteurId: string,
  geste: GesteAvenant,
  maintenant: Date = new Date(),
): Promise<ApercuAvenant> {
  const a = await lireApporteur(apporteurId);
  if (!a) return { ok: false, message: "Apporteur inconnu." };
  if (geste === "proposer") {
    if (contrat2_11Actif()) {
      const e = await eligibiliteAllumee(a, maintenant);
      if (!e) return { ok: false, message: "Cet apporteur n'est éligible à aucun avenant." };
      const manque = await ficheManquante(e.avenant.versionCible);
      if (manque) return { ok: false, message: manque };
      const { apercu } = await import("../apercu-envoi");
      return {
        ok: true,
        geste,
        email: await apercu(
          preparerEmailAvenant(a, "apporteur-avenant-propose", {}, undefined, undefined, {
            depart: e.versionDepart,
            cible: e.avenant.versionCible,
          }),
        ),
        versionCible: e.avenant.versionCible,
        lignes: [
          `Avenant n° ${e.avenant.numero} : contrat ${e.versionDepart} → ${e.avenant.versionCible}.`,
          "La proposition est enregistrée, puis cet e-mail part à l'apporteur, sauf si vous choisissez le dépôt sans e-mail.",
        ],
      };
    }
    if (!estEligibleAvenant(a))
      return { ok: false, message: "Cet apporteur n'est pas éligible à l'avenant 2.8." };
    const { apercu } = await import("../apercu-envoi");
    return {
      ok: true,
      geste,
      email: await apercu(preparerEmailAvenant(a, "apporteur-avenant-propose")),
      versionCible: VERSION_AVENANT_CIBLE,
      lignes: [
        "La proposition est enregistrée, puis cet e-mail part à l'apporteur, sauf si vous choisissez le dépôt sans e-mail.",
      ],
    };
  }
  const ligne = await avenantActif(apporteurId);
  if (!ligne || ligne.statut !== "propose")
    return {
      ok: false,
      message:
        geste === "relancer"
          ? "Aucun avenant à relancer."
          : "Aucune proposition en attente à retirer.",
    };
  if (geste === "retirer") {
    return {
      ok: true,
      geste,
      email: null,
      versionCible: ligne.versionCible,
      lignes: [
        "Aucun e-mail ne part.",
        "La ligne est gardée, marquée « Retiré » ; vous pourrez proposer de nouveau (nouvel e-mail).",
      ],
    };
  }
  if (estResilie(a)) return { ok: false, message: MESSAGE_RELANCE_RESILIE };
  const eteinte = relanceEteinte(ligne.versionCible);
  if (eteinte) return { ok: false, message: eteinte };
  const manque = await ficheManquante(ligne.versionCible);
  if (manque) return { ok: false, message: manque };
  if (!relancePossible(ligne.proposeAt, ligne.relanceAt, maintenant)) {
    return {
      ok: false,
      message: "La relance n'est possible qu'à J+14 après la proposition, une seule fois.",
    };
  }
  const { apercu } = await import("../apercu-envoi");
  return {
    ok: true,
    geste,
    email: await apercu(
      preparerEmailAvenant(
        a,
        "apporteur-avenant-relance",
        {},
        undefined,
        undefined,
        versionsDeLaLigne(ligne),
      ),
    ),
    versionCible: ligne.versionCible,
    lignes: ["La relance est enregistrée, puis cet e-mail part à l'apporteur. Une seule relance."],
  };
}

/**
 * Crée la ligne « propose » (une seule ligne active par apporteur) et met l'e-mail en file.
 *
 * Contrat 2.11 allumé : l'avenant (n° 1 ou n° 2) et sa `versionDepart` (version EN VIGUEUR) se lisent au moment du
 * clic. `numeroAttendu` (« Proposer à tous ») : si l'avenant de l'apporteur n'est plus celui-là, rien n'est écrit.
 */
export async function proposerAvenant(
  apporteurId: string,
  numeroAttendu?: 1 | 2 | 3 | 4,
  maintenant: Date = new Date(),
  versionAffichee?: string,
  /** Vrai : la proposition est déposée dans l'espace de l'apporteur, et AUCUN e-mail ne part. */
  sansEmail = false,
): Promise<RetourAvenant> {
  const a = await lireApporteur(apporteurId);
  if (!a) return { ok: false, message: "Apporteur inconnu." };
  if (contrat2_11Actif())
    return proposerAllume(a, numeroAttendu, maintenant, versionAffichee, sansEmail);
  if (versionAffichee !== undefined && versionAffichee !== VERSION_AVENANT_CIBLE)
    return { ok: false, message: MESSAGE_VERSION_CHANGEE };
  if (numeroAttendu !== undefined && numeroAttendu !== 1)
    return { ok: false, message: MESSAGE_VERSION_CHANGEE };
  if (!estEligibleAvenant(a))
    return { ok: false, message: "Cet apporteur n'est pas éligible à l'avenant 2.8." };
  const depart = versionSignee(a.signatureApporteur);
  if (!depart) return { ok: false, message: "Version signée illisible." };
  try {
    await creerProposition({
      apporteurId,
      versionCible: VERSION_AVENANT_CIBLE,
      versionDepart: depart,
      texteAvenant: TEXTE_AVENANT_2_8,
      texteAvenantSha256: TEXTE_AVENANT_SHA256,
      texteContratSha256: TEXTE_CONTRAT_SHA256,
    });
  } catch (err) {
    if (err instanceof AvenantErreur && err.code === "deja_actif") {
      return { ok: false, message: "Un avenant est déjà actif pour cet apporteur." };
    }
    throw err;
  }
  if (sansEmail) return { ok: true, message: `Avenant 2.8 ${DEPOSE_SANS_EMAIL}` };
  const r = await envoyerEmailAvenant(a, "apporteur-avenant-propose");
  return {
    ok: true,
    message:
      r === "envoye" || r === "en-validation"
        ? "Avenant proposé, e-mail en file."
        : `Avenant proposé (e-mail : ${r}).`,
  };
}

/** `proposerAvenant`, contrat 2.11 allumé. */
async function proposerAllume(
  a: ApporteurAvenantLu,
  numeroAttendu: 1 | 2 | 3 | 4 | undefined,
  maintenant: Date,
  versionAffichee?: string,
  sansEmail = false,
): Promise<RetourAvenant> {
  const e = await eligibiliteAllumee(a, maintenant);
  if (!e) return { ok: false, message: "Cet apporteur n'est éligible à aucun avenant." };
  if (versionAffichee !== undefined && versionAffichee !== e.avenant.versionCible)
    return { ok: false, message: MESSAGE_VERSION_CHANGEE };
  if (numeroAttendu !== undefined && e.avenant.numero !== numeroAttendu)
    return {
      ok: false,
      message: `Cet apporteur n'est pas éligible à l'avenant n° ${numeroAttendu}.`,
    };
  const manque = await ficheManquante(e.avenant.versionCible);
  if (manque) return { ok: false, message: manque };
  try {
    await creerProposition({
      apporteurId: a.id,
      versionCible: e.avenant.versionCible,
      versionDepart: e.versionDepart,
      ...textesDe(e.avenant),
    });
  } catch (err) {
    if (err instanceof AvenantErreur && err.code === "deja_actif") {
      return { ok: false, message: "Un avenant est déjà en cours pour cet apporteur." };
    }
    throw err;
  }
  if (sansEmail)
    return {
      ok: true,
      message: `Avenant n° ${e.avenant.numero} (version ${e.avenant.versionCible}) ${DEPOSE_SANS_EMAIL}`,
    };
  const r = await envoyerEmailAvenant(a, "apporteur-avenant-propose", {}, undefined, undefined, {
    depart: e.versionDepart,
    cible: e.avenant.versionCible,
  });
  const quoi = `Avenant n° ${e.avenant.numero} (version ${e.avenant.versionCible}) proposé`;
  return {
    ok: true,
    message:
      r === "envoye" || r === "en-validation"
        ? `${quoi}, e-mail en file.`
        : `${quoi} (e-mail : ${r}).`,
  };
}

/**
 * « Proposer à tous les éligibles » : re-évalue l'éligibilité au moment de l'envoi, un par un. Contrat 2.11 allumé :
 * `numero` est OBLIGATOIRE et seul cet avenant est proposé (jamais un mélange du n° 1 et du n° 2).
 */
export async function proposerAvenantATous(
  numero?: 1 | 2 | 3 | 4,
  /** Vrai : déposé dans l'espace de chacun, et AUCUN e-mail ne part. */
  sansEmail = false,
): Promise<
  { ok: true; proposes: number; enEchec: number; message: string } | { ok: false; message: string }
> {
  const allume = contrat2_11Actif();
  // Le bloc affiché portait un numéro (page rendue interrupteur allumé) : s'il est éteint depuis, rien ne part.
  if (!allume && numero !== undefined) return { ok: false, message: MESSAGE_VERSION_CHANGEE };
  if (numero === 3 && !contrat2_12Actif()) return { ok: false, message: MESSAGE_VERSION_CHANGEE };
  if (numero === 4 && !contrat2_13Actif()) return { ok: false, message: MESSAGE_VERSION_CHANGEE };
  if (allume && numero !== 1 && numero !== 2 && numero !== 3 && numero !== 4)
    return {
      ok: false,
      message: contrat2_13Actif()
        ? "Choisissez l'avenant à proposer (n° 1 ou n° 4)."
        : contrat2_12Actif()
          ? "Choisissez l'avenant à proposer (n° 1, n° 2 ou n° 3)."
          : "Choisissez l'avenant à proposer (n° 1 ou n° 2).",
    };
  const manque = numero === 4 ? await ficheManquante("2.13") : null;
  if (manque) return { ok: false, message: manque };
  const eligibles = allume ? await lireEligiblesAvenant(numero) : await lireEligiblesAvenant();
  if (eligibles.length === 0) return { ok: false, message: "Aucun apporteur éligible." };
  let proposes = 0;
  let enEchec = 0;
  for (const e of eligibles) {
    const r = sansEmail
      ? await proposerAvenant(e.id, allume ? numero : undefined, new Date(), undefined, true)
      : allume
        ? await proposerAvenant(e.id, numero)
        : await proposerAvenant(e.id);
    if (r.ok) proposes += 1;
    else enEchec += 1;
  }
  return {
    ok: true,
    proposes,
    enEchec,
    message: `Avenant${allume ? ` n° ${numero}` : ""} proposé à ${proposes} apporteur(s)${enEchec > 0 ? `, ${enEchec} en échec` : ""}${sansEmail ? ", dans leur espace, aucun e-mail envoyé" : ""}.`,
  };
}

/**
 * Retire une proposition encore en attente (statut `propose` → `retire`). La ligne est gardée ;
 * l'avenant peut ensuite être proposé de nouveau (nouvelle ligne, nouvel e-mail). Sert aussi à
 * rattraper une proposition écrite sans que son e-mail parte.
 */
export async function retirerPropositionAvenant(apporteurId: string): Promise<RetourAvenant> {
  const ligne = await avenantActif(apporteurId);
  if (!ligne || ligne.statut !== "propose")
    return { ok: false, message: "Aucune proposition en attente à retirer." };
  // Écriture conditionnelle au statut lu : une course (acceptation ou retrait concurrent) ne
  // peut pas retirer autre chose qu'une proposition encore en attente.
  const retrait = await prisma.apporteurAvenant.updateMany({
    where: { id: ligne.id, statut: "propose" },
    data: { statut: "retire" },
  });
  if (retrait.count !== 1)
    return { ok: false, message: "Aucune proposition en attente à retirer." };
  return { ok: true, message: "Proposition retirée : vous pouvez la refaire." };
}

/** Relance : active à J+14 après `proposeAt`, une seule fois (`relanceAt`). */
export async function relancerAvenant(
  apporteurId: string,
  maintenant: Date = new Date(),
  versionAffichee?: string,
): Promise<RetourAvenant> {
  const a = await lireApporteur(apporteurId);
  if (!a) return { ok: false, message: "Apporteur inconnu." };
  if (estResilie(a)) return { ok: false, message: MESSAGE_RELANCE_RESILIE };
  const ligne = await avenantActif(apporteurId);
  if (!ligne || ligne.statut !== "propose")
    return { ok: false, message: "Aucun avenant à relancer." };
  if (versionAffichee !== undefined && versionAffichee !== ligne.versionCible)
    return { ok: false, message: MESSAGE_VERSION_CHANGEE };
  const eteinte = relanceEteinte(ligne.versionCible);
  if (eteinte) return { ok: false, message: eteinte };
  const manque = await ficheManquante(ligne.versionCible);
  if (manque) return { ok: false, message: manque };
  if (!relancePossible(ligne.proposeAt, ligne.relanceAt, maintenant)) {
    return {
      ok: false,
      message: "La relance n'est possible qu'à J+14 après la proposition, une seule fois.",
    };
  }
  const pose = await prisma.apporteurAvenant.updateMany({
    where: { id: ligne.id, statut: "propose", relanceAt: null },
    data: { relanceAt: maintenant },
  });
  if (pose.count !== 1) return { ok: false, message: "L'avenant a changé entre-temps." };
  const r = await envoyerEmailAvenant(
    a,
    "apporteur-avenant-relance",
    {},
    undefined,
    undefined,
    versionsDeLaLigne(ligne),
  );
  return {
    ok: true,
    message:
      r === "envoye" || r === "en-validation"
        ? "Relance envoyée."
        : `Relance enregistrée (e-mail : ${r}).`,
  };
}

/** Enregistre l'acceptation (statut `accepte`) : date d'effet = aujourd'hui, statut `enregistre`. */
export async function enregistrerAcceptationAvenant(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<RetourAvenant> {
  const a = await lireApporteur(apporteurId);
  if (!a) return { ok: false, message: "Apporteur inconnu." };
  if (estResilie(a)) return { ok: false, message: MESSAGE_ENREGISTREMENT_RESILIE };
  const ligne = await avenantActif(apporteurId);
  if (!ligne) return { ok: false, message: "Aucune acceptation à enregistrer." };
  if (!ligne.pdfCle) {
    return {
      ok: false,
      message: "Le PDF de l'avenant manque : l'acceptation ne peut pas être enregistrée.",
    };
  }
  if (ligne.statut === "enregistre") {
    return { ok: false, message: "Avenant déjà enregistré." };
  }
  if (ligne.statut !== "accepte") {
    return { ok: false, message: "Aucune acceptation à enregistrer." };
  }

  // Aucun contrat ni commission sans SIREN actif : entreprise fermée au registre (sans justificatif récent)
  // ou lecture en panne : rien n'est réservé, rien ne part.
  let entrepriseBloquee = true;
  try {
    entrepriseBloquee = await entrepriseApporteurBloquee(prisma, a.id, maintenant);
  } catch (err) {
    signalerErreurReseau("avenant : lecture du registre de l'entreprise (console)", err);
  }
  if (entrepriseBloquee) {
    return {
      ok: false,
      message:
        "Acceptation non enregistrée : l'entreprise de l'apporteur n'est plus active au registre public (ou le registre n'a pas pu être lu).",
    };
  }

  // L'e-mail annonce « ci-joint l'avenant, le contrat 2.8 et la preuve » : les trois pièces sont
  // assemblées (et vérifiées) AVANT toute réservation. Une pièce manquante : rien n'est écrit,
  // rien ne part, échec visible et alerte (`piecesDeLAvenantEnregistre`).
  const pieces = await piecesDeLAvenantEnregistre(a.id, ligne);
  if (!pieces.ok) return { ok: false, message: pieces.message };

  // Réservation AVANT l'envoi : un seul clic peut passer, et la ligne est marquée
  // `enregistre` le temps de la notification. Un second clic (autre onglet, double clic)
  // trouve `count === 0` et n'envoie rien.
  const reservation = await prisma.apporteurAvenant.updateMany({
    where: { id: ligne.id, statut: "accepte", enregistreAt: null },
    data: { statut: "enregistre", enregistreAt: maintenant },
  });
  if (reservation.count === 0) {
    return { ok: false, message: "Avenant déjà enregistré." };
  }

  // Article 6 : la date d'effet est le jour de la NOTIFICATION par e-mail. Si l'e-mail ne
  // part pas, la réservation est annulée : rien n'est enregistré sans preuve d'envoi.
  const r = await envoyerEmailAvenant(
    a,
    "apporteur-avenant-enregistre",
    { dateEffet: dateEffetEnToutesLettres(maintenant) },
    `apporteur-avenant-enregistre-${ligne.id}`,
    pieces.pieces,
    versionsDeLaLigne(ligne),
  );
  if (r !== "envoye" && r !== "en-validation") {
    await prisma.apporteurAvenant.updateMany({
      where: { id: ligne.id, statut: "enregistre", enregistreAt: maintenant },
      data: { statut: "accepte", enregistreAt: null },
    });
    return {
      ok: false,
      message: `Acceptation NON enregistrée : la notification par e-mail n'a pas pu partir (${r}). Réessayez.`,
    };
  }
  return { ok: true, message: "Acceptation enregistrée." };
}
