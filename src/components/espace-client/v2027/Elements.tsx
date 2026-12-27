/** Petits éléments communs aux quatre pages : boutons, étiquettes d'état, bandeau. Serveur, sans JavaScript. */
import type { ReactNode } from "react";

import { Picto, type NomPicto } from "./Pictos";
import type { Lien } from "./types";

type Allure = "plein" | "contour" | "texte";

const CLASSE_ALLURE: Readonly<Record<Allure, string>> = {
  plein: "btn",
  contour: "btn s",
  texte: "lnk",
};

/** Lien habillé en bouton. `focus` : prend le focus à l'ouverture d'une feuille. */
export function LienAction({
  lien,
  allure = "plein",
  large = false,
  focus = false,
}: {
  lien: Lien;
  allure?: Allure;
  large?: boolean;
  focus?: boolean;
}) {
  return (
    <a
      className={`${CLASSE_ALLURE[allure]} ${large ? "full" : ""}`}
      href={lien.href}
      {...(focus ? { autoFocus: true } : {})}
    >
      {lien.picto ? <Picto nom={lien.picto} /> : null}
      {lien.libelle}
    </a>
  );
}

/**
 * Bouton SANS comportement : le lot qui branche l'action le pose dans son propre formulaire, puis passe le tout dans
 * l'emplacement prévu (`actions…`). `type="submit"` hors d'un formulaire ne fait rien.
 */
export function BoutonAction({
  children,
  picto,
  allure = "plein",
  large = false,
}: {
  children: ReactNode;
  picto?: NomPicto;
  allure?: Allure;
  large?: boolean;
}) {
  return (
    <button type="submit" className={`${CLASSE_ALLURE[allure]} ${large ? "full" : ""}`}>
      {picto ? <Picto nom={picto} /> : null}
      {children}
    </button>
  );
}

/** Étiquette d'état : une forme ET un libellé, jamais la couleur seule. */
export function Etiquette({
  ton,
  picto,
  children,
}: {
  ton: "ok" | "att" | "neu" | "enc";
  picto: NomPicto;
  children: ReactNode;
}) {
  return (
    <span className={`tag ${ton}`}>
      <Picto nom={picto} />
      {children}
    </span>
  );
}

export function Bandeau({
  ton,
  titre,
  children,
}: {
  ton: "ok" | "err" | "neu";
  titre: string;
  children?: ReactNode;
}) {
  return (
    <div className={`bande ${ton}`} role={ton === "err" ? "alert" : "status"}>
      <Picto nom={ton === "neu" ? "info" : ton} />
      <div>
        <b>{titre}</b>
        {children}
      </div>
    </div>
  );
}
