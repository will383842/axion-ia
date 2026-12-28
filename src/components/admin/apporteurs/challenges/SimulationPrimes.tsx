// « Qui toucherait quoi » (F-M3) : `simulerChallenge`, lecture seule, rien n'est créé.

import { AdminCard } from "@/components/admin/ui";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import type { ResultatSimulation } from "@/features/apporteurs-reseau/challenge-simulation";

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
                  {montantEnLettres(l.montantHtCents)} HT
                  {l.autrePrimeSurLaPeriode ? " (une autre prime couvre déjà la période)" : ""}
                </li>
              ))}
          </ul>
          <p>Total à valider : {montantEnLettres(s.totalHtCents)} HT.</p>
        </>
      )}
    </AdminCard>
  );
}
