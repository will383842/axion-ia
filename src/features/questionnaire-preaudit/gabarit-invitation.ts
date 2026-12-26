/**
 * Le texte de BASE de l'e-mail d'invitation au questionnaire (réglage global, 2026-10-25).
 *
 * Rangé dans la table `settings` existante (clé ci-dessous) : aucune migration. Lu par la console
 * (aperçu et envoi), jamais par le worker : le texte voyage dans le payload du job, donc ce qui est
 * aperçu est ce qui part. Texte assaini à l'écriture ET au rendu. Rien n'est supprimé : « revenir au
 * texte d'origine » écrit des valeurs vides.
 *
 * L'enregistrement range l'empreinte du texte d'origine : s'il change dans le code, l'origine
 * s'applique de nouveau et la version console attend d'être relue. L'écriture et sa trace (sans le
 * texte) vont dans la même transaction.
 */

import { MessagePourWill } from "@/features/dossier-client/message-affichable";
import { prisma } from "@/lib/prisma";
import {
  empreinteTexte,
  erreurContenuAjoutee,
  erreurContenuDeBase,
} from "@/lib/email/regles-texte-console";
import {
  CORPS_MAX,
  OBJET_PAR_DEFAUT,
  OBJET_PERSO_MAX,
  assainirLigne,
  assainirTexte,
  fusionnerTexte,
  surchargeOuNull,
  CORPS_PAR_DEFAUT,
  type GabaritBase,
  type TextePayload,
  type TexteSaisi,
} from "@/lib/email/questionnaire-avant-audit-texte";

export const CLE_GABARIT_INVITATION = "questionnaire_avant_audit.gabarit_invitation";

const VIDE: GabaritBase = { objet: null, corps: null };

function estStub(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") === true;
}

const empreinteOrigine = (): string => empreinteTexte(OBJET_PAR_DEFAUT, CORPS_PAR_DEFAUT);

const AUDIT = /\{\s*audit\s*\}/i;
const SANS_AUDIT =
  "Le texte ne contient pas {audit} : la date et le lieu de l'audit ne seront pas écrits.";

/** Règles d'un texte saisi (les lignes déjà en base ne sont que signalées). */
function erreurDeSaisie(base: GabaritBase): string | null {
  for (const [nom, valeur] of [
    ["l'objet", base.objet],
    ["le texte", base.corps],
  ] as const) {
    if (valeur === null) continue;
    const inconnues = (valeur.match(/\{[^{}\n]*\}/g) ?? []).filter(
      (v) => nom === "l'objet" || !/^\{\s*audit\s*\}$/i.test(v),
    );
    if (inconnues.length > 0) {
      return `Variable inconnue dans ${nom} : ${inconnues.join(", ")}. Seul le texte accepte {audit}.`;
    }
    const erreur =
      erreurContenuDeBase(valeur, "le lien personnel est porté par le bouton.") ??
      erreurContenuAjoutee(valeur, CORPS_PAR_DEFAUT);
    if (erreur) return erreur;
  }
  return null;
}

export interface GabaritEnregistre {
  base: GabaritBase;
  /** Le texte d'origine a changé depuis l'enregistrement : la version console ne part plus. */
  aRelire: boolean;
  /** Ce que l'écran doit signaler sur la version enregistrée. */
  signalements: string[];
}

const RIEN: GabaritEnregistre = { base: VIDE, aRelire: false, signalements: [] };

/** La ligne en base, même « à relire » (pour l'écran). Ne lève jamais. */
export async function lireGabaritEnregistre(): Promise<GabaritEnregistre> {
  if (estStub()) return RIEN;
  try {
    const ligne = await prisma.setting.findUnique({
      where: { key: CLE_GABARIT_INVITATION },
      select: { value: true },
    });
    const v = (ligne?.value ?? null) as {
      objet?: unknown;
      corps?: unknown;
      empreinteOrigine?: unknown;
    } | null;
    const base: GabaritBase = {
      objet: assainirLigne(v?.objet, OBJET_PERSO_MAX) || null,
      corps: surchargeOuNull(v?.corps, CORPS_PAR_DEFAUT),
    };
    if (base.objet === null && base.corps === null) return RIEN;
    const signalements: string[] = [];
    let aRelire = false;
    if (typeof v?.empreinteOrigine === "string") {
      aRelire = v.empreinteOrigine !== empreinteOrigine();
    } else {
      signalements.push(
        "Enregistré avant le suivi du texte d'origine : relisez-le et enregistrez-le à nouveau.",
      );
    }
    if (base.corps !== null && !AUDIT.test(base.corps)) signalements.push(SANS_AUDIT);
    const erreur = erreurDeSaisie(base);
    if (erreur) signalements.push(erreur);
    return { base, aRelire, signalements };
  } catch {
    return RIEN;
  }
}

/** Ce qui s'applique. Ne lève jamais : sans base, l'e-mail garde son texte d'origine. */
export async function lireGabaritBase(): Promise<GabaritBase> {
  const l = await lireGabaritEnregistre();
  return l.aRelire ? VIDE : l.base;
}

function refuserSiTropLong(nom: string, longueur: number, max: number): void {
  if (longueur > max) {
    throw new MessagePourWill(
      `${nom} fait ${longueur} caractères (${max} au plus) : rien n'a été enregistré.`,
    );
  }
}

/**
 * Enregistre le texte de base (vide ou identique à l'origine = on retombe sur l'origine).
 * Lève `MessagePourWill` sur un texte trop long ou interdit : rien n'est alors écrit.
 */
export async function enregistrerGabaritBase(
  saisi: { objet: unknown; corps: unknown },
  userId: string,
): Promise<{ avertissement?: string }> {
  const sansBorne = Number.MAX_SAFE_INTEGER;
  refuserSiTropLong("L'objet", assainirLigne(saisi.objet, sansBorne).length, OBJET_PERSO_MAX);
  refuserSiTropLong("Le texte", assainirTexte(saisi.corps, sansBorne).length, CORPS_MAX);
  const base: GabaritBase = {
    objet: assainirLigne(saisi.objet, OBJET_PERSO_MAX) || null,
    corps: surchargeOuNull(saisi.corps, CORPS_PAR_DEFAUT, CORPS_MAX),
  };
  const erreur = erreurDeSaisie(base);
  if (erreur) throw new MessagePourWill(erreur);
  const modifie = base.objet !== null || base.corps !== null;
  // Littéral (pas l'interface) : Prisma n'accepte qu'un objet JSON simple.
  const value = {
    objet: base.objet,
    corps: base.corps,
    ...(modifie ? { empreinteOrigine: empreinteOrigine() } : {}),
  };
  await prisma.$transaction(async (tx) => {
    // Verrou jusqu'à la fin de la transaction : un second enregistrement attend, puis lit la valeur
    // posée par le premier (la trace dit la vraie valeur remplacée).
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CLE_GABARIT_INVITATION}))`;
    const ligne = await tx.setting.findUnique({
      where: { key: CLE_GABARIT_INVITATION },
      select: { value: true },
    });
    const avant = (ligne?.value ?? null) as { objet?: unknown; corps?: unknown } | null;
    await tx.setting.upsert({
      where: { key: CLE_GABARIT_INVITATION },
      create: {
        key: CLE_GABARIT_INVITATION,
        value,
        description:
          "Texte de base (objet et corps) de l'e-mail d'invitation au questionnaire avant audit.",
        updatedBy: userId,
      },
      update: { value, updatedBy: userId },
    });
    await tx.activityLog.create({
      data: {
        adminUserId: userId,
        action: `questionnaire_preaudit.texte_base_${modifie ? "modifie" : "reinitialise"}`,
        targetType: "modele_email",
        // Jamais le texte : ses empreintes seulement.
        changes: {
          cle: CLE_GABARIT_INVITATION,
          empreinteAvant: avant ? empreinteDe(avant.objet, avant.corps) : null,
          empreinteApres: empreinteDe(base.objet, base.corps),
        },
      },
    });
  });
  return base.corps !== null && !AUDIT.test(base.corps) ? { avertissement: SANS_AUDIT } : {};
}

function empreinteDe(objet: unknown, corps: unknown): string | null {
  const o = typeof objet === "string" ? objet : "";
  const c = typeof corps === "string" ? corps : "";
  return o === "" && c === "" ? null : empreinteTexte(o, c);
}

/** Le texte du payload pour une saisie du client : client > base > origine. */
export async function resoudreTexte(saisi: TexteSaisi): Promise<TextePayload> {
  return fusionnerTexte(await lireGabaritBase(), {
    objet: saisi.objet,
    message: saisi.message,
    corps: saisi.corps,
  });
}
