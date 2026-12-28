/**
 * JOURNAL DES CONNEXIONS À LA CONSOLE, partagé par `signInAction` et `authorize`.
 *
 * Tout s'exécute APRÈS la réponse : une panne du journal, de Redis ou d'une alerte ne change ni
 * le résultat, ni la durée d'une connexion. Le journal ne contient pas l'adresse électronique :
 * une empreinte (rapprocher deux lignes) et une forme masquée (lisible). Sans compte existant, il
 * garde le réseau, pas l'adresse IP complète.
 *
 * Les clés de `changes` sont `code`, `empreinte` et `masquee` : le masquage par rôle de l'écran
 * du journal cache les clés de texte libre.
 */
import { executerApresReponse } from "@/lib/apres-reponse";
import { empreinteAdresse } from "@/lib/appareil-connu";
import { reseauDe } from "@/lib/client-ip-core";
import { prisma } from "@/lib/prisma";

import { evaluerConnexion, evaluerEchec } from "./alertes";
import { ajouter, poserUneFois } from "./compteurs";

export type CodeEchec =
  | "unknown_email"
  | "account_inactive"
  | "invalid_password"
  | "missing_2fa"
  | "missing_2fa_secret"
  | "invalid_2fa"
  | "invalid_backup_code"
  | "replayed_2fa"
  | "auth_provider_throw"
  | "refus_ip"
  | "refus_compte";

/** Mot de passe accepté, second code refusé. */
const SECOND_CODE: ReadonlySet<CodeEchec> = new Set([
  "missing_2fa",
  "invalid_2fa",
  "invalid_backup_code",
  "replayed_2fa",
]);
const REFUS: ReadonlySet<CodeEchec> = new Set(["refus_ip", "refus_compte"]);

const LIGNES_PAR_HEURE = 300;
const LIGNES_PAR_HEURE_ET_COMPTE = 200;
const JOURS_RESEAUX_CONNUS = 90;

/** `prenom@domaine.fr` → `p***@d***`. */
function masquer(email: string): string {
  const [local = "", domaine = ""] = email.toLowerCase().split("@");
  return `${local.slice(0, 1)}***@${domaine.slice(0, 1)}***`;
}

/** Le code du premier contrôle en défaut, dans l'ordre historique du journal. */
export function codeEchecMotDePasse(user: { status: string } | null): CodeEchec {
  if (!user) return "unknown_email";
  return user.status !== "active" ? "account_inactive" : "invalid_password";
}

/** Une étape en échec n'empêche pas les suivantes. Le message n'est pas écrit : il peut citer l'adresse. */
async function sansLever<T>(etape: string, f: () => Promise<T>): Promise<T | null> {
  try {
    return await f();
  } catch (err) {
    console.error(`[journal-connexion] ${etape} : ${err instanceof Error ? err.name : "erreur"}`);
    return null;
  }
}

type Decision = "ligne" | "rien" | { cumul: number };

/**
 * Au plus `plafond` lignes par heure et par groupe, puis une ligne de cumul. Compteur muet : la
 * ligne est écrite.
 */
async function sousPlafond(groupe: string, plafond: number): Promise<Decision> {
  try {
    const heure = Math.floor(Date.now() / 3_600_000);
    const n = await ajouter(`securite:connexion:journal:${groupe}:${heure}`, 3600);
    if (n <= plafond) return "ligne";
    return n % plafond === 1 ? { cumul: n } : "rien";
  } catch {
    return "ligne";
  }
}

/** Ce qu'il faut écrire : la ligne, une ligne de cumul, ou rien. */
async function aEcrire(
  code: CodeEchec,
  source: string,
  adminUserId: string | null,
): Promise<Decision> {
  if (adminUserId) {
    // Le groupe du compte, indépendant de la limite générale.
    return sousPlafond(`compte:${adminUserId}`, LIGNES_PAR_HEURE_ET_COMPTE);
  }
  if (REFUS.has(code)) {
    try {
      if (!(await poserUneFois(`securite:connexion:refus:${code}:${source}`, 900))) return "rien";
    } catch {
      return "ligne";
    }
  }
  return sousPlafond("general", LIGNES_PAR_HEURE);
}

/** Un refus tombe avant la recherche du compte : elle est faite ici, après la réponse. */
async function compteExiste(email: string): Promise<boolean> {
  const compte = await sansLever("compte", () =>
    prisma.adminUser.findUnique({ where: { email }, select: { id: true } }),
  );
  return compte !== null;
}

export interface EchecASignaler {
  code: CodeEchec;
  ip: string;
  /** Absente quand l'essai est refusé avant la lecture du formulaire. */
  email?: string;
  adminUserId?: string | null;
  /** Nom de la classe d'erreur, pour une erreur technique. */
  erreur?: string;
}

export function signalerEchec(e: EchecASignaler): void {
  executerApresReponse(async () => {
    const adminUserId = e.adminUserId ?? null;
    const empreinte = e.email ? empreinteAdresse(e.email) : null;
    const masquee = e.email ? masquer(e.email) : null;

    await sansLever("échec", async () => {
      const decision = await aEcrire(
        e.code,
        e.code === "refus_ip" ? e.ip : (empreinte ?? e.ip),
        adminUserId,
      );
      if (decision === "rien") return;
      if (decision !== "ligne") {
        await prisma.activityLog.create({
          data: {
            adminUserId,
            action: "auth.login.failed",
            changes: { code: "cumul", nombre: decision.cumul },
          },
        });
        return;
      }
      const existant =
        adminUserId !== null ||
        (e.code === "refus_compte" && !!e.email && (await compteExiste(e.email)));
      await prisma.activityLog.create({
        data: {
          adminUserId,
          action: "auth.login.failed",
          ipAddress: existant ? e.ip : reseauDe(e.ip),
          changes: {
            code: e.code,
            ...(empreinte ? { empreinte } : {}),
            ...(masquee ? { masquee } : {}),
            ...(e.erreur ? { erreur: e.erreur } : {}),
          },
        },
      });
    });

    // Une erreur technique n'est pas un essai manqué.
    if (e.code === "auth_provider_throw") return;
    await evaluerEchec({
      adminUserId,
      secondCode: SECOND_CODE.has(e.code),
      compte: masquee,
      reseau: reseauDe(e.ip),
    });
  }, "journal-connexion");
}

/** Mot de passe juste, second code demandé : une étape normale. Une ligne, jamais d'alerte. */
export function signalerDemandeSecondCode(d: { adminUserId: string; ip: string }): void {
  executerApresReponse(async () => {
    await sansLever("second code demandé", async () => {
      const decision = await sousPlafond(
        `second-code-demande:${d.adminUserId}`,
        LIGNES_PAR_HEURE_ET_COMPTE,
      );
      if (decision === "rien") return;
      await prisma.activityLog.create({
        data: {
          adminUserId: d.adminUserId,
          action: "auth.login.second_code_requested",
          ipAddress: d.ip,
          ...(decision === "ligne" ? {} : { changes: { code: "cumul", nombre: decision.cumul } }),
        },
      });
    });
  }, "journal-connexion");
}

export function signalerConnexion(c: {
  adminUserId: string;
  email: string;
  ip: string;
  appareilConnu: boolean;
  viaCodeSecours: boolean;
}): void {
  executerApresReponse(async () => {
    const reseau = reseauDe(c.ip);
    // Lu AVANT d'écrire la ligne de cette connexion.
    const precedentes = c.appareilConnu
      ? await sansLever("réseaux connus", () =>
          prisma.activityLog.findMany({
            where: {
              adminUserId: c.adminUserId,
              action: "auth.login.success",
              createdAt: { gte: new Date(Date.now() - JOURS_RESEAUX_CONNUS * 86_400_000) },
            },
            select: { ipAddress: true },
            distinct: ["ipAddress"],
          }),
        )
      : null;

    await sansLever("connexion", () =>
      prisma.activityLog.create({
        data: {
          adminUserId: c.adminUserId,
          action: "auth.login.success",
          ipAddress: c.ip,
          changes: {
            appareilConnu: c.appareilConnu,
            ...(c.viaCodeSecours ? { via: "backup_code" } : {}),
          },
        },
      }),
    );

    await evaluerConnexion({
      adminUserId: c.adminUserId,
      appareilConnu: c.appareilConnu,
      reseauNouveau:
        precedentes !== null &&
        !precedentes.some((p) => p.ipAddress !== null && reseauDe(p.ipAddress) === reseau),
      compte: masquer(c.email),
      reseau,
    });
  }, "journal-connexion");
}
