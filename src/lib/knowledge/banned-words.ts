/**
 * KB — porte de doctrine à l'ENTRÉE de la base de connaissance.
 *
 * Audit knowledge du 08/11/2026 : la liste de motifs de ce fichier était vide, donc
 * aucune fiche n'était contrôlée (import API, publication en console, seed). Une
 * fiche qui dit « Qualiopi », « Grenoble » ou vise une autre cible partait au chatbot et sur
 * `/connaissances`.
 *
 * Ce module ne définit AUCUN motif de la doctrine : il appelle
 * `detecterInterditsSurface` (`src/lib/contenu/interdits-publication.ts`, source
 * unique). Seul ajout propre à la base de connaissance : la cible. La doctrine
 * générale n'a pas de code « ETI » (le filtre de sujets `sujet-cible.ts` est
 * un autre mécanisme, sur des mots-clés), or Axion-IA.com parle aux dirigeants de TPE et de PME.
 *
 * Module PUR (ni Prisma ni Next) : utilisable par le seed, les server actions et
 * les scripts.
 *
 * Le mot « formation » n'est PAS interdit (décision Williams, 2026-08-10). La
 * protection Qualiopi reste portée par la doctrine ET par le drapeau
 * `isQualiopiPublicDisclosureEnabled()`.
 */

import {
  detecterInterditsSurface,
  raisonInterdit,
  type CodeInterdit,
} from "../contenu/interdits-publication";

/** Codes de violation d'une fiche : ceux de la doctrine. */
export type CodeViolationFiche = CodeInterdit;

export interface ViolationFiche {
  readonly champ: string;
  readonly code: CodeViolationFiche;
  readonly extrait: string;
  readonly raison: string;
}

/**
 * Contrôle les champs d'une fiche. `financementPublicAutorise: false` : par défaut
 * OPCO / France Travail ne sont pas citables (contrat de `qualiopi/config`).
 */
export function verifierDoctrineFiche(
  champs: Readonly<Record<string, string | null | undefined>>,
): ReadonlyArray<ViolationFiche> {
  const textes: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(champs)) if (v) textes[k] = v;

  const out: ViolationFiche[] = detecterInterditsSurface(textes, {
    actualite: false,
    financementPublicAutorise: false, // OPCO / France Travail non citables dans la base (contrat qualiopi/config)
  })
    // Comportement gardé (AUD-L2) : des fiches nomment encore le « Diagnostic IA » (appel gratuit).
    .filter((d) => d.code !== "ancienne-offre")
    .map((d) => ({
      champ: d.champ,
      code: d.code,
      extrait: d.extrait,
      raison: raisonInterdit(d.code),
    }));

  // Le public est les TPE et PME de tous les métiers, plus associations, fédérations,
  // groupements, collectivités et administrations. Aucun mot de taille n'est bloqué :
  // un fait sourcé peut nommer les ETI ou de grands groupes (titre d'une étude citée,
  // description du tissu d'un secteur) ; on garde le fait sans viser ce public.
  return out;
}

/**
 * La porte de doctrine ne vaut que pour les fiches destinées au public : même critère
 * que `search-vector.ts` (confidentialité « public » ET audience public / client).
 * Une fiche interne (team / will_only, interne ou plus) peut énoncer une règle
 * (« jamais Grenoble ») sans être refusée.
 */
export function ficheDestineeAuPublic(meta: {
  readonly audience?: string | null | undefined;
  readonly confidentiality?: string | null | undefined;
}): boolean {
  return (
    meta.confidentiality === "public" && (meta.audience === "public" || meta.audience === "client")
  );
}

/** Phrase lisible pour un brouillon bloqué (champ, code, raison). */
export function raisonBlocage(violations: ReadonlyArray<ViolationFiche>): string {
  const vus = new Set<string>();
  const parts: string[] = [];
  for (const v of violations) {
    const k = `${v.champ}:${v.code}`;
    if (vus.has(k)) continue;
    vus.add(k);
    parts.push(`${v.champ} [${v.code}] ${v.raison}`);
  }
  return `Doctrine : ${parts.join(" ; ")}`;
}

export interface BannedWordCheck {
  readonly valid: boolean;
  readonly fieldViolations: ReadonlyArray<{ field: string; snippet: string; code: string }>;
  readonly reason?: string;
}

/**
 * Retire l'étiquette bibliographique « Source : … » que le seed ajoute au corps
 * d'un fait (`<p><em>Source : …</em></p>` en HTML, ` Source : …` en fin de texte).
 * C'est un renvoi, pas une affirmation : « Source : Axion-IA.com — Catalogue 2026 »
 * déclencherait sinon le motif « statistique attribuée à Axion-IA.com ». La même règle
 * vaut au seed ET en console, pour qu'une fiche acceptée par l'un ne soit pas
 * refusée par l'autre.
 */
export function sansEtiquetteSource(texte: string): string {
  return separerEtiquetteSource(texte).reste;
}

/** Sépare le texte de son étiquette « Source : … » (que `sansEtiquetteSource` ignore). */
export function separerEtiquetteSource(texte: string): {
  readonly reste: string;
  readonly etiquettes: readonly string[];
} {
  const etiquettes: string[] = [];
  let t = texte.replace(/<p>\s*<em>\s*Source\s*:[\s\S]*?<\/em>\s*<\/p>/gi, (m) => {
    etiquettes.push(m);
    return " ";
  });
  const i = t.lastIndexOf(" Source : ");
  if (i >= 0 && !t.slice(i + 10).includes(". ")) {
    etiquettes.push(t.slice(i));
    t = t.slice(0, i);
  }
  return { reste: t, etiquettes };
}

export interface TraductionAControler {
  readonly title?: string | null | undefined;
  readonly excerpt?: string | null | undefined;
  readonly body?: string | null | undefined;
  readonly bodyText?: string | null | undefined;
  readonly metaTitle?: string | null | undefined;
  readonly metaDescription?: string | null | undefined;
}

/**
 * Porte de doctrine de la base de connaissance (publication, import, création).
 * Le corps HTML ET le texte brut sont contrôlés (un `bodyText` vide ne masque pas le `body`).
 */
export function verifierDoctrineTraduction(input: TraductionAControler): BannedWordCheck {
  const corps = input.body ? separerEtiquetteSource(input.body) : null;
  const texte = input.bodyText ? separerEtiquetteSource(input.bodyText) : null;
  const violations = [
    ...verifierDoctrineFiche({
      title: input.title,
      excerpt: input.excerpt,
      body: corps ? corps.reste : input.body,
      bodyText: texte ? texte.reste : input.bodyText,
      metaTitle: input.metaTitle,
      metaDescription: input.metaDescription,
    }),
    // L'étiquette reste affichée en public : seules la « statistique attribuée à
    // Axion-IA.com » et l'étiquette « TPE-PME » et France Travail / OPCO cité comme organisme source (titres de sources réels, ex. « Baromètre
    // numérique des TPE-PME ») lui sont pardonnées, pas le reste.
    ...verifierDoctrineFiche({
      body: (corps?.etiquettes ?? []).join(" "),
      bodyText: (texte?.etiquettes ?? []).join(" "),
    }).filter(
      (v) =>
        v.code !== "stat-axion" &&
        v.code !== "etiquette-tpe-pme" &&
        v.code !== "financement-public",
    ),
  ];
  if (violations.length === 0) return { valid: true, fieldViolations: [] };
  return {
    valid: false,
    fieldViolations: violations.map((v) => ({ field: v.champ, snippet: v.extrait, code: v.code })),
    reason: raisonBlocage(violations),
  };
}

/**
 * Ancien contrôle « mots proscrits » : liste VIDE depuis le 2026-08-10, conservé
 * tel quel pour `server/videos/gardes-contenu.ts`, qui a ses propres règles et ses
 * propres options (OPCO, Qualiopi) et ne doit pas hériter de la doctrine de la
 * base de connaissance. La base de connaissance utilise `verifierDoctrineTraduction`.
 */
export function checkTranslationBannedWords(_input: TraductionAControler): BannedWordCheck {
  return { valid: true, fieldViolations: [] };
}
