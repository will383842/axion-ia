/**
 * Retrait des mentions de financement — ÉTIQUETTES à détacher d'articles (pur, sans base de données).
 *
 * La liste versionnée est `etiquettes.json` (slug français de l'article → noms français d'étiquettes).
 * Elle vit sous `src/` et non à côté des overrides : l'image du worker embarque `src/`, pas `scripts/`,
 * et le workflow n'y copie que le script et le fichier d'overrides.
 *
 * Dans une proposition, chaque lien à retirer est un champ virtuel `etiquette:<tagId>` :
 * avant = `{ id, nom }`, après = `null`. Il suit donc la même sauvegarde, la même empreinte et la même
 * restauration que les textes. Seul le LIEN article ↔ étiquette est retiré, jamais l'étiquette.
 */
import { type Champs, type Proposition, empreinte } from "./plan";

/** Slug français de l'article → noms français des étiquettes à détacher. */
export type ListeEtiquettes = Record<string, string[]>;

export interface Etiquette {
  id: string;
  nom: string;
}

export interface ArticleAvecEtiquettes {
  id: string;
  translations: { id: string; locale: string; slug: string }[];
  /** Étiquettes actuellement liées à l'article. */
  etiquettes: Etiquette[];
}

export interface EtatEtiquette {
  slug: string;
  /** `null` : aucun article n'a ce slug français. */
  articleId: string | null;
  /** Id de la traduction française (celle qui porte le slug). `null` : article introuvable. */
  traductionFrId: string | null;
  /** Nom tel qu'écrit dans la liste. */
  nom: string;
  etat: "a-detacher" | "deja-detachee" | "etiquette-introuvable" | "article-introuvable";
  /** Liens à retirer (plusieurs si des étiquettes distinctes portent le même nom). */
  liens: Etiquette[];
}

const PREFIXE = "etiquette:";

/** Comparaison EXACTE du nom : espaces de bord retirés, casse ignorée. Jamais de recherche partielle. */
const normaliser = (nom: string): string => nom.normalize("NFC").trim().toLowerCase();

export const estChampEtiquette = (champ: string): boolean => champ.startsWith(PREFIXE);

/**
 * `only` retient un article s'il contient son id ou l'id de sa traduction française. Un article
 * introuvable ne peut pas être visé par un id : il n'est signalé que sans `only`.
 */
export function etatDesEtiquettes(
  liste: ListeEtiquettes,
  articles: readonly ArticleAvecEtiquettes[],
  /** Noms français de TOUTES les étiquettes en base. */
  nomsExistants: readonly string[],
  only: ReadonlySet<string> | null,
): EtatEtiquette[] {
  const existants = new Set(nomsExistants.map(normaliser));
  const etats: EtatEtiquette[] = [];
  for (const [slug, noms] of Object.entries(liste)) {
    const trouves = articles.filter((a) =>
      a.translations.some((t) => t.locale === "fr" && t.slug === slug),
    );
    if (trouves.length === 0) {
      if (only) continue;
      for (const nom of noms)
        etats.push({
          slug,
          articleId: null,
          traductionFrId: null,
          nom,
          etat: "article-introuvable",
          liens: [],
        });
      continue;
    }
    for (const a of trouves) {
      const traductionFrId = a.translations.find((t) => t.locale === "fr" && t.slug === slug)!.id;
      if (only && !only.has(a.id) && !only.has(traductionFrId)) continue;
      for (const nom of noms) {
        const liens = a.etiquettes
          .filter((e) => normaliser(e.nom) === normaliser(nom))
          .map((e) => ({ id: e.id, nom: e.nom }))
          .sort((x, y) => x.id.localeCompare(y.id));
        const etat =
          liens.length > 0
            ? "a-detacher"
            : existants.has(normaliser(nom))
              ? "deja-detachee"
              : "etiquette-introuvable";
        etats.push({ slug, articleId: a.id, traductionFrId, nom, etat, liens });
      }
    }
  }
  return etats;
}

/** Ajoute à la proposition d'un article (ou en crée une) les liens à détacher. Sans lien : inchangée. */
export function ajouterDetachements(
  p: Proposition | null,
  articleId: string,
  etats: readonly EtatEtiquette[],
): Proposition | null {
  const liens = etats.filter((e) => e.articleId === articleId).flatMap((e) => e.liens);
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
    avant[champ] = { id: l.id, nom: l.nom };
    apres[champ] = null;
    // Un article déjà traité n'écrit que ses `surcharges` : le détachement doit en être.
    surcharges.add(champ);
  }
  return { ...base, avant, apres, surcharges: [...surcharges] };
}

/** Ligne lue : une clé `etiquette:<tagId>` par étiquette liée (absente = détachée). */
export function avecEtiquettes(ligne: Champs, etiquettes: readonly Etiquette[]): Champs {
  const sortie: Champs = { ...ligne };
  for (const e of etiquettes) sortie[`${PREFIXE}${e.id}`] = { id: e.id, nom: e.nom };
  return sortie;
}

/** Sépare, avant écriture, les colonnes de la ligne des liens à retirer ou à remettre. */
export function separerEtiquettes(champs: Champs): {
  colonnes: Champs;
  detacher: string[];
  rattacher: string[];
} {
  const colonnes: Champs = {};
  const detacher: string[] = [];
  const rattacher: string[] = [];
  for (const [champ, v] of Object.entries(champs)) {
    if (!estChampEtiquette(champ)) colonnes[champ] = v;
    else (v === null ? detacher : rattacher).push(champ.slice(PREFIXE.length));
  }
  return { colonnes, detacher, rattacher };
}

/**
 * Empreinte du plan, liste d'étiquettes comprise (états et liens). Liste vide : empreinte inchangée.
 */
export function empreinteAvecEtiquettes(sha: string, etats: readonly EtatEtiquette[]): string {
  if (etats.length === 0) return sha;
  const tries = etats
    .map((e) => [e.slug, e.nom, e.etat, e.articleId, e.liens.map((l) => l.id)])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return empreinte({ plan: sha, etiquettes: tries });
}

const LIBELLES: Record<EtatEtiquette["etat"], string> = {
  "a-detacher": "à détacher",
  "deja-detachee": "déjà détachée",
  "etiquette-introuvable": "étiquette introuvable",
  "article-introuvable": "article introuvable",
};

export const ligneEtiquette = (e: EtatEtiquette): string =>
  `${e.slug} · article ${e.articleId ?? "(aucun)"} · traduction FR ${e.traductionFrId ?? "(aucune)"} · « ${e.nom} » : ${LIBELLES[e.etat]}`;

/** Section du rapport. Vide sans liste. */
export function sectionEtiquettes(etats: readonly EtatEtiquette[]): string[] {
  if (etats.length === 0) return [];
  return [
    "",
    "## Étiquettes (article · étiquette : état)",
    "",
    ...etats.map((e) => `- ${ligneEtiquette(e)}`),
  ];
}
