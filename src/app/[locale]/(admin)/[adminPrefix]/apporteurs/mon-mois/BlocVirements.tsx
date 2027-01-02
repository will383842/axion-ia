/**
 * « 3. Faire les virements ». La liste « Versement du mois » telle quelle (un virement par personne,
 * geste « Virement fait » existant). Aucun argent ne part d'ici.
 */
import Link from "next/link";

import { AttenteExamen } from "@/components/admin/apporteurs/commissions/AttenteExamen";
import { VersementDuMois } from "@/components/admin/apporteurs/commissions/VersementDuMois";
import type { VirementsDuMois } from "@/features/apporteurs-reseau/mon-mois-lecture";

import { LIEN } from "./Bloc";

export function BlocVirements({
  lu,
  fichesFactures,
  adminPrefix,
  peutPayer,
  controleFin4,
}: {
  lu: VirementsDuMois;
  fichesFactures: ReadonlyMap<string, string>;
  adminPrefix: string;
  peutPayer: boolean;
  controleFin4: boolean;
}) {
  const commissions = `/fr/${adminPrefix}/apporteurs/commissions`;
  return (
    <>
      <VersementDuMois
        lu={lu.lu}
        fichesFactures={fichesFactures}
        examens={lu.examens.length}
        adminPrefix={adminPrefix}
        peutPayer={peutPayer}
        controleFin4={controleFin4}
        v10={false}
      />
      {lu.seuls.length > 0 ? (
        <div className="flex flex-col gap-[var(--space-admin-2)]">
          <h3 className="font-semibold">Virements en attente d&apos;un examen</h3>
          <ul className="flex flex-col divide-y divide-[color:var(--color-admin-border)]">
            {lu.seuls.map((x) => (
              <li key={x.numero} className="py-[var(--space-admin-3)]">
                <Link href={`/fr/${adminPrefix}/apporteurs/${x.apporteurId}`} className={LIEN}>
                  {x.apporteur}
                </Link>
                <AttenteExamen x={x} base={commissions} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Link href={commissions} className={LIEN}>
        Page des commissions
      </Link>
    </>
  );
}
