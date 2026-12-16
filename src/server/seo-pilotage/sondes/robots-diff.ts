/**
 * Détecteur robots.txt (O1-r). LECTURE SEULE : ne touche ni `src/app/robots.ts` ni `proxy.ts`.
 *
 * Chaque passage compare le robots.txt servi à celui de la veille (stocké dans `ContentGenConfig`,
 * clé `seo:robots:dernier`) et vérifie qu'aucune adresse du plan n'est interdite à Googlebot.
 * Alertes GRAVES (Telegram si `SEO_ALERTES_TELEGRAM_ENABLED`) : fichier changé, adresse du plan
 * bloquée, fichier illisible (5xx, réseau : jamais présenté comme « changé »).
 *
 * Éteint par défaut : `SEO_ROBOTS_DIFF_ENABLED === "true"` exact. Le parseur est pur.
 */
import { createHash } from "node:crypto";
import type { PrismaClient } from "../../../../prisma/generated/client";
import type { Alerte } from "../alertes/detecteurs";
import {
  analyserRobots,
  estAutorise,
  type GroupeRobots,
  type RegleRobots,
} from "../hote/robots-txt";
import { DELAI_REQUETE_MS, HOTE_PAR_DEFAUT, requeteBornee, type Fetcher } from "./http";

export const CLE_ROBOTS_DERNIER = "seo:robots:dernier";
/** Taille maximale lue et conservée, en octets (un robots.txt sain pèse quelques Ko). */
export const ROBOTS_TEXTE_MAX = 50_000;
const LIGNES_DIFF_MAX = 10;
const CHEMINS_CITES_MAX = 5;

export const robotsDiffActif = (
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean => env["SEO_ROBOTS_DIFF_ENABLED"] === "true";

export type { GroupeRobots, RegleRobots };

/**
 * Groupes `User-agent` du fichier : parseur commun du pilotage (`hote/robots-txt.ts`), pas un second.
 * Une ligne inconnue (`Crawl-delay`, `Sitemap`…) entre deux `User-agent` ne coupe pas le groupe.
 */
export function parserRobots(texte: string): GroupeRobots[] {
  return analyserRobots(texte).groupes;
}

/** Vrai si `agent` peut explorer `chemin` (RFC 9309 : groupe le plus précis, motif le plus long, Allow à égalité). */
export function cheminAutorise(
  groupes: ReadonlyArray<GroupeRobots>,
  agent: string,
  chemin: string,
): boolean {
  return estAutorise(groupes, agent, chemin);
}

/** Règles normalisées « agent|type|motif » (et « sitemap||url »), triées : base de la comparaison jour sur jour. */
export function reglesNormalisees(texte: string): string[] {
  const sortie = new Set<string>();
  const { groupes, sitemaps } = analyserRobots(texte);
  for (const s of sitemaps) sortie.add(`sitemap||${s}`);
  for (const g of groupes) {
    for (const agent of g.agents) {
      for (const r of g.regles) sortie.add(`${agent}|${r.type}|${r.motif}`);
      if (g.regles.length === 0) sortie.add(`${agent}|aucune|`);
    }
  }
  return [...sortie].sort();
}

export interface DiffRobots {
  readonly ajoutees: string[];
  readonly retirees: string[];
}
export function diffRobots(avant: string, apres: string): DiffRobots {
  const a = new Set(reglesNormalisees(avant));
  const b = new Set(reglesNormalisees(apres));
  return {
    ajoutees: [...b].filter((x) => !a.has(x)),
    retirees: [...a].filter((x) => !b.has(x)),
  };
}

export type LectureRobots =
  | { readonly etat: "ok"; readonly texte: string }
  | { readonly etat: "illisible"; readonly motif: string };

export interface EntreeAnalyse {
  readonly lecture: LectureRobots;
  /** Texte du jour précédent ; `null` au premier passage. */
  readonly precedent: string | null;
  /** Chemins des adresses du plan du site. */
  readonly cheminsPlan: ReadonlyArray<string>;
}

const ligneLisible = (l: string): string => l.replace(/\|/g, " ").replace(/\s+/g, " ").trim();

/** Alertes du passage. Pur : aucune entrée-sortie. */
export function alertesRobotsDiff(e: EntreeAnalyse): Alerte[] {
  if (e.lecture.etat === "illisible") {
    return [
      {
        cle: "robots-illisible",
        titre: "robots.txt illisible",
        quoi: `Le fichier robots.txt n'a pas pu être lu (${e.lecture.motif}). Rien n'est conclu sur son contenu : ce n'est pas un changement.`,
        action:
          "Ouvrir /robots.txt dans un navigateur. Si la réponse est une erreur serveur, regarder le dernier déploiement.",
        grave: true,
      },
    ];
  }
  const texte = e.lecture.texte;
  const alertes: Alerte[] = [];
  const groupes = parserRobots(texte);
  const bloquees = e.cheminsPlan.filter((c) => !cheminAutorise(groupes, "googlebot", c));
  if (bloquees.length > 0) {
    alertes.push({
      cle: "robots-plan-bloque",
      titre: "Des adresses du plan sont interdites par robots.txt",
      quoi: `${bloquees.length} adresse(s) des plans du site sont interdites à Googlebot, par exemple : ${bloquees.slice(0, CHEMINS_CITES_MAX).join(", ")}.`,
      action:
        "Relire /robots.txt et la liste des règles Disallow ; retirer la règle fautive ou sortir ces adresses du plan.",
      grave: true,
    });
  }
  if (e.precedent !== null) {
    const d = diffRobots(e.precedent, texte);
    if (d.ajoutees.length + d.retirees.length > 0) {
      const lignes = [
        ...d.ajoutees.map((l) => `+ ${ligneLisible(l)}`),
        ...d.retirees.map((l) => `- ${ligneLisible(l)}`),
      ];
      const empreinte = createHash("sha256").update(texte).digest("hex").slice(0, 8);
      alertes.push({
        cle: `robots-change-${empreinte}`,
        titre: "robots.txt a changé",
        quoi: `Le fichier robots.txt a changé depuis la veille : ${lignes.slice(0, LIGNES_DIFF_MAX).join(" ; ")}${lignes.length > LIGNES_DIFF_MAX ? ` (et ${lignes.length - LIGNES_DIFF_MAX} autre(s))` : ""}.`,
        action:
          "Vérifier que le changement est voulu (dernier déploiement, src/app/robots.ts). Sinon, corriger le site.",
        grave: true,
      });
    }
  }
  return alertes;
}

export interface DepsRobotsDiff {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly fetcher: Fetcher;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly maintenant: Date;
  /** Adresses du plan (URL complètes) ; vide si le plan est illisible : « bloquées » se tait alors. */
  readonly urlsPlan: () => Promise<ReadonlyArray<string>>;
}

/**
 * Corps lu au plus `maxOctets` octets et `delaiMs` millisecondes (le minuteur de `requeteBornee`
 * s'arrête aux en-têtes). Coupé : la dernière ligne, peut-être tronquée, est retirée — un
 * « Disallow: /fr/x » coupé en « Disallow: / » bloquerait tout le site.
 */
export async function corpsBorne(
  res: Response,
  maxOctets: number,
  delaiMs: number,
): Promise<{ texte: string } | { echec: "delai" | "reseau" }> {
  const lecteur = res.body?.getReader();
  if (!lecteur) return { texte: "" };
  const morceaux: Uint8Array[] = [];
  let total = 0;
  let coupe = false;
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const expiration = new Promise<"delai">((ok) => {
    minuteur = setTimeout(() => ok("delai"), delaiMs);
  });
  try {
    for (;;) {
      const lu = await Promise.race([lecteur.read(), expiration]);
      if (lu === "delai") return { echec: "delai" };
      if (lu.done) break;
      morceaux.push(lu.value);
      total += lu.value.byteLength;
      if (total >= maxOctets) {
        coupe = true;
        break;
      }
    }
  } catch {
    return { echec: "reseau" };
  } finally {
    clearTimeout(minuteur);
    lecteur.cancel().catch(() => undefined);
  }
  const octets = new Uint8Array(Math.min(total, maxOctets));
  let pos = 0;
  for (const m of morceaux) {
    const part = m.subarray(0, octets.length - pos);
    octets.set(part, pos);
    pos += part.length;
    if (pos >= octets.length) break;
  }
  let texte = new TextDecoder().decode(octets);
  if (coupe) texte = texte.slice(0, Math.max(0, texte.lastIndexOf("\n") + 1));
  return { texte };
}

export async function lireRobotsTxt(
  fetcher: Fetcher,
  hote = HOTE_PAR_DEFAUT,
  delaiMs = DELAI_REQUETE_MS,
): Promise<LectureRobots> {
  const r = await requeteBornee(fetcher, `https://${hote}/robots.txt`, {}, delaiMs);
  if (!r.ok) return { etat: "illisible", motif: r.motif === "delai" ? "délai dépassé" : "réseau" };
  if (!r.res.ok) {
    r.res.body?.cancel().catch(() => undefined);
    return { etat: "illisible", motif: `réponse ${r.res.status}` };
  }
  const corps = await corpsBorne(r.res, ROBOTS_TEXTE_MAX, delaiMs);
  if ("echec" in corps) {
    return { etat: "illisible", motif: corps.echec === "delai" ? "délai dépassé" : "réseau" };
  }
  const texte = corps.texte.trim();
  if (texte === "") return { etat: "illisible", motif: "réponse vide" };
  return { etat: "ok", texte };
}

/** Étape du passage quotidien : éteinte = aucun appel réseau, aucune écriture. Ne lève jamais. */
export async function etapeRobotsDiff(d: DepsRobotsDiff): Promise<Alerte[]> {
  if (!robotsDiffActif(d.env)) return [];
  try {
    const lecture = await lireRobotsTxt(d.fetcher);
    const ligne = await d.prisma.contentGenConfig.findUnique({
      where: { key: CLE_ROBOTS_DERNIER },
    });
    const v = ligne?.value as { texte?: unknown } | null;
    const precedent = typeof v?.texte === "string" ? v.texte : null;
    const urls = await d.urlsPlan().catch(() => [] as ReadonlyArray<string>);
    const cheminsPlan = urls.flatMap((u) => {
      try {
        const x = new URL(u);
        // Avec la requête : un `Disallow: /*?…` s'applique aussi aux adresses du plan.
        return x.hostname === HOTE_PAR_DEFAUT ? [`${x.pathname}${x.search}`] : [];
      } catch {
        return [];
      }
    });
    const alertes = alertesRobotsDiff({ lecture, precedent, cheminsPlan });
    // Jamais d'écrasement sur une lecture illisible : la référence reste celle de la dernière version saine.
    if (lecture.etat === "ok") {
      const valeur = JSON.parse(
        JSON.stringify({ releveLe: d.maintenant.toISOString(), texte: lecture.texte }),
      ) as object;
      await d.prisma.contentGenConfig.upsert({
        where: { key: CLE_ROBOTS_DERNIER },
        create: {
          key: CLE_ROBOTS_DERNIER,
          value: valeur,
          description: "Dernier robots.txt lu par le détecteur (O1-r), remplacé à chaque passage.",
        },
        update: { value: valeur },
      });
    }
    return alertes;
  } catch {
    return [];
  }
}
