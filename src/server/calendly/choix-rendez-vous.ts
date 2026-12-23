// Le CHOIX du rendez-vous sur le parcours public (2026-10-04).
//
// Chantier « Types de rendez-vous », lot L2. Plan :
// `_PLAN-TYPES-RDV-2026-10-04/PLAN.md`.
//
// `/appel` propose deux rendez-vous au public, pris sur le MÊME compte Calendly :
//   · `?rdv=diagnostic` — « Diagnostic IA » (type `diagnostic-ia`) ;
//   · `?rdv=projet`     — « Échange projet » (type `premier-contact`).
// Depuis le 2026-10-05, deux autres types « En privé » suivent le même parcours,
// sans figurer sur l'écran du choix : `apporteur` et `salon`. La table qui décrit
// les quatre est `types-reservables.ts` ; ce module n'en garde que la traduction
// « choix → URL Calendly », le repli et les paramètres d'URL.
//
// Ce module est la SEULE traduction « choix du visiteur → URL Calendly ». Le
// widget, les créneaux, le formulaire maison, le lien de secours, la capture de
// l'iframe et le report passent tous par lui : deux traductions finiraient par
// diverger, et la divergence se verrait sous la forme d'un créneau du mauvais
// type — c'est-à-dire d'un rendez-vous que personne n'a choisi.
//
// ── Le repli, et ce qu'il couvre exactement ───────────────────────────────
// Si le type « Diagnostic IA » est INTROUVABLE chez Calendly (supprimé,
// désactivé, URL fausse) alors que la liste des types a bien été lue, le choix
// « diagnostic » retombe SANS BRUIT sur le type appel. Le visiteur réserve un
// échange au lieu d'une page d'erreur Calendly.
//
// ⚠️ Quand la liste est ILLISIBLE (jeton absent, API en panne), on garde l'URL du
// diagnostic : l'absence n'est pas prouvée, et le repli de la page (l'iframe
// Calendly derrière un clic) ouvrira la vraie page du type, qui existe.
//
// Module NEUTRE (ni `server-only`, ni Next) : testable sans framework.

import { canonicalPath, listerTypesEvenementCalendly } from "@/server/calendly/availability";
import { estEchangeFormateurParNom } from "@/server/calendly/echange-formateur";
import { normaliserPageOrigine } from "@/server/calendly/page-origine";
import {
  classerParNom,
  estTypeRendezVous,
  estVisioTourDeFranceIa,
  uriDeTypeValide,
  type TypeRendezVous,
} from "@/server/calendly/type-rendez-vous";
import {
  CHOIX_PUBLICS,
  CHOIX_RENDEZ_VOUS,
  choixDuTypeRendezVous,
  configDuChoix,
  estUnChoix,
  estUnChoixPublic,
  urlConfigureeDuChoix,
  type ChoixPublic,
  type ChoixRendezVous,
} from "@/server/calendly/types-reservables";

// Réexportés : toutes les pages du parcours importent leurs choix d'ici.
export { CHOIX_PUBLICS, CHOIX_RENDEZ_VOUS, urlConfigureeDuChoix };
export type { ChoixPublic, ChoixRendezVous };

/** Nom du paramètre d'URL qui porte le choix (`/appel?rdv=…`). */
export const PARAM_RDV = "rdv";
/** Nom du paramètre d'URL qui porte l'emplacement du bouton (`/appel?depuis=…`). */
export const PARAM_DEPUIS = "depuis";

/** Le choix lu dans un paramètre d'URL ou un champ de formulaire ; `null` sinon. */
export function lireChoixRendezVous(valeur: unknown): ChoixRendezVous | null {
  if (typeof valeur !== "string") return null;
  const v = valeur.trim().toLowerCase();
  return estUnChoix(v) ? v : null;
}

/** Longueur maximale de l'emplacement : `utm_content` en tient 100. */
const DEPUIS_MAX = 60;

/**
 * L'emplacement du bouton (`?depuis=accueil-hero`), nettoyé : minuscules,
 * chiffres, tirets. Tout le reste est refusé — la valeur part chez Calendly et
 * revient dans nos colonnes, elle ne doit rien porter d'autre qu'un repère.
 */
export function lireDepuis(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  const v = valeur.trim().toLowerCase();
  if (!v || v.length > DEPUIS_MAX || !/^[a-z0-9][a-z0-9-]*$/.test(v)) return null;
  return v;
}

/** La source UTM du Tour France IA : posée quand l'arrivée n'en porte aucune. */
// Valeur INTERNE (comme les emplacements `tdf-*`), gardée au renommage du 2026-10-27 :
// elle n'est pas une adresse, et la changer couperait la console de l'historique.
export const UTM_SOURCE_TOUR = "tour-de-france-ia";

/**
 * La source UTM à retenir pour un choix quand ni l'URL ni le cookie n'en portent.
 * Seul le Tour en a une : ses réservations se retrouvent ainsi dans « Rendez-vous
 * par origine » même sans campagne. Une source déjà connue n'est jamais remplacée.
 */
export function utmSourceParDefaut(choix: ChoixRendezVous): string | null {
  return choix === "tour" ? UTM_SOURCE_TOUR : null;
}

/** Le type de rendez-vous visé par un choix. */
export function typeDuChoix(choix: ChoixRendezVous): TypeRendezVous {
  return configDuChoix(choix).type;
}

/**
 * Le `utm_content` de NOTRE capture (`CalendlyEventCapture`) : `diagnostic`, `projet`,
 * ou `diagnostic:accueil-hero` quand l'emplacement est connu. Il mesure le BOUTON
 * cliqué, pas le type finalement réservé (le repli peut les séparer). `depuis` repasse
 * par `lireDepuis` : une valeur libre de l'adresse n'y arrive jamais.
 * ⚠️ Vers Calendly, `utm_content` reste celui de l'arrivée et l'emplacement part dans
 * `utm_term` (`avecUtmContent`, `provenanceEnBloc`).
 */
export function utmContentDuChoix(choix: ChoixRendezVous, depuis?: string | null): string {
  const d = lireDepuis(depuis);
  return (d ? `${choix}:${d}` : choix).slice(0, 100);
}

/**
 * Les paramètres de SUIVI d'arrivée que la page `/appel` lit dans son URL.
 * `utm_content` est gardé tel que reçu (ce n'est plus le bouton cliqué) ; `depuis` part chez Calendly dans `utm_term`.
 */
export const PARAMS_SUIVI = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "ref",
  "depuis",
  // Page d'origine (article lu avant la réservation), lue côté serveur : voir `page-origine.ts`.
  "po",
] as const;
export type ParamSuivi = (typeof PARAMS_SUIVI)[number];
export type SuiviArrivee = Partial<Record<ParamSuivi, string>>;

/** Même borne et même nettoyage que `parseUtmFromUrl` (`src/lib/utm.ts`), pour `ref`. */
const SUIVI_MAX = 200;
/** Bornes des `utm_*` et de `depuis` : une valeur non conforme est abandonnée, jamais réécrite. */
const UTM_MAX = 60;
const FORME_UTM = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
const FORME_DEPUIS = /^[a-z0-9][a-z0-9-]*$/;

/**
 * Les paramètres de suivi d'arrivée (`?utm_source=linkedin…`), bornés. Les
 * `utm_*` et `depuis` sont validés SANS réécriture : une valeur non conforme est
 * abandonnée seule. Sans eux, un visiteur arrivé d'une campagne perdait son
 * attribution au premier clic du parcours (chantier « Types de rendez-vous », L5a).
 */
export function lireSuiviArrivee(source: Readonly<Record<string, unknown>>): SuiviArrivee {
  const out: SuiviArrivee = {};
  for (const cle of PARAMS_SUIVI) {
    const v = source[cle];
    if (typeof v !== "string" || v.length === 0) continue;
    if (cle === "po") {
      const po = normaliserPageOrigine(v);
      if (po) out[cle] = po;
    } else if (cle === "ref") {
      if (v.length > SUIVI_MAX) continue;
      const propre = v.replace(/[^\w\s.\-/+]/g, "").trim();
      if (propre) out[cle] = propre;
    } else if (v.length <= UTM_MAX && (cle === "depuis" ? FORME_DEPUIS : FORME_UTM).test(v)) {
      out[cle] = v;
    }
  }
  return out;
}

function ajouterSuivi(p: URLSearchParams, suivi?: SuiviArrivee | null): void {
  if (!suivi) return;
  for (const cle of PARAMS_SUIVI) {
    if (cle === PARAM_DEPUIS) continue; // porté par l'emplacement (`lireDepuis`)
    const v = suivi[cle];
    if (v) p.set(cle, v);
  }
}

/**
 * `rdv=diagnostic&depuis=…&utm_source=…` — à recopier dans les liens internes
 * du parcours (cartes, formulaire, renvois de l'action).
 */
export function parametresDuChoix(
  choix: ChoixRendezVous,
  depuis?: string | null,
  suivi?: SuiviArrivee | null,
): string {
  const p = new URLSearchParams({ [PARAM_RDV]: choix });
  const d = lireDepuis(depuis);
  if (d) p.set(PARAM_DEPUIS, d);
  ajouterSuivi(p, suivi);
  return p.toString();
}

/**
 * `depuis=…&utm_source=…` SANS choix — le lien « Changer de rendez-vous », qui
 * ramène à l'écran du choix. Chaîne vide quand il n'y a rien à recopier.
 */
export function parametresDuRetour(depuis?: string | null, suivi?: SuiviArrivee | null): string {
  const p = new URLSearchParams();
  const d = lireDepuis(depuis);
  if (d) p.set(PARAM_DEPUIS, d);
  ajouterSuivi(p, suivi);
  return p.toString();
}

/** URL du type appel (« Échange projet »), configurée ou par défaut. */
export function urlCalendlyAppel(): string {
  return urlConfigureeDuChoix("projet");
}

/** URL du type « Diagnostic IA », configurée ou par défaut. */
export function urlCalendlyDiagnostic(): string {
  return urlConfigureeDuChoix("diagnostic");
}

/**
 * Où ramener le visiteur vers le CALENDRIER de ce rendez-vous.
 *
 * · diagnostic / projet : `/fr/appel?rdv=…` — l'adresse historique, inchangée ;
 * · apporteur / salon (liens privés) : leur propre adresse, `/fr/appel/<route>`,
 *   sans jamais passer par l'écran du choix qui ne les liste pas.
 *
 * 🔑 UNE SEULE FONCTION pour la page du formulaire, l'action qui l'envoie et le
 * retour d'erreur : trois constructions de la même adresse finiraient par
 * diverger, et la divergence ramènerait un invité privé sur le choix public.
 */
export function lienDuCalendrier(
  locale: string,
  choix: ChoixRendezVous,
  depuis?: string | null,
  suivi?: SuiviArrivee | null,
): string {
  if (estUnChoixPublic(choix)) return `/${locale}/appel?${parametresDuChoix(choix, depuis, suivi)}`;
  const retour = parametresDuRetour(depuis, suivi);
  return `/${locale}/appel/${configDuChoix(choix).route}${retour ? `?${retour}` : ""}`;
}

/** Ajoute `cle=valeur` à une adresse qui porte, ou non, déjà une chaîne de requête. */
export function avecParametre(chemin: string, parametre: string): string {
  return `${chemin}${chemin.includes("?") ? "&" : "?"}${parametre}`;
}

/** Vrai au build (stubs) ou sans jeton : aucune requête ne doit partir. */
function apiInterdite(): boolean {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return true;
  if (process.env.NEXT_PHASE === "phase-production-build") return true;
  return !process.env.CALENDLY_API_TOKEN?.trim();
}

/** Ce que le compte Calendly dit d'une URL de réservation. */
interface TypeLu {
  readonly uri: string;
  readonly url: string;
  readonly dureeMinutes?: number;
}

/**
 * La liste des types actifs, indexée par chemin canonique. `null` quand elle
 * est illisible (build, jeton absent, API en échec) — jamais d'exception.
 */
async function typesParChemin(): Promise<ReadonlyMap<string, TypeLu> | null> {
  if (apiInterdite()) return null;
  try {
    const liste = await listerTypesEvenementCalendly();
    if (!liste || "failure" in liste) return null;
    const table = new Map<string, TypeLu>();
    for (const et of liste.types) {
      const uri = uriDeTypeValide(et["uri"]);
      const sched = et["scheduling_url"];
      if (!uri || typeof sched !== "string") continue;
      const chemin = canonicalPath(sched);
      if (!chemin || table.has(chemin)) continue;
      const duree = et["duration"];
      table.set(chemin, {
        uri,
        url: sched,
        ...(typeof duree === "number" && duree > 0 ? { dureeMinutes: duree } : {}),
      });
    }
    return table;
  } catch {
    return null;
  }
}

/** Ce que la page a besoin de savoir d'un choix, une fois vérifié chez Calendly. */
export interface ChoixResolu {
  /** Le choix du visiteur (celui du bouton). */
  readonly choix: ChoixRendezVous;
  /** L'URL Calendly réellement utilisée (après repli éventuel). */
  readonly url: string;
  /** Vrai si le diagnostic, introuvable, a été remplacé par le type appel. */
  readonly replie: boolean;
  /** Durée lue chez Calendly, absente si la liste est illisible. */
  readonly dureeMinutes?: number;
}

function resoudreAvec(
  choix: ChoixRendezVous,
  table: ReadonlyMap<string, TypeLu> | null,
): ChoixResolu {
  const voulue = urlConfigureeDuChoix(choix);
  if (!table) return { choix, url: voulue, replie: false };
  const trouve = table.get(canonicalPath(voulue) ?? "");
  if (trouve) {
    return {
      choix,
      url: voulue,
      replie: false,
      ...(trouve.dureeMinutes ? { dureeMinutes: trouve.dureeMinutes } : {}),
    };
  }
  if (choix === "diagnostic") {
    // Repli SILENCIEUX : le diagnostic n'existe pas (ou plus) chez Calendly.
    const appel = urlCalendlyAppel();
    const lu = table.get(canonicalPath(appel) ?? "");
    return {
      choix,
      url: appel,
      replie: true,
      ...(lu?.dureeMinutes ? { dureeMinutes: lu.dureeMinutes } : {}),
    };
  }
  return { choix, url: voulue, replie: false };
}

/** L'URL Calendly d'un choix, avec le repli du diagnostic. Ne lève jamais. */
export async function resoudreChoix(choix: ChoixRendezVous): Promise<ChoixResolu> {
  return resoudreAvec(choix, await typesParChemin());
}

/** Les deux choix PUBLICS résolus d'un coup (une seule lecture de la liste, en cache). */
export async function resoudreLesDeuxChoix(): Promise<Readonly<Record<ChoixPublic, ChoixResolu>>> {
  const table = await typesParChemin();
  return { diagnostic: resoudreAvec("diagnostic", table), projet: resoudreAvec("projet", table) };
}

/** Ce qu'il faut savoir d'un rendez-vous existant pour le reprogrammer. */
export interface RendezVousAReprogrammer {
  readonly eventTypeUri?: string | null;
  readonly typeRendezVous?: string | null;
  readonly eventTypeName?: string | null;
}

/**
 * L'URL de réservation sur laquelle REPROGRAMMER un rendez-vous existant : son
 * type d'ORIGINE, jamais le type appel par défaut.
 *
 * 1. L'URI du type stockée, retrouvée dans la liste des types actifs ;
 * 2. sinon le type stocké (repli : le nom) — diagnostic (avec son propre repli),
 *    apporteur, ou à défaut le type appel.
 */
export async function urlDeReprogrammation(rdv: RendezVousAReprogrammer): Promise<string> {
  const table = await typesParChemin();
  const uri = uriDeTypeValide(rdv.eventTypeUri);
  if (uri && table) {
    for (const t of table.values()) {
      if (t.uri === uri) return t.url;
    }
  }
  const type: TypeRendezVous = estTypeRendezVous(rdv.typeRendezVous)
    ? rdv.typeRendezVous
    : classerParNom(rdv.eventTypeName);
  if (type === "diagnostic") return resoudreAvec("diagnostic", table).url;
  // L'échange formateur est classé `autre` (pas de valeur d'enum, lot F-CAL-1) :
  // seul son nom le reconnaît. Sans ce cas, il serait reprogrammé sur le type appel.
  if (type === "autre" && estEchangeFormateurParNom(rdv.eventTypeName)) {
    return urlConfigureeDuChoix("formateur");
  }
  // La visio du Tour France IA (2026-10-25), classée `autre` elle aussi : même
  // reconnaissance par le nom, pour qu'un report la garde sur son propre calendrier.
  if (type === "autre" && estVisioTourDeFranceIa(rdv.eventTypeName)) {
    return urlConfigureeDuChoix("tour");
  }
  // Apporteur, salon : leur propre adresse. Avant le 2026-10-05, un salon retombait
  // ici sur le type appel — ce que seul l'écran « sur place » du report masquait.
  const choix = choixDuTypeRendezVous(type);
  return choix ? urlConfigureeDuChoix(choix) : urlCalendlyAppel();
}

/**
 * Le rendez-vous est-il PUBLIC (LIBELLE-DIAG : aucune durée dite) ? Même classement que la
 * reprogrammation : un type non reconnu retombe sur l'appel public.
 */
export function rendezVousEstPublic(rdv: RendezVousAReprogrammer): boolean {
  const type: TypeRendezVous = estTypeRendezVous(rdv.typeRendezVous)
    ? rdv.typeRendezVous
    : classerParNom(rdv.eventTypeName);
  if (type === "autre") {
    return !(
      estEchangeFormateurParNom(rdv.eventTypeName) || estVisioTourDeFranceIa(rdv.eventTypeName)
    );
  }
  const choix = choixDuTypeRendezVous(type);
  return choix ? configDuChoix(choix).public : true;
}

/** Le choix correspondant à un type stocké (`null` pour `autre`). */
export function choixDuType(type: unknown): ChoixRendezVous | null {
  return choixDuTypeRendezVous(type);
}

/**
 * Les paramètres d'arrivée que CALENDLY sait garder (dans `tracking` de
 * l'invité, relu par le sondage). `ref` n'en fait pas partie : Calendly ne le
 * reprend pas, il reste porté par nos propres URL et par la capture de la page.
 */
export const PARAMS_SUIVI_CALENDLY = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
] as const;

/**
 * Ajoute les UTM d'ARRIVÉE (L5a) à une URL Calendly : iframe, lien de secours,
 * créneau. `utm_content` part tel que reçu, jamais remplacé par le bouton ;
 * `depuis` part dans `utm_term`.
 */
export function avecUtmContent(url: string, suivi?: SuiviArrivee | null): string {
  const arrivee = PARAMS_SUIVI_CALENDLY.filter((cle) => suivi?.[cle]);
  const depuis = suivi?.depuis;
  if (arrivee.length === 0 && !depuis) return url;
  try {
    const u = new URL(url);
    for (const cle of arrivee) u.searchParams.set(cle, suivi?.[cle] ?? "");
    if (depuis) u.searchParams.set("utm_term", depuis);
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * La provenance d'une réservation directe, prise comme un BLOC : si l'URL
 * d'arrivée porte au moins une UTM, tout le bloc d'arrivée ; sinon tout le bloc
 * du cookie. Jamais un mélange champ par champ de deux provenances.
 */
export function provenanceEnBloc(
  arrivee: SuiviArrivee,
  cookie: Readonly<
    Partial<Record<"utm_source" | "utm_medium" | "utm_campaign" | "utm_content", string>>
  >,
): {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
} {
  const bloc = PARAMS_SUIVI_CALENDLY.some((cle) => arrivee[cle]) ? arrivee : cookie;
  return {
    utmSource: bloc.utm_source ?? null,
    utmMedium: bloc.utm_medium ?? null,
    utmCampaign: bloc.utm_campaign ?? null,
    utmContent: bloc.utm_content ?? null,
    utmTerm: arrivee.depuis ?? null,
  };
}
