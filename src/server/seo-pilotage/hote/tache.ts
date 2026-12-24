/**
 * Tâche quotidienne `hote` (lot 25) : robots.txt servi en production, DNS, TLS, HEAD `/fr`,
 * redirections d'hôte et propriété Search Console. ÉTEINTE PAR DÉFAUT : sans `HOTE_ENABLED="true"`
 * exact, elle saute avant toute lecture. Lecture seule ; aucune migration.
 * Un écart rend « ecart » ; une source illisible (réseau, DNS, jeton) rend « indisponible », jamais « ok ».
 * Instantané dans `ContentGenConfig` (clé `seo:hote`). Journaux : des états fixes seulement,
 * jamais de chemin, d'URL ni de contenu de fichier.
 */
import { enregistrerPoint, resumerHote } from "../series/ecrire";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { verifierConnexion, type EtatConnexion } from "./connexion";
import { verifierDns, type EtatDns } from "./dns";
import { releverDomaine, type DepsDomaine, type EtatDomaine } from "./domaine";
import { lirePropriete, type EtatPropriete } from "./propriete";
import { verifierRedirections, type ResultatRedirections } from "./redirections";
import {
  agentsBloques,
  analyserRobots,
  comparerRobots,
  serialiserRobots,
  TAILLE_MAX_ROBOTS_OCTETS,
} from "./robots-txt";
import { etapeSousDomaines, type DepsSousDomaines } from "./sous-domaines";

export const CLE_CONFIG_HOTE = "seo:hote";
export const HOTE_PAR_DEFAUT = "axion-ia.com";

export type EtatGlobal = "ok" | "ecart" | "indisponible";

export type EtatRobots =
  | {
      readonly etat: "ok";
      readonly octets: number;
      readonly sitemaps: number;
      /** Directives ajoutées hors `robots()` (ex. Cloudflare) : comptées, jamais recopiées. */
      readonly ajoutees: number;
    }
  | {
      readonly etat: "ecart";
      readonly motifs: ReadonlyArray<
        "statut" | "trop_gros" | "different" | "sitemap_non_200" | "robot_bloque"
      >;
      /** Noms de robots bloqués : liste fermée, jamais une valeur lue. */
      readonly robotsBloques: ReadonlyArray<string>;
    }
  | { readonly etat: "indisponible" };

export interface InstantaneHote {
  readonly leJour: string;
  readonly etat: EtatGlobal;
  readonly robots: EtatRobots;
  readonly dns: EtatDns;
  readonly connexion: EtatConnexion;
  readonly redirections: ResultatRedirections;
  readonly propriete: EtatPropriete;
  /** R7 ; absent d'un instantané ancien. */
  readonly domaine?: EtatDomaine;
}

export interface DepsHote {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
  /** Texte du robots.txt de `robots()` ; défaut : la vraie route. */
  readonly attendu?: () => Promise<string>;
  readonly fetchImpl?: typeof fetch;
  readonly dns?: Parameters<typeof verifierDns>[1];
  readonly connexion?: Parameters<typeof verifierConnexion>[1];
  readonly redirection?: Parameters<typeof verifierRedirections>[1];
  readonly domaine?: DepsDomaine;
  readonly sousDomaines?: Pick<DepsSousDomaines, "resoudre">;
}

export type IssueHote =
  | { readonly issue: "saute"; readonly motif: "eteint" }
  | { readonly issue: "fait"; readonly etat: EtatGlobal };

export function hoteActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["HOTE_ENABLED"] === "true";
}

async function attenduReel(): Promise<string> {
  const { default: robots } = await import("../adaptateur/axion-app-robots");
  return serialiserRobots(robots() as Parameters<typeof serialiserRobots>[0]);
}

async function verifierRobots(hote: string, attendu: string, f: typeof fetch): Promise<EtatRobots> {
  let texte: string;
  let statut: number;
  try {
    const r = await f(`https://${hote}/robots.txt`, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    statut = r.status;
    texte = statut === 200 ? await r.text() : "";
  } catch {
    return { etat: "indisponible" };
  }
  const motifs: Array<"statut" | "trop_gros" | "different" | "sitemap_non_200" | "robot_bloque"> =
    [];
  if (statut !== 200) return { etat: "ecart", motifs: ["statut"], robotsBloques: [] };
  const octets = Buffer.byteLength(texte, "utf8");
  if (octets >= TAILLE_MAX_ROBOTS_OCTETS) motifs.push("trop_gros");
  const cmp = comparerRobots(texte, attendu);
  if (cmp.manquantes.length > 0) motifs.push("different");
  const { sitemaps } = analyserRobots(texte);
  for (const s of sitemaps) {
    try {
      const u = new URL(s);
      const r = await f(u.toString(), {
        method: "HEAD",
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      });
      if (r.status !== 200) {
        motifs.push("sitemap_non_200");
        break;
      }
    } catch {
      // Un sitemap illisible n'est pas un écart prouvé : on ne conclut pas.
      return motifs.length > 0
        ? { etat: "ecart", motifs, robotsBloques: agentsBloques(texte) }
        : { etat: "indisponible" };
    }
  }
  const bloques = agentsBloques(texte);
  if (bloques.length > 0) motifs.push("robot_bloque");
  if (motifs.length > 0) return { etat: "ecart", motifs, robotsBloques: bloques };
  return { etat: "ok", octets, sitemaps: sitemaps.length, ajoutees: cmp.ajoutees.length };
}

export function etatGlobal(i: Omit<InstantaneHote, "leJour" | "etat">): EtatGlobal {
  const etats = [
    i.robots.etat,
    i.dns.etat,
    i.connexion.etat,
    i.redirections.httpVersHttps.etat,
    i.redirections.wwwVersApex.etat,
    i.redirections.httpWwwVersApex?.etat ?? "ok",
    i.propriete.etat,
    i.domaine?.etat ?? "ok",
  ];
  if (etats.includes("ecart")) return "ecart";
  if (etats.includes("indisponible")) return "indisponible";
  return "ok";
}

export async function tacheHote(deps: DepsHote): Promise<IssueHote> {
  const env = deps.env ?? process.env;
  if (!hoteActif(env)) return { issue: "saute", motif: "eteint" };
  const hote = env["HOTE_SEO_HOTE"] || HOTE_PAR_DEFAUT;
  const f = deps.fetchImpl ?? fetch;
  const maintenant = deps.maintenant?.() ?? new Date();
  // Relevé précédent du domaine (relu chaque semaine) ; illisible = on relit.
  let precedent: EtatDomaine | null = null;
  try {
    const l = await deps.prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_HOTE } });
    precedent = (l?.value as unknown as Partial<InstantaneHote> | null)?.domaine ?? null;
  } catch {
    precedent = null;
  }
  let attendu: string | null = null;
  try {
    attendu = await (deps.attendu ?? attenduReel)();
  } catch {
    attendu = null;
  }
  const [robots, dns, connexion, redirections, propriete, domaine] = await Promise.all([
    attendu === null
      ? Promise.resolve<EtatRobots>({ etat: "indisponible" })
      : verifierRobots(hote, attendu, f),
    verifierDns(hote, deps.dns),
    verifierConnexion(hote, deps.connexion),
    verifierRedirections(hote, deps.redirection),
    lirePropriete({ env, ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}) }),
    releverDomaine(hote, precedent, maintenant, {
      ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
      ...deps.domaine,
    }),
  ]);
  const corps = { robots, dns, connexion, redirections, propriete, domaine };
  const etat = etatGlobal(corps);
  const instantane: InstantaneHote = {
    leJour: maintenant.toISOString().slice(0, 10),
    etat,
    ...corps,
  };
  const json = JSON.parse(JSON.stringify(instantane)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_HOTE },
    update: { value: json },
    create: {
      key: CLE_CONFIG_HOTE,
      value: json,
      description: "Instantané de l'hôte : robots.txt, DNS, TLS, redirections, propriété (lot 25)",
    },
  });
  await enregistrerPoint(deps.prisma, "hote", resumerHote(instantane), maintenant, env);
  // R17 : relevé mensuel, gardé à part ; sa panne ne change pas l'état de l'hôte et ne se dit pas.
  // Interrupteur propre, ÉTEINT par défaut : `HOTE_ENABLED` déjà allumé ne doit pas le déclencher.
  if (env["HOTE_SOUS_DOMAINES_ENABLED"] !== "true") return { issue: "fait", etat };
  await etapeSousDomaines(hote, {
    prisma: deps.prisma,
    env,
    maintenant,
    ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
    ...deps.sousDomaines,
  }).catch(() => undefined);
  return { issue: "fait", etat };
}
