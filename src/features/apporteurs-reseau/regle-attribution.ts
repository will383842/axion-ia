/**
 * Réseau d'apporteurs — la règle d'attribution PAR RENDEZ-VOUS (future règle du contrat 2.8).
 *
 * Ce que dira le contrat 2.8 : l'entreprise est réservée 60 jours à compter de la saisie ; elle
 * est validée au premier rendez-vous qui a EU LIEU, s'il a été PRIS pendant ces 60 jours (il peut
 * se tenir après) ; la protection de six mois part du jour du rendez-vous tenu ; un rendez-vous
 * pris AVANT la saisie ne compte pas.
 *
 * Les contrats 2.6 et antérieurs restent sous la confirmation par le silence (`regles.ts`, art. 3.2).
 * `basculeVersRendezVous` (26/11/2026, décision de Will) : une présentation EN ATTENTE, faite sous
 * l'ancienne règle par un apporteur déjà en 2.8, passe à la règle du rendez-vous.
 *
 * ⚠️ Module PUR : ni base, ni environnement, ni `server-only`. L'interrupteur vit à part
 * (`interrupteur-rendez-vous.ts`) et se passe en argument (`regleDe(signature, actif)`).
 */

import { EMPREINTES_CONTRAT_2_8_AVEC_CLAUSE_TRANSITOIRE } from "./avenant/console-texte";
import { CONTRAT_VERSION } from "./contrat-v2";
import { contrat2_11Actif } from "./interrupteur-contrat-2-11";
import { PROTECTION_MOIS, ajouterMois, debutDeLIntervalle, finDuNiemeJourParis } from "./regles";

/** Durée de la réservation provisoire, à compter de la saisie (`recueAt`). */
export const RESERVATION_PROVISOIRE_JOURS = 60;
/** Première version du contrat qui porte la validation par rendez-vous. */
export const VERSION_REGLE_RENDEZ_VOUS = "2.8";
/** Contrat 2.8 : après la fin d'une réservation NON validée, personne ne déclare l'entreprise pendant 30 jours. */
export const JOURS_SANS_DECLARATION_APRES_FIN = 30;

/** `null` : la règle en vigueur aujourd'hui (confirmation par le silence). */
export type RegleAttribution = "rendez_vous" | "reservation" | null;

/** Première version du contrat qui valide par la RÉSERVATION d'un rendez-vous (lot 5b). */
export const VERSION_REGLE_RESERVATION = "2.11";

/**
 * La règle de la réservation a-t-elle une base contractuelle en service ? Oui si le contrat en service
 * (`CONTRAT_VERSION`) est au moins 2.11, OU si l'interrupteur du contrat 2.11 est allumé : un avenant n° 2 ne peut
 * être proposé, accepté et enregistré que dans ce cas, et le contrat de l'apporteur qui l'a enregistré contient la
 * règle. Éteint et `CONTRAT_VERSION` à 2.8 : faux, comme avant.
 */
function regleReservationEnService(): boolean {
  return versionAtteint(CONTRAT_VERSION, VERSION_REGLE_RESERVATION) || contrat2_11Actif();
}

/**
 * Deux questions distinctes. « Peut-on PROPOSER le n° 2 ? » reste sous `contrat2_11Actif()`. « Le n° 2 ENREGISTRÉ, ou
 * le contrat 2.11 SIGNÉ, produit-il son effet ? » se lit sur le dossier lui-même : contrat signé en 2.11, ou avenant
 * en vigueur à la date jugée qui vise la 2.11 — quels que soient l'interrupteur et la notice publique.
 */
function reservationPorteeParLeDossier(
  signature: unknown,
  avenant: unknown,
  date: unknown,
): boolean {
  if (versionAtteint(versionDeLaSignature(signature), VERSION_REGLE_RESERVATION)) return true;
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return false;
  const enVigueur = avenantEnVigueur(avenant, date);
  return (
    enVigueur !== null &&
    versionAtteint(versionCibleUnAvenant(enVigueur), VERSION_REGLE_RESERVATION)
  );
}

/** Forme canonique : 1 à 4 composantes de 1 à 4 chiffres, sans zéro de tête (« 2.08 » : refusé). */
const VERSION_CANONIQUE = /^(0|[1-9]\d{0,3})(\.(0|[1-9]\d{0,3})){0,3}$/;

/** « 2.10 » → [2, 10] ; `null` pour tout ce qui n'est pas une version canonique. */
function composantes(version: unknown): number[] | null {
  if (typeof version !== "string" || version.length > 19 || !VERSION_CANONIQUE.test(version))
    return null;
  return version.split(".").map(Number);
}

/**
 * Version canonique d'une valeur lue en base, sous forme normalisée (« 2.6.0 » → « 2.6 »,
 * « 3 » → « 3.0 » : au moins deux composantes, zéros finals en trop retirés) ; `null` si elle
 * n'est pas canonique. Même lecture que `versionAuMoins`.
 */
export function versionNormalisee(version: unknown): string | null {
  const c = composantes(version);
  if (!c) return null;
  while (c.length < 2) c.push(0);
  while (c.length > 2 && c[c.length - 1] === 0) c.pop();
  return c.join(".");
}

/**
 * 00:00, heure de Paris (heure d'été/hiver comprise), du jour calendaire de `d` à Paris.
 * `finDuNiemeJourParis(d, 0)` rend 23:59:59.999 du jour PRÉCÉDENT : une milliseconde plus tard
 * est le début du jour de `d`, sans jamais supposer un décalage fixe avec UTC.
 */
function debutDuJourParis(d: Date): Date {
  return new Date(finDuNiemeJourParis(d, 0).getTime() + 1);
}

/** Un avenant ENREGISTRÉ isolé : sa date d'effet (00:00 Paris du jour d'`enregistreAt`), sinon `null`. */
function effetUnAvenant(avenant: unknown): Date | null {
  if (typeof avenant !== "object" || avenant === null || Array.isArray(avenant)) return null;
  if (!Object.hasOwn(avenant, "statut")) return null;
  if ((avenant as { statut?: unknown }).statut !== "enregistre") return null;
  if (!Object.hasOwn(avenant, "enregistreAt")) return null;
  const at = (avenant as { enregistreAt?: unknown }).enregistreAt;
  return at instanceof Date && Number.isFinite(at.getTime()) ? debutDuJourParis(at) : null;
}

/**
 * Les avenants ENREGISTRÉS d'une valeur lue (un avenant seul, ou la LISTE d'un apporteur), triés par
 * date d'effet croissante. Les lignes illisibles ou non enregistrées sont écartées. Un apporteur peut
 * porter plusieurs avenants (n° 1 puis n° 2) : lire « le dernier » seulement jugerait à tort, sur le
 * n° 2, une déclaration reçue entre l'effet du n° 1 et celui du n° 2.
 */
export function avenantsEnregistres(avenants: unknown): { avenant: unknown; effet: Date }[] {
  const brut = Array.isArray(avenants) ? avenants : [avenants];
  return brut
    .map((avenant) => ({ avenant, effet: effetUnAvenant(avenant) }))
    .filter((x): x is { avenant: unknown; effet: Date } => x.effet !== null)
    .sort((a, b) => a.effet.getTime() - b.effet.getTime());
}

/**
 * L'avenant EN VIGUEUR à l'instant `a` (la date de la déclaration ou de la réservation) : celui dont
 * la date d'effet est la plus récente parmi celles qui ne dépassent pas `a`. `null` si aucun n'a
 * encore pris effet. Un avenant seul se comporte comme avant.
 */
export function avenantEnVigueur(avenants: unknown, a: Date): unknown {
  let retenu: unknown = null;
  for (const x of avenantsEnregistres(avenants)) {
    if (x.effet.getTime() <= a.getTime()) retenu = x.avenant;
  }
  return retenu;
}

/** Les avenants enregistrés dont la version cible atteint `min`, du premier pris d'effet au dernier. */
export function avenantsDeVersion(
  avenants: unknown,
  min: string,
): Array<{ avenant: unknown; effet: Date }> {
  return avenantsEnregistres(avenants).filter((x) =>
    versionAtteint(versionCibleUnAvenant(x.avenant), min),
  );
}

/** Une version de contrat lue atteint-elle `min` ? Illisible : non. */
export function versionContratAtteint(version: unknown, min: string): boolean {
  return versionAtteint(version, min);
}

const VERSIONS_SANS_EFFET_SUR_LA_BASCULE: readonly unknown[] = ["2.12", "2.13"];

/**
 * Les avenants qui comptent pour la BASCULE des présentations en attente : tout sauf le n° 3 (2.12, paragraphe
 * « Garantie » seul) et le n° 4 (2.13 : les anciennes façons de confirmer continuent, réponse et silence compris,
 * article 13.5). Sans ce filtre, l'un d'eux deviendrait le « premier avenant » de l'apporteur et la bascule
 * changerait (date de référence, clause transitoire).
 */
export function sansAvenantGarantie(avenants: unknown): unknown[] {
  return avenantsEnregistres(avenants)
    .map((x) => x.avenant)
    .filter((a) => !VERSIONS_SANS_EFFET_SUR_LA_BASCULE.includes(versionCibleUnAvenant(a)));
}

/**
 * Date d'effet d'un avenant ENREGISTRÉ : 00:00, heure de Paris, du jour de `enregistreAt` (article 6
 * de l'avenant : le JOUR de la notification, heure d'été/hiver comprise). Pour une LISTE d'avenants,
 * la date du PREMIER à avoir pris effet (c'est elle qui date la bascule de grille, art. 13.5 ; un
 * avenant postérieur ne la déplace jamais). `null` pour tout le reste.
 */
export function dateEffetAvenant(avenant: unknown): Date | null {
  return avenantsEnregistres(avenant)[0]?.effet ?? null;
}

/** `versionCible` d'un avenant enregistré isolé (propriété propre) ; `undefined` sinon. */
function versionCibleUnAvenant(avenant: unknown): unknown {
  if (effetUnAvenant(avenant) === null) return undefined;
  if (!Object.hasOwn(avenant as object, "versionCible")) return undefined;
  return (avenant as { versionCible?: unknown }).versionCible;
}

/** Un avenant enregistré (ou l'un d'une liste) atteint-il la version `min` par sa `versionCible` ? */
function avenantAtteint(avenants: unknown, min: string): boolean {
  return avenantsEnregistres(avenants).some((x) =>
    versionAtteint(versionCibleUnAvenant(x.avenant), min),
  );
}

/**
 * `texteContratSha256` d'un avenant enregistré (propriété propre, chaîne) ; `undefined` sinon.
 * C'est l'empreinte du CONTRAT 2.8 joint, seul témoin de la clause transitoire : le texte de
 * l'avenant lui-même ne la porte pas.
 */
function empreinteContratAvenant(avenants: unknown): string | undefined {
  // Liste : l'avenant qui a fait basculer (le premier pris d'effet) joint le contrat 2.8.
  const premier = avenantsEnregistres(avenants)[0]?.avenant;
  if (premier === undefined) return undefined;
  if (!Object.hasOwn(premier as object, "texteContratSha256")) return undefined;
  const h = (premier as { texteContratSha256?: unknown }).texteContratSha256;
  return typeof h === "string" ? h : undefined;
}

/** Compare une version (déjà extraite) à `min` : composante par composante, en NOMBRES. */
function versionAtteint(version: unknown, min: string): boolean {
  const c = composantes(version);
  const seuil = composantes(min);
  if (!c || !seuil) return false;
  for (let i = 0; i < Math.max(c.length, seuil.length); i++) {
    const a = c[i] ?? 0;
    const b = seuil[i] ?? 0;
    if (a !== b) return a > b;
  }
  return true;
}

/** La `version` de la signature, lue en propriété propre (jamais héritée) ; `undefined` sinon. */
function versionDeLaSignature(signature: unknown): unknown {
  if (typeof signature !== "object" || signature === null || Array.isArray(signature))
    return undefined;
  if (!Object.hasOwn(signature, "version")) return undefined;
  return (signature as { version?: unknown }).version;
}

/** Le `texte` signé de la signature (propriété propre, chaîne) ; `""` sinon. */
function texteDeLaSignature(signature: unknown): string {
  if (typeof signature !== "object" || signature === null || Array.isArray(signature)) return "";
  if (!Object.hasOwn(signature, "texte")) return "";
  const texte = (signature as { texte?: unknown }).texte;
  return typeof texte === "string" ? texte : "";
}

/**
 * La signature de l'apporteur (`signatureApporteur`, champ `version`) porte-t-elle une version du
 * contrat au moins égale à `min` ? Comparaison composante par composante, en NOMBRES
 * (« 2.10 » > « 2.8 ») ; une composante manquante vaut 0 (« 3 » = « 3.0 »). Version absente,
 * vide, illisible, non canonique ou héritée d'un prototype : faux.
 *
 * Avenant 2.8 : un avenant ENREGISTRÉ compte AUSSI, par sa `versionCible` (un apporteur signé en
 * 2.6 dont l'avenant est enregistré est lu comme en 2.8 pour les règles qui suivent la date d'effet).
 */
export function versionAuMoins(signature: unknown, min: string, avenant?: unknown): boolean {
  if (versionAtteint(versionDeLaSignature(signature), min)) return true;
  return avenantAtteint(avenant, min);
}

/**
 * La règle d'un apporteur : par rendez-vous seulement si l'interrupteur est allumé ET son contrat
 * ≥ 2.8. Un avenant 2.8 enregistré y mène aussi, mais seulement pour une déclaration reçue à sa
 * date d'effet (`recueAt`) ou après (art. 13.5) : avant, l'ancienne règle demeure. Sur le chemin
 * de l'avenant enregistré, `recueAt` est donc OBLIGATOIRE : sans lui, lève une erreur (on ne peut
 * pas situer la déclaration par rapport à la date d'effet).
 *
 * ⚠ 5b : pour l'avenant n° 2 (2.11), la règle devra se situer par la date de RÉSERVATION du
 * rendez-vous, et non par celle de la déclaration (`recueAt`), qui ne vaut que pour l'avenant n° 1.
 */
export function regleDe(
  signature: unknown,
  actif: boolean,
  avenant?: unknown,
  recueAt?: Date,
  options?: { reservationSuffit?: boolean },
): RegleAttribution {
  if (actif !== true) return null;
  const reservationSuffit = options?.reservationSuffit === true;
  // Verrou : la règle ne s'applique jamais à un contrat qui ne la contient pas. Si le contrat en
  // service (`CONTRAT_VERSION`) est antérieur à la première version qui porte la règle, on revient
  // à la confirmation par le silence plutôt que d'appliquer une règle sans base contractuelle.
  if (!versionAtteint(CONTRAT_VERSION, VERSION_REGLE_RENDEZ_VOUS)) return null;
  // Lot 5b : la réservation suffit, seulement interrupteur 5b allumé ET contrat 2.11 en service.
  const reservationPossible =
    reservationSuffit &&
    (regleReservationEnService() || reservationPorteeParLeDossier(signature, avenant, recueAt));
  if (versionAuMoins(signature, VERSION_REGLE_RENDEZ_VOUS)) {
    if (!reservationPossible) return "rendez_vous";
    if (versionAuMoins(signature, VERSION_REGLE_RESERVATION)) return "reservation";
    // Signé en 2.8/2.9 : l'avenant n° 2 (2.11) en vigueur à la date de la déclaration y mène aussi.
    if (recueAt instanceof Date && Number.isFinite(recueAt.getTime())) {
      const enVigueur = avenantEnVigueur(avenant, recueAt);
      if (
        enVigueur !== null &&
        versionAtteint(versionCibleUnAvenant(enVigueur), VERSION_REGLE_RESERVATION)
      )
        return "reservation";
    }
    return "rendez_vous";
  }
  if (dateEffetAvenant(avenant) === null) return null;
  if (!(recueAt instanceof Date) || !Number.isFinite(recueAt.getTime()))
    throw new Error(
      "regleDe : `recueAt` est obligatoire pour un avenant enregistré (la règle se situe par rapport à sa date d'effet).",
    );
  // L'avenant en vigueur À LA DATE de la déclaration (n° 1 entre son effet et celui du n° 2).
  const enVigueur = avenantEnVigueur(avenant, recueAt);
  if (enVigueur === null) return null;
  const cible = versionCibleUnAvenant(enVigueur);
  if (reservationPossible && versionAtteint(cible, VERSION_REGLE_RESERVATION)) return "reservation";
  return versionAtteint(cible, VERSION_REGLE_RENDEZ_VOUS) ? "rendez_vous" : null;
}

/**
 * Comment juger la validation d'une ligne de réservation ? Q1 (Will, 09/12) : la règle « la réservation
 * suffit » vaut pour une réservation de rendez-vous faite APRÈS la date d'effet de l'avenant n° 2 (ou
 * pour un contrat signé en 2.11) ; une réservation antérieure reste sous « pris, puis tenu » (rien
 * de rétroactif). Interrupteur 5b éteint, ou contrat 2.11 pas en service : toujours « tenu ».
 */
export function modeDeValidation(e: {
  /** `presentation_reservation.regle` de la ligne. */
  regleLigne: string;
  signature: unknown;
  avenant?: unknown;
  /** La date de PRISE (réservation) du rendez-vous jugé. */
  prisAt: Date;
  reservationSuffit: boolean;
}): "reservation" | "tenu" {
  if (e.reservationSuffit !== true) return "tenu";
  if (
    !regleReservationEnService() &&
    !reservationPorteeParLeDossier(e.signature, e.avenant, e.prisAt)
  )
    return "tenu";
  if (e.regleLigne === "reservation") return "reservation";
  if (versionAuMoins(e.signature, VERSION_REGLE_RESERVATION)) return "reservation";
  if (!(e.prisAt instanceof Date) || !Number.isFinite(e.prisAt.getTime())) return "tenu";
  const enVigueur = avenantEnVigueur(e.avenant, e.prisAt);
  return enVigueur !== null &&
    versionAtteint(versionCibleUnAvenant(enVigueur), VERSION_REGLE_RESERVATION)
    ? "reservation"
    : "tenu";
}

/**
 * Fin de la réservation provisoire (décision N1) : la FIN du 60e jour calendaire (Paris), le jour de la
 * saisie étant le jour 1, quelle que soit l'heure de la saisie (23:59:59.999 Paris, borne incluse).
 * Même règle pour les fenêtres « rendez-vous pris » et « devis signé » dans les 60 jours : elles
 * lisent toutes `reserveeJusquAt`, donc cette fonction.
 */
export function finReservation(recueAt: Date): Date {
  return finDuNiemeJourParis(recueAt, RESERVATION_PROVISOIRE_JOURS);
}

/** « AAAA-MM-JJ » du jour de Paris qui contient cet instant (heure d'été ou d'hiver comprise). */
export function jourParis(instant: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(instant);
}

/**
 * Art. 3.4 bis (contrat 2.8) : une nouvelle présentation de la MÊME entreprise par le MÊME apporteur,
 * après le terme de la précédente, suppose un nouveau contact avec elle, daté APRÈS ce terme. Le terme
 * d'une réservation est la fin du 60e jour (Paris) : strictement après le jour du terme, donc le premier
 * jour accepté est le 61e. Comparaison de chaînes « AAAA-MM-JJ » : aucun fuseau en jeu.
 */
export function contactPosterieurAuTerme(dateContact: string, terme: Date): boolean {
  return dateContact > jourParis(terme);
}

/**
 * Le terme à dépasser pour redéclarer, d'après UNE présentation précédente du même apporteur, ou `null`
 * (aucun terme : la règle ne s'applique pas à elle). Elle ne s'applique qu'à une présentation qui porte
 * une ligne de réservation du contrat 2.8 (`ligne` présente) ; sans ligne (2.6) : `null`.
 *   · `terminee`, ligne non validée → `reserveeJusquAt` ; validée → `protegeeJusquAt` ;
 *   · `confirmee` échue (protection dépassée) → `protegeeJusquAt` ;
 *   · `reservee` dont la réservation est échue sans que le balayage soit passé → `reserveeJusquAt`
 *     (même chose que `terminee`, pour qu'un retard de balayage n'ouvre pas de seconde réservation).
 * Une présentation encore en cours (réservation ou protection qui court) ne donne pas de terme : c'est
 * le contrôle de doublon qui la refuse.
 */
export function termePourNouveauContact(
  p: { statut: string; protegeeJusquAt: Date | null },
  ligne: { reserveeJusquAt: Date; valideeAt?: Date | null } | null | undefined,
  maintenant: Date,
): Date | null {
  if (!ligne) return null;
  // Validée puis passée `terminee` par le balayage quotidien : c'est la PROTECTION qui borne, sinon le
  // terme ne tiendrait que quelques heures (le balayage passe chaque confirmée échue en `terminee`).
  if (p.statut === "terminee")
    return ligne.valideeAt ? (p.protegeeJusquAt ?? null) : ligne.reserveeJusquAt;
  if (p.statut === "reservee")
    return !ligne.valideeAt && ligne.reserveeJusquAt.getTime() < maintenant.getTime()
      ? ligne.reserveeJusquAt
      : null;
  if (p.statut === "confirmee")
    return p.protegeeJusquAt && p.protegeeJusquAt.getTime() < maintenant.getTime()
      ? p.protegeeJusquAt
      : null;
  return null;
}

/** Le plus TARDIF des termes (ignore les `null`), ou `null`. */
export function termeLePlusTardif(termes: ReadonlyArray<Date | null>): Date | null {
  let max: Date | null = null;
  for (const t of termes) if (t && (!max || t.getTime() > max.getTime())) max = t;
  return max;
}

/** Fin de la protection : six mois à compter du rendez-vous TENU. */
export function finDeProtectionRendezVous(rendezVousAt: Date): Date {
  return ajouterMois(rendezVousAt, PROTECTION_MOIS);
}

/** Délai minimal laissé à l'apporteur, à compter de la bascule, pour obtenir le rendez-vous (contrat 2.8, art. 13.5). */
export const DELAI_MINIMAL_BASCULE_JOURS = 30;

/**
 * Marqueur de la clause transitoire de l'article 13.5 dans le TEXTE SIGNÉ archivé. La bascule ne
 * vaut que pour un apporteur dont le texte signé contient cette clause : une 2.8 signée avant
 * son ajout (même numéro de version, autre texte) n'a pas accepté cette exception.
 *
 * Un avenant, lui, ne range dans `texteAvenant` que le texte de l'AVENANT (sans ce marqueur) :
 * sa clause se décide par l'empreinte du contrat joint (`texteContratSha256`).
 */
export const MARQUEUR_CLAUSE_BASCULE =
  "Par exception, les présentations encore en attente d'attribution";

/**
 * Le texte signé archivé porte-t-il la clause transitoire ? Sans texte archivé : non.
 *
 * Pour un avenant 2.8 ENREGISTRÉ, la clause est présente si et seulement si l'empreinte du
 * contrat joint (`texteContratSha256`) figure parmi les contrats 2.8 qui la portent. Sinon, c'est
 * le texte de la signature qui fait foi (contrat signé directement en 2.8).
 */
export function texteSigneContientClauseBascule(signature: unknown, avenant?: unknown): boolean {
  if (dateEffetAvenant(avenant) !== null) {
    const empreinte = empreinteContratAvenant(avenant);
    return (
      empreinte !== undefined && EMPREINTES_CONTRAT_2_8_AVEC_CLAUSE_TRANSITOIRE.includes(empreinte)
    );
  }
  return texteDeLaSignature(signature).includes(MARQUEUR_CLAUSE_BASCULE);
}

/**
 * Terme de la réservation d'une présentation BASCULÉE : le plus tardif du terme normal (fin du
 * 60e jour depuis la saisie) et de la date de bascule + 30 jours (art. 13.5, clause transitoire).
 */
export function termeApresBascule(recueAt: Date, maintenant: Date): Date {
  const normal = finReservation(recueAt);
  // Fin du jour annoncé (minuit, heure de Paris) : le jour de la bascule est le jour 1.
  const minimal = finDuNiemeJourParis(maintenant, DELAI_MINIMAL_BASCULE_JOURS + 1);
  return normal.getTime() >= minimal.getTime() ? normal : minimal;
}

export type MotifBasculeRefusee =
  | "interrupteur"
  | "version"
  | "statut_apporteur"
  | "silence_acquis"
  | "deja_reglee"
  | "rebond"
  | "terme_depasse";

/**
 * Cette présentation EN ATTENTE (`reservee`, sans ligne de réservation) passe-t-elle de l'ancienne
 * règle (silence) à la règle du rendez-vous ? Oui si l'interrupteur est allumé, l'apporteur est
 * `signe` à la version 2.8 ou plus (ou porte un avenant 2.8 enregistré : `apporteur.avenant`), la
 * date du silence n'est pas déjà atteinte (la présentation est alors acquise, la confirmation tacite
 * la traite) et le terme (`finReservation`) n'est pas déjà dépassé. Une prise de contact revenue en
 * erreur suspend l'ancienne règle sans limite : la présentation peut avoir plus de 60 jours, elle
 * n'est pas basculée (l'appelant la signale). Ne modifie rien, rend le terme à enregistrer
 * (`termeApresBascule` : au moins 30 jours à compter de la bascule). Le texte signé archivé doit
 * contenir la clause transitoire (`MARQUEUR_CLAUSE_BASCULE`) ; pour un avenant enregistré, c'est
 * l'empreinte de son contrat joint (`texteContratSha256`) qui en décide. Sinon motif « version ». Pour un avenant, l'appelant passe
 * `maintenant` = date d'effet de l'avenant (le terme vaut alors max(saisie + 60 j, effet + 30 j)).
 */
export function basculeVersRendezVous(e: {
  statut: string;
  recueAt: Date;
  apporteur: { statut: string; signature: unknown; avenant?: unknown };
  /** La date de confirmation par le silence est atteinte : la présentation est déjà acquise (art. 3.2). */
  silenceAtteint: boolean;
  aUneLigne: boolean;
  rebond: boolean;
  actif: boolean;
  maintenant: Date;
}): { bascule: true; reserveeJusquAt: Date } | { bascule: false; motif: MotifBasculeRefusee } {
  if (e.actif !== true) return { bascule: false, motif: "interrupteur" };
  if (e.statut !== "reservee" || e.aUneLigne) return { bascule: false, motif: "deja_reglee" };
  if (e.apporteur.statut !== "signe") return { bascule: false, motif: "statut_apporteur" };
  if (!versionAuMoins(e.apporteur.signature, VERSION_REGLE_RENDEZ_VOUS, e.apporteur.avenant))
    return { bascule: false, motif: "version" };
  if (!texteSigneContientClauseBascule(e.apporteur.signature, e.apporteur.avenant))
    return { bascule: false, motif: "version" };
  if (e.rebond) return { bascule: false, motif: "rebond" };
  if (e.silenceAtteint) return { bascule: false, motif: "silence_acquis" };
  const terme = finReservation(e.recueAt);
  if (!(terme.getTime() >= e.maintenant.getTime()))
    return { bascule: false, motif: "terme_depasse" };
  return { bascule: true, reserveeJusquAt: termeApresBascule(e.recueAt, e.maintenant) };
}

/**
 * Fenêtre d'une demande venue d'une page de collaborateur (avenant « Demandes reçues par votre page »,
 * E9b) : jours pendant lesquels ce qu'Axion-IA.com fait après la transmission n'est pas opposable.
 */
export const FENETRE_PAGE_JOURS = 10;

export type FenetrePage = { ouverteAt: Date; finAt: Date };

/**
 * Fin de la fenêtre : la plus proche de la fin du dixième jour (heure de Paris, le jour de
 * l'envoi compte pour le premier) et de la prise d'effet d'une résiliation notifiée (`null` sinon).
 */
export function finFenetrePage(transmiseAt: Date, finContratAt: Date | null): Date {
  const dixieme = finDuNiemeJourParis(transmiseAt, FENETRE_PAGE_JOURS);
  if (finContratAt && finContratAt.getTime() < dixieme.getTime()) return finContratAt;
  return dixieme;
}

/**
 * Option à passer aux lectures des prises en charge de la Société : elle n'existe que si la saisie
 * (`recueAt`) tombe dans la fenêtre (bornes incluses) ; sinon `undefined` et le droit commun s'applique.
 * Une prise en charge enregistrée AVANT `ouverteAt` reste opposable.
 */
export function optionsFenetre(
  fenetre: FenetrePage | null | undefined,
  recueAt: Date,
): { ignorerEnregistreesApres: Date } | undefined {
  if (!fenetre) return undefined;
  const t = recueAt.getTime();
  if (!(t >= fenetre.ouverteAt.getTime() && t <= fenetre.finAt.getTime())) return undefined;
  return { ignorerEnregistreesApres: fenetre.ouverteAt };
}

export type MotifRendezVousRefuse =
  | "pris_avant_saisie"
  | "pris_apres_reservation"
  | "pas_encore_tenu"
  | "tenu_avant_prise"
  | "tenu_avant_declaration"
  | "non_fixe_a_l_avance";

/**
 * Ce rendez-vous valide-t-il l'entreprise ? Il doit avoir été PRIS pendant la réservation (bornes
 * incluses) et avoir EU LIEU, pas avant sa prise ; il peut s'être tenu après la fin de la
 * réservation.
 *
 * Juge UN rendez-vous, isolément. La règle vise le PREMIER rendez-vous tenu : c'est à l'appelant
 * de présenter les rendez-vous par date de tenue croissante et de retenir le premier recevable,
 * jamais le dernier (les six mois partent de celui-là).
 *
 * ⚠️ Conditions écrites en POSITIF : toute comparaison avec une date illisible rend `false`, donc
 * une date illisible REFUSE (elle ne valide jamais une entreprise ni n'ouvre six mois de protection).
 */
export function rendezVousRecevable(e: {
  recueAt: Date;
  reserveeJusquAt: Date;
  prisAt: Date;
  tenuAt: Date | null;
  /**
   * Date à laquelle AXION IA a annulé ce rendez-vous : il est alors RÉPUTÉ TENU à la date à laquelle il était FIXÉ (contrat 2.8, art. 3.2), et cette date doit être passée (Axion
   * ne peut pas empêcher une validation en annulant). Une annulation, une absence ou un report
   * par l'ENTREPRISE ne se transmet JAMAIS ici : il ne valide pas. Le silence d'Axion non plus.
   */
  annuleParAxionAt?: Date | null;
  /**
   * Fenêtre d'une demande venue d'une page (E9b). Ne change QUE le premier refus : un rendez-vous pris
   * avant la saisie, mais pendant la fenêtre, est recevable s'il a été fixé à l'avance et tenu APRÈS la
   * déclaration. Absente : comportement inchangé.
   */
  fenetrePage?: FenetrePage | null;
  /**
   * Contrat 2.11 (lot 5b) : la RÉSERVATION suffit. Seule la fenêtre de prise (60 jours) est jugée ;
   * `pas_encore_tenu` et `tenu_avant_prise` ne s'appliquent plus (annulé, reporté, absent : validé).
   * Absent : comportement inchangé.
   */
  modeReservation?: boolean;
  /**
   * Réception de la demande `appel_v4` d'où est NÉE cette présentation, par un contact déclaré à temps
   * (`lireReceptionsAppel`). Ne change QUE la borne basse de la prise : un rendez-vous pris à partir de la
   * réception compte comme pris pendant la réservation. Absente ou illisible : comportement inchangé.
   */
  receptionDemandeAppel?: Date | null;
  maintenant: Date;
}): { ok: true } | { ok: false; motif: MotifRendezVousRefuse } {
  const pris = e.prisAt.getTime();
  const debut = debutDeLIntervalle(e.recueAt, e.receptionDemandeAppel);
  if (e.modeReservation === true) {
    if (!(pris >= debut)) {
      // Même levée que E9b : saisie ET prise dans la fenêtre de page. La réservation suffit alors
      // (contrat 2.11), sans condition de tenue.
      const f = e.fenetrePage;
      const recue = e.recueAt.getTime();
      if (
        !f ||
        !(recue >= f.ouverteAt.getTime() && recue <= f.finAt.getTime()) ||
        !(pris >= f.ouverteAt.getTime()) ||
        !(pris <= f.finAt.getTime())
      )
        return { ok: false, motif: "pris_avant_saisie" };
      return { ok: true };
    }
    if (!(pris <= e.reserveeJusquAt.getTime()))
      return { ok: false, motif: "pris_apres_reservation" };
    return { ok: true };
  }
  if (!(pris >= debut)) {
    const f = e.fenetrePage;
    const recue = e.recueAt.getTime();
    if (
      !f ||
      !(recue >= f.ouverteAt.getTime() && recue <= f.finAt.getTime()) ||
      !(pris >= f.ouverteAt.getTime()) ||
      !(pris <= f.finAt.getTime())
    )
      return { ok: false, motif: "pris_avant_saisie" };
    const t = (e.tenuAt ?? e.annuleParAxionAt)?.getTime();
    if (t === undefined || !(t <= e.maintenant.getTime()))
      return { ok: false, motif: "pas_encore_tenu" };
    if (!(t > pris)) return { ok: false, motif: "non_fixe_a_l_avance" };
    if (!(t > recue)) return { ok: false, motif: "tenu_avant_declaration" };
    return { ok: true };
  }
  if (!(pris <= e.reserveeJusquAt.getTime())) return { ok: false, motif: "pris_apres_reservation" };
  const tenu = (e.tenuAt ?? e.annuleParAxionAt)?.getTime();
  if (tenu === undefined || !(tenu <= e.maintenant.getTime()))
    return { ok: false, motif: "pas_encore_tenu" };
  if (!(tenu >= pris)) return { ok: false, motif: "tenu_avant_prise" };
  return { ok: true };
}

/** La réservation provisoire d'une présentation `reservee`, telle que la liront les gardes. */
export type ReservationProvisoire = {
  /** La saisie : un rendez-vous pris avant elle ne compte pas. */
  recueAt: Date;
  reserveeJusquAt: Date;
  /**
   * Date de PRISE d'un rendez-vous ni tenu ni annulé (c'est l'appelant qui le sait). Absent ou
   * `null` : aucun rendez-vous en attente.
   */
  rendezVousEnAttentePrisAt?: Date | null | undefined;
  /**
   * Date à laquelle la réservation a pris fin SANS validation (`echueAt`, ligne non validée).
   * Renseignée : l'entreprise reste occupée `JOURS_SANS_DECLARATION_APRES_FIN` jours à compter de
   * cette date (contrat 2.8, art. 3.2 / 3.5).
   */
  echueAt?: Date | null | undefined;
  /** Ligne validée (rendez-vous tenu) : lue par l'affichage seulement, jamais par les gardes. */
  validee?: boolean | undefined;
};

/**
 * La réservation retient-elle encore l'entreprise ? Oui tant qu'elle court (terme inclus), OU
 * tant qu'un rendez-vous PRIS pendant la réservation (bornes incluses) reste à tenir : il peut
 * encore valider l'entreprise, donc un second apporteur ne doit pas pouvoir la saisir.
 *
 * ⚠️ Échec du côté « occupée » : une date illisible continue d'occuper (jamais deux apporteurs).
 * Seul un terme clairement dépassé libère, et seul un rendez-vous clairement hors fenêtre est écarté.
 */
export function reservationOccupe(r: ReservationProvisoire, maintenant: Date): boolean {
  // Réservation terminée sans validation : 30 jours sans nouvelle déclaration. Date illisible : occupée.
  if (r.echueAt) {
    const fin = finDuNiemeJourParis(r.echueAt, JOURS_SANS_DECLARATION_APRES_FIN).getTime();
    return !(fin <= maintenant.getTime());
  }
  if (!(r.reserveeJusquAt.getTime() < maintenant.getTime())) return true;
  const pris = r.rendezVousEnAttentePrisAt?.getTime();
  if (pris === undefined) return false;
  return !(pris < r.recueAt.getTime()) && !(pris > r.reserveeJusquAt.getTime());
}

/**
 * La réservation d'une présentation, telle que la lisent les gardes d'occupation (`reservationOccupe`) :
 * la saisie (`recueAt`), le terme, et la prise d'un rendez-vous encore à tenir. `null` sans ligne.
 */
export function versReservationProvisoire(
  recueAt: Date,
  r:
    | {
        reserveeJusquAt: Date;
        rendezVousPrisAt?: Date | null;
        valideeAt?: Date | null;
        echueAt?: Date | null;
      }
    | null
    | undefined,
): ReservationProvisoire | null {
  if (!r) return null;
  return {
    recueAt,
    reserveeJusquAt: r.reserveeJusquAt,
    // Un rendez-vous déjà validé n'est plus « à tenir ».
    rendezVousEnAttentePrisAt: r.valideeAt ? null : (r.rendezVousPrisAt ?? null),
    // Une ligne validée n'ouvre aucune fenêtre de 30 jours.
    echueAt: r.valideeAt ? null : (r.echueAt ?? null),
  };
}

/**
 * La réservation telle que la montrent les DEUX écrans de l'apporteur (« Vos déclarations » et
 * « Mes commissions ») : UNE seule fonction, donc UNE seule date. `echueAt` est forcé à `null` :
 * les 30 jours de repos après le terme ne concernent que les AUTRES apporteurs, jamais celui dont
 * c'est la déclaration (sinon « Réservée » s'afficherait pendant le repos). `null` sans ligne.
 */
export function reservationPourAffichage(
  recueAt: Date,
  r:
    | {
        reserveeJusquAt: Date;
        rendezVousPrisAt?: Date | null;
        valideeAt?: Date | null;
        echueAt?: Date | null;
      }
    | null
    | undefined,
): ReservationProvisoire | null {
  const base = versReservationProvisoire(recueAt, r);
  if (!base || !r) return null;
  return { ...base, echueAt: null, validee: !!r.valideeAt };
}

/** Statuts d'une présentation (miroir de l'énumération Prisma, sans l'importer : module pur). */
export type StatutOccupation = string;

/**
 * Une présentation occupe-t-elle encore le SIREN à cette date ? `reservation` (facultatif, règle
 * par rendez-vous) : une présentation `reservee` occupe tant que sa réservation court, ou qu'un
 * rendez-vous pris pendant la réservation reste à tenir (`reservationOccupe`).
 */
export function presentationOccupe(
  p: { statut: StatutOccupation; protegeeJusquAt: Date | null },
  maintenant: Date,
  reservation?: ReservationProvisoire | null,
): boolean {
  if (p.statut === "reservee") return !reservation || reservationOccupe(reservation, maintenant);
  // Contrat 2.8 : une réservation terminée sans validation occupe encore 30 jours (E1).
  if (p.statut === "terminee")
    return !!reservation?.echueAt && reservationOccupe(reservation, maintenant);
  if (p.statut === "confirmee")
    return !p.protegeeJusquAt || p.protegeeJusquAt.getTime() >= maintenant.getTime();
  return false;
}
