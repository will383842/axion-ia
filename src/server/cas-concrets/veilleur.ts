/**
 * Veilleur côté SITE (plan, PR 3 étape 6) : il couvre un worker mort. En mode « marche », aucun contrôle fini
 * depuis 26 h → un message par jour. Il ne lit que deux réglages et n'écrit rien en base.
 */
import {
  CLE_CONTROLE,
  CLE_OUVERTURE_AUTO,
  aParis,
  lireControle,
  lireMode,
  type LigneReglage,
} from "@/lib/cas-concrets/ouverture-etat";

import { MESSAGE_CONTROLE_ARRETE } from "./messages";

export const SILENCE_MAXIMAL_MS = 26 * 60 * 60 * 1000;
const PERIODE_MS = 60 * 60 * 1000;

export interface DepsVeilleur {
  maintenant: () => Date;
  lireReglages: () => Promise<LigneReglage[]>;
  /** `false` = le message du jour est déjà parti. */
  reserver: (cle: string) => Promise<boolean>;
  liberer: (cle: string) => Promise<void>;
  alerter: (message: string) => Promise<boolean>;
}

export async function passerVeilleur(deps: DepsVeilleur): Promise<boolean> {
  const lignes = await deps.lireReglages();
  const valeur = (cle: string) => lignes.find((l) => l.key === cle)?.value;
  if (lireMode(valeur(CLE_OUVERTURE_AUTO)) !== "marche") return false;
  const controle = lireControle(valeur(CLE_CONTROLE));
  const maintenant = deps.maintenant();
  if (controle && maintenant.getTime() - Date.parse(controle.fin) <= SILENCE_MAXIMAL_MS)
    return false;
  const cle = `cas-concrets:message:veilleur:${aParis(maintenant).jour}`;
  if (!(await deps.reserver(cle))) return false;
  if (!(await deps.alerter(MESSAGE_CONTROLE_ARRETE).catch(() => false))) {
    await deps.liberer(cle);
    return false;
  }
  return true;
}

/** Démarré par `instrumentation.ts`. Premier passage après une heure, jamais à la construction. */
export function demarrerVeilleur(): void {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  const dejaDits = new Set<string>();
  setInterval(() => {
    void (async () => {
      const [{ prisma }, { redis }, { sendTelegram }] = await Promise.all([
        import("@/lib/prisma"),
        import("@/lib/redis"),
        import("@/lib/telegram"),
      ]);
      await passerVeilleur({
        maintenant: () => new Date(),
        lireReglages: () =>
          prisma.setting.findMany({
            where: { key: { in: [CLE_OUVERTURE_AUTO, CLE_CONTROLE] } },
            select: { key: true, value: true },
          }),
        // Redis en panne : la mémoire du processus évite la répétition, l'alerte part quand même.
        reserver: async (cle) => {
          if (dejaDits.has(cle)) return false;
          dejaDits.add(cle);
          try {
            return (await redis.set(cle, "1", "EX", 2 * 24 * 3600, "NX")) !== null;
          } catch {
            return true;
          }
        },
        liberer: async (cle) => {
          dejaDits.delete(cle);
          await redis.del(cle).catch(() => undefined);
        },
        alerter: (body) => sendTelegram({ tag: "MONITORING", body }),
      });
    })().catch((err: unknown) => {
      console.error(
        "[cas-concrets:veilleur] passage en échec :",
        err instanceof Error ? err.name : "inconnue",
      );
    });
  }, PERIODE_MS).unref();
}
