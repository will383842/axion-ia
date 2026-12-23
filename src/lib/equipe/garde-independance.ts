import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

/**
 * Garde des mots d'indépendance, appliquée aux TEXTES (chaînes exportées), jamais aux sources.
 * `public` : tout texte vu par le public ou par une entreprise ; `prive` : espace du collaborateur.
 */
export type ProfilTexte = "public" | "prive";

export const VOCABULAIRE_PUBLIC_INTERDIT: ReadonlyArray<{ motif: RegExp; libelle: string }> = [
  // Décision n° 63 : « indépendant » n'est permis que sur la page de recrutement (jamais sous cette garde).
  { motif: /\bind[ée]pendante?s?\b/i, libelle: "« indépendant »" },
  // « Axion-IA » sans « .com » ne bloque plus (décision du 14/12/2026) : `normaliserMarque` le corrige.
  { motif: /\bapporteu(?:r|se)s?\b/i, libelle: "« apporteur d'affaires »" },
  { motif: /\br[ée]seaux?\b(?!\s+sociaux)/i, libelle: "« réseau »" },
  { motif: /\bfree-?lances?\b/i, libelle: "« freelance »" },
  { motif: /\bcommerciale?s?\b|\bcommerciaux\b/i, libelle: "« commercial »" },
  { motif: /\bsalari[ée]e?s?(?![\p{L}])/iu, libelle: "« salarié »" },
  { motif: /\bemploy[ée]e?s?(?![\p{L}])/iu, libelle: "« employé »" },
  { motif: /\bembauch/i, libelle: "« embauch… »" },
  { motif: /\brecrues?\b/i, libelle: "« recrue »" },
  { motif: /\brecrutements?\b/i, libelle: "« recrutement »" },
  { motif: /\brecrute(?:nt)?\b/i, libelle: "« recrute »" },
  { motif: /\bpostes?\b/i, libelle: "« poste »" },
  { motif: /\bhoraires?\b/i, libelle: "« horaires »" },
  { motif: /\bobjectifs?\b/i, libelle: "« objectif »" },
  { motif: /\bmanagers?\b/i, libelle: "« manager »" },
  { motif: /\brepr[ée]sentants?\b/i, libelle: "« représentant »" },
  { motif: /\bmandataires?\b/i, libelle: "« mandataire »" },
  { motif: /\brattach[ée]/i, libelle: "« rattaché »" },
  { motif: /\borganigrammes?\b/i, libelle: "« organigramme »" },
  { motif: /\bterritoires?\b/i, libelle: "« territoire »" },
  { motif: /\bcouvr(?:e|ent|ons|ez|ir)\b/i, libelle: "« couvre »" },
  { motif: /\bresponsable de\b/i, libelle: "« responsable de »" },
  { motif: /\brejoint notre [ée]quipe\b/i, libelle: "« rejoint notre équipe »" },
  { motif: /\bg[ée]n[ée]r[ée]e? par (?:l'|l’)?IA\b/i, libelle: "« générée par IA »" },
  // Lot 10 (plan « Ma page web ») : le masculin, « une IA » et « rédigée par IA ».
  {
    motif:
      /(?<![\p{L}\d])(?:g[ée]n[ée]r[ée]|r[ée]dig[ée]|[ée]crit|cr[ée][ée]|produit)e?s? par (?:l'|l’|une? |des )?(?:IA|intelligence artificielle)\b/iu,
    libelle: "« généré / rédigé par une IA »",
  },
  { motif: /\bdepuis 2023\b/i, libelle: "« depuis 2023 »" },
  { motif: /\baucun gain garanti\b/i, libelle: "« Aucun gain garanti »" },
];

/** Décision de Will (14/12/2026) : permis dans les textes de la personne, jamais dans ceux d'Axion-IA.com. */
export const LIBELLES_TOLERES_PERSONNE: ReadonlySet<string> = new Set([
  "« commercial »",
  "« couvre »",
  "« réseau »",
]);

/**
 * Décision de Will (14/12/2026) : le vocabulaire d'organisation ne BLOQUE plus la mise en ligne d'une page
 * collaborateur à l'examen. Restent bloquants : les formules interdites, « générée par IA »,
 * « depuis 2023 » et « Aucun gain garanti ». La liste complète reste utilisée ailleurs.
 */
const LIBELLES_DURS_EXAMEN: ReadonlySet<string> = new Set([
  "« générée par IA »",
  "« généré / rédigé par une IA »",
  "« depuis 2023 »",
  "« Aucun gain garanti »",
]);
export const LIBELLES_NON_BLOQUANTS_EXAMEN: ReadonlySet<string> = new Set(
  VOCABULAIRE_PUBLIC_INTERDIT.map((v) => v.libelle).filter((l) => !LIBELLES_DURS_EXAMEN.has(l)),
);

/**
 * Grenoble (siège) peut être citée sur toutes les pages (décision de Will) : le libellé du filtre des
 * challenges est écarté ici, sans toucher à ce filtre.
 */
const GRENOBLE = "« Grenoble »";

function normaliser(brut: string): string {
  return brut.replace(/[’‘]/g, "'").replace(/[  ]/g, " ");
}

/** Les mots ou formules interdits trouvés dans `texte` (liste vide : le texte passe). */
export function motsInterdits(
  texte: string,
  profil: ProfilTexte,
  options?: {
    /** Gardée pour les appelants : sans effet depuis que Grenoble est permise partout. */
    villePropre?: string | null;
    /** Texte écrit par la personne : « commercial », « couvre » (son passé) et « réseau » (réseaux sociaux, club) ne bloquent pas. */
    texteDePersonne?: boolean;
    /** « dur » : que les interdits durs ; « avertissements » : que le vocabulaire non bloquant à l'examen. */
    portee?: "tout" | "dur" | "avertissements";
  },
): string[] {
  const portee = options?.portee ?? "tout";
  const trouves =
    portee === "avertissements" ? [] : formulesInterdites(texte).filter((f) => f !== GRENOBLE);
  if (profil === "public") {
    const propre = normaliser(texte);
    for (const v of VOCABULAIRE_PUBLIC_INTERDIT) {
      const nonBloquant = LIBELLES_NON_BLOQUANTS_EXAMEN.has(v.libelle);
      if (portee === "dur" && nonBloquant) continue;
      if (portee === "avertissements" && !nonBloquant) continue;
      if (options?.texteDePersonne && LIBELLES_TOLERES_PERSONNE.has(v.libelle)) continue;
      if (v.motif.test(propre)) trouves.push(v.libelle);
    }
  }
  return trouves;
}

/** Message du champ « intitulé du rôle » quand il porte un mot interdit en public. */
export const MESSAGE_INTITULE_INTERDIT =
  "Ce mot ne s'emploie pas sur une page : écrivez collaboratrice ou collaborateur d'Axion-IA.com";

/**
 * Mots refusés dans l'intitulé d'une fiche de la catégorie « apporteur » seulement : l'intitulé est une phrase
 * libre de la PERSONNE, la liste publique complète (commercial, couvre, responsable de…) la refuserait à tort.
 */
const INTITULE_INTERDIT_APPORTEUR: ReadonlyArray<RegExp> = [
  /\bapporteu(?:r|se)s?\b/i,
  /\br[ée]seaux?\b(?!\s+sociaux)/i,
  /\bfree-?lances?\b/i,
  /\bind[ée]pendante?s?\b/i,
  /\bsalari[ée]e?s?(?![\p{L}])/iu,
  /\bemploy[ée]e?s?(?![\p{L}])/iu,
];

/** Vrai si l'intitulé d'une fiche « apporteur » ne porte aucun des mots de la liste dédiée. */
export function intituleApporteurAdmis(intitule: string): boolean {
  const propre = normaliser(intitule);
  return !INTITULE_INTERDIT_APPORTEUR.some((m) => m.test(propre));
}

/** Vrai si l'intitulé du rôle d'une autre catégorie (texte de la personne) passe la garde publique. */
export function intituleAdmis(intitule: string): boolean {
  return motsInterdits(intitule, "public", { texteDePersonne: true }).length === 0;
}
