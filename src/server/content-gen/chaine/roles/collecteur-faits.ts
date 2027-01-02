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
  couperTexte,
  encadrerDonnees,
  diagnosticDe,
  lireJson,
  lireJsonAvecUneCorrection,
  type LectureJson,
  PlafondAtteintError,
  listeFermee,
  type AppelModele,
  type CompteurCout,
  type ReponseModele,
} from "./commun";
import { schemaJsonDe } from "./schema-json";
import { DOMAINES_TEXTE_REFERENCE } from "./domaines-reference";
import { cleUrl } from "./sortie-structuree";
import { CONSIGNE_PDF } from "./adresses-pdf";
import {
  AGE_MAX_SOURCE_SENSIBLE_MOIS,
  SOURCES_DISTINCTES_MIN,
  ageEnMois,
  sourceDe,
} from "./peu-de-sources";
import type { ChiffreVerifie } from "../../kb/chiffres-verifies";
import {
  anneeDePublicationDansPage,
  dateCompleteDansPage,
  estDateReelle,
  extraitDansPage,
} from "./comparaison-souple";
import { anneesCitees, nombresSansEquivalent, valeurDansExtrait } from "./nombres-equivalents";
import { listerEcarts, resumerCollecte, type EcartFait, type EtatRelance } from "./resume-collecte";
import {
  completerExtrait,
  sansAnneesDEdition,
  valeurEcriteEnAnglais,
  valeurEstClauseDeNorme,
} from "./ecritures-anglaises";
import { consigneConfirmation, consignesRelance } from "./relance-collecte";
import {
  PREFIXE_CONDITIONS,
  changementAnnonce,
  estPerimee,
  estRegle,
  estSourceOfficielle,
  phraseDePortee,
  prouveeCetteAnnee,
  sansDatesDEffet,
  seDitPublieeEn,
  taitLaFin,
} from "../../fact-check/regles-en-vigueur";
import { MARQUE_DESACCORD } from "../desaccord";

export { DOMAINES_TEXTE_REFERENCE };

/** Plafond de recherches de la phase de collecte (relevé de 4 à 8, conception § 3 R3). */
export const PLAFOND_RECHERCHES_COLLECTE = 8;
/**
 * Lectures de pages par passe : le double des PAGES_A_OUVRIR_MIN, de quoi remplacer des pages inaccessibles.
 * La relance a sa propre limite (même valeur) et ne demande qu'une page par hôte manquant.
 */
export const MAX_LECTURES_COLLECTE = 6;
export { SOURCES_DISTINCTES_MIN, AGE_MAX_SOURCE_SENSIBLE_MOIS };
/** Pages d'hôtes différents que la consigne demande d'ouvrir : une de plus que le minimum exigé. */
export const PAGES_A_OUVRIR_MIN = SOURCES_DISTINCTES_MIN + 1;
export const AGE_MAX_SOURCE_MOIS = 36;
/** Recherche de la source officielle d'une règle écartée : bornée à part (environ 0,14 $ au plus). */
export const LIMITES_CONFIRMATION = { maxRecherches: 3, maxLectures: 2, maxTokens: 3000 } as const;
const EXTRAIT_MIN_CARACTERES = 15;
const MAX_FAITS = 30;
const ENONCE_MAX = 1000;
export { MARQUE_DESACCORD };

export const RAISONS_ECART_FAIT = [
  "url_non_lue",
  "page_non_ouverte",
  "page_sans_texte",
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
  "regle_sans_source_officielle",
  "regle_non_confirmee",
  "regle_non_en_vigueur",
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
    /** Règle de droit seulement : vraie à la date du jour ? Absent : rien n'a été vérifié. */
    enVigueur: z.boolean().nullish().catch(undefined),
    /** Règle de droit seulement : pour qui, à partir de quand, à quelles conditions. */
    portee: z
      .object({
        pourQui: z.string().trim().max(300).nullish(),
        depuis: z.string().trim().max(100).nullish(),
        conditions: z.string().trim().max(300).nullish(),
      })
      .nullish()
      .catch(undefined),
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
  /** Jour de lecture, posé quand le dossier est relu après une coupure ; absent : lu dans ce passage. */
  readonly lueLe?: string;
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
  readonly ecartes: ReadonlyArray<EcartFait<RaisonEcartFait>>;
  /** Raison en français simple quand le dossier est insuffisant. */
  readonly raison: string | null;
  /** Aucune réponse lisible du modèle : traitement d'abandon conservé. */
  readonly illisible?: true;
  /** URL déclarées contradictoires sans paire (le fait déclarant reste marqué). */
  readonly desaccordsSansPaire?: ReadonlyArray<string>;
  /** Bilan court de la collecte (une ligne), pour le journal. */
  readonly bilan?: string;
  /** Liste des faits écartés (énoncé court, raison, adresse), pour le journal de l'essai. */
  readonly detailEcarts?: string;
  /**
   * Dossier insuffisant : bilan, exemples de faits écartés et, si la réponse est illisible, erreur de
   * schéma + extrait borné de la réponse brute (colonne `preuve`).
   */
  readonly diagnostic?: string;
  /** Panne de l'API pendant la relance : motif de l'abandon (le bilan reste celui de la 1re passe). */
  readonly panne?: string;
}

export const SYSTEM_COLLECTEUR = [
  "Tu es le collecteur de faits d'une équipe éditoriale pour le décideur du public visé (TPE, PME, association, collectivité…, sans priorité).",
  "Tu réponds aux questions factuelles avec des sources PRIMAIRES : statistiques publiques, textes officiels, études, documentation d'éditeurs. Cherche avec web_search, lis avec web_fetch.",
  "Cherche EN PREMIER le texte officiel, et une source secondaire seulement s'il ne s'ouvre pas : Légifrance ou service-public.fr pour un texte de loi, la CNIL pour les données personnelles, l'INSEE, Eurostat ou une fédération professionnelle pour les chiffres. Évite les cabinets d'avocats et les sites qui recopient la loi.",
  "UNE ADRESSE N'EST RECEVABLE QUE SI web_fetch L'A OUVERTE AVEC SUCCÈS. Un résultat de web_search (titre, résumé, citation) n'est PAS une page lue : tout fait tiré d'une page que tu n'as pas ouverte est refusé.",
  `Avant de répondre, ouvre avec web_fetch au moins ${PAGES_A_OUVRIR_MIN} pages d'hôtes différents, avec l'adresse copiée telle quelle depuis les résultats (jamais devinée ni raccourcie). Page inaccessible ? Ouvre une page d'un autre site à la place et ne cite pas celle qui a échoué.`,
  CONSIGNE_PDF,
  "Tes seuls outils sont web_search et web_fetch. Termine toujours par l'objet JSON demandé.",
  "L'extrait est une phrase entière, du début à la fin.",
  "Chiffre local demandé (emploi, établissements d'une zone, INSEE) : ouvre la page et garde le fait s'il y est, avec l'année de la donnée dans l'enonce et l'extrait ; non lu, pas de fait.",
  "Pour chaque fait, donne : enonce (une phrase), valeur (le chiffre tel qu'écrit, sinon null), extrait (copie EXACTE, mot pour mot, d'une phrase de la page lue), url (la page lue), editeur, datePublication (AAAA-MM-JJ, date de la source), confiance (haute, moyenne ou basse), texteReference (true seulement pour un texte de loi ou une norme de référence).",
  `RÈGLES DE RECEVABILITÉ (le code refuse tout fait qui y déroge) : au moins ${SOURCES_DISTINCTES_MIN} sources d'hôtes (noms de domaine) DIFFÉRENTS dans l'ensemble des faits ; datePublication COMPLÈTE au format AAAA-MM-JJ (jamais l'année seule) ; source de moins de ${AGE_MAX_SOURCE_MOIS} mois (18 mois sur un sujet d'IA ou de réglementation), sauf texte de loi ou norme de référence ; l'année de publication doit figurer sur la page lue.`,
  "RÈGLE DE DROIT, fiscale, sociale ou tarif réglementé (TVA, impôt, taxe, cotisation, obligation, seuil, délai légal, recours, droit d'un client) : elle n'est gardée que lue sur un site OFFICIEL (service-public.fr, impots.gouv.fr, bofip.impots.gouv.fr, legifrance.gouv.fr, urssaf.fr, cnil.fr, cre.fr, energie-mediateur.fr, autre site en .gouv.fr ou europa.eu). Une page d'éditeur, de cabinet ou de presse ne suffit jamais. Pour chacune, cherche « cette règle a-t-elle changé au <date du jour> ? » et donne : enVigueur (true si la page officielle montre qu'elle vaut à la date du jour, false si elle a changé ou pris fin) et portee = {pourQui, depuis, conditions} : taille, chiffre d'affaires, option à demander, avec les mots et les chiffres de la page ; null si la page n'en dit rien.",
  "L'enonce dit ce que dit l'extrait, sans commentaire sur la date, l'ancienneté ou la source ; la date va dans datePublication.",
  "Le chiffre de valeur et TOUS les chiffres de l'enonce doivent figurer dans l'extrait exact ; sinon, choisis la phrase de la page qui les porte ou retire le chiffre.",
  "Deux sources officielles se contredisent-elles sur un même point ? Garde les deux faits et mets dans contreditUrl l'URL de l'autre.",
  "Aucun fait sans extrait exact. En cas de doute, n'écris pas le fait. Jamais de résultat chiffré attribué à Axion-IA.com.",
  `Valeurs admises de confiance (copie-les exactement) : ${CONFIANCES_FAIT.join(", ")}.`,
  CONSIGNE_DONNEES,
  `Longueurs : enonce 1000 caractères au plus, valeur 100, url 1000, editeur 200 ; ${MAX_FAITS} faits au plus.`,
  'Réponds uniquement par un objet JSON : {"faits":[...]}. Exemple : {"faits":[{"enonce":"Le délai maximal de paiement est de 60 jours.","valeur":"60 jours","extrait":"Le délai maximal de paiement est de 60 jours.","url":"https://exemple.gouv.fr/page","editeur":"Administration","datePublication":"2026-03-01","confiance":"haute","texteReference":false}]}.',
].join("\n");

function construireUser(e: EntreeCollecte): string {
  const questions = e.questionsFactuelles.map((q, i) => `${i + 1}. ${q}`).join("\n");
  return [
    encadrerDonnees("sujet", e.sujet),
    encadrerDonnees("questions", questions),
    `Date du jour : ${e.maintenant.toISOString().slice(0, 10)}. Pour toute règle de droit, fiscale, sociale ou tout tarif réglementé, cherche : cette règle a-t-elle changé au ${e.maintenant.toISOString().slice(0, 10)} ?`,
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

  // Rien à corriger dans une réponse sans JSON (arrêt `tool_use`, texte vide, prose) : l'unique relance
  // repart AVEC les outils web, au lieu d'une correction de JSON sans matière ou d'un abandon immédiat.
  const lecture = lireJson(reponse.texte, sortieSchema);
  const sansReponse = !lecture.ok && (reponse.arret === "tool_use" || !reponse.texte.includes("{"));
  const lu: LectureJson<z.infer<typeof sortieSchema>> = sansReponse
    ? avecArret(lecture, reponse)
    : await lireJsonAvecUneCorrection(
        appel,
        compteur,
        "collecteur",
        reponse,
        sortieSchema,
        MAX_TOKENS_COLLECTEUR,
      );
  const abandonIllisible = (
    echec: LectureJson<unknown> & { ok: false },
    lues: ReadonlyArray<ReponseModele>,
    relance: EtatRelance,
  ): ResultatCollecte => {
    const resume = resumerCollecte({ retenus: 0, ecartes: [], reponses: lues, relance });
    const brut = diagnosticDe(echec).diagnostic;
    return {
      verdict: "dossier_insuffisant",
      illisible: true,
      faits: [],
      ecartes: [],
      raison: `Réponse du collecteur illisible (${echec.raison})`,
      bilan: resume.bilan,
      diagnostic: [resume.bilan, brut].filter(Boolean).join("\n"),
    };
  };
  if (!lu.ok && !sansReponse) {
    // Un second appel a eu lieu : la correction du JSON a été payée et reste illisible.
    return abandonIllisible(lu, [reponse], appelsFaits > 1 ? "illisible" : "sans_objet");
  }

  // Pages renvoyées par l'outil, retrouvées par leur adresse ou par l'adresse demandée (redirection).
  const pagesLues = new Map<string, PageLue>();
  const noterPages = (r: ReponseModele) => {
    for (const src of r.sources ?? []) {
      const page: PageLue = { url: src.url, texte: src.texte };
      for (const adresse of [src.url, ...(src.adressesDemandees ?? [])]) {
        const cle = cleUrl(adresse);
        // Un résultat de recherche n'efface jamais une page ouverte, ni une page vide une page lue.
        const deja = pagesLues.get(cle);
        if (page.texte || deja === undefined || deja.texte === undefined) pagesLues.set(cle, page);
      }
    }
  };
  noterPages(reponse);
  const reponses: ReponseModele[] = [reponse];
  const faits: FaitSource[] = [];
  const ecartes: Array<EcartFait<RaisonEcartFait>> = [];
  /** Faits déjà examinés : leur écart, ou `null` s'ils ont été retenus. */
  const examines = new Map<string, EcartFait<RaisonEcartFait> | null>();
  const contradictions: Array<{ fait: FaitSource; url: string }> = [];
  const retenir = (brutes: ReadonlyArray<z.infer<typeof faitBrutSchema>>) => {
    for (const brut of brutes) {
      // Un fait répété à la relance n'est pas compté deux fois. Déjà refusé, il repasse par TOUS les
      // contrôles : sa page a pu être ouverte entre-temps, et son ancien écart est alors remplacé.
      const cle = JSON.stringify(brut);
      const ancien = examines.get(cle);
      if (ancien === null) continue;
      if (ancien !== undefined) ecartes.splice(ecartes.indexOf(ancien), 1);
      const page = pagesLues.get(cleUrl(brut.url));
      // Extrait coupé : complété jusqu'à la fin de sa phrase ; si cela le fait refuser, l'original reste jugé.
      const complet = page?.texte ? completerExtrait(brut.extrait, page.texte) : brut.extrait;
      let { fait, raison } = juger({ ...brut, extrait: complet }, page, entree.maintenant);
      if (raison && complet !== brut.extrait) {
        ({ fait, raison } = juger(brut, page, entree.maintenant));
      }
      raison ??= page ? raisonDeRegle(fait, page, entree.maintenant) : null;
      if (raison || !page) {
        const ecart: EcartFait<RaisonEcartFait> = {
          enonce: brut.enonce,
          raison: raison ?? "url_non_lue",
          url: brut.url,
          ...(brut.datePublication ? { date: brut.datePublication } : {}),
        };
        ecartes.push(ecart);
        examines.set(cle, ecart);
        continue;
      }
      const portee = porteeLue(fait, page);
      const retenu: FaitSource = {
        enonce: couperTexte(`${fait.enonce}${portee.texte}`, ENONCE_MAX),
        valeur: brut.valeur ?? null,
        extrait: fait.extrait,
        // L'adresse RÉELLEMENT lue : deux adresses redirigées vers un même hôte ne font qu'une source.
        url: page.url,
        editeur: brut.editeur ?? null,
        datePublication: brut.datePublication as string,
        confiance: brut.confiance as "haute" | "moyenne",
        texteReference: estReferenceAdmise(brut, page),
      };
      faits.push(retenu);
      for (const phrase of portee.phrases) {
        faits.push({
          ...retenu,
          enonce: couperTexte(`${PREFIXE_CONDITIONS}${phrase}`, ENONCE_MAX),
          valeur: null,
          extrait: phrase,
        });
      }
      examines.set(cle, null);
      if (brut.contreditUrl) contradictions.push({ fait: retenu, url: brut.contreditUrl });
    }
  };
  if (lu.ok) retenir(lu.valeur.faits);
  // Faits retirés par le code d'E/S (url non renvoyée par la lecture) : écartés avec un motif, pas en silence.
  const noterRetires = (r: ReponseModele) => {
    for (const x of r.retiresUrlNonLue ?? []) {
      if (!ecartes.some((e) => e.enonce === x.enonce)) {
        ecartes.push({ ...x, raison: "url_non_lue" });
      }
    }
  };
  noterRetires(reponse);

  let raisonDossier = verifierDossier(faits, entree);
  /** Règles écartées faute de source officielle valable : une recherche bornée tente de les confirmer. */
  const reglesEcartees = ecartes.filter((x) => x.raison.startsWith("regle_"));
  const aujourdHui = entree.maintenant.toISOString().slice(0, 10);
  // Le dossier ne manque de sources QUE parce que des règles sont sorties : relance bornée elle aussi.
  const fauteDeRegles =
    raisonDossier !== null &&
    reglesEcartees.length > 0 &&
    new Set([...faits, ...reglesEcartees].flatMap((x) => (x.url ? [sourceDe(x.url)] : []))).size >=
      SOURCES_DISTINCTES_MIN;
  // UNE relance bornée si les règles ne sont pas tenues : on rappelle ce qui manque et les faits déjà
  // retenus ; les nouveaux faits passent par exactement les mêmes contrôles du code.
  let etatRelance: EtatRelance = raisonDossier === null ? "sans_objet" : "deja_corrigee";
  /** Écarts que la relance a remplacés par un fait retenu : hors du bilan, toujours dans `ecartes`. */
  const remplaces = new Set<EcartFait<RaisonEcartFait>>();
  /** Panne de l'API pendant la relance : nommée au motif, le bilan de la 1re passe est gardé. */
  let panne: string | null = null;
  if (raisonDossier !== null && appelsFaits < 2) {
    const avant = appelsFaits;
    const ecartsAvant = new Set(ecartes);
    const retenusAvant = faits.length;
    try {
      const relance = await appelerRole(appel, compteur, "collecteur", {
        system: SYSTEM_COLLECTEUR,
        user: [
          construireUser(entree),
          encadrerDonnees(
            "faits-deja-retenus",
            faits.map((f) => `- ${f.enonce} [${f.url}, ${f.datePublication}]`).join("\n") ||
              "(aucun)",
          ),
          ...consignesRelance({
            pages: [...new Set(pagesLues.values())],
            ecartes,
            ratees: reponse.lecturesRatees ?? [],
            hotesRetenus: new Set(faits.map((f) => sourceDe(f.url))),
            hotesExiges: SOURCES_DISTINCTES_MIN,
            hoteDe: sourceDe,
          }),
          `${sansReponse ? "Ta première passe s'est arrêtée sans rendre l'objet JSON." : `Le dossier ne tient pas les règles : ${raisonDossier}`} Trouve d'autres faits, d'autres hôtes, avec une date AAAA-MM-JJ complète. Ne répète pas les faits déjà retenus.`,
          ...consigneConfirmation(reglesEcartees, aujourdHui),
          "Une source contredit un fait déjà retenu ? Ajoute le nouveau fait et mets dans contreditUrl l'une de ces adresses, copiée en entier.",
        ].join("\n\n"),
        outils: ["web_search", "web_fetch"],
        ...(fauteDeRegles
          ? LIMITES_CONFIRMATION
          : {
              maxTokens: MAX_TOKENS_COLLECTEUR,
              maxRecherches: PLAFOND_RECHERCHES_COLLECTE,
              maxLectures: MAX_LECTURES_COLLECTE,
            }),
        schemaJson: schemaJsonDe(sortieSchema),
      });
      reponses.push(relance);
      noterPages(relance);
      noterRetires(relance);
      // C44 : la relance n'a pas de seconde correction de JSON (une relance au plus).
      const lue = lireJson(relance.texte, sortieSchema);
      if (lue.ok) retenir(lue.valeur.faits);
      // Fait retiré en `url_non_lue` puis redonné et retenu : compté une seule fois au bilan du journal.
      const redonnes = new Set(faits.slice(retenusAvant).map((f) => f.enonce));
      for (const x of ecartsAvant) {
        if (x.raison === "url_non_lue" && redonnes.has(x.enonce)) remplaces.add(x);
      }
      etatRelance = lue.ok ? "lue" : "illisible";
    } catch (e) {
      // Plafond de coût atteint : on garde le dossier de la 1re passe. Tout le reste remonte.
      if (e instanceof PlafondAtteintError) {
        etatRelance = appelsFaits > avant ? "payee_puis_plafond" : "plafond_avant_appel";
      } else {
        const cause = causePanne(e);
        if (cause === null) throw e;
        panne = `Panne de l'API pendant la relance de collecte (${cause})`;
        etatRelance = "panne";
      }
    }
    raisonDossier = verifierDossier(faits, entree);
  }
  // Dossier suffisant sans ses règles : UN appel borné cherche leur source officielle. Un échec ne coûte
  // jamais le dossier : la règle reste dehors, le reste demeure.
  if (raisonDossier === null && reglesEcartees.length > 0 && appelsFaits < 2) {
    try {
      const confirmation = await appelerRole(appel, compteur, "collecteur", {
        system: SYSTEM_COLLECTEUR,
        user: [
          construireUser(entree),
          ...consigneConfirmation(reglesEcartees, aujourdHui),
          'Ne cherche que ces règles, sur un site officiel ; rends seulement leurs faits. Introuvable : {"faits":[]}.',
        ].join("\n\n"),
        outils: ["web_search", "web_fetch"],
        ...LIMITES_CONFIRMATION,
        schemaJson: schemaJsonDe(sortieSchema),
      });
      reponses.push(confirmation);
      noterPages(confirmation);
      noterRetires(confirmation);
      const lue = lireJson(confirmation.texte, sortieSchema);
      if (lue.ok) retenir(lue.valeur.faits);
    } catch (e) {
      if (!(e instanceof PlafondAtteintError) && causePanne(e) === null) throw e;
    }
  }
  // Aucune des passes n'a rendu de JSON : même verdict qu'avant, avec l'extrait brut de la première.
  if (!lu.ok && etatRelance !== "lue" && panne === null) {
    return abandonIllisible(lu, reponses, etatRelance);
  }
  const desaccords = marquerDesaccords(faits, contradictions, (url) =>
    cleUrl(pagesLues.get(cleUrl(url))?.url ?? url),
  );
  const resume = resumerCollecte({
    retenus: faits.length,
    ecartes: ecartes.filter((e) => !remplaces.has(e)),
    reponses,
    relance: etatRelance,
  });
  // Coût connu de la collecte : la relance en panne n'en a rendu aucun (le registre fait foi).
  const depense =
    panne === null
      ? ""
      : ` ; coût dépensé par la collecte ${(compteur.parRole.collecteur ?? 0).toFixed(2)} $ (hors appel en panne)`;
  const detailEcarts = listerEcarts(ecartes.filter((e) => !remplaces.has(e)));
  return {
    verdict: raisonDossier ? "dossier_insuffisant" : "dossier_complet",
    faits: desaccords.faits,
    desaccordsSansPaire: desaccords.sansPaire,
    ecartes,
    raison: raisonDossier,
    bilan: `${resume.bilan}${depense}`,
    ...(detailEcarts ? { detailEcarts } : {}),
    ...(raisonDossier ? { diagnostic: `${resume.detail}${depense}` } : {}),
    ...(panne !== null ? { panne } : {}),
  };
}

/**
 * L'erreur est-elle une panne de l'API (serveur, débit, délai, réseau) ? Rend sa cause courte, sinon
 * `null` : annulation, coupure de la chaîne, requête refusée (4xx) ou défaut du code remontent.
 */
function causePanne(e: unknown): string | null {
  if (!(e instanceof Error)) return null;
  if (e.name === "FactCheckClaudeError") {
    const { code, status } = e as Error & { code?: unknown; status?: unknown };
    if (code !== "appel") return null;
    if (typeof status !== "number") return "réponse illisible ou coupure";
    return status >= 500 || status === 408 || status === 409 || status === 429
      ? `HTTP ${status}`
      : null;
  }
  if (e.name === "TimeoutError" || e.name === "AbortError") return "délai dépassé";
  return e instanceof TypeError && /fetch failed|terminated/i.test(e.message) ? "réseau" : null;
}

/** Lecture ratée complétée du `stop_reason`, comme le fait `lireJsonAvecUneCorrection`. */
function avecArret<T>(lecture: LectureJson<T>, reponse: ReponseModele): LectureJson<T> {
  if (lecture.ok || !lecture.diagnostic || reponse.arret === undefined) return lecture;
  return { ...lecture, diagnostic: { ...lecture.diagnostic, arret: reponse.arret } };
}

/**
 * Marque les deux faits d'un désaccord (autre fait RETENU, d'un autre hôte). Sans paire (autre fait
 * écarté, même hôte, adresse inconnue), le fait déclarant est marqué quand même (relecture forcée) :
 * un désaccord signalé ne se perd jamais sans trace.
 */
function marquerDesaccords(
  faits: ReadonlyArray<FaitSource>,
  contradictions: ReadonlyArray<{ fait: FaitSource; url: string }>,
  cleDe: (url: string) => string,
): { faits: FaitSource[]; sansPaire: string[] } {
  const marques = new Set<FaitSource>();
  const sansPaire: string[] = [];
  for (const { fait, url } of contradictions) {
    const cible = cleDe(url);
    const autre = faits.find(
      (f) => cleDe(f.url) === cible && sourceDe(f.url) !== sourceDe(fait.url),
    );
    marques.add(fait);
    if (autre) marques.add(autre);
    else sansPaire.push(url);
  }
  return {
    faits: faits.map((f) =>
      marques.has(f)
        ? { ...f, enonce: couperTexte(`${MARQUE_DESACCORD}${f.enonce}`, ENONCE_MAX) }
        : f,
    ),
    sansPaire,
  };
}

interface PageLue {
  /** Adresse rendue par l'outil (l'adresse finale après redirection). */
  readonly url: string;
  /** Absent : adresse trouvée par la recherche, jamais ouverte. Vide : page ouverte sans texte. */
  readonly texte: string | undefined;
}

type FaitBrut = z.infer<typeof faitBrutSchema>;

/** Texte de référence : coché par le modèle ET servi par un domaine de la liste (adresse réellement lue). */
function estReferenceAdmise(f: FaitBrut, page: PageLue): boolean {
  const hote = hoteDe(page.url);
  return (
    f.texteReference === true &&
    DOMAINES_TEXTE_REFERENCE.some((d) => hote === d || hote.endsWith(`.${d}`))
  );
}

/**
 * Une règle de droit n'entre au dossier que lue sur un site officiel ET valable aujourd'hui : dite en
 * vigueur, ou page relue cette année. `null` : ce n'est pas une règle, ou elle tient.
 */
function raisonDeRegle(f: FaitBrut, page: PageLue, maintenant: Date): RaisonEcartFait | null {
  if (!estRegle(f.enonce) && !estRegle(f.extrait)) return null;
  if (!estSourceOfficielle(page.url)) return "regle_sans_source_officielle";
  const texte = page.texte ?? "";
  if (
    f.enVigueur === false ||
    estPerimee(f.extrait, maintenant) ||
    taitLaFin(f.enonce, f.extrait, maintenant) ||
    changementAnnonce(f.extrait, texte, new Date(f.datePublication as string), maintenant)
  )
    return "regle_non_en_vigueur";
  // Une année dans la page (« © 2027 », « supprimé le 1er janvier 2027 ») ne prouve rien.
  const annee = maintenant.getUTCFullYear();
  const publieeCetteAnnee =
    seDitPublieeEn(texte, annee) ||
    (f.datePublication?.startsWith(String(annee)) === true &&
      dateCompleteDansPage(f.datePublication, sansDatesDEffet(texte)));
  return f.enVigueur === true ||
    publieeCetteAnnee ||
    prouveeCetteAnnee(f.extrait, texte, maintenant)
    ? null
    : "regle_non_confirmee";
}

/** La portée que la page porte vraiment : texte ajouté à l'énoncé, phrases de la page à joindre. */
function porteeLue(f: FaitBrut, page: PageLue): { texte: string; phrases: string[] } {
  const phrases = new Set<string>();
  const parties: string[] = [];
  for (const [libelle, dit] of [
    ["Pour qui", f.portee?.pourQui],
    ["À partir de", f.portee?.depuis],
    ["Conditions", f.portee?.conditions],
  ] as const) {
    const phrase = dit ? phraseDePortee(dit, page.texte ?? "") : null;
    if (!dit || phrase === null) continue;
    parties.push(`${libelle} : ${dit.replace(/[.\s]+$/, "")}.`);
    if (!normaliser(f.extrait).includes(normaliser(phrase))) phrases.add(phrase);
  }
  return { texte: parties.length > 0 ? ` ${parties.join(" ")}` : "", phrases: [...phrases] };
}

/** `motifDEcart`, avec l'énoncé raccourci quand c'est son seul défaut. */
function juger(
  brut: FaitBrut,
  page: PageLue | undefined,
  maintenant: Date,
): { fait: FaitBrut; raison: RaisonEcartFait | null } {
  const raison = motifDEcart(brut, page, maintenant);
  if (raison === "enonce_hors_extrait" && page) {
    const enonce = enonceNettoye(brut, page, maintenant);
    // TOUS les contrôles repassent sur l'énoncé raccourci ; sinon, rejet d'origine.
    if (enonce !== null && motifDEcart({ ...brut, enonce }, page, maintenant) === null) {
      return { fait: { ...brut, enonce }, raison: null };
    }
  }
  return { fait: brut, raison };
}

/**
 * Premier contrôle qui refuse le fait, sinon `null`. Les comparaisons tolèrent une écriture différente
 * du MÊME contenu (adresse, mise en forme, date, nombre), jamais un contenu différent.
 */
function motifDEcart(
  f: FaitBrut,
  page: PageLue | undefined,
  maintenant: Date,
): RaisonEcartFait | null {
  if (!page) return "url_non_lue";
  if (f.extrait.length < EXTRAIT_MIN_CARACTERES) return "extrait_trop_court";
  if (page.texte === undefined) return "page_non_ouverte";
  if (page.texte.trim() === "") return "page_sans_texte";
  if (!extraitDansPage(f.extrait, page.texte, EXTRAIT_MIN_CARACTERES, normaliser)) {
    return "extrait_introuvable";
  }
  if (f.confiance === "basse") return "confiance_basse";
  if (!f.datePublication) return "date_absente";
  const date = new Date(f.datePublication);
  if (!estDateReelle(f.datePublication)) {
    return "date_invalide";
  }
  if (date.getTime() > maintenant.getTime()) return "date_future";
  if (!estReferenceAdmise(f, page)) {
    // Hors liste, la case « texte de référence » n'exempte de rien : la source suit la règle ordinaire.
    const raison = motifDEcartDate(f.datePublication, f.extrait, page.texte, maintenant);
    if (raison) return f.texteReference === true ? "reference_non_admise" : raison;
  }
  if (
    f.valeur &&
    !normaliser(f.extrait).includes(normaliser(f.valeur)) &&
    !valeurDansExtrait(f.valeur, f.extrait, f.enonce, page.texte) &&
    !valeurEcriteEnAnglais(f.valeur, f.extrait) &&
    !valeurEstClauseDeNorme(f.valeur, f.enonce, page.texte)
  ) {
    return "valeur_absente_de_l_extrait";
  }
  // Un chiffre de l'énoncé doit figurer dans l'extrait exact (l'énoncé est écrit par le modèle).
  const anneeAdmise = new Set([date.getUTCFullYear()]);
  if (nombresSansEquivalent(f.enonce, [f.extrait], anneeAdmise, [page.texte]).length > 0) {
    return "enonce_hors_extrait";
  }
  return null;
}

/** Phrase qui dit que la donnée est ancienne ou limitée : la retirer ferait passer un vieux chiffre pour actuel. */
const SIGNALE_ANCIENNETE =
  /(?<!\p{L})(?:date|dates|datée?s?|datant|datent|dater|porte(?:nt)? sur|remonte\p{L}*|ancien\p{L}*|périm\p{L}*|obsolètes?|dépassée?s?|depuis|époque|données|chiffres?|statistiques?|enquêtes?|études?|estimation\p{L}*|provisoire\p{L}*)(?!\p{L})/iu;
/** Phrase qui restreint l'affirmation (condition, exclusion, seuil) : elle ne se retire jamais. */
const RESTREINT =
  /(?<!\p{L})(?:si|sauf|hors|excepté\p{L}*|exclu\p{L}*|uniquement|seulement|seule?s?|réservée?s?|condition\p{L}*|réserve|lorsque|quand|pas|que|qu|jamais|aucune?|au plus|au moins|maximum|minimum|plafonn\p{L}*|limit\p{L}*|moins de|plus de|à partir|dès|entre|au-delà|en dessous|au-dessus|supérieure?s?|inférieure?s?|jusqu|éligib\p{L}*|concerne\p{L}*|adresse\p{L}*|destinée?s?|applicables?)(?!\p{L})/iu;

/**
 * L'énoncé sans les phrases ENTIÈRES dont un nombre manque à l'extrait, ou `null` si ce retrait n'est
 * pas sûr. Rien n'est jamais ajouté.
 */
function enonceNettoye(f: FaitBrut, page: PageLue, maintenant: Date): string | null {
  const toutes = f.enonce.split(/(?<=[.!?])\s+(?=[«"“(]?\s?\p{Lu})/u);
  const annees = new Set([new Date(f.datePublication as string).getUTCFullYear()]);
  const gardees: string[] = [];
  for (const phrase of toutes) {
    if (nombresSansEquivalent(phrase, [f.extrait], annees, [page.texte ?? ""]).length === 0) {
      gardees.push(phrase);
    } else if (
      SIGNALE_ANCIENNETE.test(phrase) ||
      RESTREINT.test(phrase) ||
      anneesCitees(phrase).some((a) => a < maintenant.getUTCFullYear() - 1)
    ) {
      return null;
    }
  }
  return gardees.length > 0 && gardees.length < toutes.length ? gardees.join(" ") : null;
}

/** Règle d'âge d'une source ordinaire : moins de 36 mois, date portée par la page, extrait non périmé. */
function motifDEcartDate(
  datePublication: string,
  extrait: string,
  page: string,
  maintenant: Date,
): RaisonEcartFait | null {
  if (ageEnMois(new Date(datePublication), maintenant) > AGE_MAX_SOURCE_MOIS) {
    return "source_trop_ancienne";
  }
  // La page lue doit porter l'année de publication annoncée (date contrôlée, pas seulement formée),
  // ou la date complète sous une autre écriture (« 12/09/2025 », « 12 sept. 2025 »).
  if (
    !anneeDePublicationDansPage(datePublication.slice(0, 4), normaliser(page)) &&
    !dateCompleteDansPage(datePublication, page)
  ) {
    return "annee_absente_de_la_page";
  }
  // L'extrait lui-même ne doit pas porter d'année plus vieille que la limite d'âge.
  const limite = maintenant.getUTCFullYear() - Math.floor(AGE_MAX_SOURCE_MOIS / 12);
  // L'année d'une édition citée (« ISO 9001:2015 ») ne date pas le contenu.
  return anneesCitees(sansAnneesDEdition(extrait)).some((a) => a < limite)
    ? "source_trop_ancienne"
    : null;
}

function verifierDossier(faits: ReadonlyArray<FaitSource>, e: EntreeCollecte): string | null {
  const hotes = new Set(faits.map((f) => sourceDe(f.url)));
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
