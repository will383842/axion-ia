/**
 * R3 · Collecteur de faits sourcés et datés (conception § 3, PR C5). Modèle : Sonnet + web.
 *
 * Répond aux questions factuelles du brief avec des sources primaires DATÉES. Le modèle propose,
 * le CODE décide : chaque fait est refusé s'il n'a pas
 *  - une URL réellement lue par l'outil (liste `sources` de la réponse) ;
 *  - un extrait EXACT retrouvé dans le texte de la page lue (aucun fait sans extrait) ;
 *  - une date de publication ; une source de moins de 3 ans (sauf texte de référence) ;
 *  - une confiance haute ou moyenne (en cas de doute, écarté) ;
 *  - une valeur chiffrée présente telle quelle dans l'extrait.
 * Dossier valide : au moins 3 sources distinctes et, sur un sujet d'IA ou de réglementation,
 * au moins une de moins de 18 mois (B09 de la porte). Sinon verdict `dossier_insuffisant`.
 *
 * Module sans entrée-sortie : l'appel au modèle est injecté. Aucune écriture en base ici : le
 * dossier sort en lignes prêtes pour `ContenuFait` (statut « propose »). Une valeur n'entre dans
 * `CHIFFRES_VERIFIES` qu'après relecture humaine (statut « verifie »).
 */

import { z } from "zod";
import {
  CONSIGNE_DONNEES,
  appelerRole,
  encadrerDonnees,
  diagnosticDe,
  lireJson,
  lireJsonAvecUneCorrection,
  PlafondAtteintError,
  listeFermee,
  type AppelModele,
  type CompteurCout,
} from "./commun";
import { schemaJsonDe } from "./schema-json";
import { normaliserUrl } from "./sortie-structuree";
import type { ChiffreVerifie } from "../../kb/chiffres-verifies";
import { nombresDe } from "./nombres";
import { MARQUE_DESACCORD } from "../desaccord";

/** Seuls ces domaines peuvent porter un « texte de référence » exempté de la règle des 3 ans. */
export const DOMAINES_TEXTE_REFERENCE = [
  "legifrance.gouv.fr",
  "eur-lex.europa.eu",
  "journal-officiel.gouv.fr",
  "service-public.fr",
];

/** Plafond de recherches de la phase de collecte (relevé de 4 à 8, conception § 3 R3). */
export const PLAFOND_RECHERCHES_COLLECTE = 8;
export const MAX_LECTURES_COLLECTE = 10;
export const SOURCES_DISTINCTES_MIN = 3;
export const AGE_MAX_SOURCE_MOIS = 36;
export const AGE_MAX_SOURCE_SENSIBLE_MOIS = 18;
const EXTRAIT_MIN_CARACTERES = 15;
const MAX_FAITS = 30;
const ENONCE_MAX = 1000;
export { MARQUE_DESACCORD };

export const RAISONS_ECART_FAIT = [
  "url_non_lue",
  "extrait_introuvable",
  "extrait_trop_court",
  "date_absente",
  "date_invalide",
  "source_trop_ancienne",
  "confiance_basse",
  "valeur_absente_de_l_extrait",
  "enonce_hors_extrait",
  "date_future",
  "annee_absente_de_la_page",
  "reference_non_admise",
] as const;
export type RaisonEcartFait = (typeof RAISONS_ECART_FAIT)[number];

export const CONFIANCES_FAIT = ["haute", "moyenne", "basse"] as const;

const faitBrutSchema = z
  .object({
    enonce: z.string().trim().min(1).max(ENONCE_MAX),
    valeur: z.string().trim().min(1).max(100).nullish(),
    extrait: z.string().trim().min(1),
    url: z.string().trim().min(1).max(1000),
    editeur: z.string().trim().min(1).max(200).nullish(),
    datePublication: z.string().trim().nullish(),
    confiance: listeFermee(CONFIANCES_FAIT, {
      elevee: "haute",
      forte: "haute",
      high: "haute",
      moyen: "moyenne",
      medium: "moyenne",
      faible: "basse",
      low: "basse",
    }),
    texteReference: z.boolean().optional(),
    // Mal typé ou trop long : traité comme absent, sans rendre toute la réponse hors schéma.
    contreditUrl: z.string().trim().max(1000).nullish().catch(undefined),
  })
  .strict();

/** Plafond de sortie de l'appel du rôle, repris tel quel par son éventuelle correction JSON. */
const MAX_TOKENS_COLLECTEUR = 12000;

const sortieSchema = z.object({ faits: z.array(faitBrutSchema).max(MAX_FAITS) }).strict();

export interface FaitSource {
  readonly enonce: string;
  readonly valeur: string | null;
  readonly extrait: string;
  readonly url: string;
  readonly editeur: string | null;
  /** Date de publication de la source (AAAA-MM-JJ). */
  readonly datePublication: string;
  readonly confiance: "haute" | "moyenne";
  readonly texteReference: boolean;
}

export interface EntreeCollecte {
  readonly sujet: string;
  readonly questionsFactuelles: ReadonlyArray<string>;
  /** Sujet d'IA ou de réglementation : exige une source de moins de 18 mois. */
  readonly sujetSensible: boolean;
  readonly maintenant: Date;
}

export interface ResultatCollecte {
  readonly verdict: "dossier_complet" | "dossier_insuffisant";
  readonly faits: ReadonlyArray<FaitSource>;
  readonly ecartes: ReadonlyArray<{ readonly enonce: string; readonly raison: RaisonEcartFait }>;
  /** Raison en français simple quand le dossier est insuffisant. */
  readonly raison: string | null;
  /** URL déclarées contradictoires sans paire (le fait déclarant reste marqué). */
  readonly desaccordsSansPaire?: ReadonlyArray<string>;
  /** Réponse illisible : erreur de schéma + extrait borné de la réponse brute (colonne `preuve`). */
  readonly diagnostic?: string;
}

export const SYSTEM_COLLECTEUR = [
  "Tu es le collecteur de faits d'une équipe éditoriale pour le décideur du public visé (TPE, PME, association, collectivité…, sans priorité).",
  "Tu réponds aux questions factuelles avec des sources PRIMAIRES : statistiques publiques, textes officiels, études, documentation d'éditeurs. Cherche avec web_search, lis avec web_fetch.",
  "Pour chaque fait, donne : enonce (une phrase), valeur (le chiffre tel qu'écrit, sinon null), extrait (copie EXACTE, mot pour mot, d'une phrase de la page lue), url (la page lue), editeur, datePublication (AAAA-MM-JJ, date de la source), confiance (haute, moyenne ou basse), texteReference (true seulement pour un texte de loi ou une norme de référence).",
  `RÈGLES DE RECEVABILITÉ (le code refuse tout fait qui y déroge) : au moins ${SOURCES_DISTINCTES_MIN} sources d'hôtes (noms de domaine) DIFFÉRENTS dans l'ensemble des faits ; datePublication COMPLÈTE au format AAAA-MM-JJ (jamais l'année seule) ; source de moins de ${AGE_MAX_SOURCE_MOIS} mois (18 mois sur un sujet d'IA ou de réglementation), sauf texte de loi ou norme de référence ; l'année de publication doit figurer sur la page lue.`,
  "Deux sources officielles se contredisent-elles sur un même point ? Garde les deux faits et mets dans contreditUrl l'URL de l'autre.",
  "Aucun fait sans extrait exact. En cas de doute, n'écris pas le fait. Jamais de résultat chiffré attribué à Axion-IA.com.",
  `Valeurs admises de confiance (copie-les exactement) : ${CONFIANCES_FAIT.join(", ")}.`,
  CONSIGNE_DONNEES,
  `Longueurs : enonce 1000 caractères au plus, valeur 100, url 1000, editeur 200 ; ${MAX_FAITS} faits au plus.`,
  'Réponds uniquement par un objet JSON : {"faits":[...]}. Exemple : {"faits":[{"enonce":"Le délai maximal de paiement est de 60 jours.","valeur":"60 jours","extrait":"Le délai convenu entre les parties ne peut dépasser soixante jours.","url":"https://exemple.gouv.fr/page","editeur":"Administration","datePublication":"2026-03-01","confiance":"haute","texteReference":false}]}.',
].join("\n");

function construireUser(e: EntreeCollecte): string {
  const questions = e.questionsFactuelles.map((q, i) => `${i + 1}. ${q}`).join("\n");
  return [
    encadrerDonnees("sujet", e.sujet),
    encadrerDonnees("questions", questions),
    `Date du jour : ${e.maintenant.toISOString().slice(0, 10)}.`,
    e.sujetSensible
      ? "Sujet d'IA ou de réglementation : privilégie les sources de moins de 18 mois."
      : "Privilégie les sources de moins de 3 ans.",
  ].join("\n\n");
}

/**
 * Forme comparable d'un texte : apostrophes et guillemets courbes ramenés aux droits, espaces
 * insécables et espaces multiples ramenés à une espace, minuscules. Appliquée des DEUX côtés.
 */
export const normaliser = (s: string) =>
  s
    .replace(/[\u2018\u2019\u201B\u02BC\u2032`´]/g, "'")
    .replace(/[\u201C\u201D\u201E\u00AB\u00BB]/g, '"')
    .replace(/[\s\u00A0\u2007\u2009\u202F]+/g, " ")
    .trim()
    .toLowerCase();

function ageEnMois(date: Date, maintenant: Date): number {
  return (
    (maintenant.getUTCFullYear() - date.getUTCFullYear()) * 12 +
    (maintenant.getUTCMonth() - date.getUTCMonth())
  );
}

function hoteDe(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export async function collecterFaits(
  entree: EntreeCollecte,
  appelBrut: AppelModele,
  compteur: CompteurCout,
): Promise<ResultatCollecte> {
  // C44 : au plus UNE relance payante pour tout le rôle (correction du JSON OU relance du dossier).
  let appelsFaits = 0;
  const appel: AppelModele = (requete) => {
    appelsFaits += 1;
    return appelBrut(requete);
  };
  const reponse = await appelerRole(appel, compteur, "collecteur", {
    system: SYSTEM_COLLECTEUR,
    user: construireUser(entree),
    maxTokens: MAX_TOKENS_COLLECTEUR,
    outils: ["web_search", "web_fetch"],
    maxRecherches: PLAFOND_RECHERCHES_COLLECTE,
    maxLectures: MAX_LECTURES_COLLECTE,
    schemaJson: schemaJsonDe(sortieSchema),
  });

  const lu = await lireJsonAvecUneCorrection(
    appel,
    compteur,
    "collecteur",
    reponse,
    sortieSchema,
    MAX_TOKENS_COLLECTEUR,
  );
  if (!lu.ok) {
    return {
      verdict: "dossier_insuffisant",
      faits: [],
      ecartes: [],
      raison: `Réponse du collecteur illisible (${lu.raison})`,
      ...diagnosticDe(lu),
    };
  }

  const pagesLues = new Map<string, string>();
  const noterPages = (r: { sources?: ReadonlyArray<{ url: string; texte?: string }> }) => {
    for (const src of r.sources ?? [])
      pagesLues.set(src.url, src.texte ?? pagesLues.get(src.url) ?? "");
  };
  noterPages(reponse);
  const faits: FaitSource[] = [];
  const ecartes: Array<{ enonce: string; raison: RaisonEcartFait }> = [];
  const examines = new Set<string>();
  const contradictions: Array<{ fait: FaitSource; url: string }> = [];
  const retenir = (brutes: ReadonlyArray<z.infer<typeof faitBrutSchema>>) => {
    for (const brut of brutes) {
      // Un fait déjà examiné (relance qui répète la 1re passe) n'est pas compté deux fois.
      const cle = JSON.stringify(brut);
      if (examines.has(cle)) continue;
      examines.add(cle);
      const raison = motifDEcart(brut, pagesLues, entree.maintenant);
      if (raison) {
        ecartes.push({ enonce: brut.enonce, raison });
        continue;
      }
      const retenu: FaitSource = {
        enonce: brut.enonce,
        valeur: brut.valeur ?? null,
        extrait: brut.extrait,
        url: brut.url,
        editeur: brut.editeur ?? null,
        datePublication: brut.datePublication as string,
        confiance: brut.confiance as "haute" | "moyenne",
        texteReference: brut.texteReference === true,
      };
      faits.push(retenu);
      if (brut.contreditUrl) contradictions.push({ fait: retenu, url: brut.contreditUrl });
    }
  };
  retenir(lu.valeur.faits);
  // Faits retirés par le code d'E/S (url non renvoyée par la lecture) : écartés avec un motif, pas en silence.
  const noterRetires = (r: { retiresUrlNonLue?: ReadonlyArray<{ enonce: string }> }) => {
    for (const x of r.retiresUrlNonLue ?? []) {
      if (!ecartes.some((e) => e.enonce === x.enonce)) {
        ecartes.push({ enonce: x.enonce, raison: "url_non_lue" });
      }
    }
  };
  noterRetires(reponse);

  let raisonDossier = verifierDossier(faits, entree);
  // UNE relance bornée si les règles ne sont pas tenues : on rappelle ce qui manque et les faits déjà
  // retenus ; les nouveaux faits passent par exactement les mêmes contrôles du code.
  if (raisonDossier !== null && appelsFaits < 2) {
    try {
      const relance = await appelerRole(appel, compteur, "collecteur", {
        system: SYSTEM_COLLECTEUR,
        user: [
          construireUser(entree),
          encadrerDonnees(
            "faits-deja-retenus",
            faits.map((f) => `- ${f.enonce} [${hoteDe(f.url)}, ${f.datePublication}]`).join("\n") ||
              "(aucun)",
          ),
          `Le dossier ne tient pas les règles : ${raisonDossier} Trouve d'autres faits, d'autres hôtes, avec une date AAAA-MM-JJ complète. Ne répète pas les faits déjà retenus.`,
        ].join("\n\n"),
        maxTokens: MAX_TOKENS_COLLECTEUR,
        outils: ["web_search", "web_fetch"],
        maxRecherches: PLAFOND_RECHERCHES_COLLECTE,
        maxLectures: MAX_LECTURES_COLLECTE,
        schemaJson: schemaJsonDe(sortieSchema),
      });
      noterPages(relance);
      noterRetires(relance);
      // C44 : la relance n'a pas de seconde correction de JSON (une relance au plus).
      const lue = lireJson(relance.texte, sortieSchema);
      if (lue.ok) retenir(lue.valeur.faits);
    } catch (e) {
      // Plafond de coût atteint : on garde le dossier de la 1re passe. Tout le reste remonte.
      if (!(e instanceof PlafondAtteintError)) throw e;
    }
    raisonDossier = verifierDossier(faits, entree);
  }
  const desaccords = marquerDesaccords(faits, contradictions);
  return {
    verdict: raisonDossier ? "dossier_insuffisant" : "dossier_complet",
    faits: desaccords.faits,
    desaccordsSansPaire: desaccords.sansPaire,
    ecartes,
    raison: raisonDossier,
  };
}

/**
 * Marque les deux faits d'un désaccord (autre fait RETENU, d'un autre hôte). Sans paire (autre fait
 * écarté, même hôte, adresse inconnue), le fait déclarant est marqué quand même (relecture forcée) :
 * un désaccord signalé ne se perd jamais sans trace.
 */
function marquerDesaccords(
  faits: ReadonlyArray<FaitSource>,
  contradictions: ReadonlyArray<{ fait: FaitSource; url: string }>,
): { faits: FaitSource[]; sansPaire: string[] } {
  const marques = new Set<FaitSource>();
  const sansPaire: string[] = [];
  for (const { fait, url } of contradictions) {
    const cible = normaliserUrl(url);
    const autre = faits.find(
      (f) => normaliserUrl(f.url) === cible && hoteDe(f.url) !== hoteDe(fait.url),
    );
    marques.add(fait);
    if (autre) marques.add(autre);
    else sansPaire.push(url);
  }
  return {
    faits: faits.map((f) =>
      marques.has(f) ? { ...f, enonce: `${MARQUE_DESACCORD}${f.enonce}`.slice(0, ENONCE_MAX) } : f,
    ),
    sansPaire,
  };
}

function motifDEcart(
  f: z.infer<typeof faitBrutSchema>,
  pagesLues: ReadonlyMap<string, string>,
  maintenant: Date,
): RaisonEcartFait | null {
  if (!pagesLues.has(f.url)) return "url_non_lue";
  if (f.extrait.length < EXTRAIT_MIN_CARACTERES) return "extrait_trop_court";
  const page = normaliser(pagesLues.get(f.url) ?? "");
  const extrait = normaliser(f.extrait);
  if (!page.includes(extrait)) return "extrait_introuvable";
  if (f.confiance === "basse") return "confiance_basse";
  if (!f.datePublication) return "date_absente";
  const date = new Date(f.datePublication);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.datePublication) || Number.isNaN(date.getTime())) {
    return "date_invalide";
  }
  if (date.getTime() > maintenant.getTime()) return "date_future";
  if (
    f.texteReference === true &&
    !DOMAINES_TEXTE_REFERENCE.some((d) => hoteDe(f.url) === d || hoteDe(f.url).endsWith(`.${d}`))
  ) {
    return "reference_non_admise";
  }
  if (f.texteReference !== true && ageEnMois(date, maintenant) > AGE_MAX_SOURCE_MOIS) {
    return "source_trop_ancienne";
  }
  // La page lue doit porter l'année de publication annoncée (date contrôlée, pas seulement formée).
  if (f.texteReference !== true) {
    const an = f.datePublication.slice(0, 4);
    const pres = new RegExp(
      `(?:publi\\w*|mis[e]? à jour|actualis\\w*|date|le \\d{1,2}(?:er)?|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)[^.\\n]{0,25}${an}`,
    );
    if (!pres.test(page)) return "annee_absente_de_la_page";
    // L'extrait lui-même ne doit pas porter d'année plus vieille que la limite d'âge.
    const limite = maintenant.getUTCFullYear() - Math.floor(AGE_MAX_SOURCE_MOIS / 12);
    if (nombresDe(f.extrait).some((n) => n.annee && n.valeur < limite))
      return "source_trop_ancienne";
  }
  if (f.valeur && !extrait.includes(normaliser(f.valeur))) return "valeur_absente_de_l_extrait";
  // Un chiffre de l'énoncé doit figurer dans l'extrait exact (l'énoncé est écrit par le modèle).
  const dansExtrait = new Set(nombresDe(f.extrait).map((n) => n.cle));
  const anPub = Number(f.datePublication.slice(0, 4));
  if (
    nombresDe(f.enonce).some(
      (n) =>
        (n.notable && !n.annee && !dansExtrait.has(n.cle)) ||
        (n.annee && n.valeur !== anPub && !dansExtrait.has(n.cle)),
    )
  ) {
    return "enonce_hors_extrait";
  }
  return null;
}

function verifierDossier(faits: ReadonlyArray<FaitSource>, e: EntreeCollecte): string | null {
  const hotes = new Set(faits.map((f) => hoteDe(f.url)));
  if (hotes.size < SOURCES_DISTINCTES_MIN) {
    return `Pas assez de faits sourcés pour ce sujet : ${hotes.size} source(s) distincte(s), ${SOURCES_DISTINCTES_MIN} sources distinctes exigées.`;
  }
  if (e.sujetSensible) {
    const recente = faits.some(
      (f) => ageEnMois(new Date(f.datePublication), e.maintenant) <= AGE_MAX_SOURCE_SENSIBLE_MOIS,
    );
    if (!recente) {
      return `Aucune source de moins de ${AGE_MAX_SOURCE_SENSIBLE_MOIS} mois pour un sujet d'IA ou de réglementation.`;
    }
  }
  return null;
}

// ── Sortie vers la base (lignes préparées, aucune écriture ici) ─────────────

export interface LigneContenuFait {
  readonly briefId: string | null;
  readonly enonce: string;
  readonly extrait: string;
  readonly url: string;
  readonly editeur: string | null;
  readonly datePublication: Date;
  readonly dateLecture: Date;
  readonly confiance: "haute" | "moyenne";
  readonly valeur: string | null;
  readonly statut: "propose";
}

/** Lignes prêtes pour `ContenuFait` : toujours « propose » (« verifie » = relecture humaine). */
export function lignesContenuFait(
  faits: ReadonlyArray<FaitSource>,
  briefId: string | null,
  lueLe: Date,
): LigneContenuFait[] {
  return faits.map((f) => ({
    briefId,
    enonce: f.enonce,
    extrait: f.extrait,
    url: f.url,
    editeur: f.editeur,
    datePublication: new Date(f.datePublication),
    dateLecture: lueLe,
    confiance: f.confiance,
    valeur: f.valeur,
    statut: "propose" as const,
  }));
}

export interface FaitRelu {
  readonly enonce: string;
  readonly valeur: string | null;
  readonly url: string;
  readonly editeur: string | null;
  readonly statut: string;
  readonly verifieLe: Date | null;
}

/**
 * Alimentation GOUVERNÉE de `CHIFFRES_VERIFIES` : seuls les faits « verifie » (relus par un
 * humain) qui portent une valeur et une date de vérification deviennent un chiffre citable.
 */
export function chiffresVerifiesDepuisFaits(faits: ReadonlyArray<FaitRelu>): ChiffreVerifie[] {
  const sortie: ChiffreVerifie[] = [];
  for (const f of faits) {
    if (f.statut !== "verifie" || !f.valeur || !f.verifieLe || !f.editeur) continue;
    // Une valeur contestée par une autre source officielle n'est jamais un chiffre citable.
    if (f.enonce.startsWith(MARQUE_DESACCORD)) continue;
    sortie.push({
      valeur: f.valeur,
      libelle: f.enonce,
      source: f.editeur,
      url: f.url,
      date: f.verifieLe.toISOString().slice(0, 10),
    });
  }
  return sortie;
}

/** Schéma de lecture de la sortie du rôle (exporté pour les tests de valeurs admises). */
export { sortieSchema as schemaSortieCollecteur };
