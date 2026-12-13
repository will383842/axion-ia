// « Mes relevés mensuels » dans l'espace de l'apporteur ET dans la vue administrateur (lot 4).
// Apporteur : la section habituelle, inchangée. Console : mêmes textes, mais les PDF sont du
// texte non cliquable (jamais de lien portant le jeton).
import { libelleMois } from "@/features/apporteurs-reseau/autofacture-donnees";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import { SectionReleves } from "../mes-commissions/SectionReleves";
import { TEXTES_COMMISSIONS as T } from "../mes-commissions/textes";
import { estConsole, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";

export function SectionRelevesVue({
  contexte,
  releves,
}: {
  contexte: ContexteEspace;
  releves: readonly ReleveDeLEspace[];
}): React.JSX.Element | null {
  if (!estConsole(contexte)) return <SectionReleves base={contexte.base} releves={releves} />;
  if (releves.length === 0) return null;
  return (
    <section className="mt-6" aria-labelledby="releves">
      <h2 id="releves" className="font-serif text-[22px] font-medium">
        {T.relevesTitre}
      </h2>
      <p className="text-fg-soft mt-1 text-[16px]">{T.relevePasUneFacture}</p>
      <ul className="mt-2 grid gap-1">
        {releves.map((r) => (
          <li key={r.numero} className="text-[16px]">
            <p>
              {r.rang > 0
                ? T.releveRectificatif(libelleMois(r.periode), r.rang)
                : T.releveDu(libelleMois(r.periode))}
            </p>
            <p className="mt-1 text-[17px] font-bold">
              <LienInerte texte={`↓ ${T.telechargerReleve(r.numero)}`} />
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
