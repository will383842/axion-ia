/**
 * Rapports « Améliorations » de la Search Console (O9-r) : LECTURE SEULE, aucun appel à Google.
 *
 * L'API Search Console n'expose PAS ces rapports. Ce qu'elle permet : le `richResultsResult` de
 * l'inspection d'URL, déjà gardé en base (`gsc_inspections`). La vue est donc partielle (pages
 * inspectées seulement) : un type jamais vu veut dire « à lire dans la Search Console », pas zéro.
 * Fiche à la main : `docs/runbooks/R39-rapports-ameliorations-search-console.md`.
 *
 * ÉTEINT PAR DÉFAUT : sans `SEO_AMELIORATIONS_ENABLED="true"` exact, rien n'est lu.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

interface Suivi {
  readonly id: string;
  readonly libelle: string;
  /** Ce qu'on s'attend à voir, en clair. */
  readonly attendu: string;
  /** Reconnaît le nom de type rendu par Google (tolérant : la liste officielle n'est pas figée). */
  readonly motif: RegExp;
}

const SUIVIS: ReadonlyArray<Suivi> = [
  {
    id: "fil-ariane",
    libelle: "Fil d'Ariane",
    attendu: "présent sur les pages intérieures",
    motif: /breadcrumb|ariane/i,
  },
  {
    id: "faq",
    libelle: "FAQ",
    attendu: "résultat retiré par Google : rien à attendre",
    motif: /faq/i,
  },
  {
    id: "questions-reponses",
    libelle: "Questions et réponses",
    attendu: "aucun : le site n'est pas un forum",
    motif: /q\s*(&|and|_)\s*a\b|qapage/i,
  },
  { id: "extraits-avis", libelle: "Extraits d'avis", attendu: "à vérifier", motif: /review/i },
  { id: "offres-emploi", libelle: "Offres d'emploi", attendu: "pages carrières", motif: /job/i },
  { id: "profil", libelle: "Page de profil", attendu: "pages auteur", motif: /profile/i },
  {
    id: "metadonnees-image",
    libelle: "Métadonnées d'image",
    attendu: "galerie (souvent absent de l'inspection)",
    motif: /image/i,
  },
  { id: "videos", libelle: "Vidéos", attendu: "pages avec vidéo", motif: /video/i },
  { id: "evenements", libelle: "Événements", attendu: "à vérifier", motif: /event/i },
  { id: "cours", libelle: "Cours", attendu: "pages formation", motif: /course/i },
];

export interface CompteRapport {
  readonly pages: number;
  readonly pagesEnErreur: number;
  readonly pagesAvecAvertissement: number;
}
export interface LigneRapport extends CompteRapport {
  readonly id: string;
  readonly libelle: string;
  readonly attendu: string;
  /** Messages de Google les plus fréquents (erreurs d'abord), 3 au plus. */
  readonly messages: string[];
}

export type AmeliorationsEcran =
  | { readonly etat: "eteint" }
  | { readonly etat: "indisponible" }
  | {
      readonly etat: "ok";
      readonly pagesInspectees: number;
      readonly pagesAvecResultat: number;
      /** Résumés coupés à 8 Ko : leurs erreurs peuvent manquer. */
      readonly pagesTronquees: number;
      readonly rapports: LigneRapport[];
      readonly autresTypes: (CompteRapport & { readonly type: string })[];
    };

/** Même borne que l'onglet Indexation : un garde-fou, pas un échantillon. */
const LIMITE_LIGNES = 200_000;
const MESSAGES = 3;

interface Cumul {
  pages: number;
  pagesEnErreur: number;
  pagesAvecAvertissement: number;
  erreurs: Map<string, number>;
  avertissements: Map<string, number>;
}

const listes = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

export async function lireAmeliorations(o: {
  readonly prisma: Pick<PrismaClient, "gscInspection">;
  readonly env?: Readonly<Record<string, string | undefined>>;
}): Promise<AmeliorationsEcran> {
  const env = o.env ?? process.env;
  if (env["SEO_AMELIORATIONS_ENABLED"] !== "true") return { etat: "eteint" };
  let lignes: ReadonlyArray<{ richResultsResult: unknown }>;
  try {
    lignes = await o.prisma.gscInspection.findMany({
      orderBy: [{ chemin: "asc" }, { inspecteLe: "desc" }],
      distinct: ["chemin"],
      take: LIMITE_LIGNES,
      select: { richResultsResult: true },
    });
  } catch {
    return { etat: "indisponible" };
  }
  if (lignes.length === 0) return { etat: "indisponible" };

  const parType = new Map<string, Cumul>();
  let pagesAvecResultat = 0;
  let pagesTronquees = 0;
  for (const l of lignes) {
    const r = l.richResultsResult as {
      types?: unknown;
      erreurs?: unknown;
      avertissements?: unknown;
      tronque?: unknown;
    } | null;
    if (!r || !Array.isArray(r.types)) continue;
    pagesAvecResultat++;
    if (r.tronque === true) pagesTronquees++;
    const erreurs = listes(r.erreurs);
    const avertissements = listes(r.avertissements);
    for (const type of listes(r.types)) {
      const c = parType.get(type) ?? {
        pages: 0,
        pagesEnErreur: 0,
        pagesAvecAvertissement: 0,
        erreurs: new Map<string, number>(),
        avertissements: new Map<string, number>(),
      };
      c.pages++;
      const prefixe = `${type} :`;
      const siennes = (liste: string[], vers: Map<string, number>) => {
        const m = new Set(liste.filter((x) => x.startsWith(prefixe)));
        for (const x of m) vers.set(x, (vers.get(x) ?? 0) + 1);
        return m.size > 0;
      };
      if (siennes(erreurs, c.erreurs)) c.pagesEnErreur++;
      if (siennes(avertissements, c.avertissements)) c.pagesAvecAvertissement++;
      parType.set(type, c);
    }
  }

  const frequents = (m: Map<string, number>) =>
    [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([x]) => x);
  const reconnus = new Set<string>();
  const rapports = SUIVIS.map((s): LigneRapport => {
    const miens = [...parType].filter(([type]) => s.motif.test(type));
    let pages = 0;
    let pagesEnErreur = 0;
    let pagesAvecAvertissement = 0;
    const messages: string[] = [];
    for (const [type, c] of miens) {
      reconnus.add(type);
      pages += c.pages;
      pagesEnErreur += c.pagesEnErreur;
      pagesAvecAvertissement += c.pagesAvecAvertissement;
      messages.push(...frequents(c.erreurs), ...frequents(c.avertissements));
    }
    return {
      id: s.id,
      libelle: s.libelle,
      attendu: s.attendu,
      pages,
      pagesEnErreur,
      pagesAvecAvertissement,
      messages: messages.slice(0, MESSAGES),
    };
  });
  const autresTypes = [...parType]
    .filter(([type]) => !reconnus.has(type))
    .map(([type, c]) => ({
      type,
      pages: c.pages,
      pagesEnErreur: c.pagesEnErreur,
      pagesAvecAvertissement: c.pagesAvecAvertissement,
    }))
    .sort((a, b) => b.pagesEnErreur - a.pagesEnErreur || b.pages - a.pages)
    .slice(0, 20);

  return {
    etat: "ok",
    pagesInspectees: lignes.length,
    pagesAvecResultat,
    pagesTronquees,
    rapports,
    autresTypes,
  };
}
