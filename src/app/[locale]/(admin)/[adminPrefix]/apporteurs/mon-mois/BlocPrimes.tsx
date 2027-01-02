/**
 * « 1. Valider les primes ». Mêmes primes et mêmes montants que les pages des primes ; le geste est
 * `validerPrimesEnLotAction`, un challenge à la fois. Son résultat s'affiche sur la page des primes
 * du challenge, où l'action renvoie.
 */
import Link from "next/link";

import { AdminSubmitButton } from "@/components/admin/ui/AdminSubmitButton";
import { validerPrimesEnLotAction } from "@/features/apporteurs-reseau/actions-primes-lot";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import {
  lotsDesPrimes,
  MAXIMUM_DU_LOT,
  totalDesPrimes,
  type PrimesDuMois,
} from "@/features/apporteurs-reseau/mon-mois-lecture";

import { LIEN } from "./Bloc";
import { CaseMonMois } from "./CaseMonMois";

const somme = (cents: number | null) =>
  cents === null ? "montant inconnu" : `${montantEnLettres(cents)} HT`;

export function BlocPrimes({
  lu,
  base,
  peutValider,
  lotPossible,
}: {
  lu: PrimesDuMois;
  base: string;
  peutValider: boolean;
  /** Faux sans les niveaux : l'action du lot refuserait. */
  lotPossible: boolean;
}) {
  const page = (challengeId: string) => `${base}/apporteurs/challenges/${challengeId}/primes`;
  const total = totalDesPrimes(lu.pretes);
  const cocher = peutValider && lotPossible;
  return (
    <>
      {lu.pretes.length === 0 ? (
        <p>Aucune prime prête à valider.</p>
      ) : (
        <p>
          <strong>
            {lu.pretes.length} prime(s) prête(s)
            {total === null ? "" : ` : ${montantEnLettres(total)} HT`}
          </strong>
        </p>
      )}
      {cocher && lu.pretes.length > 0 ? (
        <p>
          Cochez « Origine contrôlée » sur chaque prime dont vous avez contrôlé à la main
          l&apos;origine de chaque Journée, selon le règlement de son challenge. Chaque prime
          repasse toutes les vérifications. Une prime refusée n&apos;arrête pas les autres.{" "}
          {MAXIMUM_DU_LOT} primes au plus en une fois. Le résultat s&apos;affiche sur la page des
          primes du challenge.
        </p>
      ) : null}
      {lotsDesPrimes(lu.pretes).map((lot) => {
        const liste = (
          <>
            <ul className="flex flex-col divide-y divide-[color:var(--color-admin-border)]">
              {lot.proposees.map((p) => (
                <li key={p.cle} className="flex flex-col gap-1 py-[var(--space-admin-3)]">
                  <p>
                    <strong>{p.nom}</strong> · <strong>{somme(p.montantCents)}</strong> ·{" "}
                    {p.nbJournees} Journée(s) · seuil atteint le {p.atteintLe}
                  </p>
                  {p.precision ? <p>{p.precision}</p> : null}
                  {p.verifiable ? <p className="font-semibold">{p.verifiable}</p> : null}
                  {p.dernierControle ? <p>Dernier contrôle : {p.dernierControle}</p> : null}
                  {cocher ? (
                    <CaseMonMois
                      id={p.id}
                      nom={p.nom}
                      nbJournees={p.nbJournees}
                      montantCents={p.montantCents}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
            {lot.ensuite > 0 ? (
              <p className="font-semibold">
                {lot.proposees.length} proposées ici, {lot.ensuite} autres ensuite.
              </p>
            ) : null}
          </>
        );
        return (
          <div key={lot.challengeId} className="flex flex-col gap-[var(--space-admin-3)]">
            <h3 className="font-semibold">{lot.challenge}</h3>
            {cocher ? (
              <form
                action={validerPrimesEnLotAction}
                className="flex flex-col items-start gap-[var(--space-admin-3)]"
              >
                <input type="hidden" name="challengeId" value={lot.challengeId} />
                <div className="w-full">{liste}</div>
                <AdminSubmitButton pendingLabel="Validation en cours…">
                  Valider les primes cochées
                </AdminSubmitButton>
              </form>
            ) : (
              liste
            )}
            <Link href={page(lot.challengeId)} className={LIEN}>
              Page des primes : {lot.challenge}
            </Link>
          </div>
        );
      })}
      {lu.attente.length > 0 ? (
        <div className="flex flex-col gap-[var(--space-admin-2)]">
          <h3 className="font-semibold">Elles attendent ({lu.attente.length})</h3>
          <ul className="flex flex-col divide-y divide-[color:var(--color-admin-border)]">
            {lu.attente.map((p) => (
              <li key={p.cle} className="flex flex-col gap-1 py-[var(--space-admin-3)]">
                <p>
                  <strong>{p.nom}</strong> · {somme(p.montantCents)} · seuil atteint le{" "}
                  {p.atteintLe}
                </p>
                <p>{p.raison}</p>
                <Link href={page(p.challengeId)} className={LIEN}>
                  Voir la prime de {p.nom}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
