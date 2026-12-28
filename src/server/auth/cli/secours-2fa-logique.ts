// Logique de la commande de maintenance « secours-2fa » (testable, sans effet de bord au chargement).
//
// Aucun import de `server-only`, direct ou indirect : la commande tourne par `tsx` dans l'image
// worker. Le client de base est reçu en paramètre ; ce fichier n'importe rien d'autre que des types.

import type { PrismaClient } from "../../../../prisma/generated/client";
import { invaliderCodesSecours } from "../../../lib/auth-codes-secours";

export const ACTION_JOURNAL = "user.2fa_reset_cli";

export const CODES_SORTIE = {
  ok: 0,
  usage: 1,
  compteInconnu: 2,
  confirmationDifferente: 3,
  echecBase: 4,
} as const;

export interface LigneCompte {
  id: string;
  email: string;
  role: string;
  status: string;
  twoFactorEnabled: boolean;
}

/** Sous-ensemble du client Prisma réellement utilisé. */
export type ClientBase = Pick<
  PrismaClient,
  "adminUser" | "activityLog" | "adminCodeSecours" | "$transaction"
>;

export type Resultat = { code: number; lignes: string[] };

function normaliser(email: string): string {
  return email.trim().toLowerCase();
}

const SELECTION = {
  id: true,
  email: true,
  role: true,
  status: true,
  twoFactorEnabled: true,
} as const;

const LIGNE_SUSPENDU = "Attention : ce compte est suspendu (il ne peut pas se connecter).";

export async function etat(db: ClientBase): Promise<Resultat> {
  const comptes = await db.adminUser.findMany({ select: SELECTION, orderBy: { email: "asc" } });
  const lignes = comptes.map(
    (c) =>
      `${c.email}\trôle=${c.role}\t${c.status === "active" ? "actif" : "inactif"}\t2FA=${
        c.twoFactorEnabled ? "active" : "non active"
      }`,
  );
  lignes.push(`${comptes.length} compte(s).`);
  return { code: CODES_SORTIE.ok, lignes };
}

async function trouver(db: ClientBase, email: string): Promise<LigneCompte | null> {
  return db.adminUser.findUnique({ where: { email: normaliser(email) }, select: SELECTION });
}

function ligneEtatCompte(compte: LigneCompte): string {
  return `Compte ${compte.email} (rôle ${compte.role}, ${compte.status === "active" ? "actif" : "inactif"}), 2FA ${
    compte.twoFactorEnabled ? "active" : "non active"
  }.`;
}

/** État du compte seul (avant confirmation avec --appliquer) : aucune phrase du mode à blanc. */
export async function etatCompte(db: ClientBase, email: string): Promise<Resultat> {
  const compte = await trouver(db, email);
  if (!compte) {
    return { code: CODES_SORTIE.compteInconnu, lignes: [`Compte inconnu : ${normaliser(email)}.`] };
  }
  return {
    code: CODES_SORTIE.ok,
    lignes: [ligneEtatCompte(compte), ...(compte.status === "suspended" ? [LIGNE_SUSPENDU] : [])],
  };
}

/** À blanc : n'écrit rien, dit ce qui serait fait. */
export async function aBlanc(db: ClientBase, email: string): Promise<Resultat> {
  const compte = await trouver(db, email);
  if (!compte) {
    return { code: CODES_SORTIE.compteInconnu, lignes: [`Compte inconnu : ${normaliser(email)}.`] };
  }
  return {
    code: CODES_SORTIE.ok,
    lignes: [
      `À blanc : rien n'est modifié.`,
      ligneEtatCompte(compte),
      `Avec --appliquer : la 2FA de ce compte serait remise à zéro, ses codes de secours ne serviraient plus, et une ligne serait écrite au journal.`,
      `Mot de passe et rôle ne sont jamais touchés.`,
      ...(compte.status === "suspended" ? [LIGNE_SUSPENDU] : []),
    ],
  };
}

/** Remise à zéro de la 2FA et ligne de journal, dans une seule transaction. */
export async function appliquer(
  db: ClientBase,
  email: string,
  emailRetape: string,
): Promise<Resultat> {
  const compte = await trouver(db, email);
  if (!compte) {
    return { code: CODES_SORTIE.compteInconnu, lignes: [`Compte inconnu : ${normaliser(email)}.`] };
  }
  if (normaliser(emailRetape) !== normaliser(compte.email)) {
    return {
      code: CODES_SORTIE.confirmationDifferente,
      lignes: ["L'adresse retapée est différente : rien n'a été modifié."],
    };
  }
  try {
    await db.$transaction(async (tx) => {
      await tx.adminUser.update({
        where: { id: compte.id },
        data: {
          twoFactorEnabled: false,
          twoFactorVerified: false,
          twoFactorSecret: null,
          sessionVersion: { increment: 1 },
        },
      });
      await tx.activityLog.create({
        data: {
          adminUserId: null,
          action: ACTION_JOURNAL,
          targetType: "admin_user",
          targetId: compte.id,
          changes: { origine: "commande-maintenance" },
        },
      });
    });
  } catch (err) {
    return {
      code: CODES_SORTIE.echecBase,
      lignes: ["Échec : rien n'a été modifié.", `Détail : ${codeErreur(err)}`],
    };
  }
  // Codes de secours : étape à part, après la transaction. Table absente : la
  // remise à zéro reste réussie (les codes sont aussi invalidés à la prochaine activation).
  try {
    await invaliderCodesSecours(db, compte.id, new Date());
  } catch {
    /* table absente ou base en erreur : sans conséquence pour la remise à zéro */
  }
  const suspendu = compte.status === "suspended";
  return {
    code: CODES_SORTIE.ok,
    lignes: [
      `2FA remise à zéro pour ${compte.email}.`,
      ...(suspendu ? [LIGNE_SUSPENDU] : []),
      suspendu
        ? "La double authentification est désactivée sur ce compte."
        : "La double authentification est désactivée : reconnectez-vous et réactivez-la tout de suite.",
    ],
  };
}

/** Le seul code de l'erreur (jamais son message complet) ; « inconnu » à défaut. */
export function codeErreur(err: unknown): string {
  const e = err as { code?: unknown; errorCode?: unknown } | null;
  for (const c of [e?.code, e?.errorCode]) if (typeof c === "string" && c !== "") return c;
  return "inconnu";
}

/**
 * Parcours de --appliquer : état du compte, puis adresse retapée, puis remise à zéro.
 * `demander` rend l'adresse retapée, ou null si l'entrée se ferme avant la réponse.
 * `ecrire(ligne, erreur)` reçoit chaque ligne affichée.
 */
export async function parcoursAppliquer(
  db: ClientBase,
  email: string,
  demander: () => Promise<string | null>,
  ecrire: (ligne: string, erreur: boolean) => void,
): Promise<number> {
  const avant = await etatCompte(db, email);
  for (const l of avant.lignes) ecrire(l, avant.code !== 0);
  if (avant.code !== 0) return avant.code;
  const retape = await demander();
  if (retape === null) {
    ecrire("Entrée fermée avant la réponse : rien n'a été modifié.", true);
    return CODES_SORTIE.confirmationDifferente;
  }
  const r = await appliquer(db, email, retape);
  for (const l of r.lignes) ecrire(l, r.code !== 0);
  return r.code;
}

export const AIDE = `Commande de maintenance : secours de la double authentification (2FA).

Usage :
  tsx src/server/auth/cli/secours-2fa.ts --etat
  tsx src/server/auth/cli/secours-2fa.ts --compte <email>
  tsx src/server/auth/cli/secours-2fa.ts --compte <email> --appliquer
  tsx src/server/auth/cli/secours-2fa.ts --help

Modes :
  --etat               Lecture seule : comptes, rôle, actif ou non, 2FA active ou non.
  --compte <email>     À blanc : dit ce qui serait fait, n'écrit rien.
  --appliquer          Avec --compte : demande de retaper l'adresse, puis remet la 2FA
                       de ce compte à zéro et écrit une ligne au journal (une transaction).

Ne touche ni au mot de passe ni au rôle. N'affiche aucun secret.

Codes de sortie :
  0  succès
  1  usage incorrect
  2  compte inconnu
  3  adresse retapée différente (rien modifié)
  4  échec de la base (rien modifié)
`;

export interface Arguments {
  aide: boolean;
  etat: boolean;
  compte: string | null;
  appliquer: boolean;
}

/** Retourne les arguments, ou un message d'erreur d'usage. */
export function lireArguments(argv: string[]): Arguments | { erreur: string } {
  const a: Arguments = { aide: false, etat: false, compte: null, appliquer: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === "--help" || v === "-h") a.aide = true;
    else if (v === "--etat") a.etat = true;
    else if (v === "--appliquer") a.appliquer = true;
    else if (v === "--compte") {
      const suivant = argv[i + 1];
      if (!suivant || suivant.startsWith("--"))
        return { erreur: "--compte demande une adresse e-mail." };
      a.compte = suivant;
      i++;
    } else return { erreur: `Option inconnue : ${v}` };
  }
  if (a.aide) return a;
  if (a.etat && (a.compte || a.appliquer)) return { erreur: "--etat s'utilise seul." };
  if (a.appliquer && !a.compte) return { erreur: "--appliquer demande --compte <email>." };
  if (!a.etat && !a.compte) return { erreur: "Aucun mode demandé (voir --help)." };
  return a;
}
