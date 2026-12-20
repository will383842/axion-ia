// Codes de secours de la double authentification des administrateurs.
//
// - 10 codes de 80 bits d'aléa chacun (16 caractères en base 32), affichés UNE
//   seule fois à l'activation, jamais stockés en clair : seule l'empreinte
//   HMAC-SHA256 de « identifiant du compte + code » est écrite, avec une clé
//   dérivée (HKDF) du secret serveur des sessions : déterministe (l'index
//   unique sert), mais inutilisable sans ce secret. Le contrôle se fait dans la
//   base, par recherche exacte sur cette empreinte à clé secrète.
// - ⚠️ Changer le secret serveur (AUTH_SECRET) invalide TOUS les codes de
//   secours existants (même clé dérivée = mêmes empreintes). Marche à suivre :
//   chaque administrateur se connecte avec son téléphone puis régénère ses
//   codes ; s'il a perdu son téléphone, un autre super_admin réinitialise sa
//   2FA, ou le script de secours. Voir le runbook R33 (reprise après sinistre).
// - Usage unique : l'usage est une écriture conditionnelle (`usedAt: null`
//   dans la condition) qui doit toucher exactement une ligne.
// - « Effacer » les codes d'un compte = les marquer utilisés : le dépôt
//   interdit tout effacement de ligne, et un code marqué utilisé ne sert plus.
//
// ⚠️ La connexion par code TOTP ne lit JAMAIS ce module : le site doit
//    fonctionner même si la table n'existe pas (migration en échec).

import { createHmac, hkdfSync, randomBytes } from "node:crypto";

import { avecRelanceSerialisation } from "@/features/apporteurs-reseau/serialisation";

export const NOMBRE_CODES_SECOURS = 10;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const OCTETS_PAR_CODE = 10; // 80 bits
const LONGUEUR_CODE = 16;

/** Motif d'un code normalisé : 16 caractères en base 32. */
export const MOTIF_CODE_SECOURS = /^[A-Z2-7]{16}$/;

/** Sous-ensemble du client Prisma (ou d'une transaction) utilisé ici. */
export interface ClientCodesSecours {
  adminCodeSecours: {
    updateMany(args: {
      where: { adminUserId: string; codeHash?: string; usedAt: null };
      data: { usedAt: Date };
    }): Promise<{ count: number }>;
    createMany(args: {
      data: { adminUserId: string; codeHash: string }[];
    }): Promise<{ count: number }>;
  };
}

function base32(octets: Buffer): string {
  let bits = 0;
  let valeur = 0;
  let sortie = "";
  for (const o of octets) {
    valeur = (valeur << 8) | o;
    bits += 8;
    while (bits >= 5) {
      sortie += ALPHABET[(valeur >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return sortie.slice(0, LONGUEUR_CODE);
}

/** Un code, en forme normalisée (16 caractères, sans séparateur). */
function genererUnCode(): string {
  return base32(randomBytes(OCTETS_PAR_CODE));
}

/** Les 10 codes d'un compte, en forme normalisée et sans doublon. */
export function genererCodesSecours(): string[] {
  const codes = new Set<string>();
  while (codes.size < NOMBRE_CODES_SECOURS) codes.add(genererUnCode());
  return [...codes];
}

/** Affichage par groupes de quatre : ABCD-EFGH-IJKL-MNOP. */
export function formaterCodeSecours(code: string): string {
  return code.match(/.{1,4}/g)?.join("-") ?? code;
}

/** Majuscules, sans espace ni tiret : ce que l'on compare et que l'on hache. */
export function normaliserCodeSecours(saisie: string): string {
  return saisie.replace(/[\s-]/g, "").toUpperCase();
}

const ETIQUETTE_CLE = "axion-ia.com codes de secours 2FA v1";

/** Clé d'empreinte : HKDF du secret serveur existant, étiquette propre. */
function cleEmpreinte(): Buffer {
  const secret = process.env["AUTH_SECRET"];
  if (!secret) throw new Error("secret serveur absent : empreinte impossible");
  return Buffer.from(hkdfSync("sha256", secret, "", ETIQUETTE_CLE, 32));
}

/** HMAC-SHA256 de « identifiant du compte + code normalisé », clé serveur. */
export function empreinteCodeSecours(adminUserId: string, codeNormalise: string): string {
  return createHmac("sha256", cleEmpreinte())
    .update(`${adminUserId}\u0000${codeNormalise}`)
    .digest("hex");
}

/**
 * Enregistre un jeu de codes neuf (empreintes seulement). Les codes encore
 * valides du compte sont d'abord invalidés : un seul jeu est vivant à la fois.
 */
export async function remplacerCodesSecours(
  db: ClientCodesSecours,
  adminUserId: string,
  codes: readonly string[],
  maintenant: Date,
): Promise<void> {
  await invaliderCodesSecours(db, adminUserId, maintenant);
  await db.adminCodeSecours.createMany({
    data: codes.map((c) => ({ adminUserId, codeHash: empreinteCodeSecours(adminUserId, c) })),
  });
}

/** Marque utilisés tous les codes encore valides du compte (jamais d'effacement). */
export async function invaliderCodesSecours(
  db: ClientCodesSecours,
  adminUserId: string,
  maintenant: Date,
): Promise<number> {
  const { count } = await db.adminCodeSecours.updateMany({
    where: { adminUserId, usedAt: null },
    data: { usedAt: maintenant },
  });
  return count;
}

/**
 * Consomme UN code : vrai seulement si exactement une ligne encore valide a
 * été touchée. Deux usages simultanés du même code : un seul gagne (la
 * condition `usedAt: null` est réévaluée par la base après le verrou de ligne).
 */
export async function consommerCodeSecours(
  db: ClientCodesSecours,
  adminUserId: string,
  codeNormalise: string,
  maintenant: Date,
): Promise<boolean> {
  if (!MOTIF_CODE_SECOURS.test(codeNormalise)) return false;
  const { count } = await db.adminCodeSecours.updateMany({
    where: {
      adminUserId,
      codeHash: empreinteCodeSecours(adminUserId, codeNormalise),
      usedAt: null,
    },
    data: { usedAt: maintenant },
  });
  return count === 1;
}

/** Client Prisma réduit à ce que la connexion par code de secours utilise. */
export interface ClientConnexionSecours {
  $transaction<T>(
    fn: (
      tx: ClientCodesSecours & {
        adminUser: {
          update(args: {
            where: { id: string };
            data: { lastLoginAt: Date; lastLoginIp: string };
          }): Promise<unknown>;
        };
      },
    ) => Promise<T>,
    options: { isolationLevel: "Serializable" },
  ): Promise<T>;
}

/**
 * Consomme le code de secours ET écrit la connexion dans UNE transaction
 * Serializable : la consommation est la première requête, `maintenant` est lu
 * dans la fonction relancée, un échec annule tout. Table absente ou base en
 * erreur : refus (faux), jamais d'exception. Traces et alertes : à l'appelant.
 */
export async function connecterParCodeSecours(
  db: ClientConnexionSecours,
  adminUserId: string,
  codeNormalise: string,
  ip: string,
): Promise<boolean> {
  try {
    return await avecRelanceSerialisation(() =>
      db.$transaction(
        async (tx) => {
          const maintenant = new Date();
          if (!(await consommerCodeSecours(tx, adminUserId, codeNormalise, maintenant))) {
            return false;
          }
          await tx.adminUser.update({
            where: { id: adminUserId },
            data: { lastLoginAt: maintenant, lastLoginIp: ip },
          });
          return true;
        },
        { isolationLevel: "Serializable" },
      ),
    );
  } catch (err) {
    console.error("[auth] code de secours : transaction en échec", {
      code: (err as { code?: unknown } | null)?.code,
    });
    return false;
  }
}
