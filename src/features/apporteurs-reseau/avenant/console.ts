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

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { getObjectBufferR2 } from "@/lib/r2-storage";

import { envoyer } from "../envois";
import { urlDossier } from "../jeton";
import { versionAuMoins, versionNormalisee } from "../regle-attribution";
import {
  AvenantErreur,
  STATUTS_ACTIFS,
  avenantActif,
  changerStatut,
  creerProposition,
  type StatutAvenant,
} from "./depot";
import {
  TEXTE_AVENANT_2_8,
  TEXTE_AVENANT_SHA256,
  TEXTE_CONTRAT_SHA256,
  VERSION_AVENANT_CIBLE,
} from "./console-texte";

// ── Éligibilité ──────────────────────────────────────────────────────────

/** SIREN de la Société (en-tête du contrat). Un « dossier d'essai » ouvert pendant le
 *  démarrage manuel porte ce SIREN (jamais celui d'un tiers réel) : on ne lui propose pas
 *  l'avenant. */
export const SIREN_SOCIETE = "108018631";

export function estDossierEssai(siren: string | null): boolean {
  return siren !== null && siren.replace(/\s+/g, "") === SIREN_SOCIETE;
}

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
}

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
  statut: true,
  signeParSocieteAt: true,
  resilieAt: true,
  siren: true,
  signatureApporteur: true,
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
  return {
    eligibilite: estEligibleAvenant(a),
    versionSignee: versionSignee(a.signatureApporteur),
    ligne: ligne
      ? {
          id: ligne.id,
          statut: ligne.statut as StatutAvenant,
          proposeAt: ligne.proposeAt,
          relanceAt: ligne.relanceAt,
          accepteAt: ligne.accepteAt,
          enregistreAt: ligne.enregistreAt,
          aPreuve: ligne.preuve != null,
          pdfCle: ligne.pdfCle,
        }
      : null,
    relancePossible: ligne
      ? ligne.statut === "propose" && relancePossible(ligne.proposeAt, ligne.relanceAt, maintenant)
      : false,
    // Sans le PDF, l'acceptation ne peut pas être enregistrée : c'est la pièce de preuve
    // promise à l'article 7, et l'e-mail de notification la joint. Une clé vide vaut absence,
    // comme dans `enregistrerAcceptationAvenant` (même prédicat des deux côtés).
    enregistrable: ligne?.statut === "accepte" && Boolean(ligne.pdfCle),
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
    select: { apporteurId: true, statut: true, proposeAt: true, relanceAt: true },
  });
  const sortie: Record<string, { statut: StatutAvenant; relancePossible: boolean }> = {};
  for (const l of lignes) {
    sortie[l.apporteurId] = {
      statut: l.statut as StatutAvenant,
      relancePossible:
        l.statut === "propose" && relancePossible(l.proposeAt, l.relanceAt, maintenant),
    };
  }
  return sortie;
}

/** Les apporteurs éligibles, pour l'APERÇU de « Proposer à tous les éligibles » (lecture seule). */
export async function lireEligiblesAvenant(): Promise<
  Array<{ id: string; nom: string; versionSignee: string }>
> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return [];
  const lignes = await prisma.apporteurReseau.findMany({
    where: { statut: "signe", signeParSocieteAt: { not: null }, resilieAt: null },
    orderBy: [{ creeAt: "asc" }, { id: "asc" }],
    select: { ...CHAMPS_APPORTEUR, id: true },
  });
  const sorties: Array<{ id: string; nom: string; versionSignee: string }> = [];
  for (const l of lignes) {
    if (!estEligibleAvenant(l)) continue;
    sorties.push({
      id: l.id,
      nom: `${decryptPii(l.prenom) ?? ""} ${decryptPii(l.nom) ?? ""}`.trim() || "(sans nom)",
      versionSignee: versionSignee(l.signatureApporteur) ?? "",
    });
  }
  return sorties;
}

/** Le PDF de l'avenant (généré par le lot S5), servi à la console si la clé existe. */
export async function lirePdfAvenant(apporteurId: string): Promise<Buffer | null> {
  const ligne = await avenantActif(apporteurId);
  if (!ligne?.pdfCle) return null;
  return getObjectBufferR2(ligne.pdfCle);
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

async function envoyerEmailAvenant(
  a: ApporteurAvenantLu,
  gabarit: GabaritAvenant,
  extra: Record<string, unknown> = {},
  pieces: Array<{ filename: string; r2Key: string; contentType?: string }> = [],
) {
  const lien = urlDossier(a.id, a.versionLien);
  const version = versionSignee(a.signatureApporteur);
  const payload: Record<string, unknown> = {
    ...(version ? { versionSignee: version } : {}),
    prenom: decryptPii(a.prenom) ?? "",
    // Repli sûr (AGENTS.md, « RÈGLE SYMÉTRIQUE ») : un worker qui ne connaît pas encore
    // ces trois noms rend `apporteur-lien-espace`, qui lit `lien` + `origine`.
    gabaritRepli: "apporteur-lien-espace",
    ...(lien ? { lienAvenant: `${lien}/avenant`, lien } : {}),
    origine: "console",
    ...extra,
  };
  return envoyer({
    gabarit,
    destinataire: decryptPii(a.email) ?? "",
    entityType: "ApporteurReseau",
    entityId: a.id,
    payload,
    ...(pieces.length > 0 ? { attachments: pieces } : {}),
  });
}

/** Crée la ligne « propose » (une seule ligne active par apporteur) et met l'e-mail en file. */
export async function proposerAvenant(apporteurId: string): Promise<RetourAvenant> {
  const a = await lireApporteur(apporteurId);
  if (!a) return { ok: false, message: "Apporteur inconnu." };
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
  const r = await envoyerEmailAvenant(a, "apporteur-avenant-propose");
  return {
    ok: true,
    message:
      r === "envoye" || r === "en-validation"
        ? "Avenant proposé, e-mail en file."
        : `Avenant proposé (e-mail : ${r}).`,
  };
}

/** « Proposer à tous les éligibles » : re-évalue l'éligibilité au moment de l'envoi, un par un. */
export async function proposerAvenantATous(): Promise<
  { ok: true; proposes: number; enEchec: number; message: string } | { ok: false; message: string }
> {
  const eligibles = await lireEligiblesAvenant();
  if (eligibles.length === 0) return { ok: false, message: "Aucun apporteur éligible." };
  let proposes = 0;
  let enEchec = 0;
  for (const e of eligibles) {
    const r = await proposerAvenant(e.id);
    if (r.ok) proposes += 1;
    else enEchec += 1;
  }
  return {
    ok: true,
    proposes,
    enEchec,
    message: `Avenant proposé à ${proposes} apporteur(s)${enEchec > 0 ? `, ${enEchec} en échec` : ""}.`,
  };
}

/** Relance : active à J+14 après `proposeAt`, une seule fois (`relanceAt`). */
export async function relancerAvenant(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<RetourAvenant> {
  const a = await lireApporteur(apporteurId);
  if (!a) return { ok: false, message: "Apporteur inconnu." };
  const ligne = await avenantActif(apporteurId);
  if (!ligne || ligne.statut !== "propose")
    return { ok: false, message: "Aucun avenant à relancer." };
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
  const r = await envoyerEmailAvenant(a, "apporteur-avenant-relance");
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
  const ligne = await avenantActif(apporteurId);
  if (!ligne || ligne.statut !== "accepte")
    return { ok: false, message: "Aucune acceptation à enregistrer." };
  if (!ligne.pdfCle) {
    return {
      ok: false,
      message:
        "Le PDF de l'avenant est absent : l'acceptation ne peut pas être enregistrée sans sa pièce de preuve.",
    };
  }
  // Article 6 : la date d'effet est le jour de la NOTIFICATION par e-mail. Tant que cet e-mail
  // n'est pas parti, rien n'est enregistré : sinon la date d'effet serait posée sans preuve.
  const r = await envoyerEmailAvenant(
    a,
    "apporteur-avenant-enregistre",
    { dateEffet: dateEffetEnToutesLettres(maintenant) },
    [
      {
        filename: "avenant-apporteur-2-8.pdf",
        r2Key: ligne.pdfCle,
        contentType: "application/pdf",
      },
    ],
  );
  if (r !== "envoye" && r !== "en-validation") {
    return {
      ok: false,
      message: `Acceptation NON enregistrée : la notification par e-mail n'a pas pu partir (${r}). Réessayez.`,
    };
  }
  try {
    await changerStatut(ligne.id, "enregistre", { enregistreAt: maintenant });
  } catch (err) {
    if (err instanceof AvenantErreur) return { ok: false, message: err.message };
    throw err;
  }
  return { ok: true, message: "Acceptation enregistrée." };
}
