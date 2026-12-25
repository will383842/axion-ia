/**
 * [D10] Jour promis sous le régime « garde + appel » : module SERVEUR seulement (accusé e-mail, traitement du formulaire).
 * Séparé de `jour-rappel.ts` pour que `garde-demande` n'entre pas dans le bundle du navigateur (`reussite-client.ts`
 * n'a besoin que des phrases).
 */
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { LIMITE_MEME_JOUR } from "@/lib/equipe/garde-demande";
import { estJourOuvreDemandes, jourOuvreApresDemandes } from "@/lib/equipe/jours-ouvres-demandes";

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
 * Instant dont le jour est promis au public sous le régime « garde + appel » : l'heure annoncée au client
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
