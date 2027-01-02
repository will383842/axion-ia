/**
 * « 2. Envoyer les relevés ». L'état du mois clos et le formulaire existant (`envoyerATousAction`,
 * avec la période à taper). Rien ne part sans ce geste.
 */
import Link from "next/link";

import { BandeauAnomalies } from "@/components/admin/apporteurs/releves/BandeauAnomalies";
import { BoutonEnvoyerATous } from "@/components/admin/apporteurs/releves/BoutonEnvoyerATous";
import { dateHeureParis, moisLisible } from "@/components/admin/apporteurs/releves/format";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import type { RelevesDuMois } from "@/features/apporteurs-reseau/mon-mois-lecture";
import { deMois } from "@/features/apporteurs-reseau/prime-challenge";

import { LIEN } from "./Bloc";

export function BlocReleves({
  lu,
  base,
  peutAgir,
}: {
  lu: RelevesDuMois;
  base: string;
  peutAgir: boolean;
}) {
  const mois = moisLisible(lu.periode);
  const { facturesHtCents, viresTtcCents } = lu.cartes;
  const aucun = lu.origines === 0 && !lu.bloque;
  return (
    <>
      <p>
        <strong>Relevés {deMois(mois)}.</strong> Facturé : {montantEnLettres(facturesHtCents)} HT
        {viresTtcCents === null ? "" : ` · viré : ${montantEnLettres(viresTtcCents)} TTC`}.
      </p>
      {aucun ? (
        <p>Aucun relevé à envoyer pour {mois}.</p>
      ) : lu.bloque ? (
        <p role="status" className="admin-alert">
          Préparation en cours
        </p>
      ) : (
        <>
          <BandeauAnomalies anomalies={lu.anomalies} />
          {peutAgir ? (
            <BoutonEnvoyerATous
              periode={lu.periode}
              libelleMois={mois}
              aEnvoyer={lu.aEnvoyer}
              dejaEnvoyes={lu.dejaEnvoyes}
              echecs={lu.echecs}
              bloque={lu.bloque}
              toutEnvoyeLe={lu.toutEnvoyeAt ? dateHeureParis(lu.toutEnvoyeAt) : null}
            />
          ) : (
            <p>
              Déjà envoyés : {lu.dejaEnvoyes} ; à envoyer : {lu.aEnvoyer}
              {lu.echecs > 0 ? ` ; en échec : ${lu.echecs}` : ""}.
            </p>
          )}
        </>
      )}
      <Link href={`${base}/apporteurs/releves/${lu.periode}`} className={LIEN}>
        Page des relevés {deMois(mois)}
      </Link>
    </>
  );
}
