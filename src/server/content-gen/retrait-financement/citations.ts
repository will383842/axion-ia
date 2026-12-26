/**
 * Retrait des mentions de financement — CITATIONS à détacher d'UN article (pur, sans base de données).
 * Même modèle que `etiquettes.ts` ; la liste versionnée est `citations.json`.
 *
 * Retirer la source du corps ne suffit pas : dès qu'un article a des citations en base, la page et les
 * données structurées les affichent à la place de la section « Sources » du corps.
 *
 * Dans une proposition, chaque lien à retirer est un champ virtuel `citation:<id>` : avant = toutes les
 * colonnes de la ligne `ContentCitation`, après = `null`. Seul ce LIEN est retiré (`articleId` vidé,
 * ligne conservée) : la référence externe (`ExternalReference`) n'est jamais modifiée.
 */
import { type Champs, type Proposition, empreinte } from "./plan";

/**
 * Slug français de l'article → id de sa traduction française (pour que `--only` sache que la ligne est
 * visée même si l'article a disparu) et sources, par identifiant ou titre EXACT.
 */
export type ListeCitations = Record<string, { traductionFr: string; sources: string[] }>;

/** Toutes les colonnes d'une ligne `ContentCitation` (date en texte ISO : la sauvegarde est du JSON). */
export interface LienCitation {
  id: string;
  articleId: string | null;
  jobId: string | null;
  externalReferenceId: string;
  citationContext: string;
  anchorText: string;
  createdAt: string;
}

export interface Source {
  id: string;
  titre: string;
}

export interface ArticleCite {
  id: string;
  translations: { id: string; locale: string; slug: string }[];
  citations: LienCitation[];
}

export interface EtatCitation {
  slug: string;
  articleId: string | null;
  traductionFrId: string;
  source: string;
  etat:
    | "a-detacher"
    | "deja-detachee"
    | "source-introuvable"
    | "plusieurs-citations"
    | "article-introuvable";
  /** Le lien à retirer (`a-detacher` seulement). */
  lien: LienCitation | null;
}

const PREFIXE = "citation:";

const normaliser = (s: string): string => s.normalize("NFC").trim();

export const estChampCitation = (champ: string): boolean => champ.startsWith(PREFIXE);

/** Ordre de clés fixe : l'empreinte d'une valeur dépend de l'ordre. */
function colonnes(l: LienCitation): LienCitation {
  return {
    id: l.id,
    articleId: l.articleId,
    jobId: l.jobId,
    externalReferenceId: l.externalReferenceId,
    citationContext: l.citationContext,
    anchorText: l.anchorText,
    createdAt: l.createdAt,
  };
}

export function etatDesCitations(
  liste: ListeCitations,
  articles: readonly ArticleCite[],
  /** Références externes en base portant un des identifiants ou titres listés. */
  references: readonly Source[],
  only: ReadonlySet<string> | null,
): EtatCitation[] {
  const etats: EtatCitation[] = [];
  for (const [slug, { traductionFr, sources }] of Object.entries(liste)) {
    const a = articles.find((x) =>
      x.translations.some((t) => t.locale === "fr" && t.slug === slug && t.id === traductionFr),
    );
    if (only && !only.has(traductionFr) && !(a && only.has(a.id))) continue;
    for (const source of sources) {
      const base = { slug, traductionFrId: traductionFr, source, lien: null };
      if (!a) {
        etats.push({ ...base, articleId: null, etat: "article-introuvable" });
        continue;
      }
      const refs = new Set(
        references
          .filter((r) => r.id === source || normaliser(r.titre) === normaliser(source))
          .map((r) => r.id),
      );
      const liens = a.citations.filter((c) => refs.has(c.externalReferenceId));
      if (refs.size === 0) etats.push({ ...base, articleId: a.id, etat: "source-introuvable" });
      else if (liens.length === 0) etats.push({ ...base, articleId: a.id, etat: "deja-detachee" });
      else if (liens.length > 1)
        etats.push({ ...base, articleId: a.id, etat: "plusieurs-citations" });
      else etats.push({ ...base, articleId: a.id, etat: "a-detacher", lien: colonnes(liens[0]!) });
    }
  }
  return etats;
}

const LIBELLES: Record<EtatCitation["etat"], string> = {
  "a-detacher": "à détacher",
  "deja-detachee": "déjà détachée",
  "source-introuvable": "source introuvable",
  "plusieurs-citations": "plusieurs citations correspondent",
  "article-introuvable": "article introuvable",
};

export const ligneCitation = (e: EtatCitation): string =>
  `${e.slug} · article ${e.articleId ?? "(aucun)"} · traduction FR ${e.traductionFrId} · « ${e.source} » : ${LIBELLES[e.etat]}${e.lien ? ` (citation ${e.lien.id})` : ""}`;

/** Motif de refus d'`--apply` (rien n'est écrit), ou `null`. */
export function refusCitations(etats: readonly EtatCitation[]): string | null {
  const refus = etats.filter((e) => e.etat !== "a-detacher" && e.etat !== "deja-detachee");
  if (refus.length === 0) return null;
  return `--apply REFUSÉ, citation à vérifier : ${refus.map(ligneCitation).join(" ; ")}`;
}

/** Ajoute à la proposition d'un article (ou en crée une) les citations à détacher. */
export function ajouterCitations(
  p: Proposition | null,
  articleId: string,
  etats: readonly EtatCitation[],
): Proposition | null {
  const liens = etats.flatMap((e) => (e.articleId === articleId && e.lien ? [e.lien] : []));
  if (liens.length === 0) return p;
  const base: Proposition = p ?? {
    cle: `article:${articleId}`,
    table: "article",
    id: articleId,
    avant: {},
    apres: {},
    ambigus: [],
    conserves: [],
  };
  const avant = { ...base.avant };
  const apres = { ...base.apres };
  const surcharges = new Set(base.surcharges ?? []);
  for (const l of liens) {
    const champ = `${PREFIXE}${l.id}`;
    avant[champ] = l;
    apres[champ] = null;
    // Un article déjà traité n'écrit que ses `surcharges` : le détachement doit en être.
    surcharges.add(champ);
  }
  return { ...base, avant, apres, surcharges: [...surcharges] };
}

/** Ligne lue : une clé `citation:<id>` par citation liée (absente = détachée). */
export function avecCitations(ligne: Champs, liens: readonly LienCitation[]): Champs {
  const sortie: Champs = { ...ligne };
  for (const l of liens) sortie[`${PREFIXE}${l.id}`] = colonnes(l);
  return sortie;
}

/** Sépare, avant écriture, les autres champs des citations à retirer ou à recréer. */
export function separerCitations(champs: Champs): {
  reste: Champs;
  detacher: string[];
  rattacher: LienCitation[];
} {
  const reste: Champs = {};
  const detacher: string[] = [];
  const rattacher: LienCitation[] = [];
  for (const [champ, v] of Object.entries(champs)) {
    if (!estChampCitation(champ)) reste[champ] = v;
    else if (v === null) detacher.push(champ.slice(PREFIXE.length));
    else rattacher.push(colonnes(v as LienCitation));
  }
  return { reste, detacher, rattacher };
}

/** Restauration sans doublon : rien si la même source est déjà citée par l'article. */
export function citationsACreer(
  rattacher: readonly LienCitation[],
  existantes: readonly { externalReferenceId: string }[],
): LienCitation[] {
  const citees = new Set(existantes.map((x) => x.externalReferenceId));
  return rattacher.filter((l) => !citees.has(l.externalReferenceId));
}

/** Empreinte du plan, états des citations compris. Liste vide : empreinte inchangée. */
export function empreinteAvecCitations(sha: string, etats: readonly EtatCitation[]): string {
  if (etats.length === 0) return sha;
  const tries = etats
    .map((e) => [e.slug, e.source, e.etat, e.articleId, e.lien?.id ?? null])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return empreinte({ plan: sha, citations: tries });
}

/** Section du rapport. Vide sans ligne retenue. */
export function sectionCitations(etats: readonly EtatCitation[]): string[] {
  if (etats.length === 0) return [];
  return [
    "",
    "## Citations (article · source : état)",
    "",
    ...etats.map((e) => `- ${ligneCitation(e)}`),
  ];
}
