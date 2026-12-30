/**
 * Récapitulatif de la famille « rendez-vous » (lot E2) : la carte « Votre échange » de la maquette 02
 * (quand, durée, où), lue dans la charge DÉJÀ posée par l'émetteur.
 *
 * Module PUR. Il ne calcule, ne convertit et ne reformate RIEN d'autre que ce que le gabarit fait lui-même :
 * une date et une heure déjà formatées (Calendly, `rappels-appel.ts`) sont reprises caractère pour caractère,
 * jointes par « à » comme le gabarit le fait ; une valeur absente ou illisible = ligne omise.
 *
 * Ce que la carte ne montre PAS, et pourquoi :
 *   - « Avec qui » de la maquette : aucune charge ne porte le nom de la personne d'Axion-IA.com qui tient
 *     l'échange (ni la charge Calendly, ni `rappels-appel.ts`) : la ligne est omise, jamais inventée ;
 *   - la confirmation d'un appel (`moment: "confirmation"`) : le gabarit porte DÉJÀ son récapitulatif
 *     (quand, durée, format) en tête du corps ; un second bloc ferait un doublon. Elle ne reçoit que la pastille ;
 *   - le « Où » du salon : la section « Où nous retrouver » du gabarit suit immédiatement, et le lieu du
 *     salon connu vit dans le gabarit (la charge ne porte que la clé du salon) ;
 *   - les messages sans date de rendez-vous (rappel téléphonique, questionnaires de confirmation et de relance
 *     interne, suivi de rendez-vous) : aucun bloc.
 *
 * Aucune durée de validité, aucun délai ni aucune condition ne sont promis par la carte : ce que le corps du
 * gabarit ne dit pas, elle ne le dit pas.
 */
import { canalDuRendezVous, type CanalRendezVous } from "@/server/calendly/canal";
import { estLienGoogleMeet, quandLisible } from "../../templates/rencontre-invitation";

export interface LigneRecapRendezVous {
  readonly cle: string;
  readonly valeur: string;
}

export interface RecapRendezVous {
  readonly titre: string;
  readonly lignes: readonly LigneRecapRendezVous[];
}

type Payload = Readonly<Record<string, unknown>>;
type Locale = "fr" | "en";
type Entree = readonly [cle: string, valeur: string | null];

const L = {
  fr: {
    echange: "Votre échange",
    rendezVous: "Votre rendez-vous",
    quand: "Quand",
    heure: "Heure",
    duree: "Durée",
    ou: "Où",
    visio: "En visioconférence",
    telephone: "Par téléphone",
    meet: "Visioconférence Google Meet",
    minutes: "minutes",
    a: "à",
  },
  en: {
    echange: "Your meeting",
    rendezVous: "Your appointment",
    quand: "When",
    heure: "Time",
    duree: "Length",
    ou: "Where",
    visio: "By video call",
    telephone: "By phone",
    meet: "Google Meet video call",
    minutes: "minutes",
    a: "at",
  },
} as const;

/** Chaîne exploitable : non vide, jamais un reste de calcul raté. */
export function valeurLisible(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (s === "") return null;
  if (/(^|[^\p{L}])(undefined|null|NaN|Infinity)([^\p{L}]|$)/u.test(s) || s.includes("[object"))
    return null;
  return s;
}

/** « 45 minutes » seulement pour un nombre fini et strictement positif : une durée absente ne s'invente pas. */
function dureeLisible(v: unknown, mot: string): string | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? `${v} ${mot}` : null;
}

/** « date à heure », l'une des deux moitiés, ou rien. */
function quandDe(date: unknown, heure: unknown, a: string): string | null {
  const d = valeurLisible(date);
  const h = valeurLisible(heure);
  return d !== null && h !== null ? `${d} ${a} ${h}` : (d ?? h);
}

function construire(titre: string, entrees: readonly Entree[]): RecapRendezVous | null {
  const lignes: LigneRecapRendezVous[] = [];
  for (const [cle, valeur] of entrees) if (valeur !== null) lignes.push({ cle, valeur });
  return lignes.length === 0 ? null : { titre, lignes };
}

/**
 * Où se tient l'appel, au sens du gabarit (`formatDuRendezVous`, une seule dérivation du canal) : visio et
 * téléphone sont dits en mots (le lien et le numéro restent dans le corps), un lieu physique est repris tel
 * que Calendly l'a posé, un canal inconnu n'est pas deviné.
 */
function ouDeLAppel(p: Payload, t: (typeof L)[Locale]): string | null {
  const lieu = valeurLisible(p["lieu"]);
  const pose = p["format"];
  // Même dérivation que `formatDuRendezVous` du gabarit (module pur, sans `@/env`) : le format posé par
  // l'émetteur s'il est dans la nomenclature, sinon la forme du lieu.
  const format: CanalRendezVous =
    pose === "telephone" || pose === "visio" || pose === "sur_place" || pose === "inconnu"
      ? pose
      : canalDuRendezVous(lieu);
  if (format === "visio") return t.visio;
  if (format === "telephone") return t.telephone;
  if (format === "sur_place") return lieu;
  return null;
}

/**
 * Récapitulatif d'un nom d'envoi de la famille, ou `null` s'il n'y a rien de sûr à montrer (le message reste
 * alors celui du gabarit, sans bloc).
 */
export function recapRendezVous(
  nom: string,
  payload: Payload,
  locale: Locale,
): RecapRendezVous | null {
  const t = L[locale];
  const p = payload;
  // Relance du questionnaire : reconnue par motif, un nom envoyé par un seul fichier ne se cite pas ici.
  if (/^questionnaire-avant-audit-relance$/.test(nom)) {
    // Le corps dit la date au rang 1, rien au rang 2, la date et le lieu au rang 3 : la carte suit.
    const rang = p["rang"];
    if (rang === 2) return null;
    const quand = valeurLisible(p["auditTexte"]);
    return construire(t.rendezVous, [
      [t.quand, quand],
      [t.ou, rang === 3 && quand !== null ? valeurLisible(p["lieuAudit"]) : null],
    ]);
  }
  switch (nom) {
    case "appel-confirme":
    case "appel-rappel-j1":
    case "appel-rappel": {
      const moment = p["moment"];
      // La confirmation porte déjà son récapitulatif dans le corps du gabarit.
      if (moment === "confirmation") return null;
      // J-1 et H-1 : le gabarit ne dit pas la date (« demain », « dans une heure »), la carte non plus.
      const sansDate = moment === "j1" || moment === "h1";
      const quand = sansDate ? valeurLisible(p["heure"]) : quandDe(p["date"], p["heure"], t.a);
      const cleQuand = sansDate || valeurLisible(p["date"]) === null ? t.heure : t.quand;
      return construire(t.echange, [
        [cleQuand, quand],
        [t.duree, dureeLisible(p["dureeMinutes"], t.minutes)],
        [t.ou, ouDeLAppel(p, t)],
      ]);
    }
    case "rdv-salon-confirme":
    case "rdv-salon-rappel-j2":
    case "rdv-salon-rappel-j1": {
      // Le gabarit prend « j1 » quand la charge ne porte pas de moment, et ne dit la date qu'avant J-1.
      const sansDate = (p["moment"] ?? "j1") === "j1";
      const quand = sansDate ? valeurLisible(p["heure"]) : quandDe(p["date"], p["heure"], t.a);
      const cleQuand = sansDate || valeurLisible(p["date"]) === null ? t.heure : t.quand;
      return construire(t.rendezVous, [
        [cleQuand, quand],
        [t.duree, dureeLisible(p["dureeMinutes"], t.minutes)],
      ]);
    }
    case "rencontre-invitation": {
      const debut = typeof p["debutIso"] === "string" ? p["debutIso"] : undefined;
      const quandRencontre = quandLisible(debut);
      return construire(t.echange, [
        [t.quand, quandRencontre],
        // Le corps ne donne la durée qu'avec la date.
        [t.duree, quandRencontre === null ? null : dureeLisible(p["dureeMin"], t.minutes)],
        // Comme le corps : « Google Meet » seulement pour un lien de ce service.
        [t.ou, estLienGoogleMeet(p["lienVisio"]) ? t.meet : t.visio],
      ]);
    }
    case "questionnaire-avant-audit": {
      // Le corps ne cite le lieu que si la date est présente.
      const quand = valeurLisible(p["auditTexte"]);
      return construire(t.rendezVous, [
        [t.quand, quand],
        [t.ou, quand === null ? null : valeurLisible(p["lieuAudit"])],
      ]);
    }
    default:
      return null;
  }
}

/** Clé de la ligne mise en grand : l'heure ou la date du rendez-vous. */
export function vedetteRendezVous(recap: RecapRendezVous, locale: Locale): string | undefined {
  const t = L[locale];
  const moments: readonly string[] = [t.quand, t.heure];
  return recap.lignes.find((l) => moments.includes(l.cle))?.cle;
}
