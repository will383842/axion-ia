import {
  formatLibelle,
  type SupportCatalogue,
} from "@/features/apporteurs-reseau/supports/catalogue";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { Icone } from "../icones";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";
import { Miniature } from "./Miniature";

/** Une fiche du catalogue : sa vraie première page, titre, quand, format, le PDF. Serveur. */
export function CarteSupport({
  fiche,
  ctx,
  prioritaire = false,
}: {
  fiche: SupportCatalogue;
  ctx: ContexteEspace;
  prioritaire?: boolean;
}): React.JSX.Element {
  const lien = lienDocument(ctx, `/supports/fiche/${fiche.cle}/pdf`);
  return (
    <li data-carte-support="" className="flex min-w-0 flex-col gap-1">
      <Miniature fiche={fiche} prioritaire={prioritaire} />
      {fiche.audience === "apporteur" ? (
        <p className="bg-mocha text-mocha-fg mt-2 self-start rounded-full px-3 py-1 text-[18px] font-bold">
          {T.pourMoi.pastille}
        </p>
      ) : null}
      <h3 className="text-fg mt-2 text-[20px] leading-snug font-extrabold [overflow-wrap:anywhere] hyphens-auto">
        {fiche.titre}
      </h3>
      {fiche.quand ? <p className="text-fg-soft text-[18px] leading-snug">{fiche.quand}</p> : null}
      <p className="text-terracotta-deep text-[18px] font-extrabold">{formatLibelle(fiche)}</p>
      <div className="mt-auto pt-1">
        {lien ? (
          <a
            href={lien}
            target="_blank"
            rel="noopener"
            className="bg-terracotta hover:bg-terracotta-deep inline-flex min-h-[48px] items-center justify-center gap-1 rounded-full px-2 text-[18px] font-bold text-white min-[420px]:gap-2 min-[420px]:px-4"
          >
            <Icone nom="telecharger" taille={20} />
            {T.ouvrirPdf}
          </a>
        ) : (
          <p className="text-[18px] font-bold">
            <LienInerte texte={T.ouvrirPdf} />
          </p>
        )}
      </div>
    </li>
  );
}
