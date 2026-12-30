import { Fragment } from "react";

import { Icone, type NomIcone } from "../icones";

/**
 * Le petit chemin d'un dossier : des points reliés, l'étape en cours porte une icône. Lu d'une seule
 * phrase par un lecteur d'écran (`libelle`). Serveur.
 */
export function BarreEtapes({
  total = 5,
  courante,
  icone,
  libelle,
  terminee = false,
}: {
  total?: number;
  /** Rang de l'étape en cours, à partir de 1. */
  courante: number;
  icone: NomIcone;
  libelle: string;
  /** Toutes les étapes sont faites : la dernière est verte. */
  terminee?: boolean;
}) {
  const n = Math.max(1, Math.floor(total));
  const ici = Math.min(n, Math.max(1, Math.floor(courante)));
  return (
    <span className="sb-etapes" role="img" aria-label={libelle}>
      {Array.from({ length: n }, (_, i) => {
        const rang = i + 1;
        return (
          <Fragment key={rang}>
            {rang > 1 ? <span className="sb-trait" data-fait={rang <= ici || undefined} /> : null}
            {rang === ici ? (
              <span className="sb-point" data-etat={terminee ? "fini" : "ici"}>
                <Icone nom={icone} taille={20} />
              </span>
            ) : (
              <span className="sb-point" data-etat={rang < ici ? "fait" : "attente"} />
            )}
          </Fragment>
        );
      })}
    </span>
  );
}
