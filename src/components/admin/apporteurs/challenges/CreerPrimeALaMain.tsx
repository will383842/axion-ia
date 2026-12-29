// Créer une prime à la main (F-M3, 5-D5) : elle naît « à valider », rien n'est versé.

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { AdminCard } from "@/components/admin/ui";
import { creerPrimeManuelleAction } from "@/features/apporteurs-reseau/actions-primes-console";

const champ = "flex flex-col gap-1 text-[length:var(--text-admin-sm)]";

export function CreerPrimeALaMain({
  challengeId,
  apporteurs,
}: {
  challengeId: string;
  apporteurs: ReadonlyArray<{ id: string; nom: string }>;
}) {
  return (
    <AdminCard as="section">
      <details>
        <summary className="min-h-[44px] cursor-pointer content-center font-semibold">
          Créer une prime à la main
        </summary>
        <form
          action={creerPrimeManuelleAction}
          className="mt-[var(--space-admin-3)] flex max-w-xl flex-col gap-[var(--space-admin-3)]"
        >
          <input type="hidden" name="challengeId" value={challengeId} />
          <label className={champ}>
            Apporteur
            <select name="apporteurId" required className="admin-input" defaultValue="">
              <option value="" disabled>
                Choisir
              </option>
              {apporteurs.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nom}
                </option>
              ))}
            </select>
          </label>
          <label className={champ}>
            Numéros des factures, un par ligne
            <textarea name="factures" required rows={3} className="admin-input" />
          </label>
          <label className={champ}>
            Motif (obligatoire). N&apos;écrivez aucun nom.
            <input name="motif" required minLength={3} maxLength={300} className="admin-input" />
          </label>
          <p className="text-[length:var(--text-admin-sm)]">
            La prime reste « à valider » : rien n&apos;est versé par ce geste. Une seule prime par
            personne et par challenge : le constat ne complétera jamais celle-ci, même si la
            personne atteint ensuite un niveau plus haut. Avant la fin de sa période, laissez faire
            le constat.
          </p>
          <div>
            <BoutonEnvoi className="admin-button">Créer la prime à valider</BoutonEnvoi>
          </div>
        </form>
      </details>
    </AdminCard>
  );
}
