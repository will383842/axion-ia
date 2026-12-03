/**
 * TOUT CE QUI SUIT UNE RÉCEPTION OU UN RETRAIT D'ÉPINGLE (plan § 4.3), dans `after()` : la
 * réponse au Studio est déjà partie.
 *
 *   1. `revalidateTag("epingles-page:<chemin>")` et `revalidatePath(<chemin>)` pour CHAQUE
 *      chemin touché (ancien ET nouveau en cas de déplacement) ;
 *   2. `revalidatePath("/sitemaps/images-fr.xml")` ;
 *   3. purge de l'edge Cloudflare sur ces mêmes adresses (`revalidateAndPurge`) ;
 *   4. IndexNow sur les pages ;
 *   5. purge des nonces de plus de 7 jours (la fenêtre de signature est de 300 s) — au fil des
 *      réceptions, JAMAIS une tâche du worker (AGENTS.md, « DEUX conteneurs »).
 *
 * Chaque étape est isolée et ses échecs sont JOURNALISÉS, jamais remontés : la réception a déjà
 * réussi, et la réponse enregistrée est celle qu'a reçue le Studio. Dépendances injectables.
 */
import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { submitToIndexNow } from "@/lib/indexnow";
import { revalidateAndPurge } from "@/server/cache/revalidate-and-purge";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";

/** Asset dont les images ne sont plus servies (retiré ou remplacé) : ses URL sont purgées au bord. */
export interface ImageARetirer {
  readonly id: string;
  readonly slug: string;
  readonly fileHash: string | null;
}

export interface EffetEpingle {
  readonly type: "publication" | "mise-a-jour" | "retrait";
  readonly visuelId: string;
  /** Chemins FR touchés (ancien et nouveau en cas de déplacement), sans doublon. */
  readonly chemins: ReadonlyArray<string>;
  /** Anciens assets (retrait, remplacement) dont les URL d'image sont purgées au bord. */
  readonly imagesARetirer?: ReadonlyArray<ImageARetirer>;
}

export const SITEMAP_IMAGES_FR = "/sitemaps/images-fr.xml";
export const AGE_MAX_NONCES_MS = 7 * 24 * 60 * 60 * 1000;

export const etiquetteEpingles = (chemin: string): string => `epingles-page:${chemin}`;

export interface DepsApresReception {
  revalidateTag?: (tag: string) => void;
  revalidatePath?: (chemin: string) => void;
  purgerEdge?: (chemins: ReadonlyArray<string>) => Promise<unknown>;
  purgerNonces?: (avant: Date) => Promise<unknown>;
  indexNow?: typeof submitToIndexNow;
  cleIndexNow?: string | undefined;
  siteUrl?: string;
  maintenant?: () => number;
}

export async function apresReception(
  effet: EffetEpingle,
  deps: DepsApresReception = {},
): Promise<{ erreurs: ReadonlyArray<string> }> {
  const erreurs: string[] = [];
  const etape = async (nom: string, f: () => unknown): Promise<void> => {
    try {
      await f();
    } catch (err) {
      erreurs.push(nom);
      console.error(
        JSON.stringify({
          event: "epingle_apres_reception_echec",
          etape: nom,
          visuelId: effet.visuelId,
          erreur: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  };

  const chemins = [...new Set(effet.chemins)];
  const urls = [...chemins, SITEMAP_IMAGES_FR];

  await etape("revalidateTag", () => {
    const revalider = deps.revalidateTag ?? ((t: string) => revalidateTag(t, EXPIRATION_IMMEDIATE));
    for (const c of chemins) revalider(etiquetteEpingles(c));
  });
  await etape("revalidatePath", () => {
    const revalider = deps.revalidatePath ?? ((c: string) => revalidatePath(c));
    for (const u of urls) revalider(u);
  });
  // Purge de l'edge APRÈS l'invalidation de l'origine, jamais l'inverse.
  await etape("purgerEdge", () =>
    deps.purgerEdge ? deps.purgerEdge(urls) : revalidateAndPurge(urls, () => undefined, "epingles"),
  );

  await etape("indexnow", async () => {
    const cle = "cleIndexNow" in deps ? deps.cleIndexNow : process.env.INDEXNOW_KEY;
    if (!cle || effet.type === "retrait") return;
    const siteUrl = (
      deps.siteUrl ??
      process.env.NEXT_PUBLIC_SITE_URL ??
      "https://axion-ia.com"
    ).replace(/\/+$/, "");
    const r = await (deps.indexNow ?? submitToIndexNow)(
      siteUrl.replace(/^https?:\/\//, ""),
      cle,
      chemins.map((c) => `${siteUrl}${c}`),
    );
    if (!r.accepted) throw new Error("IndexNow : aucun endpoint n'a accepté les pages");
  });

  await etape("purgerNonces", () => {
    const avant = new Date((deps.maintenant?.() ?? Date.now()) - AGE_MAX_NONCES_MS);
    return deps.purgerNonces
      ? deps.purgerNonces(avant)
      : prisma.epingleReception.deleteMany({ where: { recueLe: { lt: avant } } });
  });

  return { erreurs };
}
