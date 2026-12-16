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
import { HOTE_PAR_DEFAUT, requeteBornee, texteBorne, type Fetcher } from "./http";

export const CLE_ROBOTS_DERNIER = "seo:robots:dernier";
/** Taille maximale du texte conservé (un robots.txt sain pèse quelques Ko). */
export const ROBOTS_TEXTE_MAX = 50_000;
const LIGNES_DIFF_MAX = 10;
const CHEMINS_CITES_MAX = 5;

export const robotsDiffActif = (
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean => env["SEO_ROBOTS_DIFF_ENABLED"] === "true";

export interface RegleRobots {
  readonly type: "allow" | "disallow";
  readonly motif: string;
}
export interface GroupeRobots {
  readonly agents: ReadonlyArray<string>;
  readonly regles: ReadonlyArray<RegleRobots>;
}

/** Groupes `User-agent` du fichier. Les lignes inconnues (Sitemap, Crawl-delay) sont ignorées. */
export function parserRobots(texte: string): GroupeRobots[] {
  const groupes: Array<{ agents: string[]; regles: RegleRobots[] }> = [];
  let courant: { agents: string[]; regles: RegleRobots[] } | null = null;
  let enTete = false;
  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.split("#")[0]!.trim();
    if (!ligne) continue;
    const i = ligne.indexOf(":");
    if (i < 0) continue;
    const champ = ligne.slice(0, i).trim().toLowerCase();
    const valeur = ligne.slice(i + 1).trim();
    if (champ === "user-agent") {
      if (!courant || !enTete) {
        courant = { agents: [], regles: [] };
        groupes.push(courant);
      }
      courant.agents.push(valeur.toLowerCase());
      enTete = true;
    } else if (champ === "allow" || champ === "disallow") {
      enTete = false;
      if (courant && valeur !== "") courant.regles.push({ type: champ, motif: valeur });
    } else {
      enTete = false;
    }
  }
  return groupes;
}

function correspond(motif: string, chemin: string): boolean {
  const ancre = motif.endsWith("$");
  const corps = ancre ? motif.slice(0, -1) : motif;
  const re = new RegExp(
    "^" +
      corps
        .split("*")
        .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
        .join(".*") +
      (ancre ? "$" : ""),
  );
  return re.test(chemin);
}

/** Vrai si `agent` peut explorer `chemin` (RFC 9309 : groupe le plus précis, motif le plus long, Allow à égalité). */
export function cheminAutorise(
  groupes: ReadonlyArray<GroupeRobots>,
  agent: string,
  chemin: string,
): boolean {
  const a = agent.toLowerCase();
  const propres = groupes.filter((g) => g.agents.includes(a));
  const retenus = propres.length > 0 ? propres : groupes.filter((g) => g.agents.includes("*"));
  let meilleure: RegleRobots | null = null;
  for (const g of retenus) {
    for (const r of g.regles) {
      if (!correspond(r.motif, chemin)) continue;
      if (
        !meilleure ||
        r.motif.length > meilleure.motif.length ||
        (r.motif.length === meilleure.motif.length && r.type === "allow")
      ) {
        meilleure = r;
      }
    }
  }
  return !meilleure || meilleure.type === "allow";
}

/** Règles normalisées « agent|type|motif », triées : base de la comparaison jour sur jour. */
export function reglesNormalisees(texte: string): string[] {
  const sortie = new Set<string>();
  for (const g of parserRobots(texte)) {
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

export async function lireRobotsTxt(
  fetcher: Fetcher,
  hote = HOTE_PAR_DEFAUT,
): Promise<LectureRobots> {
  const r = await requeteBornee(fetcher, `https://${hote}/robots.txt`);
  if (!r.ok) return { etat: "illisible", motif: r.motif === "delai" ? "délai dépassé" : "réseau" };
  if (!r.res.ok) return { etat: "illisible", motif: `réponse ${r.res.status}` };
  const texte = (await texteBorne(r.res, ROBOTS_TEXTE_MAX)).trim();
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
        return x.hostname === HOTE_PAR_DEFAUT ? [x.pathname] : [];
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
