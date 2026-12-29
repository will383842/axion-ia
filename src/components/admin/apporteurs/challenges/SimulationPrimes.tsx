// « Qui toucherait quoi » (F-M3) : `simulerChallenge`, lecture seule, rien n'est créé.

import { AdminCard } from "@/components/admin/ui";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import type {
  LigneSimulation,
  ResultatSimulation,
} from "@/features/apporteurs-reseau/challenge-simulation";

const STATUTS: Readonly<Record<string, string>> = {
  a_valider: "prime à valider",
  validee: "prime déjà validée",
  refusee: "prime refusée",
  a_reprendre: "prime à reprendre",
  reprise: "prime reprise",
};

/** Où en est cette ligne, et ce qu'elle ajoute au total : sans cela, un niveau atteint passe pour dû. */
function suite(l: LigneSimulation): string {
  if (l.autrePrimeSurLaPeriode) return "une autre prime couvre déjà la période, rien à valider";
  const statut = l.primeStatut ? (STATUTS[l.primeStatut] ?? l.primeStatut) : null;
  if (l.aValiderHtCents === 0)
    return `${statut ?? "délai de création terminé"}, rien de plus à valider`;
  return `${statut ? `${statut}, ` : ""}à valider : ${montantEnLettres(l.aValiderHtCents)} HT`;
}

export function SimulationPrimes({
  s,
  noms,
}: {
  s: ResultatSimulation;
  noms: ReadonlyMap<string, string>;
}) {
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-3)] font-semibold">Qui toucherait quoi</h2>
      <p>Projection de ce que le constat verrait aujourd&apos;hui. Rien n&apos;est créé.</p>
      {!s.ok ? (
        <p role="alert">La simulation n&apos;a pas pu se faire pour ce challenge.</p>
      ) : s.lignes.length === 0 ? (
        <p>Personne n&apos;atteint un niveau.</p>
      ) : (
        <>
          <ul className="list-disc pl-5">
            {[...s.lignes]
              .map((l) => ({ ...l, nom: noms.get(l.apporteurId) || "Apporteur" }))
              .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
              .map((l) => (
                <li key={l.apporteurId}>
                  {l.nom} : {l.nbJournees} Journée(s), niveau {l.palierRang},{" "}
                  {montantEnLettres(l.montantHtCents)} HT en tout ({suite(l)})
                </li>
              ))}
          </ul>
          <p>Total à valider : {montantEnLettres(s.totalHtCents)} HT.</p>
        </>
      )}
    </AdminCard>
  );
}
