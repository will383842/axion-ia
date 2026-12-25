/**
 * Habillage v2027, lot C de l'espace formateur : l'accueil « À faire » (maquette 56-espace-formateur/accueil).
 *
 * Clé éteinte : les enfants sont rendus tels quels, sans conteneur, sans feuille de style, sans une classe active.
 * Clé allumée : la feuille `espace-formateur-c.css` (statique), la feuille du lot B (elle habille les pièces à signer et
 * les échéances, rendues par les mêmes composants) et un conteneur `.efc` ; plus un résumé en trois chiffres tiré des
 * compteurs que la page calcule déjà. Habillage seulement : ni droit, ni requête, ni action. SERVEUR, aucun JavaScript.
 * `.efc` se trouve sous `.p27 .ef-mn` (la coquille v2027).
 */
import type { ReactNode } from "react";

import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

function Chiffre({ n, un, plusieurs }: { n: number; un: string; plusieurs: string }) {
  return (
    <div className={n === 0 ? "efc-chiffre efc-zero" : "efc-chiffre"}>
      <b>{n}</b>
      <span>{n > 1 ? plusieurs : un}</span>
    </div>
  );
}

export function HabillageC({
  actif,
  missions,
  aSigner,
  aTraiter,
  children,
}: {
  actif: boolean;
  missions: number;
  aSigner: number;
  aTraiter: number;
  children: ReactNode;
}) {
  if (!actif) return <>{children}</>;
  return (
    <>
      <FeuillePage2027 cle="espace-formateur-b" />
      <FeuillePage2027 cle="espace-formateur-c" />
      <div className="efc">
        {children}
        <div className="efc-chiffres" role="group" aria-label="Résumé de vos tâches">
          <Chiffre n={missions} un="mission" plusieurs="missions" />
          <Chiffre n={aSigner} un="à signer" plusieurs="à signer" />
          <Chiffre n={aTraiter} un="à traiter" plusieurs="à traiter" />
        </div>
      </div>
    </>
  );
}
