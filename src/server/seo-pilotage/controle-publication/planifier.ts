/**
 * Planification du contrôle ~60 s après une publication (V5-1). Appelée par le site ET par le worker,
 * jamais bloquante : toute erreur est avalée (une publication ne doit jamais échouer pour un contrôle).
 *
 * Nouvelle file `controle-publication` : aucune forme de job existante n'est modifiée. Le contrôle lui-même
 * est éteint par défaut (`CONTROLE_PUBLICATION_ENABLED`, lu par le worker) : planifier est sans effet visible.
 * `jobId` stable par adresse : une adresse republiée dans la minute n'est contrôlée qu'une fois ;
 * `removeOnComplete` libère la clé pour la publication suivante.
 */
import { createHash } from "node:crypto";
import { Queue } from "bullmq";

import { urlDuSite } from "./controle";
import {
  DELAI_CONTROLE_MS,
  NOM_FILE_CONTROLE_PUBLICATION,
  type ControlePublicationJobData,
  type TypePublication,
} from "./types";

let file: Queue<ControlePublicationJobData> | null = null;

function getFile(): Queue<ControlePublicationJobData> | null {
  if (file) return file;
  const redisUrl = process.env["REDIS_URL"];
  if (!redisUrl || redisUrl.includes("stub.invalid")) return null;
  file = new Queue<ControlePublicationJobData>(NOM_FILE_CONTROLE_PUBLICATION, {
    connection: { url: redisUrl },
    defaultJobOptions: { removeOnComplete: true, removeOnFail: true, attempts: 1 },
  });
  return file;
}

/** Type de publication déduit du chemin public ; `null` si la page n'est pas un contenu publié suivi. */
export function typeDepuisUrl(url: string): TypePublication | null {
  let chemin: string;
  try {
    chemin = new URL(url).pathname;
  } catch {
    return null;
  }
  const m = /^\/(?:fr|en)\/([^/]+)\/([^/]+)\/?$/.exec(chemin);
  if (!m) return null;
  const [, rubrique, slug] = m;
  if (!slug || slug === "feed.xml" || slug === "par-thematique") return null;
  switch (rubrique) {
    case "blog":
      return "article";
    case "actualites":
      return "actualite";
    case "connaissances":
      return "connaissance";
    case "guides":
      return "guide";
    case "faq":
      return "qr";
    case "equipe":
      return "equipe";
    case "videos":
      return "video";
    case "galerie":
      return "image_banque";
    default:
      return null;
  }
}

export interface EntreePlanification {
  readonly url: string;
  readonly type?: TypePublication;
  readonly robotsAttendu?: "index" | "noindex";
  readonly origine: string;
}

/** Planifie un contrôle par adresse. Rend le nombre de contrôles planifiés. Ne lève jamais. */
export async function planifierControlePublication(
  entrees: ReadonlyArray<EntreePlanification>,
): Promise<number> {
  let n = 0;
  try {
    const q = getFile();
    if (!q) return 0;
    const enDesactive = process.env["EN_LOCALE_ENABLED"] !== "true";
    for (const e of entrees.slice(0, 50)) {
      if (!urlDuSite(e.url)) continue;
      // EN désactivé : /en/* redirige en 301 vers le FR, ce n'est pas une page publiée à contrôler.
      if (enDesactive && /^\/en(\/|$)/.test(new URL(e.url).pathname)) continue;
      const type = e.type ?? typeDepuisUrl(e.url);
      if (type === null) continue;
      const id = `ctrlpub-${createHash("sha1").update(e.url).digest("hex").slice(0, 24)}`;
      await q.add(
        "controle",
        {
          type,
          url: e.url,
          origine: e.origine.slice(0, 40),
          ...(e.robotsAttendu ? { robotsAttendu: e.robotsAttendu } : {}),
        },
        { jobId: id, delay: DELAI_CONTROLE_MS },
      );
      n += 1;
    }
  } catch (err) {
    console.warn(
      `[controle-publication] planification impossible : ${err instanceof Error ? err.name : "erreur"}`,
    );
  }
  return n;
}
