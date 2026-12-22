/**
 * Visuels de « Demande de devis » v2027 : la feuille de devis dessinée (premier écran) et la bannette de la
 * confirmation. HTML et CSS SERVEUR, aucun JavaScript, aucune image à charger. Aucun montant : les prix sont des traits.
 * Aucune couleur écrite ici : classes `dv-*` (`demande-devis.css`) et `dc-*` (`demande-devis-confirmation.css`).
 */
import { Icone } from "@/components/pages-2027/formulaires/Parties";

import { CONFIRMATION, FEUILLE } from "./contenu-2027";

/** La feuille de devis, posée de biais ; une seconde feuille dépasse dessous. */
export function FeuilleDevis() {
  return (
    <figure className="dv-fig" role="img" aria-label={FEUILLE.alt}>
      <span className="dv-rond" />
      <span className="dv-dessous" />
      <div className="dv-feuille">
        <div className="dv-f-tete">
          <b>{FEUILLE.titre}</b>
          <span className="dv-f-ref">
            <i />
            <i />
          </span>
        </div>
        <p className="dv-f-pour">{FEUILLE.pour}</p>
        <ul className="dv-f-lignes">
          {FEUILLE.lignes.map((l) => (
            <li key={l}>
              <span>{l}</span>
              <i />
            </li>
          ))}
        </ul>
        <p className="dv-f-total">
          <span>{FEUILLE.total}</span>
          <i />
        </p>
        <p className="dv-tampon">
          <b>{FEUILLE.tampon.a}</b>
          <span>{FEUILLE.tampon.b}</span>
        </p>
      </div>
    </figure>
  );
}

/** Confirmation : la demande tamponnée « Reçue », glissée dans la bannette de l'équipe. */
export function BannetteRecue() {
  const f = CONFIRMATION.feuille;
  return (
    <figure className="dc-fig" role="img" aria-label={CONFIRMATION.alt}>
      <span className="dc-rond" />
      <div className="dc-feuille">
        <b>{f.titre}</b>
        <i />
        <i />
        <i />
        <p className="dc-tampon">
          <Icone nom="coche" />
          {f.tampon}
        </p>
      </div>
      <div className="dc-bannette">
        <span>{f.bannette}</span>
      </div>
    </figure>
  );
}
