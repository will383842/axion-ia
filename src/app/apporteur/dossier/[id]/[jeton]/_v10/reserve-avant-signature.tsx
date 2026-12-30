// Un lien BON ouvert avant la contresignature : le nouvel espace dit « bientôt », jamais « ce lien ne
// fonctionne pas ». `null` partout ailleurs (espace actuel, dossier signé, fermé ou en accès limité) :
// la page garde alors sa règle. Serveur.
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { etatDeLaPage, type StatutDossier } from "@/features/apporteurs-reseau/signature-regles";

import { TEXTES_ACCES } from "../_communs/textes-acces";
import { EcranReserve } from "./dernieres/EcranReserve";

export function reserveAvantSignature(
  id: string,
  jeton: string,
  dossier: { id: string; statut: StatutDossier; restreint?: true } | null | undefined,
): React.JSX.Element | null {
  if (!dossier || dossier.restreint || !espaceV10Pour(dossier.id)) return null;
  const etat = etatDeLaPage(dossier.statut);
  if (etat === "signe" || etat === "neutre") return null;
  return (
    <EcranReserve
      id={id}
      jeton={jeton}
      pastille="Réservé"
      titre={TEXTES_ACCES.reserve.titre}
      ligne={TEXTES_ACCES.reserve.phrase}
    />
  );
}
