// Ce qui se passe quand on allume ou éteint le bouton général des avis (lot L1).
// Ordre imposé : écrire → vider les caches mémoire → expirer le tag → revalider
// les pages → purger l'edge (APRÈS l'origine, jamais avant). Dépendances injectables.

import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { purgerToutEdge } from "@/server/cache/revalidate-and-purge";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { __viderCacheAvisPublies } from "./presence";
import { CLE_AFFICHAGE_AVIS, viderCacheInterrupteur } from "./interrupteur";

/** Pages hors layout à revalider explicitement (routes dynamiques ou fichiers). */
export const CHEMINS_AVIS = [
  "/llms.txt",
  "/sitemap-index.xml",
  "/sitemap-avis.xml",
  "/fr/avis/feed.xml",
] as const;

const CLE_VERROU = "avis:purge-large";
const FENETRE_S = 60;

export interface DepsAffichage {
  ecrire?: (actif: boolean, par: string) => Promise<void>;
  journaliser?: (action: string, adminUserId: string, actif: boolean) => Promise<void>;
  viderCaches?: () => void;
  revalidateTag?: (tag: string) => void;
  revalidatePath?: (chemin: string, type?: "layout" | "page") => void;
  /** Prend le verrou de 60 s ; faux s'il est déjà pris. */
  prendreVerrou?: () => Promise<boolean>;
  purger?: () => Promise<{ purgee: boolean }>;
  attendre?: (ms: number) => Promise<void>;
}

export interface ResultatAffichage {
  readonly purgee: boolean;
  readonly erreurs: ReadonlyArray<string>;
}

export async function appliquerAffichage(
  actif: boolean,
  session: { userId: string; email: string },
  deps: DepsAffichage = {},
): Promise<ResultatAffichage> {
  const erreurs: string[] = [];

  // 1. L'écriture et le journal : si elles échouent, on s'arrête (rien n'a changé).
  await (deps.ecrire ?? ecrireParDefaut)(actif, session.email);
  try {
    await (deps.journaliser ?? journaliserParDefaut)(
      actif ? "avis.affichage.allume" : "avis.affichage.eteint",
      session.userId,
      actif,
    );
  } catch {
    // le journal ne doit jamais empêcher la bascule
  }

  const etape = async (nom: string, f: () => void | Promise<void>): Promise<void> => {
    try {
      await f();
    } catch (err) {
      erreurs.push(nom);
      console.error(`[avis] bascule du bouton — étape « ${nom} » en échec :`, err);
    }
  };

  // 2. caches mémoire  3. tag  4. pages  5. edge
  await etape("viderCaches", () =>
    (
      deps.viderCaches ??
      (() => {
        viderCacheInterrupteur();
        __viderCacheAvisPublies();
      })
    )(),
  );
  await etape("revalidateTag", () =>
    (deps.revalidateTag ?? ((t: string) => revalidateTag(t, EXPIRATION_IMMEDIATE)))("avis"),
  );
  await etape("revalidatePath", () => {
    const rev = deps.revalidatePath ?? ((c: string, t?: "layout" | "page") => revalidatePath(c, t));
    rev("/", "layout");
    for (const c of CHEMINS_AVIS) rev(c);
  });

  let purgee = false;
  await etape("purgerEdge", async () => {
    const prendre = deps.prendreVerrou ?? verrouParDefaut;
    const purger = deps.purger ?? (() => purgerToutEdge("avis-bouton"));
    const attendre = deps.attendre ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    // Une purge large par fenêtre de 60 s ; si elle est tenue par une autre bascule
    // plus ancienne, on attend la fin de la fenêtre puis on purge (rattrapage).
    if (!(await prendre())) await attendre(FENETRE_S * 1000 + 1000);
    purgee = (await purger()).purgee;
    if (!purgee) erreurs.push("purgerEdge");
  });

  return { purgee, erreurs };
}

async function ecrireParDefaut(actif: boolean, par: string): Promise<void> {
  const value = { actif, modifieLe: new Date().toISOString(), modifiePar: par };
  await prisma.siteSetting.upsert({
    where: { key: CLE_AFFICHAGE_AVIS },
    create: { key: CLE_AFFICHAGE_AVIS, value, category: "general" },
    update: { value },
  });
}

async function journaliserParDefaut(
  action: string,
  adminUserId: string,
  actif: boolean,
): Promise<void> {
  await prisma.activityLog.create({
    data: { adminUserId, action, targetType: "site_setting", changes: { actif } },
  });
}

async function verrouParDefaut(): Promise<boolean> {
  try {
    return (await redis.set(CLE_VERROU, String(Date.now()), "PX", FENETRE_S * 1000, "NX")) === "OK";
  } catch {
    return true; // Redis injoignable : on purge quand même
  }
}
