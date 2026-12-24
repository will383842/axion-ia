/**
 * P-bing-5, relevé élargi : état de la clé, tendance des liens entrants (`GetLinkCounts`) chaque
 * jour ; réglages et méthodes page × requête une fois par mois. ÉTEINT par défaut
 * (`BING_RELEVE_ELARGI_ENABLED="true"` exact), sous la tâche `bing-releve-jour`.
 *
 * En base : des compteurs (`SeoMotifJour`) et, pour le mois, des empreintes et des comptes
 * (`seo:bing-mensuel`). Jamais une URL, une requête ni un courriel (`GetSiteRoles` en rend).
 */
import { createHash } from "node:crypto";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { SOURCE_RELEVE_JOUR } from "./releve";

export const CLE_MENSUEL_BING = "seo:bing-mensuel";
/** Réglages : tout changement d'un mois à l'autre alerte. */
export const REGLAGES_BING = [
  "GetCrawlSettings",
  "GetBlockedUrls",
  "GetQueryParameters",
  "GetSiteRoles",
  "GetCountryRegionSettings",
  "GetChildrenUrlInfo",
] as const;
export type ReglageBing = (typeof REGLAGES_BING)[number];
export const METHODES_PAGE_REQUETE = [
  "GetPageQueryStats",
  "GetQueryPageStats",
  "GetQueryPageDetailStats",
  "GetQueryTrafficStats",
] as const;
export type MethodePageRequete = (typeof METHODES_PAGE_REQUETE)[number];
/** `GetChildrenUrlInfo` décrit l'exploration du jour : relevé, mais jamais une alerte de réglage. */
const SANS_ALERTE: ReadonlySet<string> = new Set(["GetChildrenUrlInfo"]);
const ECHANTILLON = 5;

export interface LecturesBingElargies {
  readonly etatCle: () => Promise<"ok" | "refusee" | null>;
  readonly liens: () => Promise<ReadonlyArray<{ readonly liens: number }> | null>;
  readonly reglage: (methode: ReglageBing) => Promise<unknown>;
  /** Requêtes les plus vues : gardées en mémoire seulement, jamais écrites. */
  readonly requetes: () => Promise<ReadonlyArray<string> | null>;
  readonly pageRequete: (
    methode: MethodePageRequete,
    p: { readonly page: string; readonly query: string },
  ) => Promise<ReadonlyArray<unknown> | null>;
}

export interface InstantaneMensuelBing {
  readonly mois: string;
  readonly empreintes: Readonly<Record<string, string>>;
  readonly comptes: Readonly<Record<string, number>>;
  readonly changements: ReadonlyArray<string>;
  /** Réglages pas encore lus ce mois-ci : relus au passage suivant. */
  readonly manquants?: ReadonlyArray<string>;
}

export function bingElargiActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["BING_RELEVE_ELARGI_ENABLED"] === "true";
}

/** JSON à ordre stable : ni l'ordre des clés ni celui des listes ne fait un « changement ». */
function canonique(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonique).sort().join(",")}]`;
  if (v !== null && typeof v === "object") {
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonique((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

export async function tacheBingElargi(deps: {
  readonly prisma: Pick<PrismaClient, "seoMotifJour" | "contentGenConfig">;
  readonly lire: LecturesBingElargies;
  /** Adresses absolues les plus vues (relevé hebdomadaire). */
  readonly pages: ReadonlyArray<string>;
  readonly maintenant?: Date;
}): Promise<void> {
  if (!bingElargiActif()) return;
  const t = deps.maintenant ?? new Date();
  const date = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
  const compter = async (motif: string, nombre: number) => {
    const cle = { date, source: SOURCE_RELEVE_JOUR, motif, famille: "" };
    await deps.prisma.seoMotifJour.upsert({
      where: { date_source_motif_famille: cle },
      create: { ...cle, nombre },
      update: { nombre },
    });
  };

  const etat = await deps.lire.etatCle();
  if (etat === null) return;
  await compter("cle_refusee", etat === "refusee" ? 1 : 0);
  if (etat === "refusee") return;

  const liens = await deps.lire.liens();
  if (liens) {
    await compter(
      "liens_entrants",
      liens.reduce((s, l) => s + l.liens, 0),
    );
    await compter("pages_liees", liens.length);
  }

  const mois = date.toISOString().slice(0, 7);
  const ligne = await deps.prisma.contentGenConfig.findUnique({ where: { key: CLE_MENSUEL_BING } });
  const avant = (ligne?.value ?? null) as unknown as InstantaneMensuelBing | null;
  const reprise = avant?.mois === mois ? avant : null;
  if (reprise && !reprise.manquants?.length) return;
  const aLire = reprise
    ? REGLAGES_BING.filter((m) => reprise.manquants?.includes(m))
    : REGLAGES_BING;

  const empreintes: Record<string, string> = { ...(avant?.empreintes ?? {}) };
  const comptes: Record<string, number> = { ...(reprise?.comptes ?? {}) };
  const changements: string[] = [...(reprise?.changements ?? [])];
  const manquants: string[] = [];
  let lues = 0;
  for (const m of aLire) {
    const v = await deps.lire.reglage(m);
    // Lecture indisponible : l'ancienne empreinte reste, aucun faux changement.
    if (v === null || v === undefined) {
      manquants.push(m);
      continue;
    }
    lues++;
    const h = createHash("sha256").update(canonique(v)).digest("hex").slice(0, 32);
    if (!SANS_ALERTE.has(m) && empreintes[m] && empreintes[m] !== h) changements.push(m);
    empreintes[m] = h;
    if (Array.isArray(v)) comptes[m] = v.length;
  }

  // Méthodes page × requête : au premier passage du mois seulement.
  if (!reprise) {
    const requetes = ((await deps.lire.requetes()) ?? []).slice(0, ECHANTILLON);
    const pages = deps.pages.slice(0, ECHANTILLON);
    for (const m of METHODES_PAGE_REQUETE) {
      for (let i = 0; i < ECHANTILLON; i++) {
        const page = pages[i] ?? "";
        const query = requetes[i] ?? "";
        if (m === "GetPageQueryStats" ? !page : !query) continue;
        if (m === "GetQueryPageDetailStats" && !page) continue;
        const r = await deps.lire.pageRequete(m, { page, query });
        if (r === null) break;
        lues++;
        comptes[m] = (comptes[m] ?? 0) + r.length;
      }
    }
  }
  if (lues === 0) return;

  const value = { mois, empreintes, comptes, changements, manquants };
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_MENSUEL_BING },
    update: { value },
    create: {
      key: CLE_MENSUEL_BING,
      value,
      description: "Relevé Bing du mois : empreintes des réglages et comptes (P-bing-5)",
    },
  });
}
