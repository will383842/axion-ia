/**
 * JOURNAL DES CONNEXIONS À LA CONSOLE, partagé par `signInAction` et `authorize`.
 *
 * Tout s'exécute APRÈS la réponse : une panne du journal, de Redis ou d'une alerte ne change ni
 * le résultat, ni la durée d'une connexion. Le journal ne contient pas l'adresse électronique :
 * une empreinte (rapprocher deux lignes) et une forme masquée (lisible).
 *
 * Les clés de `changes` sont `code`, `empreinte` et `masquee` : le masquage par rôle de l'écran
 * du journal cache les clés de texte libre.
 */
import { executerApresReponse } from "@/lib/apres-reponse";
import { empreinteAdresse } from "@/lib/appareil-connu";
import { reseauDe } from "@/lib/client-ip-core";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";

import { evaluerConnexion, evaluerEchec } from "./alertes";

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

/** Mot de passe accepté, second code refusé : toujours journalisé. */
const SECOND_CODE: ReadonlySet<CodeEchec> = new Set([
  "missing_2fa",
  "invalid_2fa",
  "invalid_backup_code",
  "replayed_2fa",
]);
const REFUS: ReadonlySet<CodeEchec> = new Set(["refus_ip", "refus_compte"]);

const LIGNES_PAR_HEURE = 300;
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

/** Ce qu'il faut écrire : la ligne, une ligne de cumul, ou rien. */
async function aEcrire(
  code: CodeEchec,
  source: string,
): Promise<"ligne" | "rien" | { cumul: number }> {
  if (SECOND_CODE.has(code)) return "ligne";
  try {
    if (REFUS.has(code)) {
      const cle = `securite:connexion:refus:${code}:${source}`;
      if ((await redis.set(cle, "1", "EX", 900, "NX")) !== "OK") return "rien";
    }
    const cle = `securite:connexion:journal:${Math.floor(Date.now() / 3_600_000)}`;
    const n = await redis.incr(cle);
    if (n === 1) await redis.expire(cle, 3600);
    if (n <= LIGNES_PAR_HEURE) return "ligne";
    return n % LIGNES_PAR_HEURE === 1 ? { cumul: n } : "rien";
  } catch {
    return "ligne";
  }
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
      const decision = await aEcrire(e.code, e.code === "refus_ip" ? e.ip : (empreinte ?? e.ip));
      if (decision === "rien") return;
      if (decision !== "ligne") {
        await prisma.activityLog.create({
          data: {
            adminUserId: null,
            action: "auth.login.failed",
            changes: { code: "cumul", nombre: decision.cumul },
          },
        });
        return;
      }
      await prisma.activityLog.create({
        data: {
          adminUserId,
          action: "auth.login.failed",
          ipAddress: e.ip,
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
