/**
 * Remplacements EXACTS de phrases, hors du corps, dans des contenus déjà publiés (pur, sans base).
 *
 * La liste versionnée est `remplacements.json` : `{ table, slug, champ, avant, apres }`. `slug` est
 * toujours le slug FRANÇAIS de l'article (pour `faq` : celui de l'article parent). Elle vit sous `src/`
 * comme `citations.json` : l'image du worker embarque `src/`, pas `scripts/`.
 *
 * Une même phrase peut être rangée à plusieurs endroits : il y a une entrée par champ possible. Dans
 * chaque champ elle doit exister au plus une fois, et au moins un des champs de la liste doit la porter
 * (ou porter déjà la nouvelle) : sinon `--apply` est refusé. Seule l'apostrophe droite ou courbe est
 * tolérée. Le remplacement suit la sauvegarde, l'empreinte et la restauration ordinaires.
 */
import {
  compterOccurrences,
  decoderTexte,
  remplacerDansEncode,
  remplacerPassage,
} from "../publication/remplacer-hors-corps";
import { type Champs, type Proposition, type Table, empreinte } from "./plan";

export interface Remplacement {
  table: string;
  slug: string;
  champ: string;
  avant: string;
  apres: string;
}

/** Une ligne lue en base, rattachée au slug français de son article. */
export interface LigneLue {
  table: Table;
  id: string;
  slug: string;
  champs: Champs;
}

export type EtatDuChamp = "a-remplacer" | "deja-fait" | "absente" | "doublon" | "trop-long";

export interface EtatRemplacement {
  table: Table;
  id: string;
  slug: string;
  champ: string;
  avant: string;
  apres: string;
  etat: EtatDuChamp;
  /** La phrase y est, mais avec d'autres espaces (insécable) : `avant` est à corriger dans la liste. */
  autresEspaces: boolean;
  /** La ligne est-elle visée par `--only` (toujours vrai sans `--only`) ? */
  retenu: boolean;
}

export interface BilanRemplacements {
  etats: EtatRemplacement[];
  /** Motifs de refus d'`--apply`, pour les seules lignes visées. */
  refus: string[];
  /** Slugs de la liste sans article en base. */
  introuvables: string[];
  /** La phrase existe aussi dans un champ hors liste : signalé, jamais modifié. */
  ailleurs: string[];
}

export const BILAN_VIDE: BilanRemplacements = {
  etats: [],
  refus: [],
  introuvables: [],
  ailleurs: [],
};

/** Champs permis : jamais le corps (`body`, `bodyJson`, `bodyText`), le titre ni le slug. */
const CHAMPS_PERMIS: Record<string, readonly string[]> = {
  article: ["directAnswer", "keyTakeaway", "expertQuoteText", "faqJson"],
  article_translation: ["excerpt", "metaDescription"],
  faq: ["answerFr", "answerEn"],
};
/** Taille des colonnes bornées. */
const TAILLE_MAX: Record<string, number> = { metaDescription: 160 };

/** Refuse une liste mal écrite, avant toute lecture en base. */
export function validerListe(liste: readonly Remplacement[]): void {
  const vus = new Set<string>();
  for (const r of liste) {
    const nom = `${r.table}.${r.champ} (${r.slug})`;
    const refus = (motif: string) => new Error(`remplacements.json, ${nom} : ${motif}.`);
    if (!CHAMPS_PERMIS[r.table]?.includes(r.champ)) throw refus("champ non permis");
    if (!r.slug || !r.avant.trim() || !r.apres.trim()) throw refus("valeur vide");
    // Sinon un deuxième passage remplacerait encore.
    if (compterOccurrences(r.apres, r.avant) > 0) throw refus("« apres » contient « avant »");
    const cle = JSON.stringify([r.table, r.slug, r.champ, r.avant]);
    if (vus.has(cle)) throw refus("entrée en double");
    vus.add(cle);
  }
}

/** Les réponses des FAQ filles sont stockées en HTML : comparées une fois les entités décodées. */
const compter = (table: string, valeur: unknown, phrase: string): number =>
  valeur === null || valeur === undefined
    ? 0
    : compterOccurrences(
        table === "faq" && typeof valeur === "string" ? decoderTexte(valeur) : valeur,
        phrase,
      );

function remplacer(table: string, valeur: unknown, avant: string, apres: string): unknown {
  if (table === "faq" && typeof valeur === "string")
    return remplacerDansEncode(valeur, avant, apres, true);
  const r = remplacerPassage(valeur, avant, apres);
  return r.ok ? r.valeur : null;
}

const espacesSimples = (s: string): string => s.replace(/\s+/g, " ");
const texteBrut = (v: unknown): string =>
  v === null || v === undefined ? "" : decoderTexte(typeof v === "string" ? v : JSON.stringify(v));

function etatDuChamp(l: LigneLue, r: Remplacement): EtatDuChamp {
  const valeur = l.champs[r.champ];
  const n = compter(l.table, valeur, r.avant);
  if (n > 1) return "doublon";
  if (n === 0) return compter(l.table, valeur, r.apres) > 0 ? "deja-fait" : "absente";
  const max = TAILLE_MAX[r.champ];
  const nouvelle = remplacer(l.table, valeur, r.avant, r.apres);
  return max && typeof nouvelle === "string" && nouvelle.length > max ? "trop-long" : "a-remplacer";
}

export function etatDesRemplacements(
  liste: readonly Remplacement[],
  lignes: readonly LigneLue[],
  only: ReadonlySet<string> | null,
): BilanRemplacements {
  const etats: EtatRemplacement[] = [];
  const refus: string[] = [];
  const ailleurs = new Set<string>();
  const introuvables = new Set<string>();
  const groupes = new Map<string, Remplacement[]>();
  for (const r of liste) {
    const cle = JSON.stringify([r.slug, r.avant]);
    groupes.set(cle, [...(groupes.get(cle) ?? []), r]);
  }
  for (const entrees of groupes.values()) {
    const { slug, avant } = entrees[0]!;
    const duSlug = lignes.filter((l) => l.slug === slug);
    if (duSlug.length === 0) {
      if (!only) introuvables.add(slug);
      continue;
    }
    const duGroupe = entrees.flatMap((r) =>
      duSlug
        .filter((l) => l.table === r.table)
        .map((l): EtatRemplacement => {
          const etat = etatDuChamp(l, r);
          return {
            table: l.table,
            id: l.id,
            slug,
            champ: r.champ,
            avant: r.avant,
            apres: r.apres,
            etat,
            autresEspaces:
              etat === "absente" &&
              compterOccurrences(espacesSimples(texteBrut(l.champs[r.champ])), avant) > 0,
            retenu: !only || only.has(l.id),
          };
        }),
    );
    etats.push(...duGroupe);
    const vises = duSlug.some((l) => !only || only.has(l.id));
    if (!vises) continue;
    for (const e of duGroupe)
      if (e.retenu && (e.etat === "doublon" || e.etat === "trop-long"))
        refus.push(ligneRemplacement(e));
    if (!duGroupe.some((e) => e.etat !== "absente"))
      refus.push(`${slug} : phrase introuvable dans tous les champs de la liste : « ${avant} »`);
    for (const l of duSlug)
      for (const [champ, v] of Object.entries(l.champs))
        if (
          !entrees.some((r) => r.table === l.table && r.champ === champ) &&
          compterOccurrences(texteBrut(v), avant) > 0
        )
          ailleurs.add(`${l.table}:${l.id}.${champ} (${slug}) : « ${avant} »`);
  }
  return { etats, refus, introuvables: [...introuvables], ailleurs: [...ailleurs] };
}

/** Ajoute à la proposition d'une ligne (ou en crée une) les remplacements qui la visent. */
export function ajouterRemplacements(
  p: Proposition | null,
  cle: string,
  ligne: Champs,
  bilan: BilanRemplacements,
): Proposition | null {
  const visees = bilan.etats.filter(
    (e) => `${e.table}:${e.id}` === cle && e.retenu && e.etat === "a-remplacer",
  );
  if (visees.length === 0) return p;
  const { table, id } = visees[0]!;
  const base: Proposition = p ?? {
    cle,
    table,
    id,
    avant: {},
    apres: {},
    ambigus: [],
    conserves: [],
  };
  const avant = { ...base.avant };
  const apres = { ...base.apres };
  const ambigus = [...base.ambigus];
  const surcharges = new Set(base.surcharges ?? []);
  for (const { champ, avant: phrase, apres: nouvelle } of visees) {
    // Champ aussi réécrit par le retrait de financement : le remplacement s'applique par-dessus.
    const valeur = remplacer(table, champ in apres ? apres[champ] : ligne[champ], phrase, nouvelle);
    if (valeur === null) {
      ambigus.push(`${cle}.${champ} : remplacement exact impossible sur la valeur réécrite`);
      continue;
    }
    avant[champ] = ligne[champ];
    apres[champ] = valeur;
    // Un contenu déjà traité n'écrit que ses `surcharges` : le remplacement doit en être.
    surcharges.add(champ);
  }
  return { ...base, avant, apres, ambigus, surcharges: [...surcharges] };
}

/**
 * La proposition ne porte-t-elle QUE des remplacements de la liste ? Elle est alors sauvegardée comme
 * un override : le contenu ne doit pas passer pour « déjà traité » par le retrait de financement.
 */
export function seulementRemplacements(p: Proposition | null, bilan: BilanRemplacements): boolean {
  const champs = Object.keys(p?.apres ?? {});
  return (
    champs.length > 0 &&
    champs.every((c) =>
      bilan.etats.some(
        (e) => `${e.table}:${e.id}` === p!.cle && e.champ === c && e.etat === "a-remplacer",
      ),
    )
  );
}

/** Empreinte du plan, remplacements visés compris. Aucune ligne visée : empreinte inchangée. */
export function empreinteAvecRemplacements(sha: string, bilan: BilanRemplacements): string {
  const tries = bilan.etats
    .filter((e) => e.retenu)
    .map((e) => JSON.stringify([e.table, e.id, e.champ, e.avant, e.apres, e.etat]))
    .sort();
  return tries.length === 0 ? sha : empreinte({ plan: sha, remplacements: tries });
}

const LIBELLES: Record<EtatDuChamp, string> = {
  "a-remplacer": "à remplacer",
  "deja-fait": "déjà fait, rien à faire",
  absente: "phrase absente de ce champ",
  doublon: "phrase présente plusieurs fois, REFUS",
  "trop-long": "nouveau texte trop long pour la colonne, REFUS",
};

export const ligneRemplacement = (e: EtatRemplacement): string =>
  `${e.slug} · ${e.table} ${e.id} · ${e.champ} : ${LIBELLES[e.etat]}` +
  (e.autresEspaces
    ? " (elle y est avec d'autres espaces : corriger « avant » dans la liste)"
    : "") +
  (e.retenu ? "" : " (ligne hors --only)");

/** Lignes du journal et du rapport. Vide si la liste ne concerne aucun contenu visé. */
export function lignesRemplacements(b: BilanRemplacements): string[] {
  const slugs = new Set(b.etats.filter((e) => e.retenu).map((e) => e.slug));
  const vus = b.etats.filter(
    // Une FAQ fille sans la phrase est le cas normal : elle n'est pas listée.
    (e) => slugs.has(e.slug) && (e.table !== "faq" || e.etat !== "absente" || e.autresEspaces),
  );
  const ids = [...new Set(vus.filter((e) => e.etat === "a-remplacer").map((e) => e.id))];
  return [
    ...vus.map(ligneRemplacement),
    ...b.introuvables.map((s) => `${s} : aucun article français avec ce slug`),
    ...b.ailleurs.map((x) => `aussi présente hors liste, NON modifiée : ${x}`),
    ...b.refus.map((x) => `refus d'--apply : ${x}`),
    ...(ids.length > 0 ? [`ids de lignes à passer à only : ${ids.join(",")}`] : []),
  ];
}

export function sectionRemplacements(b: BilanRemplacements): string[] {
  const lignes = lignesRemplacements(b);
  return lignes.length === 0
    ? []
    : ["", "## Remplacements exacts", "", ...lignes.map((x) => `- ${x}`)];
}

/** Motif de refus d'`--apply` (rien n'est écrit), ou `null`. */
export const refusRemplacements = (b: BilanRemplacements): string | null =>
  b.refus.length === 0
    ? null
    : `--apply REFUSÉ, remplacement exact à vérifier : ${b.refus.join(" ; ")}`;
