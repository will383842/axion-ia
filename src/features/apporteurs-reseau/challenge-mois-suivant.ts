/**
 * Challenges d'apporteurs — à partir du 20, dit à la console qu'aucun challenge publié ne couvre le
 * 1er du mois suivant, sauf si « Premiers pas » est ouvert ce jour-là. Rien n'est envoyé ni publié, rien n'est montré à un apporteur.
 *
 * Les lectures sont celles des pages publiques (`lireChallengesPublics`, `lirePremiersPasPublic`) : la
 * console dit donc ce que la page montrera. Réglage éteint : rien. Jours de Paris.
 */
import { lireChallengesPublics, lirePremiersPasPublic } from "./challenge-public";
import { jourParisDe } from "./challenge-regles";
import { challengesPagePubliqueActifs } from "./interrupteur-challenges-page-publique";

const PREMIER_JOUR_DE_LA_CARTE = 20;

/** Le mois sans challenge, en lettres (« février »), ou `null` s'il n'y a rien à dire. */
export async function moisSuivantSansChallenge(
  maintenant: Date = new Date(),
): Promise<string | null> {
  if (!challengesPagePubliqueActifs()) return null;
  const [annee, mois, jour] = jourParisDe(maintenant).split("-").map(Number) as [
    number,
    number,
    number,
  ];
  if (jour < PREMIER_JOUR_DE_LA_CARTE) return null;
  // `mois` compte à partir de 1 : c'est l'index du mois suivant ; décembre passe à janvier.
  const premierDuSuivant = new Date(Date.UTC(annee, mois, 1, 12));
  if ((await lireChallengesPublics(premierDuSuivant)).length > 0) return null;
  if (await lirePremiersPasPublic(premierDuSuivant)) return null;
  return new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(
    premierDuSuivant,
  );
}
