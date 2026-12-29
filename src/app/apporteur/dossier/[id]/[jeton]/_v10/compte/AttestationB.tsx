// L'attestation de vigilance au style B : pourquoi on la demande et où la trouver. Le dépôt lui-même
// reste le composant commun, juste dessous. SERVEUR.
import { APPROCHE_VIGILANCE_CENTS, SEUIL_VIGILANCE_CENTS } from "@/lib/vigilance";

import { Bloc } from "../blocs/Bloc";
import { TEXTES_ATTESTATION_V10 as T } from "../textes-v10/fin";
import type { EtatAttestationB } from "./lireAttestationB";

// Format monétaire : l'espace avant le symbole est insécable.
const eurosRonds = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });

export function AttestationB({ etat }: { etat: EtatAttestationB }): React.JSX.Element {
  const titre =
    etat.genre === "bloquee"
      ? T.bloqueeTitre
      : etat.genre === "renvoyer"
        ? T.renvoyerTitre
        : etat.genre === "recue"
          ? T.recueTitre
          : T.titre;
  const phrase =
    etat.genre === "bloquee"
      ? T.bloquee
      : etat.genre === "renvoyer"
        ? etat.motif
        : etat.genre === "recue"
          ? T.recue
          : T.demandee(eurosRonds(APPROCHE_VIGILANCE_CENTS), eurosRonds(SEUIL_VIGILANCE_CENTS));
  return (
    <div
      data-attestation-b={etat.genre}
      className="grid items-start gap-3 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
    >
      <Bloc fond={etat.genre === "recue" ? "vertdoux" : "terracotta"}>
        <h3 className="text-[22px] leading-tight font-extrabold">{titre}</h3>
        {phrase ? <p className="text-[18px] leading-relaxed">{phrase}</p> : null}
      </Bloc>
      {etat.genre === "recue" ? null : (
        <Bloc fond="jaune">
          <h3 className="text-[20px] font-extrabold">{T.ouTitre}</h3>
          <p className="text-[18px] leading-relaxed">{T.ou}</p>
        </Bloc>
      )}
    </div>
  );
}
