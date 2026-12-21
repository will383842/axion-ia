/**
 * Accord facultatif « page provisoire » donné à la signature (conception § 3.3, PR 3) : lieu public choisi,
 * preuve (case, IP hachée, navigateur, empreinte du texte) et ligne `ConsentEvent`.
 *
 * Règles :
 *  · la case est FACULTATIVE : ne pas la cocher n'empêche jamais de signer, et un refus d'écriture ici ne défait
 *    jamais la signature (l'appelant attrape l'erreur) ;
 *  · le département n'est JAMAIS déduit de l'adresse du registre (souvent le domicile) : la personne le choisit ;
 *  · la ville est résolue par un nom de commune DANS le département choisi (code INSEE) ; ambiguë ou inconnue :
 *    refus avant la signature, jamais une ville devinée ;
 *  · tout est derrière `equipe.accord_provisoire_signature` (éteint) : interrupteur éteint = aucun effet.
 *
 * ⚠️ Atteint par le WORKER (résiliation → retrait de la page provisoire, tsx hors Next) : aucun `server-only` ici.
 */

import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { NOMS_DEPARTEMENTS } from "@/lib/equipe/departements";
import { resumerNavigateur } from "@/lib/navigateur";
import {
  ACCORD_PROVISOIRE,
  ACCORD_PROVISOIRE_TEXTE,
  FORM_REF_ACCORD_PROVISOIRE,
  VERSION_ACCORD_PROVISOIRE_TEXTE,
} from "./page-provisoire-textes";
import { VERSION_ACCORD_PROVISOIRE } from "./page-provisoire-regles";

/** Ce que l'écran envoie : jamais cru tel quel, tout est revalidé ici. */
export interface ChoixProvisoire {
  /** La case est cochée. */
  accepte: boolean;
  departementCode: string;
  /** Nom de commune saisi ; ignoré sauf si `afficherVille`. */
  commune: string;
  afficherVille: boolean;
}

export type LieuValide =
  | { ok: true; departementCode: string; communeInsee: string | null; afficherVille: boolean }
  | { ok: false; message: string };

export const MESSAGE_LIEU_INVALIDE =
  "Choisissez le département où vous travaillez, ou décochez la page sur le site.";
export const MESSAGE_COMMUNE_INTROUVABLE =
  "Nous ne trouvons pas cette commune dans ce département. Vérifiez l'orthographe ou choisissez le département.";

/** Code de département reconnu (101 entrées, Corse et outre-mer compris), sinon `null`. */
export function departementValide(brut: string): string | null {
  const c = brut.trim().toUpperCase();
  const code = /^\d$/.test(c) ? `0${c}` : c;
  return Object.prototype.hasOwnProperty.call(NOMS_DEPARTEMENTS, code) ? code : null;
}

/** Pliage pour comparer deux noms de commune : accents, casse, tirets, apostrophes, « saint/st ». */
export function pliageCommune(nom: string): string {
  return nom
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’`-]/g, " ")
    .replace(/\bsaint(e?)\b/g, "st$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Lieu public à partir du choix de l'écran. Ne lit la base que si la ville est demandée.
 * Une commune du même nom deux fois dans le département : refus (jamais choisie au hasard).
 */
export async function validerLieuProvisoire(c: ChoixProvisoire): Promise<LieuValide> {
  const dep = departementValide(c.departementCode);
  if (!dep) return { ok: false, message: MESSAGE_LIEU_INVALIDE };
  if (!c.afficherVille)
    return { ok: true, departementCode: dep, communeInsee: null, afficherVille: false };
  const saisie = c.commune.trim().slice(0, 120);
  if (saisie.length < 2) return { ok: false, message: MESSAGE_COMMUNE_INTROUVABLE };
  const candidates = await prisma.communeGeo.findMany({
    where: { departement: dep },
    select: { codeInsee: true, nom: true },
    take: 2000,
  });
  const cle = pliageCommune(saisie);
  const trouvees = candidates.filter((x) => pliageCommune(x.nom) === cle);
  if (trouvees.length !== 1) return { ok: false, message: MESSAGE_COMMUNE_INTROUVABLE };
  return {
    ok: true,
    departementCode: dep,
    communeInsee: trouvees[0]!.codeInsee,
    afficherVille: true,
  };
}

/** Clé de la preuve : l'empreinte de l'adresse du dossier (comme l'accord de « Ma page »), sinon une empreinte du dossier. */
async function clePersonne(apporteurId: string): Promise<string> {
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { email: true },
    });
    const adresse = a ? decryptPii(a.email) : null;
    const h = adresse ? hashEmailForLookup(adresse) : null;
    if (h) return h;
  } catch {
    // repli ci-dessous
  }
  return createHash("sha256").update(`apporteur-page-provisoire:${apporteurId}`).digest("hex");
}

/** Empreinte SHA-256 du texte proposé (celle de la preuve). */
export function empreinteAccordProvisoire(): string {
  return createHash("sha256").update(ACCORD_PROVISOIRE_TEXTE, "utf8").digest("hex");
}

/**
 * Écrit l'accord (une ligne par personne : `apporteurId` unique) et la ligne `ConsentEvent`. Idempotent : un
 * second appel pour la même personne remplace le lieu, jamais la date du premier accord retiré.
 */
export async function enregistrerAccordProvisoire(e: {
  apporteurId: string;
  lieu: Extract<LieuValide, { ok: true }>;
  ipHash: string | null;
  userAgent: string | null;
  maintenant?: Date;
}): Promise<void> {
  const maintenant = e.maintenant ?? new Date();
  const preuve = {
    case: true,
    version: VERSION_ACCORD_PROVISOIRE_TEXTE,
    empreinteTexte: empreinteAccordProvisoire(),
    ipHash: e.ipHash,
    navigateur: resumerNavigateur(e.userAgent),
  };
  const donnees = {
    accordAt: maintenant,
    version: VERSION_ACCORD_PROVISOIRE,
    preuve,
    departementCode: e.lieu.departementCode,
    communeInsee: e.lieu.communeInsee,
    afficherVille: e.lieu.afficherVille,
    retireAt: null,
  };
  await prisma.apporteurPageProvisoireAccord.upsert({
    where: { apporteurId: e.apporteurId },
    create: { apporteurId: e.apporteurId, ...donnees },
    update: donnees,
  });
  await prisma.consentEvent.create({
    data: {
      personKey: await clePersonne(e.apporteurId),
      formRef: FORM_REF_ACCORD_PROVISOIRE,
      consentVersion: VERSION_ACCORD_PROVISOIRE,
      action: "optin",
      occurredAt: maintenant,
      ipHash: e.ipHash,
      userAgent: null,
    },
  });
  await leverRefusAvecTrace(e.apporteurId, maintenant);
}

/**
 * Un NOUVEL accord explicite (case cochée à la signature ou depuis l'espace) lève l'ancien « Je ne souhaite pas de
 * page » : sans cela l'accord serait enregistré pour une page que `creerPageProvisoire` refuse (motif `exclu`), et
 * l'écran promettrait une page qui ne vient jamais. La ligne du refus reste (`annuleAt` posée : preuve du « non »
 * puis du changement d'avis) et une ligne du journal d'activité la date. Sans nouvel accord, le refus reste.
 * Jamais bloquant pour l'accord déjà écrit ; table du refus absente (fenêtre app/worker) : rien à lever.
 */
async function leverRefusAvecTrace(apporteurId: string, maintenant: Date): Promise<void> {
  try {
    const l = await prisma.teamPageRefus.updateMany({
      where: { apporteurId, annuleAt: null },
      data: { annuleAt: maintenant },
    });
    if (l.count === 0) return;
    await prisma.activityLog.create({
      data: {
        action: "apporteur.page_refus_leve_par_accord",
        targetType: "apporteur_reseau",
        targetId: apporteurId,
        changes: { leveLe: maintenant.toISOString(), par: "nouvel_accord_provisoire" } as object,
      },
    });
  } catch {
    // Le refus resterait actif : la page ne serait pas créée, sans rien promettre de plus. L'accord reste écrit.
  }
}

/** Retire l'accord (retrait de la page, fin de contrat, blocage) : la date du retrait est la preuve du retrait. */
export async function retirerAccordProvisoire(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<void> {
  const l = await prisma.apporteurPageProvisoireAccord.updateMany({
    where: { apporteurId, retireAt: null },
    data: { retireAt: maintenant },
  });
  if (l.count === 0) return;
  await prisma.consentEvent
    .create({
      data: {
        personKey: await clePersonne(apporteurId),
        formRef: FORM_REF_ACCORD_PROVISOIRE,
        consentVersion: VERSION_ACCORD_PROVISOIRE,
        action: "optout",
        occurredAt: maintenant,
        ipHash: null,
        userAgent: null,
      },
    })
    .catch(() => undefined);
}

export const LIBELLES_ACCORD_PROVISOIRE = ACCORD_PROVISOIRE;
