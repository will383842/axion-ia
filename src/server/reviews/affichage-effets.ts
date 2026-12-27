// Ce qui se passe quand on allume ou éteint le bouton général des avis (lot L1).
// Ordre imposé : écrire → vider les caches mémoire → expirer le tag → revalider
// les pages → purger l'edge (APRÈS l'origine, jamais avant). Dépendances injectables.

import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { pingIndexNow } from "@/lib/indexnow";
import { SITE_URL } from "@/lib/seo";
import { purgerToutEdge } from "@/server/cache/revalidate-and-purge";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import {
  MARGE_ATTENTE_MS,
  TENTATIVES_PURGE_LARGE,
  verrouPurgeLargeParDefaut,
  type VerrouPurgeLarge,
} from "@/server/videos/apres-publication";
import { __viderCacheAvisPublies } from "./presence";
import { CLE_AFFICHAGE_AVIS, viderCacheInterrupteur } from "./interrupteur";

/** Pages hors layout à revalider explicitement (routes dynamiques ou fichiers). */
export const CHEMINS_AVIS = [
  "/llms.txt",
  "/sitemap-index.xml",
  "/sitemap-avis.xml",
  "/sitemap/pages.xml",
  "/fr/avis/feed.xml",
] as const;

/** Pages à signaler aux moteurs (IndexNow) quand les avis s'allument (M20). */
export const CHEMINS_INDEXNOW_AVIS = ["/fr/avis", "/sitemap-avis.xml"] as const;

export interface DepsAffichage {
  /** Signalement IndexNow. Injectable : les tests ne font jamais d'appel réseau. */
  signaler?: (urls: readonly string[]) => void;
  ecrire?: (actif: boolean, par: string) => Promise<void>;
  journaliser?: (action: string, adminUserId: string, actif: boolean) => Promise<void>;
  viderCaches?: () => void;
  revalidateTag?: (tag: string) => void;
  revalidatePath?: (chemin: string, type?: "layout" | "page") => void;
  /** Verrou de purge large, PARTAGÉ avec les vidéos (`videos:purge-large`, 60 s). */
  verrou?: VerrouPurgeLarge;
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

  // M20 — à l'ALLUMAGE seulement (jamais à l'extinction) : signaler les pages d'avis aux moteurs.
  // Fire-and-forget (`pingIndexNow` ne lève pas) ; sans clé IndexNow c'est un no-op.
  if (actif) {
    await etape("indexNow", () =>
      (deps.signaler ?? ((u) => pingIndexNow([...u], "avis-allumage")))(
        CHEMINS_INDEXNOW_AVIS.map((c) => `${SITE_URL}${c}`),
      ),
    );
  }

  // Purge large : même verrou de 60 s que le retrait d'une vidéo (une seule purge_everything
  // par fenêtre). Règle « couvert » : la purge qui tient le verrou a démarré après la bascule.
  let purgee = false;
  await etape("purgerEdge", async () => {
    const verrou = deps.verrou ?? verrouPurgeLargeParDefaut;
    const purger = deps.purger ?? (() => purgerToutEdge("avis-bouton"));
    const attendre = deps.attendre ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const tB = Date.now();
    for (let essai = 0; essai < TENTATIVES_PURGE_LARGE; essai++) {
      const debut = Date.now();
      if (await verrou.prendre(debut)) {
        let r: { purgee: boolean };
        try {
          r = await purger();
        } catch (err) {
          await verrou.liberer(debut);
          throw err;
        }
        purgee = r.purgee;
        if (!purgee) await verrou.liberer(debut);
        return;
      }
      const tenue = await verrou.debut();
      if (tenue !== null && tenue >= tB) {
        purgee = true; // couverte par une purge démarrée après la bascule
        return;
      }
      await attendre((await verrou.ttlMs()) + MARGE_ATTENTE_MS);
    }
  });
  if (!purgee && !erreurs.includes("purgerEdge")) erreurs.push("purgerEdge");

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
