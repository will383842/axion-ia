/**
 * Visuels de héros des pages « niveau » de l'Audit IA v2027, un par page (jamais le même que la page voisine) :
 *  - audit d'un service (`/fr/audit/cible`) : les services de l'entreprise en damier, UN seul passé à la loupe ;
 *  - audit stratégique (`/fr/audit/strategique-pme`) : la feuille de route, plusieurs services sur trois phases.
 * Décoratifs (`aria-hidden`), dessinés en HTML et CSS (tailles en em, réglées par la feuille) : aucune requête, aucune
 * image à charger, CLS 0. Styles : `public/refonte/pages/audit-niveau.css`, jetons de la charte seulement.
 */
import type { ReactNode } from "react";

/** Six services, un seul sous la loupe. */
export function VisuelUnService(): ReactNode {
  return (
    <figure className="an-fig an-fig--crible" aria-hidden="true">
      <span className="an-rond" />
      <span className="an-carte">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={i === 4 ? "an-case an-case--vue" : "an-case"}>
            <i />
            <i />
            <i />
          </span>
        ))}
      </span>
      <svg className="an-loupe" viewBox="0 0 200 200" width="200" height="200" focusable="false">
        <path className="an-l-manche" d="m128 128 52 52" />
        <circle className="an-l-verre" cx="84" cy="84" r="62" />
        <path className="an-l-barres" d="M56 108V84M76 108V62M96 108V76M116 108V52" />
        <path className="an-l-sol" d="M46 112h82" />
      </svg>
      <span className="an-pastille">Un service</span>
    </figure>
  );
}

/** Plusieurs services, une seule feuille de route, trois phases. */
export function VisuelFeuilleDeRoute(): ReactNode {
  return (
    <figure className="an-fig an-fig--route" aria-hidden="true">
      <span className="an-rond" />
      <span className="an-carte">
        <span className="an-phases">
          <b>Phase 1</b>
          <b>Phase 2</b>
          <b>Phase 3</b>
        </span>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={`an-rang an-rang--${i}`}>
            <i />
            <u />
          </span>
        ))}
      </span>
      <svg className="an-drapeau" viewBox="0 0 80 100" width="80" height="100" focusable="false">
        <path className="an-d-mat" d="M14 8v86" />
        <path className="an-d-toile" d="M14 10h50l-12 17 12 17H14z" />
      </svg>
      <span className="an-pastille">Plusieurs services</span>
    </figure>
  );
}
