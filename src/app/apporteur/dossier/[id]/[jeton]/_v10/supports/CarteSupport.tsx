import {
  formatLibelle,
  type SupportCatalogue,
} from "@/features/apporteurs-reseau/supports/catalogue";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { Icone } from "../icones";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";
import { VignetteFiche } from "./VignetteFiche";
import { LiensImprimeur } from "./LiensImprimeur";

/** Une fiche du catalogue : aperçu, titre, quand, format, lien vers le PDF existant. Serveur. */
export function CarteSupport({
  fiche,
  ctx,
}: {
  fiche: SupportCatalogue;
  ctx: ContexteEspace;
}): React.JSX.Element {
  const lien = lienDocument(ctx, `/supports/fiche/${fiche.cle}/pdf`);
  return (
    <li
      data-carte-support=""
      className="bg-paper border-border flex min-w-0 gap-4 rounded-2xl border p-5"
    >
      <div className="w-24 shrink-0">
        <VignetteFiche fiche={fiche} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        {fiche.audience === "apporteur" ? (
          <p className="bg-mocha text-mocha-fg mb-2 self-start rounded-full px-3 py-1 text-[18px] font-bold">
            {T.pourMoi.pastille}
          </p>
        ) : null}
        <h3 className="text-fg text-[22px] leading-snug font-extrabold [overflow-wrap:anywhere] hyphens-auto">
          {fiche.titre}
        </h3>
        {fiche.quand ? <p className="mt-1 text-[18px] leading-relaxed">{fiche.quand}</p> : null}
        <p className="text-fg-soft mt-1 text-[18px]">{formatLibelle(fiche)}</p>
        <p className="mt-auto pt-3 text-[18px] font-bold">
          {lien ? (
            <a
              href={lien}
              target="_blank"
              rel="noopener"
              className="text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 underline underline-offset-4"
            >
              <Icone nom="telecharger" taille={20} />
              {T.ouvrirPdf}
            </a>
          ) : (
            <LienInerte texte={T.ouvrirPdf} />
          )}
        </p>
        <LiensImprimeur fiche={fiche} ctx={ctx} />
      </div>
    </li>
  );
}
