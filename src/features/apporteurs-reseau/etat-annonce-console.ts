/**
 * Challenges d'apporteurs — la ligne d'état de l'annonce par e-mail, lue sur la fiche d'un challenge
 * publié (fiche A5). Pure : aucune lecture, aucun envoi. Le nombre d'apporteurs est donné par l'appelant.
 */
import { jourAnnonce, jourParisDe } from "./challenge-regles";

const dateFr = (iso: string): string => iso.split("-").reverse().join("/");

export function libelleEtatAnnonce(
  c: {
    debutLe: string;
    finLe?: string;
    annonceDecision: string | null;
    annonceDecideeAt: Date | null;
    annonceTermineeAt?: Date | null;
  },
  nbEnvoyes: number,
): string {
  switch (c.annonceDecision) {
    case "a_envoyer":
      return c.annonceDecideeAt
        ? `Annonce prévue le ${dateFr(jourAnnonce({ ...c, annonceDecideeAt: c.annonceDecideeAt }))}.`
        : "Aucune annonce.";
    case "envoyee": {
      const quand = c.annonceTermineeAt ? ` le ${dateFr(jourParisDe(c.annonceTermineeAt))}` : "";
      return `Annonce envoyée${quand} à ${nbEnvoyes} apporteur${nbEnvoyes > 1 ? "s" : ""}.`;
    }
    case "expiree":
      return "Annonce expirée : rien n'est parti.";
    case "annulee":
      return "Annonce annulée : le challenge a été archivé.";
    default:
      return "Aucune annonce.";
  }
}
