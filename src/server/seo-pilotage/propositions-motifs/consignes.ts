/**
 * Consignes DÉTERMINISTES de correction d'indexation (V2-8, K10). PUR : aucune lecture, aucune écriture, aucun
 * réseau, aucune IA (0 $). Elles transforment l'inventaire des adresses connues (V2-4), les motifs d'exclusion
 * (V2-3) et les liens internes redirigés (V2-1) en PROPOSITIONS « À valider ».
 *
 * Mode observation : rien n'est appliqué au site. Aucune redirection, aucune 410, aucun envoi : une proposition
 * validée devient un chantier de l'équipe (PR en brouillon + relecture Opus). Jamais de masse : 50 propositions
 * « décision » par semaine au plus, jamais de cible « accueil », FAQ Track B = rappel de la décision n° 1 de Will.
 */

export const ACTIONS = [
  "redirection_301",
  "laisser_404",
  "corriger_liens",
  "retirer_du_plan",
  "decision_will_1",
  "url_deleted",
  "enrichir_ou_fusionner",
  "corriger_proxy",
  "reecrire_titres",
] as const;
export type ActionProposee = (typeof ACTIONS)[number];

export const PLAFOND_DECISIONS = 50;
export const PLAFOND_PAR_ACTION = 500;
export const SOURCES_MAX = 20;
export const JOURS_SANS_AFFICHAGE = 90;
export const JOURS_EXPLOREE_NON_INDEXEE = 28;
const MS_JOUR = 86_400_000;

/** Poids du motif : priorité = adresses concernées × poids. */
const POIDS: Readonly<Record<ActionProposee, number>> = {
  corriger_proxy: 5,
  redirection_301: 5,
  retirer_du_plan: 4,
  url_deleted: 4,
  corriger_liens: 3,
  enrichir_ou_fusionner: 2,
  laisser_404: 1,
  decision_will_1: 1,
  reecrire_titres: 1,
};

/** Motifs d'exclusion (tout sauf « indexée », « explorée/détectée non indexée » et « inconnue de Google »). */
const CODES_EXCLUSION: ReadonlySet<string> = new Set([
  "noindex",
  "introuvable_404",
  "soft_404",
  "redirection",
  "robots_txt",
  "canonique_ok",
  "doublon_sans_canonique",
  "doublon_canonique_google",
  "erreur_5xx",
  "erreur_4xx",
  "acces_interdit_403",
  "non_autorisee_401",
]);

export interface AdresseInventaire {
  readonly chemin: string;
  readonly famille: string;
  readonly etatAttendu: string;
  readonly dernierCode: string | null;
  /** Depuis quand l'adresse est dans ce code (changement de code, sinon première apparition). */
  readonly depuis: Date | null;
  /** Dernier jour où l'adresse a eu des affichages (Search Analytics). `null` = jamais vue. */
  readonly affichageLe: Date | null;
  readonly statutHttp: number | null;
}

export interface ContexteConsignes {
  readonly maintenant: Date;
  /** Chemin en 404 → chemin du successeur connu (historique de slugs, fusions). */
  readonly successeurs: ReadonlyMap<string, string>;
  /** Vrai si la cible est une page 200 indexable vérifiée par le contrôle du plan (V2-1). */
  readonly cibleVerifiee: (chemin: string) => boolean;
  /** Chemin redirigé → pages qui y font un lien interne (V2-1, motif `lien_redirige`). */
  readonly liensRediriges: ReadonlyMap<string, ReadonlyArray<string>>;
}

export interface PropositionMotif {
  readonly action: ActionProposee;
  readonly motif: string;
  readonly famille: string;
  /** Chemin principal concerné (ou « faq_track_b » pour le rappel groupé). */
  readonly chemin: string;
  /** Clé stable `(semaine, détecteur, cible)` : `<action>:<chemin>`. */
  readonly cible: string;
  readonly preuves: ReadonlyArray<string>;
  readonly cibleProposee?: string;
  readonly sources: ReadonlyArray<string>;
  /** « décision » : plafonnée à 50 par semaine, un humain tranche. */
  readonly decision: boolean;
  readonly priorite: number;
}

const estAccueil = (c: string): boolean => c === "/" || /^\/fr\/?$/.test(c);
const estCarrieres = (c: string): boolean => /^\/(?:fr\/)?carrieres\//.test(c);
const jours = (de: Date, a: Date): number => (a.getTime() - de.getTime()) / MS_JOUR;

function faire(
  action: ActionProposee,
  a: Pick<AdresseInventaire, "chemin" | "famille"> & { motif: string },
  o: {
    preuves: string[];
    cibleProposee?: string;
    sources?: ReadonlyArray<string>;
    decision?: boolean;
    concernees?: number;
  },
): PropositionMotif {
  const sources = (o.sources ?? []).slice(0, SOURCES_MAX);
  const concernees = o.concernees ?? Math.max(1, sources.length);
  return {
    action,
    motif: a.motif,
    famille: a.famille,
    chemin: a.chemin,
    cible: `${action}:${a.chemin}`.slice(0, 1000),
    preuves: o.preuves,
    ...(o.cibleProposee !== undefined ? { cibleProposee: o.cibleProposee } : {}),
    sources,
    decision: o.decision ?? false,
    priorite: concernees * POIDS[action],
  };
}

/** Une seule adresse peut recevoir plusieurs propositions d'actions DIFFÉRENTES ; l'ordre est déterministe. */
export function proposerCorrections(
  adresses: ReadonlyArray<AdresseInventaire>,
  ctx: ContexteConsignes,
): PropositionMotif[] {
  const triees = [...adresses].sort((x, y) => x.chemin.localeCompare(y.chemin));
  const sortie: PropositionMotif[] = [];
  const faqTrackB: AdresseInventaire[] = [];

  for (const a of triees) {
    const code = a.dernierCode;

    // FAQ Track B : AUCUNE 410 ni 301 avant la décision n° 1 de Will ; un seul rappel groupé.
    if (a.famille === "faq_track_b") {
      if (code === "noindex") faqTrackB.push(a);
      continue;
    }

    if (code === "introuvable_404") {
      const successeur = ctx.successeurs.get(a.chemin);
      if (
        successeur !== undefined &&
        !estAccueil(successeur) &&
        successeur !== a.chemin &&
        ctx.cibleVerifiee(successeur)
      ) {
        sortie.push(
          faire(
            "redirection_301",
            { ...a, motif: code },
            {
              preuves: [
                "successeur connu (historique des adresses)",
                "cible vérifiée : 200, indexable",
              ],
              cibleProposee: successeur,
            },
          ),
        );
      } else if (
        successeur === undefined &&
        (a.affichageLe === null || jours(a.affichageLe, ctx.maintenant) >= JOURS_SANS_AFFICHAGE)
      ) {
        sortie.push(
          faire(
            "laisser_404",
            { ...a, motif: code },
            {
              preuves: [
                `aucun successeur connu ; aucun affichage depuis ${JOURS_SANS_AFFICHAGE} jours`,
              ],
              decision: true,
            },
          ),
        );
      }
    }

    if (code === "redirection") {
      const sources = ctx.liensRediriges.get(a.chemin);
      if (sources && sources.length > 0) {
        sortie.push(
          faire(
            "corriger_liens",
            { ...a, motif: code },
            {
              preuves: [
                `${sources.length} page(s) font un lien interne vers cette adresse redirigée`,
              ],
              sources,
              concernees: sources.length,
            },
          ),
        );
      }
    }

    if (a.famille === "au_plan" && code !== null && CODES_EXCLUSION.has(code)) {
      sortie.push(
        faire(
          "retirer_du_plan",
          { ...a, motif: code },
          {
            preuves: [
              "adresse annoncée dans le plan du site mais exclue par Google (contrôle du plan, V2-1)",
            ],
          },
        ),
      );
    }

    if (a.famille === "offre_close" && estCarrieres(a.chemin)) {
      sortie.push(
        faire(
          "url_deleted",
          { ...a, motif: code ?? "offre_close" },
          {
            preuves: ["offre close encore connue de Google (emplois seulement)"],
          },
        ),
      );
    }

    if (
      a.etatAttendu === "indexable" &&
      code === "explore_non_indexe" &&
      a.depuis !== null &&
      jours(a.depuis, ctx.maintenant) > JOURS_EXPLOREE_NON_INDEXEE
    ) {
      sortie.push(
        faire(
          "enrichir_ou_fusionner",
          { ...a, motif: code },
          {
            preuves: [
              `explorée mais non indexée depuis plus de ${JOURS_EXPLOREE_NON_INDEXEE} jours`,
            ],
          },
        ),
      );
    }

    if (a.famille === "mal_codee" && (code === "erreur_5xx" || (a.statutHttp ?? 0) >= 500)) {
      sortie.push(
        faire(
          "corriger_proxy",
          { ...a, motif: code ?? "erreur_5xx" },
          {
            preuves: ["adresse mal codée qui répond en erreur de serveur (5xx) : voir le proxy"],
          },
        ),
      );
    }
  }

  if (faqTrackB.length > 0) {
    sortie.push(
      faire(
        "decision_will_1",
        { chemin: "faq_track_b", famille: "faq_track_b", motif: "noindex" },
        {
          preuves: [
            `${faqTrackB.length} adresse(s) de FAQ Track B exclues par « noindex » : rappel de la décision n° 1, aucune 410 ni redirection proposée avant`,
          ],
          sources: faqTrackB.map((x) => x.chemin),
          concernees: faqTrackB.length,
        },
      ),
    );
  }

  // Plafonds : jamais en masse.
  let decisions = 0;
  const parAction = new Map<ActionProposee, number>();
  const retenues: PropositionMotif[] = [];
  for (const p of sortie) {
    if (p.decision) {
      if (decisions >= PLAFOND_DECISIONS) continue;
      decisions += 1;
    }
    const n = parAction.get(p.action) ?? 0;
    if (n >= PLAFOND_PAR_ACTION) continue;
    parAction.set(p.action, n + 1);
    retenues.push(p);
  }
  return retenues;
}

/** Gabarit de titre en défaut (instantané R10 `seo:titres-descriptions`), déjà lu. */
export interface GabaritEnDefaut {
  readonly famille: string;
  readonly gabarit: string;
  readonly modele: string;
  readonly pages: number;
  readonly exemples: ReadonlyArray<string>;
}

/**
 * R10 → K10 : une proposition « réécrire les titres » par gabarit en défaut (recette O4 `titre_gabarit`,
 * classe B : une page témoin d'abord, mesure du taux de clic à 28 jours). Rien n'est appliqué : la
 * proposition attend une validation humaine comme les autres. Libellés : ceux de la recette O4, passés
 * par l'appelant (`motif`), pour ne pas dupliquer le texte.
 */
export function proposerReecrituresTitres(
  gabarits: ReadonlyArray<GabaritEnDefaut>,
  motif: string,
  etapes: ReadonlyArray<string>,
): PropositionMotif[] {
  return [...gabarits]
    .sort((a, b) => b.pages - a.pages || a.gabarit.localeCompare(b.gabarit))
    .slice(0, PLAFOND_PAR_ACTION)
    .map((g) =>
      faire(
        "reecrire_titres",
        { chemin: g.gabarit, famille: g.famille, motif },
        {
          preuves: [
            `${g.pages} page(s) du gabarit ont le même titre au mot près : « ${g.modele.slice(0, 120)} »`,
            ...etapes,
          ],
          sources: g.exemples,
          concernees: g.pages,
        },
      ),
    );
}
