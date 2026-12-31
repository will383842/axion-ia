/**
 * Contrat d'interface entre la chaîne éditoriale IA et la porte qualité (C4, § 8
 * de `CONCEPTION-CHAINE-EDITORIALE-IA.md`).
 *
 * Types et fonctions PURES : la porte (`evaluerPorte`) n'est pas écrite ici, et
 * rien n'est branché. Ce fichier fixe ce que la chaîne lui envoie, ce qu'elle
 * rend, comment un verdict devient des refus enregistrables, et la décision qui
 * suit (réécriture ciblée, abandon, report, relecture humaine).
 *
 * Les noms de critères (B01…B17, W01…W10) et de verdicts sont ceux de la porte :
 * la chaîne ne les renomme pas.
 */

import {
  CRITERES_BLOQUANTS,
  codePourCritere,
  type CodeRefus,
  type CritereBloquant,
} from "./codes-refus";

/**
 * Les six contrôles jamais écrits (décision du 2026-12-05). Copie VOLONTAIRE de
 * `porte-qualite/non-branches.ts` : ce module est pur et n'importe que ses voisins ; un test
 * (`non-branches-toleres.spec.ts`) garde les deux listes identiques.
 */
const NON_BRANCHES_TOLERES: ReadonlyArray<string> = ["B02", "B04", "B09", "B10", "B12", "B16"];
const estNonBrancheTolere = (id: string): boolean => NON_BRANCHES_TOLERES.includes(id);

// ─── Constantes (valeurs de départ des conceptions) ──────────────────────────

/**
 * Note minimale pour publier. Le relèvement à 90 quand l'indexation est faible
 * (`seuilPublicationRelevee` et `indexationMinPct`, posés en base par la migration
 * `porte_qualite`) n'est appliqué par AUCUN code à ce jour.
 */
export const SEUIL_PUBLICATION_DEPART = 75;
/** Sous cette note, le verdict est `bloque`. */
export const SEUIL_BLOQUE = 70;
/** C44 : une seule réécriture de FOND par contenu (2 passages au total). Module pur : valeur dupliquée de roles/commun.ts, verrouillée par plafonds-figes.test.ts. */
export const MAX_REECRITURES = 1;
/** C44 : plafond de coût par article, en dollars (= PLAFOND_COUT_ARTICLE_USD de roles/commun.ts). Atteint, on saute la réécriture. */
export const PLAFOND_COUT_USD = 1.5;

/**
 * C50 : une seule liste de FORME, celle de la décision unique (`porte-qualite/criteres-forme.ts`, copiée ici), plus
 * B09, B11 et B12/B16 : B09, B12 et B16 ne sont pas branchés ; B11 est jugé cause par cause à
 * l'approbation (`decider`), la chaîne le dépose avec avertissements. Tout autre critère est du FOND.
 */
export const CRITERES_FORME: ReadonlyArray<CritereBloquant> = CRITERES_BLOQUANTS.filter((id) =>
  // Copie VOLONTAIRE de `porte-qualite/criteres-forme.ts` (ce module n'importe que ses voisins) :
  // `decision-unique-inventaire.spec.ts` garde les deux listes identiques.
  ["B05", "B07", "B08", "B10", "B13", "B09", "B11", "B12", "B16"].includes(id),
);
/** Critères dont l'échec est du FOND : tout bloquant hors liste de forme, B17 (report) exclu. */
export const CRITERES_FOND: ReadonlyArray<CritereBloquant> = CRITERES_BLOQUANTS.filter(
  (id) => id !== "B17" && !CRITERES_FORME.includes(id),
);
export const estCritereFond = (id: CritereBloquant): boolean => CRITERES_FOND.includes(id);

export const VERDICTS_PORTE = ["publiable", "a_corriger", "bloque"] as const;
export type VerdictPorte = (typeof VERDICTS_PORTE)[number];

export const AVERTISSEMENTS = [
  "W01",
  "W02",
  "W03",
  "W04",
  "W05",
  "W06",
  "W07",
  "W08",
  "W09",
  "W10",
] as const;
export type Avertissement = (typeof AVERTISSEMENTS)[number];

export type IdCritere = CritereBloquant | Avertissement;

export function estCritereBloquant(valeur: unknown): valeur is CritereBloquant {
  return typeof valeur === "string" && (CRITERES_BLOQUANTS as readonly string[]).includes(valeur);
}

/** Classement unique des bloquants (§ 5 de la porte). */
export type ClasseCritere = "dur" | "corrigeable" | "derogeable" | "report";

export const CLASSE_CRITERE: Readonly<Record<CritereBloquant, ClasseCritere>> = {
  B01: "dur",
  B02: "dur",
  B03: "dur",
  B04: "dur",
  B05: "derogeable",
  B06: "derogeable",
  B07: "derogeable",
  B08: "corrigeable",
  B09: "dur",
  B10: "corrigeable",
  B11: "corrigeable",
  B12: "dur",
  B13: "corrigeable",
  B14: "dur",
  B15: "dur",
  B16: "corrigeable",
  B17: "report",
};

// ─── Appel de la porte (chaîne → porte) ──────────────────────────────────────

/** Un fait du dossier de preuves (R3), tel que transmis à la porte. */
export interface FaitPreuve {
  readonly enonce: string;
  readonly extrait: string;
  readonly url: string;
  readonly editeur: string;
  /** Date de publication de la source, ISO 8601. */
  readonly datePublication: string;
}

export interface BriefPorte {
  /** Requête principale normalisée (une requête = une URL). */
  readonly requetePrincipale: string;
  readonly intention: "information" | "comparaison" | "decision";
}

/** Ce que la chaîne envoie à la porte, une fois par contenu final (R8). */
export interface EntreePorte {
  readonly contenuId: string;
  readonly titre: string;
  /**
   * Candidats au titre de la page (SERP, sans la marque) : celui du plan (CSV), puis celui du
   * stratège. L'adaptateur de la porte choisit (`choisirMetaTitre`) ; aucun candidat valide =
   * `""` et B11 retient. L'orchestrateur reste pur : il ne fait que transmettre.
   */
  readonly metaTitreImpose?: string;
  readonly metaTitreBrief?: string;
  readonly metaDescription: string;
  /**
   * Point clé de la page (B11 : 5 mots au moins). La chaîne n'en rédige pas à part : il est tiré de
   * la réponse directe (`pointCleDepuis`), jamais inventé.
   */
  readonly pointCle?: string;
  readonly corps: string;
  readonly dossierPreuves: readonly FaitPreuve[];
  readonly brief: BriefPorte;
  /**
   * Réécritures déjà faites : l'UNIQUE compteur du cycle (même compteur que la
   * porte, § 5.1). La tentative en cours vaut `reecrituresFaites + 1`.
   */
  readonly reecrituresFaites: number;
}

/**
 * Point clé tiré de la réponse directe : sa première phrase si elle compte 5 mots ou plus, sinon la
 * réponse entière. Aucun mot ajouté ; `undefined` si la réponse directe est vide.
 */
export function pointCleDepuis(directAnswer: string): string | undefined {
  const texte = directAnswer
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (texte === "") return undefined;
  const premiere = /^.+?[.!?](?=\s|$)/.exec(texte)?.[0]?.trim();
  const mots = (t: string) => t.split(/\s+/).filter(Boolean).length;
  return premiere !== undefined && mots(premiere) >= 5 ? premiere : texte;
}

// ─── Réponse de la porte (porte → chaîne) ────────────────────────────────────

/** `non_evalue` : source indisponible. Pour un bloquant, cela bloque (échec fermé). */
export type EtatCritere = "ok" | "echec" | "non_evalue";

export interface ResultatCritere {
  readonly id: IdCritere;
  readonly etat: EtatCritere;
  /** Preuve enregistrée (extrait, mesure). */
  readonly preuve: string;
  /** Raison en français simple. */
  readonly raison: string;
  /** Section en cause : sans elle, la cause n'est pas localisable. */
  readonly section?: string;
  /** Précision de cause permise par `CORRESPONDANCE_BNN` (ex. B11 → longueur). */
  readonly precision?: CodeRefus;
}

export interface SortiePorte {
  readonly versionPorte: string;
  readonly verdict: VerdictPorte;
  /** Note sur 100. */
  readonly note: number;
  readonly criteres: readonly ResultatCritere[];
}

/** L'appel peut échouer : la chaîne ne publie alors jamais (échec fermé). */
export type ResultatAppelPorte =
  | { readonly etat: "ok"; readonly sortie: SortiePorte; readonly coutUsd?: number }
  | { readonly etat: "erreur"; readonly message: string; readonly coutUsd?: number };

/** Une note valide est un nombre fini de 0 à 100. */
export function noteValide(note: number): boolean {
  return Number.isFinite(note) && note >= 0 && note <= 100;
}

/** Une section n'est localisée que si elle est non vide. */
function sectionLocalisee(section: string | undefined): section is string {
  return section !== undefined && section.trim() !== "";
}

/** Numéro de la tentative en cours (1 = premier passage), d'après l'unique compteur. */
export function tentativeEnCours(reecrituresFaites: number): number {
  return reecrituresFaites + 1;
}

/** Sous-critères de B11 rendus par la porte réelle → cause précise permise pour B11. */
const PRECISION_SOUS_CRITERE: Readonly<Record<string, CodeRefus | undefined>> = {
  B11a: "structure_titres",
  B11b: "structure_titres",
  B11c: "reponse_directe_absente",
};

interface DefautBloquant {
  readonly id: CritereBloquant;
  readonly etat: "echec" | "non_evalue";
  /** Absent quand la porte n'a rendu aucun résultat pour ce critère. */
  readonly resultat?: ResultatCritere;
}

/**
 * Bloquants qui ne sont pas « ok », dans l'ordre B01…B17. Un bloquant ABSENT de
 * la sortie vaut « non évalué » (échec fermé), jamais « ok ». Si un critère est
 * répété, le pire état l'emporte.
 */
function defautsBloquants(sortie: SortiePorte): DefautBloquant[] {
  const parId = new Map<IdCritere, ResultatCritere[]>();
  const rang = (e: EtatCritere) => (e === "ok" ? 0 : e === "non_evalue" ? 1 : 2);
  for (const brut of sortie.criteres) {
    // Sous-critères de la porte réelle (B11a, B11b, B11c) : repliés sur leur critère parent,
    // avec la cause qui leur correspond (§ 4.1 de la porte), sans écraser une précision explicite.
    const sous = /^(B\d{2})[a-z]$/.exec(brut.id);
    const parent = sous && estCritereBloquant(sous[1]) ? sous[1] : undefined;
    const precision = brut.precision ?? PRECISION_SOUS_CRITERE[brut.id];
    const c: ResultatCritere = parent
      ? { ...brut, id: parent, ...(precision !== undefined ? { precision } : {}) }
      : brut;
    parId.set(c.id, [...(parId.get(c.id) ?? []), c]);
  }
  const defauts: DefautBloquant[] = [];
  for (const id of CRITERES_BLOQUANTS) {
    const rs = parId.get(id);
    if (!rs) {
      // Les six contrôles jamais écrits (décision du 2026-12-05) : absents de la sortie, ils ne
      // bloquent pas. Présents dans la sortie (donc écrits), ils sont jugés comme les autres.
      if (estNonBrancheTolere(id)) continue;
      defauts.push({ id, etat: "non_evalue" });
      continue;
    }
    // Le pire état l'emporte ; tous les échecs d'une même famille (B11, B11a, B11b, B11c)
    // sont gardés : chacun a sa section et sa cause, et doit être corrigé.
    const pire = Math.max(...rs.map((r) => rang(r.etat)));
    if (pire === 0) continue;
    if (pire === 1) {
      const r = rs.find((x) => x.etat === "non_evalue");
      if (r) defauts.push({ id, etat: "non_evalue", resultat: r });
      continue;
    }
    // Un « non évalué » de la même famille reste un défaut : il met le contenu en attente.
    const ne = rs.find((x) => x.etat === "non_evalue");
    if (ne) defauts.push({ id, etat: "non_evalue", resultat: ne });
    const vus = new Set<string>();
    for (const r of rs) {
      if (r.etat !== "echec") continue;
      const cle = `${r.section ?? ""}|${r.precision ?? ""}`;
      if (vus.has(cle)) continue;
      vus.add(cle);
      defauts.push({ id, etat: "echec", resultat: r });
    }
  }
  return defauts;
}

/**
 * Défauts pour DÉCIDER (refus, action). B17 est branché en Q10 : tant que la porte ne rend
 * aucune ligne B17, son absence n'est pas un « B17 illisible » (qui serait un report) et ne
 * déclenche rien. `publicationAutorisee`, elle, continue d'exiger B17 « ok » : échec fermé.
 */
function defautsPourDecider(sortie: SortiePorte): DefautBloquant[] {
  return defautsBloquants(sortie).filter((d) => !(d.id === "B17" && d.resultat === undefined));
}

/**
 * Seul chemin vers la publication : appel réussi, verdict `publiable`, note
 * valide, et les 17 bloquants présents et « ok » (B17 compris). Tout le reste
 * est refusé : un critère manquant n'est pas un critère réussi.
 */
export function publicationAutorisee(resultat: ResultatAppelPorte): boolean {
  if (resultat.etat !== "ok") return false;
  const { sortie } = resultat;
  if (!noteValide(sortie.note)) return false;
  return (
    sortie.verdict === "publiable" &&
    sortie.note >= SEUIL_PUBLICATION_DEPART &&
    defautsBloquants(sortie).length === 0
  );
}

/**
 * Rien de grave et rien d'ignoré : tous les contrôles branchés ont été évalués et aucun défaut de FOND
 * (les défauts de forme sont notés). Seul B17 (coupe-circuit) peut manquer : c'est un report, jugé au
 * moment de publier. Ne publie rien : c'est une preuve, relue par la publication (réglage de console).
 */
export function porteSansReserve(sortie: SortiePorte): boolean {
  return (
    noteValide(sortie.note) &&
    sortie.note >= SEUIL_BLOQUE &&
    defautsPourDecider(sortie).every((d) => d.etat === "echec" && !estCritereFond(d.id))
  );
}

// ─── Enregistrement des refus (porte → ContenuRefus) ─────────────────────────

/** Une ligne de refus, prête à être écrite par `ContenuRefus` (§ 7.1). */
export interface RefusEnregistrable {
  readonly role: "porte";
  readonly contenuId: string;
  readonly code: CodeRefus;
  /** Critère exact (Bnn) : distingue B03 de B04 malgré un code commun. Absent si le refus tient à la note seule. */
  readonly critere?: CritereBloquant;
  readonly raison: string;
  readonly preuve: string;
  readonly section?: string;
  readonly tentative: number;
  readonly versionPorte: string;
  readonly coutUsd: number;
  readonly versionPrompt?: string;
  readonly versionBrief?: string;
}

export interface ContexteRefus {
  readonly contenuId: string;
  /** L'unique compteur du cycle ; la tentative enregistrée vaut `reecrituresFaites + 1`. */
  readonly reecrituresFaites: number;
  /** Coût déjà dépensé sur ce contenu. */
  readonly coutUsd: number;
  readonly versionPrompt?: string;
  readonly versionBrief?: string;
}

/**
 * Règle UNIQUE du report, partagée par `refusDepuisVerdict` et `actionApresVerdict`
 * (elles ne doivent jamais diverger) : § 5 de la porte, « seul B17 échoue » (un B04 non évalué ne compte pas comme un échec) (plafond du jour
 * ou coupe-circuit ; B17 illisible = report, jamais blocage) et note ≥ 70 → le contenu attend,
 * sans réécriture ni abandon. Si un autre bloquant est en défaut, la règle ordinaire s'applique.
 * `defauts` vient de `defautsPourDecider` : un B17 que la porte ne rend pas encore n'y figure pas.
 */
function reportAttendu(defauts: readonly DefautBloquant[], note: number): boolean {
  if (note < SEUIL_BLOQUE) return false;
  if (!defauts.some((d) => d.id === "B17")) return false;
  // B04 non évalué (liste réglementaire pas encore activée) n'est pas un échec : le contenu attend de toute façon.
  return defauts.every((d) => d.id === "B17" || (d.id === "B04" && d.etat === "non_evalue"));
}

/**
 * Lignes de refus d'un verdict :
 * - une par échec de bloquant, dédoublonnée par section et précision de cause (B17 exclu : c'est un report ; si B17 est en défaut avec une note ≥ 70, aucune ligne) ;
 * - un bloquant « non évalué » n'est PAS un refus (c'est une panne de source :
 *   elle ne doit pas fausser les statistiques de refus) ;
 * - note invalide : aucune ligne (panne, mise en attente) ;
 * - si le verdict n'est pas publiable alors qu'aucun refus n'a été produit
 *   (note sous le seuil, ou B17 seul avec une note sous 70), une ligne `autre` sans critère, pour que ce refus ne
 *   se perde pas ;
 * - les avertissements ne sont jamais des refus.
 */
export function refusDepuisVerdict(sortie: SortiePorte, ctx: ContexteRefus): RefusEnregistrable[] {
  const base = {
    role: "porte" as const,
    contenuId: ctx.contenuId,
    // Compteurs corrompus : on borne (tentative maximale, coût 0) plutôt que d'écrire NaN.
    tentative: tentativeEnCours(
      Number.isInteger(ctx.reecrituresFaites) && ctx.reecrituresFaites >= 0
        ? ctx.reecrituresFaites
        : MAX_REECRITURES,
    ),
    versionPorte: sortie.versionPorte,
    coutUsd: Number.isFinite(ctx.coutUsd) && ctx.coutUsd >= 0 ? ctx.coutUsd : 0,
    ...(ctx.versionPrompt !== undefined ? { versionPrompt: ctx.versionPrompt } : {}),
    ...(ctx.versionBrief !== undefined ? { versionBrief: ctx.versionBrief } : {}),
  };
  // Note invalide : panne de la porte, pas faute du contenu (action : mise en attente).
  if (!noteValide(sortie.note)) return [];
  const defauts = defautsPourDecider(sortie);
  // Report (B17 en défaut, note ≥ 70) : le contenu attend, aucune ligne de refus.
  if (reportAttendu(defauts, sortie.note)) return [];
  // Bloquant hors B04 non jugé (source en panne) : mise en attente, donc aucune ligne de refus.
  if (defauts.some((d) => d.etat === "non_evalue" && d.id !== "B17" && d.id !== "B04")) return [];
  const refus: RefusEnregistrable[] = [];
  const lignesVues = new Set<string>();
  for (const d of defauts) {
    if (d.etat !== "echec" || !d.resultat || CLASSE_CRITERE[d.id] === "report") continue;
    const code = codePourCritere(d.id, d.resultat.precision);
    const cle = `${d.id}|${code}|${d.resultat.section ?? ""}`;
    if (lignesVues.has(cle)) continue;
    lignesVues.add(cle);
    refus.push({
      ...base,
      code: codePourCritere(d.id, d.resultat.precision),
      critere: d.id,
      raison: d.resultat.raison,
      preuve: d.resultat.preuve,
      ...(sectionLocalisee(d.resultat.section) ? { section: d.resultat.section } : {}),
    });
  }
  const nonEvalues = defauts.filter((d) => d.etat === "non_evalue" && d.id !== "B17");
  // Mise en attente ou relecture humaine (B04 seul, note suffisante) : pas un refus.
  const enAttente = nonEvalues.some((d) => d.id !== "B04");
  const relecturePrevue =
    nonEvalues.length > 0 &&
    nonEvalues.every((d) => d.id === "B04") &&
    sortie.note >= SEUIL_PUBLICATION_DEPART;
  const noteSousSeuil = sortie.verdict !== "publiable" || sortie.note < SEUIL_PUBLICATION_DEPART;
  if (noteSousSeuil && refus.length === 0 && !enAttente && !relecturePrevue) {
    refus.push({
      ...base,
      code: "autre",
      raison:
        sortie.note < SEUIL_PUBLICATION_DEPART
          ? `Note de ${sortie.note} sur 100, sous le seuil de publication`
          : `Verdict « ${sortie.verdict} » sans critère en défaut (seuil réglé plus haut dans la console, ou sortie de la porte incohérente)`,
      preuve: "",
    });
  }
  return refus;
}

// ─── Décision après verdict (cycle du § 4) ───────────────────────────────────

export interface CorrectionLocalisee {
  readonly critere: IdCritere;
  readonly section: string;
  readonly code: CodeRefus;
}

/** Une correction par (critère, section, code) : la même demande n'est pas faite deux fois. */
function sansDoublon(corrections: readonly CorrectionLocalisee[]): CorrectionLocalisee[] {
  const vus = new Set<string>();
  return corrections.filter((c) => {
    const cle = `${c.critere}|${c.section}|${c.code}`;
    if (vus.has(cle)) return false;
    vus.add(cle);
    return true;
  });
}

export interface EtatCycle {
  readonly reecrituresFaites: number;
  readonly coutUsd: number;
}

export type ActionApresVerdict =
  | { readonly action: "relecture_humaine" }
  | { readonly action: "reporter" }
  /** Source indisponible ou note invalide : on ne publie pas, on ne détruit pas, on ne compte pas de refus. */
  | { readonly action: "mettre_en_attente"; readonly criteres: readonly CritereBloquant[] }
  /** Bloquant dérogeable seul (B05, B06, B07) : un humain tranche (dérogation motivée, fusion ou abandon). */
  | { readonly action: "derogation_ou_fusion"; readonly criteres: readonly CritereBloquant[] }
  | { readonly action: "reecrire"; readonly corrections: readonly CorrectionLocalisee[] }
  /** C44 : seuls des critères de FORME en échec, note ≥ 70 : on dépose avec avertissements, sans réécriture payante. */
  | {
      readonly action: "publier_apres_avertissements";
      readonly criteres: readonly CritereBloquant[];
    }
  | { readonly action: "abandonner"; readonly code: CodeRefus };

/**
 * Ce que fait la chaîne d'un verdict. Ordre des règles :
 * 1. note invalide → mise en attente ;
 * 2. seul B17 en défaut (échec ou illisible, éventuellement avec B04 non évalué), note ≥ 70 → report (ni réécriture ni abandon) ;
 * 3. publiable et sans défaut → relecture humaine (jamais de publication directe) ;
 * 4. bloquant (hors B17) non évalué ou absent, sans échec → mise en attente,
 *    sauf B04 seul : relecture humaine (§ 5 de la porte) ; un non évalué hors B04
 *    met en attente même avec un échec ;
 * 5. seuls des dérogeables en échec → `derogation_ou_fusion` (avant le plafond :
 *    une dérogation ne consomme pas de réécriture) ;
 * 6. plafond de réécritures ou de coût atteint, ou compteur invalide → abandon
 *    `plafond_atteint` ;
 * 7. échec dur ou corrigeable sans section non vide → abandon (non localisable) ;
 * 8. sinon réécriture ciblée des sections en cause (échecs bloquants non
 *    dérogeables) ; sans aucun bloquant en échec (note basse), les corrections
 *    viennent des avertissements localisés, à défaut → abandon `autre`.
 */
export function actionApresVerdict(sortie: SortiePorte, etat: EtatCycle): ActionApresVerdict {
  const defauts = defautsPourDecider(sortie);
  if (!noteValide(sortie.note)) {
    return { action: "mettre_en_attente", criteres: [...new Set(defauts.map((d) => d.id))] };
  }
  if (reportAttendu(defauts, sortie.note)) return { action: "reporter" };
  if (
    sortie.verdict === "publiable" &&
    sortie.note >= SEUIL_PUBLICATION_DEPART &&
    defauts.length === 0
  ) {
    return { action: "relecture_humaine" };
  }
  const echecs = defauts.filter(
    (d): d is DefautBloquant & { resultat: ResultatCritere } =>
      d.etat === "echec" && d.resultat !== undefined && CLASSE_CRITERE[d.id] !== "report",
  );
  const nonEvalues = defauts.filter((d) => d.etat === "non_evalue" && d.id !== "B17");
  // Un bloquant hors B04 non jugé (source en panne) : on attend, même s'il y a aussi un échec
  // (pas de réécriture ni de dérogation fondée sur une évaluation incomplète).
  if (nonEvalues.some((d) => d.id !== "B04")) {
    return { action: "mettre_en_attente", criteres: [...new Set(nonEvalues.map((d) => d.id))] };
  }
  if (echecs.length === 0 && nonEvalues.length > 0) {
    // § 5 de la porte : « B04 non évalué = relecture humaine » (liste réglementaire pas encore activée).
    // Cette relecture est un autre chemin que `publicationAutorisee` (qui exige B04 « ok »).
    // Seulement si la note le permet : un contenu faible n'est jamais envoyé « faute de mieux ».
    if (sortie.note >= SEUIL_PUBLICATION_DEPART) return { action: "relecture_humaine" };
  }
  // C44 : seuls des échecs de FORME (corrigeables ou dérogeables), aucun critère non évalué, note ≥ 70 :
  // avertissements, ni réécriture payante ni attente humaine.
  if (
    echecs.length > 0 &&
    nonEvalues.length === 0 &&
    sortie.note >= SEUIL_BLOQUE &&
    echecs.every((d) => !estCritereFond(d.id))
  ) {
    return {
      action: "publier_apres_avertissements",
      criteres: [...new Set(echecs.map((d) => d.id))],
    };
  }
  const aCorriger = echecs.filter((d) => CLASSE_CRITERE[d.id] !== "derogeable");
  // Une dérogation ne consomme aucune réécriture : elle passe avant le plafond.
  // Sous 70, une dérogation ne rendrait rien publiable : pas de temps humain perdu.
  if (echecs.length > 0 && aCorriger.length === 0 && sortie.note >= SEUIL_BLOQUE) {
    return { action: "derogation_ou_fusion", criteres: [...new Set(echecs.map((d) => d.id))] };
  }
  // Compteurs corrompus (NaN, négatif) : plafond atteint, jamais « illimité » (échec fermé).
  const compteurOk =
    Number.isInteger(etat.reecrituresFaites) &&
    etat.reecrituresFaites >= 0 &&
    Number.isFinite(etat.coutUsd) &&
    etat.coutUsd >= 0;
  if (
    !compteurOk ||
    etat.reecrituresFaites >= MAX_REECRITURES ||
    etat.coutUsd >= PLAFOND_COUT_USD
  ) {
    return { action: "abandonner", code: "plafond_atteint" };
  }
  // Dérogeable seul sous 70 : ni dérogation ni réécriture de style, on abandonne avec son code.
  const premierEchec = echecs[0];
  if (premierEchec && aCorriger.length === 0) {
    return {
      action: "abandonner",
      code: codePourCritere(premierEchec.id, premierEchec.resultat.precision),
    };
  }
  const sansSection = aCorriger.find((d) => !sectionLocalisee(d.resultat.section));
  if (sansSection) {
    return {
      action: "abandonner",
      code: codePourCritere(sansSection.id, sansSection.resultat.precision),
    };
  }
  if (aCorriger.length > 0) {
    return {
      action: "reecrire",
      corrections: sansDoublon(
        aCorriger.map((d) => ({
          critere: d.id,
          section: d.resultat.section as string,
          code: codePourCritere(d.id, d.resultat.precision),
        })),
      ),
    };
  }
  const avertissements = sortie.criteres.filter(
    (c): c is ResultatCritere & { section: string } =>
      (AVERTISSEMENTS as readonly string[]).includes(c.id) &&
      c.etat === "echec" &&
      sectionLocalisee(c.section),
  );
  if (avertissements.length === 0) return { action: "abandonner", code: "autre" };
  return {
    action: "reecrire",
    corrections: sansDoublon(
      avertissements.map((c) => ({
        critere: c.id,
        section: c.section,
        code: "style" as const,
      })),
    ),
  };
}

/**
 * Lot porte : les échecs bloquants du verdict, SEULEMENT s'ils sont tous « corrigeables » (réponse
 * directe, complétude, maillage, appels à l'action…) et qu'aucun critère n'est non évalué. Un dur ou
 * un dérogeable (sources, faits, doctrine, marque…) rend `null` : le refus reste strict.
 */
export function defautsCorrigeablesSeuls(sortie: SortiePorte): ResultatCritere[] | null {
  const defauts = defautsPourDecider(sortie);
  if (defauts.some((d) => d.etat === "non_evalue")) return null;
  const echecs = defauts.filter((d) => d.etat === "echec");
  if (echecs.length === 0) return null;
  if (echecs.some((d) => d.resultat === undefined || CLASSE_CRITERE[d.id] !== "corrigeable")) {
    return null;
  }
  return echecs.map((d) => d.resultat as ResultatCritere);
}
