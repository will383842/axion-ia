/**
 * Battement de cœur du robot « pilotage SEO » (V2-2) : partie PURE (aucun import serveur).
 *
 * Un « passage » = le worker a pris une tâche dans la file `seo-pilotage` (qu'elle ait travaillé ou
 * sauté sur son propre interrupteur). Une tâche qui n'a plus aucun passage depuis DEUX cadences
 * signale une tâche isolée qui ne s'exécute plus (planification perdue, job qui échoue avant
 * d'écrire son passage) : c'est ce que les crons GitHub (heures de retard) ne savent pas dire.
 *
 * ⚠️ ANGLE MORT : la tâche `battement` tourne dans le MÊME worker et la MÊME file
 * (`concurrency: 1`) que celles qu'elle surveille. Si le worker est à l'arrêt, `battement`
 * s'arrête aussi et personne n'alerte : une sonde EXTERNE (hors worker) reste nécessaire pour ce cas.
 */

const H = 3_600_000;

/**
 * Intervalle MAXIMAL attendu entre deux passages, par tâche (en ms). `battement` ne se surveille pas lui-même.
 * Écrit à la main, mais VERROUILLÉ contre `planification.ts` par `battement.spec.ts` (la cadence doit
 * couvrir le plus grand écart du motif `PATTERN_SEO_*` correspondant).
 */
export const CADENCES_MS: Readonly<Record<string, number>> = {
  "ingestion-gsc": 24 * H,
  // Toutes les 20 min, mais `inspection` (30-40 min) retient la file : marge d'une heure.
  "rattrapage-gsc": 1 * H,
  inspection: 24 * H,
  purge: 7 * 24 * H,
  "robots-ia": 24 * H,
  recalcul: 24 * H,
  // Jours ouvrés seulement : de vendredi à lundi, 72 h entre deux passages.
  "panel-geo": 72 * H,
  "bing-releve": 7 * 24 * H,
  opportunites: 7 * 24 * H,
  propositions: 7 * 24 * H,
  "mesure-effets": 24 * H,
  citabilite: 7 * 24 * H,
  "meta-statiques": 24 * H,
  exploration: 24 * H,
  "exploration-dossiers": 7 * 24 * H,
  sondes: 24 * H,
  // Maillage par lots (R9) : toutes les 4 h.
  liens: 5 * H,
  "ingestion-gsc-types": 24 * H,
  "apparences-gsc": 7 * 24 * H,
  hote: 24 * H,
  "controle-images": 7 * 24 * H,
  "sources-site": 24 * H,
  "propositions-maj": 7 * 24 * H,
  "tendances-indexation": 7 * 24 * H,
  alertes: 6 * H,
  "inventaire-urls": 24 * H,
  "inspection-hors-liste": 24 * H,
  "jsonld-validateur": 24 * H,
  "bing-releve-jour": 24 * H,
  "etalonnage-marque": 7 * 24 * H,
  "motifs-jour": 24 * H,
  "propositions-motifs": 7 * 24 * H,
  "gsc-horaire": 3 * H,
  "echantillon-familles": 24 * H,
  "analytique-horaire": 1 * H,
  "enrichis-serie": 24 * H,
  "plans-du-site": 24 * H,
  "sources-trafic": 7 * 24 * H,
  clarity: 7 * 24 * H,
  "offres-google": 24 * H,
  "veille-google": 24 * H,
  // Mensuelle (le 1er) : 31 jours au plus entre deux passages.
  "veille-docs-google": 31 * 24 * H,
  // Mensuelle aussi (le 1er).
  entite: 31 * 24 * H,
  // Toutes les 20 min, même marge que `rattrapage-gsc`.
  "pages-temoins": 1 * H,
  // Lundi 08 h 07.
  "stats-exploration-gsc": 7 * 24 * H,
  "sondeur-robots": 24 * H,
  // Cinq passages de nuit : 22 h au plus entre le dernier et le suivant.
  "coherence-plan": 24 * H,
  "gsc-ia-generative": 24 * H,
  "emails-gsc": 1 * H,
  "rapport-mensuel": 24 * H,
};

/** P-mesure-2 : avec l'archive jour × type, le relevé des apparences est attendu chaque jour. */
export function cadencesAllumees(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Readonly<Record<string, number>> {
  return env["GSC_APPARENCES_ARCHIVE_ENABLED"] === "true"
    ? { ...CADENCES_MS, "apparences-gsc": 24 * H }
    : CADENCES_MS;
}

export const CLE_PASSAGES = "seo:passages";
/** Champ réservé du hash : premier relevé du battement (la tâche n'est jugée qu'après deux cadences d'observation). */
export const CHAMP_DEPUIS = "_depuis";

/**
 * Champ réservé `_depuis:<tâche>` : première fois que le battement a vu une tâche encore jamais passée.
 * Une tâche ajoutée par une mise en ligne n'est ainsi pas jugée sur un suivi plus ancien qu'elle.
 */
export const champPremiereVue = (tache: string): string => `${CHAMP_DEPUIS}:${tache}`;

export interface TacheEnRetard {
  readonly tache: string;
  /** ISO du dernier passage ; null = aucun passage depuis le début de l'observation. */
  readonly dernierPassage: string | null;
  readonly cadenceH: number;
  readonly ageH: number;
}

/**
 * Tâches « allumées sans passage depuis 2 cadences ».
 * `passages` : champ → ISO du dernier passage. `depuis` : début de l'observation (ISO).
 * `premieresVues` : tâche → ISO, pour les tâches jamais passées.
 */
export function tachesEnRetard(
  maintenant: Date,
  passages: Readonly<Record<string, string>>,
  depuis: string | null,
  cadences: Readonly<Record<string, number>> = CADENCES_MS,
  premieresVues: Readonly<Record<string, string>> = {},
): TacheEnRetard[] {
  const t0 = depuis ? Date.parse(depuis) : Number.NaN;
  if (Number.isNaN(t0)) return [];
  const out: TacheEnRetard[] = [];
  for (const [tache, cadence] of Object.entries(cadences)) {
    const brut = passages[tache];
    const dernier = brut ? Date.parse(brut) : Number.NaN;
    // Référence : le dernier passage, sinon le début de l'observation (ou la première vue de la tâche).
    const vue = Date.parse(premieresVues[tache] ?? "");
    const reference = Number.isNaN(dernier)
      ? Math.max(t0, Number.isNaN(vue) ? t0 : vue)
      : Math.max(dernier, t0);
    const age = maintenant.getTime() - reference;
    if (age > 2 * cadence) {
      out.push({
        tache,
        dernierPassage: Number.isNaN(dernier) ? null : new Date(dernier).toISOString(),
        cadenceH: Math.round((cadence / H) * 10) / 10,
        ageH: Math.round((age / H) * 10) / 10,
      });
    }
  }
  return out.sort((a, b) => b.ageH / b.cadenceH - a.ageH / a.cadenceH);
}

/** Phrase fixe, en français simple, sans donnée : la tâche, son rythme et le temps écoulé. */
export function messageBattement(r: TacheEnRetard): { titre: string; detail: string } {
  return {
    titre: `Pilotage SEO : la tâche « ${r.tache} » n'a plus de passage depuis 2 cadences`,
    detail:
      `Rythme attendu : toutes les ${r.cadenceH} h au plus ; sans passage depuis ${r.ageH} h` +
      `${r.dernierPassage ? ` (dernier : ${r.dernierPassage})` : " (aucun depuis le début du suivi)"}. ` +
      "Deux causes possibles, que ce relevé ne distingue pas : la tâche ne se lance plus (planificateur, file seo-pilotage) " +
      "ou elle se lance et échoue avant la fin (un échec n'écrit pas de passage ; voir le journal du worker). " +
      "Ne détecte pas l'arrêt complet du worker.",
  };
}
