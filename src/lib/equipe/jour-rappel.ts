/**
 * [DEM-1h] Le jour où Axion-IA.com rappelle le client, tel que le client le lit.
 *
 * Module pur (aucune base, aucune horloge : l'instant « maintenant » est un argument). Le jour promis
 * est le jour de Paris de `limiteRappelAxion(…)` : la fenêtre de rappel de l'ancien régime (voir `fenetre-rappel`,
 * remplacée par l'offre de priorité) puis les 2 h ouvrées d'Axion-IA.com, ou ces 2 h seules quand aucune fenêtre
 * n'est ouverte. La phrase
 * n'engage qu'Axion-IA.com, jamais une personne précise.
 */
import { finFenetreRappel, limiteRappelAxion } from "@/lib/equipe/fenetre-rappel";
import { PLAGE_OUVREE } from "@/lib/heures-ouvrees";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { LIMITE_MEME_JOUR } from "@/lib/equipe/garde-demande";
import { estJourOuvreDemandes, jourOuvreApresDemandes } from "@/lib/equipe/jours-ouvres-demandes";

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"] as const;
const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

const PARIS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

interface JourCivil {
  annee: number;
  mois: number; // 1 à 12
  jour: number;
}

function jourDeParis(d: Date): JourCivil {
  const p = Object.fromEntries(PARIS.formatToParts(d).map((x) => [x.type, x.value]));
  return { annee: Number(p.year), mois: Number(p.month), jour: Number(p.day) };
}

/** Numéro de jour (midi UTC du jour civil) : sert à comparer et à compter des jours entiers. */
function numeroDeJour(j: JourCivil): number {
  return Math.round(Date.UTC(j.annee, j.mois - 1, j.jour) / 86_400_000);
}

/** « lundi 14 décembre », « mardi 1er décembre » : jour de la semaine, quantième, mois. */
function jourComplet(j: JourCivil): string {
  const nomDuJour = JOURS[new Date(Date.UTC(j.annee, j.mois - 1, j.jour)).getUTCDay()]!;
  return `${nomDuJour} ${j.jour === 1 ? "1er" : j.jour} ${MOIS[j.mois - 1]!}`;
}

/** Instant où Axion-IA.com a rappelé au plus tard (le jour de cet instant est celui qu'on promet). */
export function instantRappelAxion(maintenant: Date, avecFenetre: boolean): Date {
  return limiteRappelAxion(avecFenetre ? finFenetreRappel(maintenant) : maintenant);
}

const PARIS_HEURE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * [D10] Instant dont le jour est promis au public sous le régime « garde + appel » : l'heure annoncée au client
 * (`promesseClient(heureLimiteGarde(…))`, lue sur la ligne de la demande). Si cette heure tombe après 18 h, un week-end
 * ou un jour férié, le jour promis est le jour ouvré suivant : jamais plus tôt que ce qui est tenu.
 */
export function instantRappelRegimeAppel(promesseClientAt: Date): Date {
  const p = Object.fromEntries(
    PARIS_HEURE.formatToParts(promesseClientAt).map((x) => [x.type, x.value]),
  );
  const jour = `${p.year}-${p.month}-${p.day}`;
  const minutes = Number(p.hour) * 60 + Number(p.minute);
  if (estJourOuvreDemandes(jour) && minutes <= LIMITE_MEME_JOUR * 60) return promesseClientAt;
  const suivant = fromParisLocalInput(`${jourOuvreApresDemandes(jour)}T12:00`);
  if (!suivant) throw new Error(`jour ouvré invalide : ${jour}`);
  return suivant;
}

/** Écran : « aujourd'hui », « demain » ou « lundi 14 décembre » (jours de Paris). */
export function jourRappelEcran(instant: Date, maintenant: Date): string {
  const ecart = numeroDeJour(jourDeParis(instant)) - numeroDeJour(jourDeParis(maintenant));
  if (ecart <= 0) return "aujourd'hui";
  if (ecart === 1) return "demain";
  return jourComplet(jourDeParis(instant));
}

/** E-mail : toujours une date, ex. « lundi 7 décembre » (le message peut être lu le lendemain). */
export function jourRappelEmail(instant: Date): string {
  return jourComplet(jourDeParis(instant));
}

const CRENEAU = `entre ${PLAGE_OUVREE.debutHeure} h et ${PLAGE_OUVREE.finHeure} h`;

/** Phrase F2 de l'écran de réussite. */
export function phraseRappelEcran(jour: string): string {
  return `Axion-IA.com vous rappelle ${jour}, ${CRENEAU}.`;
}

/** Phrase F2 de l'e-mail (le gabarit `contact-confirmed` écrit la même, cf. DEM-1g). */
export function phraseRappelEmail(jour: string): string {
  return `Axion-IA.com vous rappelle le ${jour}, ${CRENEAU}.`;
}
