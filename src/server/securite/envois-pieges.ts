/**
 * Un envoi qui remplit le champ piège est GARDÉ, marqué « à vérifier », et jamais jeté : la personne
 * lit « envoyé », ce doit être vrai.
 *
 * Il est rangé À PART des tables métier (journal, `securite.champ-piege.garde`, contenu chiffré) : il
 * n'entre dans aucune pastille, aucun compteur, aucun chiffre public, et aucun accusé, relance ou
 * message automatique ne peut partir vers l'adresse saisie. Console : « Envois à vérifier ».
 */
import { cleDeComptage, getClientIp } from "@/lib/client-ip";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { formeDe, signalerHoneypot } from "@/lib/security/honeypot-observable";
import { ANCIEN_NOM_DU_LEURRE, NOM_DU_LEURRE } from "@/lib/security/nom-du-leurre";
import { CV_MAX_BYTES, storeCv } from "@/server/careers/cv-storage";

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

export const MESSAGE_NON_GARDE =
  "Votre envoi n'a pas pu être enregistré. Réessayez, ou écrivez-nous à contact@axion-ia.com.";

const PAR_CHAMP = 5_000;
const EN_TOUT = 30_000;
const FICHIERS_PAR_ENVOI = 3;
const EXTENSIONS = /\.(pdf|docx?|jpe?g|png|webp)$/i;
const IGNORES = new Set([
  NOM_DU_LEURRE,
  ANCIEN_NOM_DU_LEURRE,
  "cf-turnstile-response",
  "turnstileToken",
  "honeypot",
]);

function entrees(saisie: FormData | object): [string, unknown][] {
  return saisie instanceof FormData ? [...saisie.entries()] : Object.entries(saisie);
}

/** Saisie telle que reçue, bornée ; les champs de service et le piège sont écartés. */
function champsDe(saisie: FormData | object): Record<string, string> {
  const champs: Record<string, string> = {};
  let reste = EN_TOUT;
  for (const [cle, valeur] of entrees(saisie)) {
    if (IGNORES.has(cle) || cle.startsWith("$ACTION") || valeur instanceof File) continue;
    const texte = (typeof valeur === "string" ? valeur : (JSON.stringify(valeur) ?? "")).slice(
      0,
      Math.min(PAR_CHAMP, reste),
    );
    if (texte === "") continue;
    const nom = cle.slice(0, 80);
    champs[nom] = champs[nom] ? `${champs[nom]}, ${texte}` : texte;
    reste -= texte.length;
    if (reste <= 0) break;
  }
  return champs;
}

function fichiersDe(saisie: FormData | object): [string, File][] {
  return entrees(saisie)
    .filter((e): e is [string, File] => e[1] instanceof File && e[1].size > 0)
    .slice(0, FICHIERS_PAR_ENVOI);
}

async function ranger(champ: string, f: File, robot: boolean): Promise<FichierGarde> {
  const base = { champ: champ.slice(0, 80), nom: f.name.slice(0, 255), taille: f.size };
  if (robot || f.size > CV_MAX_BYTES || !EXTENSIONS.test(f.name)) return { ...base, chemin: null };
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

/**
 * Trace le déclenchement et garde l'envoi.
 *
 * @param leurre Valeur du champ piège ; `undefined` pour la suite d'un envoi déjà tracé.
 * @returns `false` seulement si l'envoi n'a PAS pu être gardé : l'appelant doit alors afficher une
 *   erreur, jamais « envoyé ». Ne lève jamais.
 */
export async function retenirEnvoiPiege(
  formulaire: string,
  leurre: unknown,
  saisie: FormData | object,
): Promise<boolean> {
  const valeur = typeof leurre === "string" ? leurre : null;
  if (leurre !== undefined) await signalerHoneypot(formulaire, valeur);
  try {
    const ip = await getClientIp();
    const connexion = cleDeComptage(ip);
    const plafond = await checkRateLimit(`champ-piege:garde:${connexion}`, {
      limit: 10,
      windowSec: 3600,
    });
    // Au-delà du plafond, c'est un robot : la trace ci-dessus reste, rien n'est ajouté.
    if (!plafond.allowed) return true;
    const rafale = await checkRateLimit(`champ-piege:rafale:${connexion}`, {
      limit: 3,
      windowSec: 600,
    });

    const champs = champsDe(saisie);
    const liens = (
      Object.values(champs)
        .join(" ")
        .match(/https?:\/\//gi) ?? []
    ).length;
    const robot = !rafale.allowed || liens >= 3;
    const fichiers: FichierGarde[] = [];
    for (const [champ, f] of fichiersDe(saisie)) fichiers.push(await ranger(champ, f, robot));

    const email = Object.entries(champs).find(([c]) => /e-?mail|courriel/i.test(c))?.[1];
    await prisma.activityLog.create({
      data: {
        action: ACTION_ENVOI_GARDE,
        targetType: "FormulairePublic",
        changes: {
          formulaire,
          forme: formeDe(valeur ?? "(fichier)"),
          robot,
          empreinte: hashEmailForLookup(email),
          contenu: encryptPii(JSON.stringify({ champs, fichiers } satisfies ContenuGarde)),
        },
        ipAddress: ip,
      },
    });
    return true;
  } catch (err) {
    console.error(
      `[champ-piege] ${formulaire} : envoi NON gardé —`,
      err instanceof Error ? err.message : "erreur inconnue",
    );
    return false;
  }
}
