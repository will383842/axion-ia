import type { SupportCatalogue } from "@/features/apporteurs-reseau/supports/catalogue";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { Bloc } from "../blocs/Bloc";
import { Icone } from "../icones";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";
import { Miniature } from "./Miniature";
import { LiensImprimeur } from "./LiensImprimeur";

/** La fiche la plus remise (Journée IA), en tête : aperçu, « Imprimer » direct vers le PDF, avis dessous. */
export function CarteFicheVedette({
  fiche,
  ctx,
}: {
  fiche: SupportCatalogue;
  ctx: ContexteEspace;
}): React.JSX.Element {
  const lien = lienDocument(ctx, `/supports/fiche/${fiche.cle}/pdf`);
  return (
    <section data-fiche-vedette="" aria-labelledby="fiche-vedette" className="mt-6">
      <Bloc fond="safran">
        <div className="flex flex-col items-start gap-5 sm:flex-row">
          <div className="w-32 shrink-0">
            <Miniature fiche={fiche} prioritaire />
          </div>
          <div className="min-w-0">
            <p className="bg-mocha text-mocha-fg inline-flex items-center gap-2 rounded-full px-4 py-1 text-[18px] font-bold">
              <Icone nom="etoile" taille={20} />
              {T.vedette.titre}
            </p>
            <h2 id="fiche-vedette" className="text-[28px]! leading-tight font-extrabold">
              {fiche.titre}
            </h2>
            <p className="mt-1 text-[18px] leading-relaxed">{T.vedette.phrase}</p>
            {lien ? (
              <a
                href={lien}
                target="_blank"
                rel="noopener"
                className="bg-mocha text-mocha-fg mt-4 inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full px-6 text-[18px] font-bold"
              >
                <Icone nom="imprimer" taille={22} />
                {T.vedette.imprimer}
              </a>
            ) : (
              <p className="mt-4 text-[18px] font-bold">
                <LienInerte texte={T.vedette.imprimer} />
              </p>
            )}
            <p className="mt-2 text-[18px]">{T.vedette.avis}</p>
            <LiensImprimeur fiche={fiche} ctx={ctx} />
          </div>
        </div>
      </Bloc>
    </section>
  );
}
