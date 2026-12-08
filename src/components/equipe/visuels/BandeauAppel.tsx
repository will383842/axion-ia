import type { ReactNode } from "react";
import { Check } from "lucide-react";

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
}: {
  titre: string;
  texte: string;
  reassurance?: ReadonlyArray<string>;
  children: ReactNode;
  suite?: ReactNode;
}) {
  return (
    <section
      id="appel"
      aria-labelledby="appel-titre"
      data-fond="terracotta"
      className="s grad ctc arc"
    >
      <div className="w">
        <div className="cg">
          <div>
            <h2 id="appel-titre">{titre}</h2>
            <p className="ch">{texte}</p>
            <div className="btns">{children}</div>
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
        </div>
        {suite}
      </div>
    </section>
  );
}
