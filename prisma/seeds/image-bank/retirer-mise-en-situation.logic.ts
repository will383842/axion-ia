/**
 * Logique du retrait de la mention « Mise en situation : » (sans base, sans service).
 * La boucle principale reçoit ses dépendances par injection : testable sans base.
 * `retirer-mise-en-situation.run.ts` assemble le tout.
 */

export const SLUGS_CONCERNES = [
  "axion-ia-williams-jullin-echange-atelier-ceramique",
  "axion-ia-williams-jullin-visite-atelier-industriel-tablette",
  "axion-ia-williams-jullin-discussion-atelier-bureau",
  "axion-ia-williams-jullin-presentation-ia-controle-qualite-industrie",
  "axion-ia-williams-jullin-reunion-dirigeant",
  "axion-ia-williams-jullin-plans-atelier-menuiserie",
  "axion-ia-williams-jullin-journee-ia-sante",
] as const;

/** Préfixe FR (les fiches sources n'ont pas de légende EN : aucun équivalent anglais à retirer). */
export const PREFIXE = /^\s*Mise en situation\s*:\s*/i;

export interface Options {
  ecrire: boolean;
}

export type ResultatLegende =
  { etat: "inchangee"; legende: string } | { etat: "retiree"; legende: string } | { etat: "vide" };

export function analyserArguments(argv: string[]): Options {
  const opts: Options = { ecrire: false };
  for (const a of argv) {
    if (a === "--ecrire") opts.ecrire = true;
    else throw new Error(`Argument inconnu : ${a}`);
  }
  return opts;
}

/** Retire le préfixe, remet une majuscule initiale. Idempotent. */
export function retirerPrefixe(legende: string): ResultatLegende {
  if (!PREFIXE.test(legende)) return { etat: "inchangee", legende };
  const reste = legende.replace(PREFIXE, "").trim();
  if (reste === "") return { etat: "vide" };
  return { etat: "retiree", legende: reste.charAt(0).toUpperCase() + reste.slice(1) };
}

/** Erreur réduite à nom, code et première ligne tronquée : jamais de requête ni de valeurs. */
export function nettoyerErreur(err: unknown): string {
  const e = err as { name?: unknown; code?: unknown; message?: unknown } | null;
  const nom = typeof e?.name === "string" ? e.name : "Error";
  const code = typeof e?.code === "string" ? e.code : "-";
  const brut = typeof e?.message === "string" ? e.message : "";
  const ligne = (brut.split("\n").find((l) => l.trim() !== "") ?? "").trim().slice(0, 200);
  return `${nom} code=${code} ${ligne}`.trim();
}

export function tronquer(texte: string | null | undefined, n = 40): string {
  const t = texte ?? "";
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

export type Langue = "fr" | "en";

export interface TraductionLue {
  languageCode: string;
  slug: string;
  caption: string | null;
}

export interface FicheLue {
  id: string;
  deletedAt: Date | null;
  isActive: boolean;
  translations: TraductionLue[];
}

export interface ModificationLegende {
  languageCode: Langue;
  caption: string;
}

export interface DependancesRetrait {
  /** Fiches portant ce slug (toutes, même retirées : la garde est dans la boucle). */
  lire: (slug: string) => Promise<FicheLue[]>;
  /** Écriture des légendes d'une fiche, en UNE transaction. */
  ecrire: (imageId: string, modifs: ModificationLegende[]) => Promise<void>;
  /** Relecture de la légende en base (vérification après écriture). */
  relire: (imageId: string, langue: Langue) => Promise<string | null>;
  /** Purge de cache en meilleur effort ; ne doit jamais lever. */
  purger: (etiquettes: string[]) => Promise<{ ok: boolean; raison?: string }>;
  afficher: (ligne: string) => void;
}

export interface BilanRetrait {
  echecs: number;
  ecrites: number;
}

/** Étiquettes de cache d'une langue, comme le service de la banque d'images. */
export function etiquettesCache(traductions: Array<{ langue: Langue; slug: string }>): string[] {
  const set = new Set<string>(["image-bank-sitemap"]);
  for (const t of traductions) {
    set.add(`image:${t.slug}`);
    set.add(`image-bank:${t.langue}`);
    set.add(`image-bank-gallery:${t.langue}`);
  }
  return [...set];
}

/**
 * Parcourt les slugs. Un échec sur une fiche n'empêche pas les suivantes.
 * Aucun texte de légende n'est affiché : seulement des longueurs et « identique/différent ».
 */
export async function retirerMentions(
  slugs: readonly string[],
  ecrire: boolean,
  d: DependancesRetrait,
): Promise<BilanRetrait> {
  let echecs = 0;
  let ecrites = 0;
  for (const slug of slugs) {
    try {
      const lignes = await d.lire(slug);
      const fiche = lignes[0];
      if (lignes.length !== 1 || !fiche) {
        d.afficher(`${slug} trouvée:non (${lignes.length} résultat) → signalée`);
        echecs++;
        continue;
      }
      if (fiche.deletedAt !== null || !fiche.isActive) {
        d.afficher(`${slug} image supprimée ou inactive → refusée, rien écrit`);
        echecs++;
        continue;
      }
      const modifs: ModificationLegende[] = [];
      const touchees: Array<{ langue: Langue; slug: string }> = [];
      for (const tr of fiche.translations) {
        if (tr.languageCode !== "fr" && tr.languageCode !== "en") continue;
        const langue: Langue = tr.languageCode;
        const avant = tr.caption ?? "";
        const r = retirerPrefixe(avant);
        if (r.etat === "inchangee") {
          d.afficher(`${slug} [${langue}] déjà sans préfixe (${avant.length} car.)`);
          continue;
        }
        if (r.etat === "vide") {
          d.afficher(`${slug} [${langue}] légende vide après retrait → rien écrit, signalée`);
          echecs++;
          continue;
        }
        d.afficher(`${slug} [${langue}] ${avant.length} car. → ${r.legende.length} car.`);
        modifs.push({ languageCode: langue, caption: r.legende });
        touchees.push({ langue, slug: tr.slug });
      }
      if (modifs.length === 0 || !ecrire) continue;

      await d.ecrire(fiche.id, modifs);
      for (const m of modifs) {
        const relue = await d.relire(fiche.id, m.languageCode);
        const ok = relue === m.caption;
        d.afficher(
          `   relu [${m.languageCode}] : ${ok ? "identique" : "différent"} → ${ok ? "OK" : "ÉCART"}`,
        );
        if (ok) ecrites++;
        else echecs++;
      }
      const etiquettes = etiquettesCache(touchees);
      const purge = await d.purger(etiquettes);
      if (!purge.ok) {
        d.afficher(
          `   cache à purger (${purge.raison ?? "raison inconnue"}) : ${etiquettes.join(", ")}`,
        );
      }
    } catch (err) {
      d.afficher(`${slug} ÉCHEC : ${nettoyerErreur(err)}`);
      echecs++;
    }
  }
  return { echecs, ecrites };
}

/* ------------------------------------------------------------------------------------------ *
 * Réécriture des AUTRES champs publics FR (description, méta, og, aiSummary…).
 * Le texte neuf vient de `docs/image-bank/williams/fiches.json`, jamais d'un remplacement aveugle.
 * ------------------------------------------------------------------------------------------ */

/** L'expression à faire disparaître, toute casse. Sans l'indicateur `g` : `test` reste sans état. */
export const EXPRESSION = /mise en situation/i;

/** Champs texte publics de `ImageAssetTranslation` réécrits depuis `fiches.json` (colonnes Prisma). */
export const CHAMPS_REECRITS = [
  "title",
  "alt",
  "caption",
  "description",
  "aiSummary",
  "metaTitle",
  "metaDescription",
  "ogTitle",
  "ogDescription",
  "embedTitle",
] as const;
export type ChampReecrit = (typeof CHAMPS_REECRITS)[number];

/** Champs publics non réécrits par ce script : contrôlés et signalés, à corriger à la main. */
export const CHAMPS_CONTROLES = ["embeddedText", "faq", "liens"] as const;
export type ChampControle = (typeof CHAMPS_CONTROLES)[number];

/** Longueurs maximales des colonnes VarChar du schéma (`null` = Text, sans limite). */
export const LONGUEURS_MAX: Record<ChampReecrit, number | null> = {
  title: 255,
  alt: 255,
  caption: 500,
  description: null,
  aiSummary: null,
  metaTitle: 255,
  metaDescription: 255,
  ogTitle: 255,
  ogDescription: 255,
  embedTitle: 255,
};

export type TextesFiche = Partial<Record<ChampReecrit, string | null>>;
export interface FicheSource {
  slug: string;
  fiche: TextesFiche & Record<string, unknown>;
}

export interface OptionsReecriture {
  ecrire: boolean;
  /** Chemin de `fiches.json` ; défaut posé par le lanceur. */
  fiches: string | null;
}

export function analyserArgumentsReecriture(argv: string[]): OptionsReecriture {
  const opts: OptionsReecriture = { ecrire: false, fiches: null };
  for (const a of argv) {
    if (a === "--ecrire") opts.ecrire = true;
    else if (a.startsWith("--fiches=") && a.length > "--fiches=".length)
      opts.fiches = a.slice("--fiches=".length);
    else throw new Error(`Argument inconnu : ${a}`);
  }
  return opts;
}

export function contientExpression(texte: string | null | undefined): boolean {
  return typeof texte === "string" && EXPRESSION.test(texte);
}

/** Traduction FR lue en base : les champs réécrits, plus les champs seulement contrôlés. */
export type TraductionFr = Record<ChampReecrit, string | null> & {
  slug: string;
  embeddedText: string | null;
  faq: unknown;
  liens: unknown;
};

export interface FicheLueFr {
  id: string;
  deletedAt: Date | null;
  isActive: boolean;
  /** Traduction FR seulement (la lecture ne remonte pas les autres locales). */
  fr: TraductionFr | null;
}

export type ModificationChamps = Partial<Record<ChampReecrit, string>>;

export interface DependancesReecriture {
  lire: (slug: string) => Promise<FicheLueFr[]>;
  /** Écrit les champs listés de la traduction FR, en UNE écriture. Rien d'autre. */
  ecrire: (imageId: string, modifs: ModificationChamps) => Promise<void>;
  relire: (imageId: string) => Promise<TraductionFr | null>;
  purger: (
    etiquettes: string[],
    chemins: string[],
  ) => Promise<{ ok: boolean; raison?: string }>;
  afficher: (ligne: string) => void;
}

export interface PlanChamp {
  champ: ChampReecrit;
  contient: boolean;
  avant: number;
  /** Longueur du texte neuf, ou null si rien à écrire. */
  apres: number | null;
  neuf: string | null;
}

export interface PlanFiche {
  champs: PlanChamp[];
  modifs: ModificationChamps;
  /** Motifs de refus ; non vide ⇒ rien n'est écrit pour cette fiche. */
  refus: string[];
  /** Champs contrôlés (sans source) qui contiennent encore l'expression. */
  signales: ChampControle[];
}

/** Valide `fiches.json` : un élément par slug concerné, sans doublon. Lève sinon. */
export function indexerSources(brut: unknown): Map<string, FicheSource> {
  if (!Array.isArray(brut)) throw new Error("fiches.json : un tableau est attendu");
  const index = new Map<string, FicheSource>();
  for (const e of brut as FicheSource[]) {
    if (!e || typeof e.slug !== "string" || typeof e.fiche !== "object" || e.fiche === null)
      throw new Error("fiches.json : élément sans slug ou sans fiche");
    if (index.has(e.slug)) throw new Error(`fiches.json : slug en double (${e.slug})`);
    index.set(e.slug, e);
  }
  return index;
}

/** Vrai si une valeur JSON (faq, liens) contient l'expression dans l'une de ses chaînes. */
function jsonContient(v: unknown): boolean {
  if (v === null || v === undefined) return false;
  return EXPRESSION.test(JSON.stringify(v));
}

/**
 * Plan d'écriture d'une fiche : pour chaque champ qui contient l'expression en base, le texte
 * neuf est celui de `fiches.json` (qui ne doit PAS la contenir, être non vide et tenir dans la
 * colonne). Fonction pure.
 */
export function planifierFiche(base: TraductionFr, source: FicheSource): PlanFiche {
  const champs: PlanChamp[] = [];
  const modifs: ModificationChamps = {};
  const refus: string[] = [];
  for (const champ of CHAMPS_REECRITS) {
    const actuel = base[champ];
    const contient = contientExpression(actuel);
    const avant = (actuel ?? "").length;
    if (!contient) {
      champs.push({ champ, contient, avant, apres: null, neuf: null });
      continue;
    }
    const neuf = source.fiche[champ];
    const max = LONGUEURS_MAX[champ];
    if (typeof neuf !== "string" || neuf.trim() === "") {
      refus.push(`${champ} : pas de texte neuf dans fiches.json`);
      champs.push({ champ, contient, avant, apres: null, neuf: null });
    } else if (contientExpression(neuf)) {
      refus.push(`${champ} : le texte neuf de fiches.json contient encore l'expression`);
      champs.push({ champ, contient, avant, apres: neuf.length, neuf: null });
    } else if (max !== null && neuf.length > max) {
      refus.push(`${champ} : texte neuf trop long (${neuf.length} > ${max})`);
      champs.push({ champ, contient, avant, apres: neuf.length, neuf: null });
    } else {
      modifs[champ] = neuf;
      champs.push({ champ, contient, avant, apres: neuf.length, neuf });
    }
  }
  const signales: ChampControle[] = [];
  if (contientExpression(base.embeddedText)) signales.push("embeddedText");
  if (jsonContient(base.faq)) signales.push("faq");
  if (jsonContient(base.liens)) signales.push("liens");
  return { champs, modifs, refus, signales };
}

/**
 * Parcourt les slugs (locale fr seulement). Un échec sur une fiche n'empêche pas les suivantes.
 * Seuls des noms de champ et des longueurs sont affichés, jamais un texte.
 */
export async function reecrireChamps(
  slugs: readonly string[],
  sources: Map<string, FicheSource>,
  ecrire: boolean,
  d: DependancesReecriture,
): Promise<BilanRetrait> {
  let echecs = 0;
  let ecrites = 0;
  for (const slug of slugs) {
    try {
      const source = sources.get(slug);
      if (!source) {
        d.afficher(`${slug} absente de fiches.json → signalée`);
        echecs++;
        continue;
      }
      const lignes = await d.lire(slug);
      const fiche = lignes[0];
      if (lignes.length !== 1 || !fiche) {
        d.afficher(`${slug} trouvée:non (${lignes.length} résultat) → signalée`);
        echecs++;
        continue;
      }
      if (fiche.deletedAt !== null || !fiche.isActive) {
        d.afficher(`${slug} image supprimée ou inactive → refusée, rien écrit`);
        echecs++;
        continue;
      }
      if (!fiche.fr) {
        d.afficher(`${slug} pas de traduction fr → signalée, rien écrit`);
        echecs++;
        continue;
      }
      const plan = planifierFiche(fiche.fr, source);
      d.afficher(slug);
      for (const c of plan.champs) {
        const etat = c.contient ? "contient" : "ne contient plus";
        const suite = c.apres !== null && c.contient ? ` → ${c.apres} car.` : "";
        d.afficher(`   ${c.champ} : ${etat} (${c.avant} car.${suite})`);
      }
      for (const s of plan.signales) {
        d.afficher(
          `   ${s} : contient encore l'expression, non réécrit par ce script, à corriger à la main → signalé`,
        );
        echecs++;
      }
      if (plan.refus.length > 0) {
        for (const r of plan.refus) d.afficher(`   REFUS ${r}`);
        d.afficher("   → rien écrit pour cette fiche");
        echecs++;
        continue;
      }
      const noms = Object.keys(plan.modifs) as ChampReecrit[];
      if (noms.length === 0 || !ecrire) continue;

      await d.ecrire(fiche.id, plan.modifs);
      const relue = await d.relire(fiche.id);
      for (const n of noms) {
        const bon = relue !== null && relue[n] === plan.modifs[n];
        d.afficher(`   relu ${n} : ${bon ? "identique → OK" : "différent → ÉCART"}`);
        if (bon) ecrites++;
        else echecs++;
      }
      const etiquettes = etiquettesCache([{ langue: "fr", slug: fiche.fr.slug }]);
      // Chemins sans domaine, avec locale : seuls `paths` déclenchent la purge Cloudflare.
      const chemins = [`/fr/galerie/${fiche.fr.slug}`, "/fr/galerie"];
      const purge = await d.purger(etiquettes, chemins);
      if (!purge.ok) {
        d.afficher(
          `   cache à purger (${purge.raison ?? "raison inconnue"}) : ${etiquettes.join(", ")}`,
        );
      }
    } catch (err) {
      d.afficher(`${slug} ÉCHEC : ${nettoyerErreur(err)}`);
      echecs++;
    }
  }
  return { echecs, ecrites };
}
