/**
 * Challenges d'apporteurs — la ligne d'état de l'annonce par e-mail, lue sur la fiche d'un challenge
 * publié (fiche A5). Pure : aucune lecture, aucun envoi. Le nombre d'apporteurs est donné par l'appelant.
 */
import { jourAnnonce, jourParisDe } from "./challenge-regles";

const dateFr = (iso: string): string => iso.split("-").reverse().join("/");

/** Heure UTC du passage quotidien (`PATTERN_RESEAU_QUOTIDIEN`, « 0 7 * * * ») : un essai les compare. */
export const HEURE_UTC_PASSAGE_ANNONCE = 7;

/**
 * Le jour où l'e-mail partira vraiment : le jour d'annonce, jamais avant le prochain passage du matin.
 * Une annonce décidée après ce passage part donc le lendemain.
 */
export function jourEnvoiAnnonce(
  c: { debutLe: string; finLe?: string; annonceDecideeAt: Date },
  maintenant: Date,
): string {
  const passage = new Date(maintenant);
  if (passage.getUTCHours() >= HEURE_UTC_PASSAGE_ANNONCE)
    passage.setUTCDate(passage.getUTCDate() + 1);
  const prochain = passage.toISOString().slice(0, 10);
  const jour = jourAnnonce(c);
  return jour > prochain ? jour : prochain;
}

export function libelleEtatAnnonce(
  c: {
    debutLe: string;
    finLe?: string;
    annonceDecision: string | null;
    annonceDecideeAt: Date | null;
    annonceTermineeAt?: Date | null;
  },
  nbEnvoyes: number,
  maintenant: Date = new Date(),
): string {
  switch (c.annonceDecision) {
    case "a_envoyer":
      return c.annonceDecideeAt
        ? `Annonce prévue le ${dateFr(
            jourEnvoiAnnonce({ ...c, annonceDecideeAt: c.annonceDecideeAt }, maintenant),
          )}.`
        : "Aucune annonce.";
    case "envoyee": {
      const quand = c.annonceTermineeAt ? ` le ${dateFr(jourParisDe(c.annonceTermineeAt))}` : "";
      return `Annonce envoyée${quand} à ${nbEnvoyes} apporteur${nbEnvoyes > 1 ? "s" : ""}.`;
    }
    case "expiree":
      return "Annonce expirée : rien n'est parti.";
    case "annulee":
      return "Annonce annulée.";
    default:
      return "Aucune annonce.";
  }
}
