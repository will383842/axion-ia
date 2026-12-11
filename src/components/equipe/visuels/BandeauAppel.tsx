import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { avecMarque, avecSoulignement } from "../marque";

/**
 * Appel final (maquette v4 : aurore vive, grand titre souligné au feutre, boutons pilules) ; il ne
 * passe PAS par `CtaBlock`. Les boutons arrivent en `children`, `suite` (carte « Qui dirige ») en
 * bas de la même section.
 */
export function BandeauAppel({
  titre,
  texte,
  reassurance,
  children,
  suite,
  encart,
  note,
}: {
  titre: string;
  texte: string;
  reassurance?: ReadonlyArray<string>;
  children: ReactNode;
  suite?: ReactNode;
  /** Encart à droite du titre (citation de la fiche) ; absent : le bandeau tient sur une colonne. */
  encart?: ReactNode;
  /** Ligne de note sous les boutons (pictogramme bouclier). */
  note?: ReactNode;
}) {
  return (
    <section
      id="appel"
      aria-labelledby="appel-titre"
      data-fond="terracotta"
      className="s grad ctc arc"
    >
      <div className="w">
        <div className={encart ? "cg cg2" : "cg"}>
          <div>
            <h2 id="appel-titre">{avecSoulignement(titre, "réserver")}</h2>
            <p className="ch">{texte}</p>
            <div className="btns">{children}</div>
            {note ? (
              <p className="ras">
                <svg
                  viewBox="0 0 20 20"
                  width="22"
                  height="22"
                  aria-hidden="true"
                  focusable="false"
                >
                  <use href="#i-sh" />
                </svg>
                <span>
                  <span>{typeof note === "string" ? avecMarque(note) : note}</span>
                </span>
              </p>
            ) : null}
            {reassurance && reassurance.length > 0 ? (
              <ul className="ras-l">
                {reassurance.map((r) => (
                  <li key={r}>
                    <Check aria-hidden="true" focusable="false" />
                    {r}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {encart}
        </div>
        {suite}
      </div>
    </section>
  );
}
