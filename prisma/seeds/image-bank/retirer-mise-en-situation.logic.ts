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
  | { etat: "inchangee"; legende: string }
  | { etat: "retiree"; legende: string }
  | { etat: "vide" };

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
