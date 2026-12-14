import { corrigerMarque } from "@/lib/equipe/corriger-marque";
import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

/**
 * Garde des mots d'indépendance, appliquée aux TEXTES (chaînes exportées), jamais aux sources.
 * `public` : tout texte vu par le public ou par une entreprise ; `prive` : espace du collaborateur.
 */
export type ProfilTexte = "public" | "prive";

const MARQUE_SEULE = /\bAxion-IA(?!\.com)/i;
const MARQUE_LIBELLE = "« Axion-IA » sans « .com »";

export const VOCABULAIRE_PUBLIC_INTERDIT: ReadonlyArray<{ motif: RegExp; libelle: string }> = [
  // Décision n° 63 : « indépendant » n'est permis que sur la page de recrutement (jamais sous cette garde).
  { motif: /\bind[ée]pendante?s?\b/i, libelle: "« indépendant »" },
  // Décision n° 57 : la marque s'écrit « Axion-IA.com », jamais « Axion-IA » seul (textes statiques).
  // Les textes de personnes passent `marqueCorrigee: true` : corrigerMarque les répare (13/12/2026).
  { motif: MARQUE_SEULE, libelle: MARQUE_LIBELLE },
  { motif: /\bapporteurs?\s+d'affaires\b/i, libelle: "« apporteur d'affaires »" },
  { motif: /\bcommerciale?s?\b|\bcommerciaux\b/i, libelle: "« commercial »" },
  { motif: /\bsalari[ée](?:e)?s?\b/i, libelle: "« salarié »" },
  { motif: /\bemploy[ée](?:e)?s?\b/i, libelle: "« employé »" },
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
const LIBELLES_TOLERES_PERSONNE: ReadonlySet<string> = new Set(["« commercial »", "« couvre »"]);

const GRENOBLE = "« Grenoble »";

function normaliser(brut: string): string {
  return brut.replace(/[’‘]/g, "'").replace(/[  ]/g, " ");
}

/** Les mots ou formules interdits trouvés dans `texte` (liste vide : le texte passe). */
export function motsInterdits(
  texte: string,
  profil: ProfilTexte,
  options?: {
    villePropre?: string | null;
    marqueCorrigee?: boolean;
    /** Texte écrit par la personne : « commercial » et « couvre » (son passé) ne bloquent pas. */
    texteDePersonne?: boolean;
  },
): string[] {
  const villePropreGrenoble = /grenoble/i.test(options?.villePropre ?? "");
  const trouves = formulesInterdites(texte).filter((f) => !(villePropreGrenoble && f === GRENOBLE));
  if (profil === "public") {
    const propre = normaliser(texte);
    for (const v of VOCABULAIRE_PUBLIC_INTERDIT) {
      if (options?.texteDePersonne && LIBELLES_TOLERES_PERSONNE.has(v.libelle)) continue;
      // Texte de personne : seules les occurrences que corrigerMarque répare sont neutralisées ;
      // ce qu'elle laisse en place (et que la règle reconnaît encore) reste bloquant.
      const cible =
        options?.marqueCorrigee && v.libelle === MARQUE_LIBELLE
          ? normaliser(corrigerMarque(texte))
          : propre;
      if (v.motif.test(cible)) trouves.push(v.libelle);
    }
  }
  return trouves;
}
