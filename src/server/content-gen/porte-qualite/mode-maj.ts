/**
 * Porte qualité : mode « mise à jour » (Q15, conception § 3 P4, § 11 chemins 7 et 8).
 *
 * Les écritures APRÈS publication traversent la même porte que le point final (Q10), mais
 * avec le mode `maj` dans `content_quality_verdicts`. Deux appelants :
 *
 *  - la mise à jour automatique de l'équipe éditoriale : personne ne lit un avertissement
 *    avant l'écriture, donc tout verdict non « publiable » est retenu (échec fermé) ;
 *  - l'édition manuelle (et le désarchivage) : un humain assume les avertissements, seuls
 *    B01 (doctrine) et B03 (faits canoniques) restent bloquants (§ 11, chemin 8).
 *
 * Interrupteur : `CONTENT_PORTE_QUALITE`, le drapeau du point final Q10, ÉTEINT par défaut.
 * Éteint, ce module ne lit rien, n'écrit rien et rend « inerte » : le comportement d'avant
 * est strictement conservé. Module pur : toutes les E/S sont injectées.
 */

import {
  contexteDepuisEnv,
  ligneDepuisVerdict,
  reglagesDepuisConfig,
  type LigneVerdictEcrite,
} from "./observation";
import { DRAPEAU_POINT_FINAL, pointFinalActif } from "./point-final";
import { PREFIXE_CAUSE_LEGERE } from "./criteres/completude";
import { decider } from "./decision-unique";
import { echapper, nettoyer, titres } from "./html";
import { evaluerPorte } from "./porte";
import type {
  AuteurPorte,
  ContenuPorte,
  ContextePorte,
  MotifRefus,
  Source,
  VerdictPorte,
} from "./types";

export { DRAPEAU_POINT_FINAL };

/** `mise_a_jour` : écriture automatique. `manuel` : un humain valide l'écran. */
export type ModePorteMiseAJour = "mise_a_jour" | "manuel";

/** Auteur posé par le site sur les articles publiés (aucun faux auteur, § 9.4). */
export const AUTEUR_SITE: AuteurPorte = { nom: "Axion-IA", type: "Organization", reel: true };

export interface EntreePorteMiseAJour {
  readonly articleId: string;
  readonly contentType: string;
  readonly titre: string;
  readonly metaDescription?: string | null | undefined;
  readonly corpsHtml: string;
  readonly directAnswer?: string | null | undefined;
  readonly keyTakeaway?: string | null | undefined;
  readonly champsSupplementaires?: Readonly<Record<string, string | undefined>> | undefined;
  readonly auteur?: AuteurPorte | null | undefined;
  /** Date de première publication (AAAA-MM-JJ ou datetime). */
  readonly datePublished?: string | null | undefined;
  /** Date de modification réellement appliquée ; `null` si le corps n'en reçoit pas. */
  readonly dateModified?: string | null | undefined;
  /** Corps déjà publié, pour B14 : une date de modification sans changement réel est refusée. */
  readonly corpsDejaPublie?: string | null | undefined;
  /** Vrai pour la mise à jour de la page propriétaire d'une intention `couverte` (§ 7.1). */
  readonly miseAJourDeLaPageProprietaire?: boolean | undefined;
}

/** Entrée de mise à jour → contenu à noter. Le corps est obligatoire : sans lui, rien n'est évalué. */
export function contenuDepuisMiseAJour(e: EntreePorteMiseAJour): ContenuPorte {
  return {
    contentType: e.contentType,
    titre: e.titre,
    metaDescription: e.metaDescription ?? null,
    corpsHtml: e.corpsHtml,
    directAnswer: e.directAnswer ?? null,
    keyTakeaway: e.keyTakeaway ?? null,
    champsSupplementaires: e.champsSupplementaires ?? {},
    miseAJour: true,
    auteur: e.auteur ?? AUTEUR_SITE,
    datePublished: e.datePublished ?? null,
    dateModified: e.dateModified ?? null,
  };
}

export interface DecisionPorteMiseAJour {
  readonly refuse: boolean;
  /** Motifs qui bloquent réellement l'écriture (en français simple). */
  readonly raisons: ReadonlyArray<string>;
  /** Motifs « avertissement » : visibles en console, sans bloquer une édition humaine. */
  readonly avertissements: ReadonlyArray<MotifRefus>;
  /** Identifiants des critères qui bloquent (vide si l'écriture est autorisée). */
  readonly idsBloquants?: ReadonlyArray<string>;
}

/**
 * Critères qui dépendent d'une source de données pas encore branchée en production (registre
 * des intentions, voisins sémantiques, page propriétaire et santé des liens). Quand leur source
 * manque ils rendent `non_evalue` : ce n'est pas un constat sur le texte. Un critère de cette
 * liste qui a réellement échoué (`echec`) bloque toujours.
 */

/** Éléments facultatifs du mode `mise_a_jour` : calculés par l'appelant. */
export interface ComparaisonMiseAJour {
  /** Verdict du corps SEUL (sans le H1 de contrôle) : B11 compte les mots, le titre ne doit pas les gonfler. */
  readonly verdictCorpsSeul?: VerdictPorte | undefined;
  /** Corps déjà publié, évalué avec le même contexte (conservé pour la trace ; la décision ne le lit plus). */
  readonly verdictAvant?: VerdictPorte | undefined;
}

const enMotif = (note: string): MotifRefus => {
  const texte = note.replace(PREFIXE_CAUSE_LEGERE, "");
  const m = /^(B\d+[a-z]?) : (.*)$/.exec(texte);
  return {
    id: m?.[1] ?? "FORME",
    classe: "corrigeable",
    statut: "echec",
    raison: m?.[2] ?? texte,
  };
};

/**
 * DÉCISION d'une écriture après publication : celle de `decider` (décision unique, C50), jamais une
 * tolérance propre. La forme est notée (`avertissements`), le fond refuse.
 *  - `mise_a_jour` : B11 (mots) et B14 (texte identique, date neuve) sont lus sur le corps seul quand on le
 *    fournit : le H1 de contrôle n'ajoute aucun mot et rend le texte toujours « différent » ;
 *  - `manuel` (édition ou désarchivage par un humain) : seuls B01 (doctrine) et B03 (faits canoniques)
 *    refusent, le reste du fond est montré en avertissement (décision antérieure, conservée).
 */
export function deciderModeMiseAJour(
  verdict: VerdictPorte,
  mode: ModePorteMiseAJour,
  comparaison?: ComparaisonMiseAJour,
  contenu?: ContenuPorte,
  contexte?: ContextePorte,
): DecisionPorteMiseAJour {
  // Les critères pas encore branchés (`criteresAbsents`) ne sont ni des défauts ni des avertissements.
  const absents = new Set(verdict.criteresAbsents);
  let jugé: VerdictPorte = {
    ...verdict,
    motifs: verdict.motifs.filter((m) => !absents.has(m.id)),
  };
  if (mode === "mise_a_jour") {
    const corpsSeul = comparaison?.verdictCorpsSeul;
    const surCorpsSeul = (id: string): boolean => id === "B11" || id === "B14";
    if (corpsSeul) {
      jugé = {
        ...verdict,
        motifs: [
          ...jugé.motifs.filter((m) => !surCorpsSeul(m.id)),
          ...corpsSeul.motifs.filter((m) => surCorpsSeul(m.id) && !absents.has(m.id)),
        ],
      };
    }
  }
  const d = decider(jugé, contenu, contexte);
  if (mode === "manuel") {
    const bloquants = d.motifsFond.filter((f) => /^B0[13] : /.test(f));
    return {
      refuse: bloquants.length > 0,
      raisons: bloquants,
      avertissements: [
        ...d.notesForme.map(enMotif),
        ...d.motifsFond.filter((f) => !/^B0[13] : /.test(f)).map(enMotif),
      ],
    };
  }
  return {
    refuse: d.bloque,
    raisons: [...d.motifsFond],
    avertissements: d.notesForme.map(enMotif),
    ...(d.bloque ? { idsBloquants: [...d.criteresFond] } : {}),
  };
}

/** Corps + H1 réel de la page, si le corps n'en porte pas et que le titre est connu. */
export function corpsAvecH1(titre: string, corps: string): string {
  const aUnH1 = titres(nettoyer(corps)).some((t) => t.niveau === 1);
  if (aUnH1 || !titre.trim()) return corps;
  return `<h1>${echapper(titre.trim())}</h1>\n${corps}`;
}

export type IssuePorteMiseAJour =
  | { readonly action: "inerte" }
  | {
      readonly action: "autoriser";
      readonly verdict: VerdictPorte;
      readonly avertissements: ReadonlyArray<MotifRefus>;
    }
  | {
      readonly action: "retenir";
      readonly code: string;
      readonly raison: string;
      readonly verdict?: VerdictPorte;
    };

export interface DepsPorteMiseAJour {
  readonly lireConfig: (cle: string) => Promise<unknown>;
  readonly ecrireVerdict: (ligne: LigneVerdictEcrite) => Promise<unknown>;
  readonly maintenant: () => Date;
  readonly journal: (message: string, detail?: Record<string, unknown>) => void;
}

const estTableAbsente = (e: unknown): boolean =>
  typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";

const sourceCorps = (corps: string | null | undefined): Source<string | null> => ({
  etat: "ok",
  valeur: corps ?? null,
});

/**
 * Applique la porte à une écriture après publication. Drapeau éteint : « inerte ».
 *
 * Échec fermé : une erreur, une sortie inexploitable ou un verdict non enregistré retient
 * l'écriture dans les deux modes. Le mode manuel n'allège que la LISTE des bloquants
 * (B01 et B03), jamais l'exigence d'un verdict enregistré : aucun chemin n'écrit sans lui.
 */
export async function appliquerPorteMiseAJour(
  entree: EntreePorteMiseAJour,
  mode: ModePorteMiseAJour,
  deps: DepsPorteMiseAJour,
  env: Readonly<Record<string, string | undefined>>,
): Promise<IssuePorteMiseAJour> {
  if (!pointFinalActif(env)) return { action: "inerte" };
  try {
    if (!entree.corpsHtml || !entree.corpsHtml.trim()) {
      return {
        action: "retenir",
        code: "porte_sortie_inexploitable",
        raison: "Corps vide : la mise à jour ne peut pas être évaluée.",
      };
    }
    let config: unknown = null;
    try {
      config = await deps.lireConfig("porte_qualite");
    } catch {
      // Réglages illisibles : défauts, figés dans la ligne écrite.
    }
    const maintenant = deps.maintenant();
    const contenu = contenuDepuisMiseAJour(entree);
    const contexte = {
      ...contexteDepuisEnv(reglagesDepuisConfig(config), maintenant, env),
      corpsDejaPublie: sourceCorps(entree.corpsDejaPublie),
      ...(entree.miseAJourDeLaPageProprietaire !== undefined
        ? { miseAJourDeLaPageProprietaire: entree.miseAJourDeLaPageProprietaire }
        : {}),
    };
    let verdict: VerdictPorte;
    let comparaison: ComparaisonMiseAJour | undefined;
    if (mode === "mise_a_jour") {
      // Le titre est porté par la page, pas par le corps : on évalue un corps de contrôle qui
      // porte le H1 réel (B11a, B11c). Le texte écrit en base n'est pas modifié.
      const avecH1 = corpsAvecH1(entree.titre, entree.corpsHtml);
      verdict = evaluerPorte({ ...contenu, corpsHtml: avecH1 }, contexte);
      const verdictCorpsSeul =
        avecH1 === entree.corpsHtml ? undefined : evaluerPorte(contenu, contexte);
      const avant = entree.corpsDejaPublie;
      const verdictAvant =
        typeof avant === "string" && avant.trim()
          ? evaluerPorte({ ...contenu, corpsHtml: avant }, contexte)
          : undefined;
      comparaison = { verdictCorpsSeul: verdictCorpsSeul ?? verdict, verdictAvant };
    } else {
      verdict = evaluerPorte(contenu, contexte);
    }
    const decision = deciderModeMiseAJour(verdict, mode, comparaison, contenu, contexte);
    try {
      const brute = ligneDepuisVerdict(null, contenu, verdict, "maj", entree.articleId);
      // Critères tolérés : tracés dans l'enveloppe JSON existante (aucune migration).
      const ligneEcrite: LigneVerdictEcrite =
        decision.avertissements.length > 0
          ? {
              ...brute,
              criteres: {
                ...brute.criteres,
                toleres: decision.avertissements.map((m) => ({ id: m.id, raison: m.raison })),
              },
            }
          : brute;
      await deps.ecrireVerdict(ligneEcrite);
    } catch (e) {
      // Échec fermé : sans trace du verdict, aucune écriture.
      const absente = estTableAbsente(e);
      deps.journal(absente ? "porte_maj_table_absente" : "porte_maj_ecriture", {
        articleId: entree.articleId,
        mode,
      });
      return {
        action: "retenir",
        code: absente ? "porte_table_absente" : "porte_ecriture_impossible",
        raison: "Le verdict de la porte n'a pas pu être enregistré : écriture refusée.",
        verdict,
      };
    }
    if (decision.refuse) {
      const ids = (decision.idsBloquants ?? verdict.motifs.map((m) => m.id)).join(",");
      return {
        action: "retenir",
        code: `porte_maj:${ids}`.slice(0, 200),
        raison: decision.raisons.join(" ; ").slice(0, 600),
        verdict,
      };
    }
    return { action: "autoriser", verdict, avertissements: decision.avertissements };
  } catch (e) {
    deps.journal("porte_maj_erreur", {
      articleId: entree.articleId,
      mode,
      message: e instanceof Error ? e.message : "erreur inconnue",
    });
    return {
      action: "retenir",
      code: "porte_erreur",
      raison: "Erreur de la porte : écriture refusée.",
    };
  }
}
