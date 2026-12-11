/**
 * Logique pure du script de publication des photos du fondateur (sans base, sans service).
 * Importable par les tests ; `publier-photos-fondateur.run.ts` assemble le tout.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureAsciiSlug } from "../../../src/server/image-bank/utils/slug";

// Le paquet est en ES modules : `__dirname` n'existe pas sous tsx. Sous vitest, `import.meta.url`
// n'est pas toujours une URL `file:` : repli sur le dossier connu, depuis la racine du dépôt.
function dossierDuModule(): string {
  try {
    if (import.meta.url.startsWith("file:")) return fileURLToPath(new URL(".", import.meta.url));
  } catch {
    // repli ci-dessous
  }
  return join(process.cwd(), "prisma", "seeds", "image-bank");
}
const ICI = dossierDuModule();
export const CHEMIN_MANIFESTE = join(ICI, "manifeste-photos-fondateur.json");

export const NUMEROS_ATTENDUS = [4, 8, 10, 11, 12, 13, 14] as const;
export const LICENCE_ATTENDUE = "all-rights-reserved";
export const ALT_MIN = 30;
export const ALT_MAX = 125;

export interface PhotoManifeste {
  numero: number;
  titre: string;
  alt_fr: string;
  alt_en?: string;
  legende_fr: string;
  legende_en?: string;
  meta_title: string;
  meta_description: string;
  description: string;
  ai_summary: string;
}

export const META_TITLE_MIN = 40;
export const META_TITLE_MAX = 60;
export const META_DESC_MIN = 110;
export const META_DESC_MAX = 155;
export const DESCRIPTION_MIN = 100;
export const DESCRIPTION_MAX = 320;
export const AI_SUMMARY_MIN = 100;
export const AI_SUMMARY_MAX = 300;
/** Seuil de `hasSubstantiveContent` (src/server/image-bank/indexabilite.ts). */
export const SEUIL_INDEXABLE = 100;

export interface Options {
  ecrire: boolean;
  verifierHttp: string | null;
}

const MOTS_INTERDITS = [
  /mise en situation/i,
  /générée? par ia/i,
  /ia générative/i,
  /\d\s*(€|euros?)/i,
  /ind[ée]pendant/i,
  /cabinet/i,
  /grenoble/i,
  /axion-ia(?!\.com)/i,
  /généré/i,
];

export function slugCanonique(titre: string): string {
  return ensureAsciiSlug(titre);
}

export function analyserArguments(argv: string[]): Options {
  const opts: Options = { ecrire: false, verifierHttp: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--ecrire") opts.ecrire = true;
    else if (a === "--verifier-http") {
      const v = argv[i + 1];
      if (!v || v.startsWith("--")) throw new Error("--verifier-http demande une URL de base");
      opts.verifierHttp = v.replace(/\/+$/, "");
      i++;
    } else throw new Error(`Argument inconnu : ${a}`);
  }
  return opts;
}

/** Retourne la liste des problèmes (vide = manifeste conforme). */
export function validerManifeste(manifeste: { photos?: PhotoManifeste[] }): string[] {
  const problemes: string[] = [];
  const photos = manifeste.photos ?? [];
  const numeros = photos.map((p) => p.numero).sort((a, b) => a - b);
  if (JSON.stringify(numeros) !== JSON.stringify([...NUMEROS_ATTENDUS])) {
    problemes.push(`numéros attendus ${NUMEROS_ATTENDUS.join(",")}, trouvés ${numeros.join(",")}`);
  }
  for (const p of photos) {
    const n = `photo ${p.numero}`;
    if (!p.titre || !p.legende_fr) problemes.push(`${n} : titre ou légende FR vide`);
    if (!p.alt_fr || p.alt_fr.length < ALT_MIN || p.alt_fr.length > ALT_MAX) {
      problemes.push(`${n} : alt FR hors ${ALT_MIN}-${ALT_MAX} caractères`);
    }
    if (p.alt_en !== undefined && (p.alt_en.length < ALT_MIN || p.alt_en.length > ALT_MAX)) {
      problemes.push(`${n} : alt EN hors ${ALT_MIN}-${ALT_MAX} caractères`);
    }
    const bornes: [string, string | undefined, number, number][] = [
      ["meta_title", p.meta_title, META_TITLE_MIN, META_TITLE_MAX],
      ["meta_description", p.meta_description, META_DESC_MIN, META_DESC_MAX],
      ["description", p.description, DESCRIPTION_MIN, DESCRIPTION_MAX],
      ["ai_summary", p.ai_summary, AI_SUMMARY_MIN, AI_SUMMARY_MAX],
    ];
    for (const [champ, texte, min, max] of bornes) {
      if (!texte || texte.length < min || texte.length > max) {
        problemes.push(`${n} : ${champ} hors ${min}-${max} caractères`);
      }
    }
    if (p.meta_title && !/Williams Jullin/.test(p.meta_title)) {
      problemes.push(`${n} : meta_title sans « Williams Jullin »`);
    }
    for (const champ of ["meta_title", "meta_description"] as const) {
      if (p[champ] && !p[champ].includes("Axion-IA.com")) {
        problemes.push(`${n} : ${champ} sans « Axion-IA.com »`);
      }
    }
    for (const [champ, texte] of Object.entries(p)) {
      if (typeof texte === "string" && MOTS_INTERDITS.some((re) => re.test(texte))) {
        problemes.push(`${n} : mot interdit dans ${champ}`);
      }
    }
  }
  for (const champ of ["meta_title", "meta_description", "description", "ai_summary"] as const) {
    const vus = new Map<string, number>();
    for (const p of photos) {
      const t = p[champ];
      if (!t) continue;
      const deja = vus.get(t);
      if (deja !== undefined)
        problemes.push(`${champ} identique aux photos ${deja} et ${p.numero}`);
      else vus.set(t, p.numero);
    }
  }
  return problemes;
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

/** Vérifie une page publique : 200, Person présent, ni license ni creativecommons. */
export function analyserPage(statut: number, corps: string): { ok: boolean; detail: string } {
  const jsonld = [
    ...corps.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi),
  ]
    .map((m) => m[1])
    .join("\n");
  const code200 = statut === 200;
  const person = /"@type"\s*:\s*"Person"/.test(jsonld);
  const sansLicence = !/"license"/i.test(jsonld) && !/creativecommons/i.test(jsonld);
  return {
    ok: code200 && person && sansLicence,
    detail: `200:${code200 ? "oui" : "non"} Person:${person ? "oui" : "non"} sansLicence:${sansLicence ? "oui" : "non"}`,
  };
}

// ───────────────────────── Boucle principale (dépendances injectées) ─────────────────────────

export interface TraductionLue {
  languageCode: string;
  title: string;
  slug: string;
  alt: string;
  caption: string | null;
  description: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  aiSummary: string | null;
  isPublished: boolean;
}

export interface ImageLue {
  id: string;
  licenseType: string;
  isActive: boolean;
  deletedAt: Date | null;
  publishedAt: Date | null;
  translations: TraductionLue[];
}

/** Ce que la transaction d'écriture doit poser pour une photo (mêmes champs que le service). */
export interface PlanEcriture {
  imageId: string;
  fr: {
    title: string;
    slug: string;
    alt: string;
    caption: string;
    description: string;
    metaTitle: string;
    metaDescription: string;
    ogTitle: string;
    ogDescription: string;
    aiSummary: string;
  };
  en: { alt: string; caption?: string } | null;
  publierFr: boolean;
  poserPublishedAtImage: boolean;
}

export interface RelectureFr {
  isPublished: boolean;
  alt: string;
  slug: string;
}

export interface ResultatPurge {
  ok: boolean;
  reason?: string;
}

export interface Dependances {
  /** Images dont le slug canonique vaut `slug` (toutes, y compris supprimées). */
  lire: (slug: string) => Promise<ImageLue[]>;
  /** Une seule transaction ; lève si elle échoue. */
  ecrire: (plan: PlanEcriture) => Promise<void>;
  /** Purge du cache, meilleur effort : ne lève jamais (rend un résultat). */
  purger: (etiquettes: string[], chemins: string[]) => Promise<ResultatPurge>;
  /** IndexNow, meilleur effort : ne lève jamais. */
  indexNow: (slugFr: string) => Promise<void>;
  relireFr: (imageId: string) => Promise<RelectureFr | null>;
  afficher: (ligne: string) => void;
  afficherErreur: (ligne: string) => void;
}

export interface BilanPublication {
  echecs: number;
  ecritures: number;
}

/** Étiquettes de cache à purger après publication/écriture (mêmes que le service d'images). */
export function etiquettesCache(slugFr: string, publication: boolean, aussiEn: boolean): string[] {
  const t = [`image:${slugFr}`, "image-bank:fr"];
  if (aussiEn) t.push("image-bank:en");
  if (publication) t.push("image-bank-gallery:fr", "image-bank-sitemap");
  return t;
}

/** Même règle que `hasSubstantiveContent` (indexabilite.ts) : description ou résumé ≥ SEUIL_INDEXABLE. */
function indexable(t: { description?: string | null; aiSummary?: string | null }): boolean {
  return (
    (t.description?.trim().length ?? 0) >= SEUIL_INDEXABLE ||
    (t.aiSummary?.trim().length ?? 0) >= SEUIL_INDEXABLE
  );
}

const identique = (a: string | null | undefined, b: string): string =>
  (a ?? "") === b ? "identique" : `différent(${(a ?? "").length}→${b.length})`;

export async function traiterPhotos(
  photos: PhotoManifeste[],
  opts: { ecrire: boolean },
  deps: Dependances,
): Promise<BilanPublication> {
  let echecs = 0;
  let ecritures = 0;
  for (const photo of photos) {
    const slug = slugCanonique(photo.titre);
    try {
      const lignes = await deps.lire(slug);
      const image = lignes[0];
      if (lignes.length !== 1 || !image) {
        deps.afficher(
          `#${photo.numero} ${slug} trouvée:non (${lignes.length} résultat) → signalée, rien créé`,
        );
        echecs++;
        continue;
      }
      if (image.deletedAt !== null || !image.isActive) {
        deps.afficher(
          `#${photo.numero} ${slug} REFUS (image ${image.deletedAt !== null ? "supprimée" : "inactive"}) → rien écrit`,
        );
        echecs++;
        continue;
      }
      if (image.licenseType !== LICENCE_ATTENDUE) {
        deps.afficher(
          `#${photo.numero} ${slug} REFUS (licence ${image.licenseType}, attendue ${LICENCE_ATTENDUE}) → rien écrit`,
        );
        echecs++;
        continue;
      }
      const fr = image.translations.find((t) => t.languageCode === "fr");
      const en = image.translations.find((t) => t.languageCode === "en");
      const dejaPubliee = fr?.isPublished === true;
      const slugFr = fr?.slug ?? slug;
      const enAJour =
        !photo.alt_en ||
        !en ||
        (en.alt === photo.alt_en && (!photo.legende_en || en.caption === photo.legende_en));
      const frAJour =
        fr !== undefined &&
        fr.title === photo.titre &&
        fr.alt === photo.alt_fr &&
        (fr.caption ?? "") === photo.legende_fr &&
        fr.description === photo.description &&
        fr.metaTitle === photo.meta_title &&
        fr.metaDescription === photo.meta_description &&
        fr.ogTitle === photo.meta_title &&
        fr.ogDescription === photo.meta_description &&
        fr.aiSummary === photo.ai_summary;
      const rienAFaire = frAJour && enAJour && dejaPubliee && image.publishedAt !== null;
      deps.afficher(
        `#${photo.numero} ${slug} trouvée:oui licence:${image.licenseType} publiée:${dejaPubliee ? "oui" : "non"}` +
          ` | alt ${identique(fr?.alt, photo.alt_fr)} légende ${identique(fr?.caption, photo.legende_fr)}` +
          ` titre ${identique(fr?.title, photo.titre)}` +
          ` metaTitle ${identique(fr?.metaTitle, photo.meta_title)} (${photo.meta_title.length})` +
          ` metaDescription ${identique(fr?.metaDescription, photo.meta_description)} (${photo.meta_description.length})` +
          ` ogTitle ${identique(fr?.ogTitle, photo.meta_title)} (${photo.meta_title.length})` +
          ` ogDescription ${identique(fr?.ogDescription, photo.meta_description)} (${photo.meta_description.length})` +
          ` description ${identique(fr?.description, photo.description)} (${photo.description.length})` +
          ` aiSummary ${identique(fr?.aiSummary, photo.ai_summary)} (${photo.ai_summary.length})` +
          ` | indexable:${indexable({ description: photo.description, aiSummary: photo.ai_summary }) ? "oui" : "non"} | ${rienAFaire ? "déjà à jour" : "à écrire"}`,
      );
      if (rienAFaire || !opts.ecrire) continue;

      const plan: PlanEcriture = {
        imageId: image.id,
        fr: {
          title: photo.titre,
          slug: slugFr,
          alt: photo.alt_fr,
          caption: photo.legende_fr,
          description: photo.description,
          metaTitle: photo.meta_title,
          metaDescription: photo.meta_description,
          ogTitle: photo.meta_title,
          ogDescription: photo.meta_description,
          aiSummary: photo.ai_summary,
        },
        en:
          photo.alt_en && en
            ? { alt: photo.alt_en, ...(photo.legende_en ? { caption: photo.legende_en } : {}) }
            : null,
        publierFr: !dejaPubliee,
        poserPublishedAtImage: image.publishedAt === null,
      };
      await deps.ecrire(plan);
      ecritures++;

      // Après la transaction : cache et IndexNow, meilleur effort, sans jamais faire échouer l'écriture.
      // Page déjà publiée mais non indexable avant (texte trop court), indexable maintenant : elle
      // entre au plan du site d'images, donc purge du plan et IndexNow comme pour une publication.
      const devientIndexable =
        dejaPubliee &&
        !indexable({ description: fr?.description, aiSummary: fr?.aiSummary }) &&
        indexable({ description: photo.description, aiSummary: photo.ai_summary });
      const etiquettes = etiquettesCache(
        slugFr,
        plan.publierFr || plan.poserPublishedAtImage || devientIndexable,
        plan.en !== null,
      );
      // Chemins sans domaine, avec locale : seuls `paths` déclenchent la purge Cloudflare.
      const chemins = [`/fr/galerie/${slugFr}`, "/fr/galerie"];
      const purge = await deps.purger(etiquettes, chemins);
      if (!purge.ok) {
        deps.afficher(
          `   cache à purger (${(purge.reason ?? "inconnu").slice(0, 80)}) : ${etiquettes.join(", ")}`,
        );
      }
      if (!dejaPubliee || devientIndexable) await deps.indexNow(slugFr);

      const relu = await deps.relireFr(image.id);
      const ok = relu?.isPublished === true && relu.alt === photo.alt_fr;
      deps.afficher(
        `   relu : publiée=${relu?.isPublished ? "oui" : "non"} alt ${relu ? identique(relu.alt, photo.alt_fr) : "absent"} ${ok ? "OK" : "ÉCART"}`,
      );
      if (!ok) echecs++;
    } catch (err) {
      deps.afficherErreur(`#${photo.numero} ${slug} ÉCHEC : ${nettoyerErreur(err)}`);
      echecs++;
    }
  }
  return { echecs, ecritures };
}

export interface DependancesHttp {
  lire: (slug: string) => Promise<ImageLue[]>;
  recuperer: (url: string) => Promise<{ statut: number; corps: string }>;
  afficher: (ligne: string) => void;
  afficherErreur: (ligne: string) => void;
}

/** Vérifie `/fr/galerie/<slug de la traduction FR>` (peut différer du slug canonique de l'image). */
export async function verifierPages(
  photos: PhotoManifeste[],
  base: string,
  deps: DependancesHttp,
): Promise<number> {
  let echecs = 0;
  for (const photo of photos) {
    const slug = slugCanonique(photo.titre);
    try {
      const lignes = await deps.lire(slug);
      const slugFr =
        lignes.length === 1
          ? lignes[0]?.translations.find((t) => t.languageCode === "fr")?.slug
          : undefined;
      if (!slugFr) {
        deps.afficher(`http #${photo.numero} ${slug} non (traduction FR introuvable)`);
        echecs++;
        continue;
      }
      const rep = await deps.recuperer(`${base}/fr/galerie/${slugFr}`);
      const r = analyserPage(rep.statut, rep.corps);
      deps.afficher(`http #${photo.numero} ${slugFr} ${r.ok ? "oui" : "non"} (${r.detail})`);
      if (!r.ok) echecs++;
    } catch (err) {
      deps.afficherErreur(`http #${photo.numero} ÉCHEC : ${nettoyerErreur(err)}`);
      echecs++;
    }
  }
  return echecs;
}

export function lireManifeste(chemin: string = CHEMIN_MANIFESTE): { photos: PhotoManifeste[] } {
  return JSON.parse(readFileSync(chemin, "utf8")) as { photos: PhotoManifeste[] };
}
