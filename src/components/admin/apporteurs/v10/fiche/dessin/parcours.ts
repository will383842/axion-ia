/**
 * Lot 6-H5 : les quatre étapes du parcours d'un apporteur sous contrat, lues dans la fiche (aucune
 * donnée inventée, aucun calcul d'argent). La première étape sans date est « en cours ».
 */
import type { FicheApporteur } from "@/features/apporteurs-reseau/requetes-console";

export interface EtapeParcours {
  mot: string;
  date: Date | null;
  etat: "fait" | "ici" | "avenir";
}

const premiere = (dates: ReadonlyArray<Date | null | undefined>): Date | null =>
  dates.reduce<Date | null>((a, d) => (d && (!a || d < a) ? d : a), null);

export function etapesDuParcours(
  fiche: Pick<FicheApporteur, "dossier" | "entreprises" | "commissions">,
): EtapeParcours[] {
  // Une vente : une commission de l'apporteur, ni parrainage, ni prime, ni reprise. Montant encore
  // inconnu (« à qualifier ») : la vente a bien eu lieu.
  const ventes = fiche.commissions.filter(
    (c) =>
      !c.parrainage &&
      c.activite !== "prime_challenge" &&
      c.statut !== "annulee" &&
      (c.montantCents === null || c.montantCents > 0),
  );
  const dates: ReadonlyArray<readonly [string, Date | null]> = [
    ["Contrat", fiche.dossier.signeParSocieteAt ?? null],
    ["1re entreprise", premiere(fiche.entreprises.map((e) => e.recueAt))],
    ["1re vente", premiere(ventes.map((c) => c.creeAt))],
    ["1er versement", premiere(ventes.map((c) => c.verseeAt))],
  ];
  const ici = dates.findIndex(([, d]) => !d);
  return dates.map(([mot, date], i) => ({
    mot,
    date,
    etat: date ? "fait" : i === ici ? "ici" : "avenir",
  }));
}
