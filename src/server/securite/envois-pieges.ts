/**
 * Un envoi qui remplit le champ piège est GARDÉ, marqué « à vérifier », et jamais jeté : la personne
 * lit « envoyé », ce doit être vrai.
 *
 * Il est rangé À PART des tables métier (journal, `securite.champ-piege.garde`, contenu chiffré) : il
 * n'entre dans aucune pastille, aucun compteur, aucun chiffre public, et aucun accusé, relance ou
 * message automatique ne peut partir vers l'adresse saisie. Console : « Envois à vérifier ».
 *
 * Seule alerte : une réclamation, une demande sur les données personnelles ou une demande de rappel
 * préviennent l'équipe (délai de réponse), sans aucune donnée de la personne, au plus une fois par
 * heure et par nature.
 */
import { adminPath } from "@/lib/admin-path";
import { getClientIp } from "@/lib/client-ip";
import { cleDeComptage } from "@/lib/client-ip-core";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { hashIp } from "@/lib/security/ip-hash";
import { formeDe, jourSeul, signalerHoneypot } from "@/lib/security/honeypot-observable";
import { ANCIEN_NOM_DU_LEURRE, NOM_DU_LEURRE } from "@/lib/security/nom-du-leurre";
import { SITE_URL } from "@/lib/site-url";
import { CV_MAX_BYTES, storeCv } from "@/server/careers/cv-storage";
import { notifyApresReponse } from "@/server/notifications/apres-reponse";

export const ACTION_ENVOI_GARDE = "securite.champ-piege.garde";

export interface FichierGarde {
  readonly champ: string;
  readonly nom: string;
  readonly taille: number;
  /** `null` : le fichier n'a pas été conservé (robot, trop gros, type non accepté, stockage en panne). */
  readonly chemin: string | null;
}

export interface ContenuGarde {
  readonly champs: Readonly<Record<string, string>>;
  readonly fichiers: readonly FichierGarde[];
}

export interface EnvoiRetenu {
  /** Fichiers joints que l'envoi n'a PAS conservés : l'écran doit le dire. */
  readonly fichiersNonGardes: number;
}

export interface OptionsEnvoi {
  /** Formulaire promis anonyme : ni adresse IP, ni heure précise. */
  readonly anonyme?: boolean;
  /** Empreinte du code de retrait : le retrait par code retire aussi l'envoi gardé. */
  readonly codeRetraitHash?: string;
  /** Première étape d'un formulaire en deux temps : identifiant que la suite citera. */
  readonly suiteId?: string;
  /** Étape suivante : reprend l'adresse de la première (effacement, export, lecture). */
  readonly suiteDe?: string;
  /** Retenu pour une autre raison que le champ invisible. */
  readonly motif?: "delai";
}

export const MESSAGE_NON_GARDE =
  "Votre envoi n'a pas pu être enregistré. Réessayez, ou écrivez-nous à contact@axion-ia.com.";

export const PLAFOND_PAR_CONNEXION = { limit: 10, windowSec: 3600 } as const;
const PAR_CHAMP = 20_000;
const EN_TOUT = 60_000;
export const MARQUE_COUPE = " […coupé : la suite n'a pas été gardée]";
const FICHIERS_PAR_ENVOI = 3;
const EXTENSIONS = /\.(pdf|docx?|jpe?g|png|webp|heic|heif)$/i;
const IGNORES = new Set([
  NOM_DU_LEURRE,
  ANCIEN_NOM_DU_LEURRE,
  "cf-turnstile-response",
  "turnstileToken",
  "honeypot",
  "codeRetraitHash",
  "startedAt",
]);
const CLE_EMAIL = /e-?mail|courriel/i;
// Large exprès : une alerte de trop coûte moins qu'une demande sans réponse.
const DEMANDE_DE_DONNEES = new RegExp(
  [
    "\\b(rgpd|gdpr|dpo)\\b",
    "donn[ée]es (à caractère )?personnelles",
    "droit (d['’]acc[èe]s|à l['’]effacement|à l['’]oubli|d['’]opposition|de rectification)",
    "(supprim|suppression|effac|retir|retrait|acc[èe]s|acc[ée]d|consult|rectif|corrig|correction|modifi|copie|r[ée]cup[ée]r|communi|portabilit[ée])\\p{L}* (de |à |des )?(l['’]ensemble de |toutes |tous )?(mes|nos) (donn[ée]es|informations|coordonn[ée]es|renseignements)",
    "(supprim|suppression|effac|cl[ôo]tur|ferm|d[ée]sactiv)\\p{L}* (de )?(mon|ma) (compte|profil|dossier|candidature|inscription|adresse|numéro)",
    "(donn[ée]es|informations) (me|nous) concernant",
    "(mes|nos) (donn[ée]es|informations|coordonn[ée]es|renseignements) ((doivent|devraient|vont) être|soient|seront) (supprim|effac|retir)",
    "(effacez|supprimez|retirez|rayez)[- ](moi|nous) (de|des) (votre|vos)",
  ].join("|"),
  "iu",
);

function entrees(saisie: FormData | object): [string, unknown][] {
  return saisie instanceof FormData ? [...saisie.entries()] : Object.entries(saisie);
}

/** Saisie telle que reçue, bornée ; les champs de service et le piège sont écartés. */
function champsDe(saisie: FormData | object): Record<string, string> {
  const champs: Record<string, string> = {};
  let reste = EN_TOUT;
  for (const [cle, valeur] of entrees(saisie)) {
    if (IGNORES.has(cle) || cle.startsWith("$ACTION") || valeur instanceof File) continue;
    const entier = typeof valeur === "string" ? valeur : (JSON.stringify(valeur) ?? "");
    if (entier === "") continue;
    const borne = Math.max(0, Math.min(PAR_CHAMP, reste));
    const texte = entier.length > borne ? entier.slice(0, borne) + MARQUE_COUPE : entier;
    const nom = cle.slice(0, 80);
    champs[nom] = champs[nom] ? `${champs[nom]}, ${texte}` : texte;
    reste -= Math.min(entier.length, borne);
  }
  return champs;
}

/** L'adresse de la personne, y compris rangée dans un champ JSON (`payload`). */
function emailDe(cle: string, valeur: unknown, profondeur = 0): string | undefined {
  if (profondeur > 4 || valeur instanceof File) return undefined;
  if (typeof valeur === "string") {
    if (/^\s*[[{]/.test(valeur)) {
      try {
        return emailDe(cle, JSON.parse(valeur), profondeur + 1);
      } catch {
        // Pas du JSON : une saisie ordinaire.
      }
    }
    return CLE_EMAIL.test(cle) && valeur.includes("@") ? valeur.trim() : undefined;
  }
  if (!valeur || typeof valeur !== "object") return undefined;
  for (const [c, v] of Object.entries(valeur)) {
    const trouve = emailDe(c, v, profondeur + 1);
    if (trouve) return trouve;
  }
  return undefined;
}

function fichiersDe(saisie: FormData | object): [string, File][] {
  return entrees(saisie).filter((e): e is [string, File] => e[1] instanceof File && e[1].size > 0);
}

async function ranger(champ: string, f: File, enTrop: boolean): Promise<FichierGarde> {
  const base = { champ: champ.slice(0, 80), nom: f.name.slice(0, 255), taille: f.size };
  if (enTrop || f.size > CV_MAX_BYTES || !EXTENSIONS.test(f.name)) return { ...base, chemin: null };
  try {
    const chemin = await storeCv(
      Buffer.from(await f.arrayBuffer()),
      f.name,
      "envoi à vérifier (champ piège)",
    );
    return { ...base, chemin };
  } catch {
    return { ...base, chemin: null };
  }
}

/** Prévient l'équipe, sans aucune donnée de la personne. Une alerte en panne ne change rien. */
function prevenir(formulaire: string, champs: Record<string, string>): void {
  const alerte =
    formulaire === "reclamation"
      ? { nature: "reclamation", texte: "Une réclamation" }
      : formulaire === "appel-rappel"
        ? { nature: "rappel", texte: "Une demande de rappel" }
        : DEMANDE_DE_DONNEES.test(Object.values(champs).join(" "))
          ? { nature: "donnees", texte: "Une demande sur les données personnelles" }
          : null;
  if (!alerte) return;
  notifyApresReponse(
    {
      category: "MONITORING_ALERT",
      payload: {
        kind: "envoi-a-verifier",
        details: {
          legacyBody:
            `${alerte.texte} a été retenue par le contrôle des formulaires. ` +
            "D'autres peuvent suivre dans l'heure sans nouveau message. " +
            "À lire et traiter en console, « Envois à vérifier » : " +
            `${SITE_URL}${adminPath("fr", "contacts/envois-a-verifier")}`,
        },
      },
      // Une par nature et par heure : une rafale n'épuise pas le quota des alertes techniques.
      dedupKey: `champ-piege:${alerte.nature}`,
      dedupTtlSec: 3600,
    },
    "champ-piege",
  );
}

/** Ce que la première étape d'un formulaire en deux temps avait gardé. */
async function premiereEtape(
  suiteDe: string,
): Promise<{ empreinte: string | null; champs: Record<string, string> }> {
  const ligne = await prisma.activityLog.findFirst({
    where: { action: ACTION_ENVOI_GARDE, changes: { path: ["suiteId"], equals: suiteDe } },
    select: { changes: true },
  });
  const c = (ligne?.changes ?? {}) as { empreinte?: string | null; contenu?: string };
  const champs: Record<string, string> = {};
  if (c.contenu) {
    try {
      const avant = (JSON.parse(decryptPii(c.contenu) as string) as ContenuGarde).champs;
      for (const cle of ["prenom", "email"]) {
        if (avant[cle]) champs[`etape1_${cle}`] = avant[cle];
      }
    } catch {
      // Première étape illisible : la suite est gardée quand même.
    }
  }
  return { empreinte: c.empreinte ?? null, champs };
}

/**
 * Trace le déclenchement et garde l'envoi.
 *
 * @param leurre Valeur du champ piège ; `undefined` si ce n'est pas lui qui retient l'envoi
 *   (suite d'un envoi déjà tracé, ou délai de saisie).
 * @returns `false` seulement si l'envoi n'a PAS été gardé (panne, ou plafond par connexion) :
 *   l'appelant doit alors afficher une erreur, jamais « envoyé ». Ne lève jamais.
 */
export async function retenirEnvoiPiege(
  formulaire: string,
  leurre: unknown,
  saisie: FormData | object,
  options: OptionsEnvoi = {},
): Promise<EnvoiRetenu | false> {
  const valeur = typeof leurre === "string" ? leurre : null;
  try {
    const ip = await getClientIp();
    const brute = cleDeComptage(ip);
    const connexion = options.anonyme ? (hashIp(brute) ?? "inconnu") : brute;
    // Le plafond passe AVANT toute écriture : au-delà, ni trace ni envoi en base.
    const plafond = await checkRateLimit(`champ-piege:garde:${connexion}`, PLAFOND_PAR_CONNEXION);
    if (!plafond.allowed) {
      console.warn(`[champ-piege] ${formulaire} : plafond par connexion atteint, envoi refusé.`);
      return false;
    }
    if (leurre !== undefined) {
      await signalerHoneypot(formulaire, valeur, { anonyme: options.anonyme === true });
    }
    const rafale = await checkRateLimit(`champ-piege:rafale:${connexion}`, {
      limit: 3,
      windowSec: 600,
    });

    const saisis = champsDe(saisie);
    const liens = (
      Object.values(saisis)
        .join(" ")
        .match(/https?:\/\//gi) ?? []
    ).length;
    // Simple indication de lecture : elle ne fait rien perdre, les fichiers sont gardés quand même.
    const robot = !rafale.allowed || liens >= 5;
    const email = entrees(saisie)
      .map(([cle, v]) => emailDe(cle, v))
      .find(Boolean);
    const avant = options.suiteDe ? await premiereEtape(options.suiteDe) : null;
    const champs = { ...saisis, ...avant?.champs };

    const recus = fichiersDe(saisie);
    const changes = (fichiers: readonly FichierGarde[]) => ({
      formulaire,
      forme: leurre === undefined ? (options.motif ?? "suite") : formeDe(valeur ?? "(fichier)"),
      robot,
      empreinte: options.anonyme ? null : (hashEmailForLookup(email) ?? avant?.empreinte ?? null),
      ...(options.codeRetraitHash ? { codeRetraitHash: options.codeRetraitHash } : {}),
      ...(options.suiteId ? { suiteId: options.suiteId } : {}),
      contenu: encryptPii(JSON.stringify({ champs, fichiers } satisfies ContenuGarde)),
    });
    const annonces = recus.map(([champ, f]) => ({
      champ: champ.slice(0, 80),
      nom: f.name.slice(0, 255),
      taille: f.size,
      chemin: null,
    }));
    // La ligne d'abord : base en panne, aucun fichier n'est laissé sur le disque.
    const ligne = await prisma.activityLog.create({
      data: {
        action: ACTION_ENVOI_GARDE,
        targetType: "FormulairePublic",
        changes: changes(annonces),
        ipAddress: options.anonyme ? null : ip,
        // Anonyme : le jour seul, pour ne pas recouper avec les journaux d'accès.
        ...(options.anonyme ? { createdAt: jourSeul(new Date()) } : {}),
      },
      select: { id: true },
    });
    prevenir(formulaire, champs);

    if (recus.length === 0) return { fichiersNonGardes: 0 };
    const fichiers: FichierGarde[] = [];
    for (const [rang, [champ, f]] of recus.entries()) {
      fichiers.push(await ranger(champ, f, rang >= FICHIERS_PAR_ENVOI));
    }
    try {
      await prisma.activityLog.update({
        where: { id: ligne.id },
        data: { changes: changes(fichiers) },
        select: { id: true },
      });
    } catch {
      return { fichiersNonGardes: fichiers.length };
    }
    return { fichiersNonGardes: fichiers.filter((f) => f.chemin === null).length };
  } catch (err) {
    console.error(
      `[champ-piege] ${formulaire} : envoi NON gardé —`,
      err instanceof Error ? err.message : "erreur inconnue",
    );
    return false;
  }
}

/**
 * Retrait par code (RGPD art. 7.3) : l'envoi gardé portant cette empreinte est VIDÉ (réponses et
 * empreinte), la ligne reste, datée au jour.
 */
export async function retirerEnvoisRetenus(codeRetraitHash: string): Promise<void> {
  await prisma.activityLog.updateMany({
    where: {
      action: ACTION_ENVOI_GARDE,
      changes: { path: ["codeRetraitHash"], equals: codeRetraitHash },
    },
    data: { changes: { retireLe: jourSeul(new Date()).toISOString() } },
  });
}
