import type { SupportCatalogue } from "@/features/apporteurs-reseau/supports/catalogue";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";

const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4";

/** Le fichier pour un imprimeur (fond perdu) et le lien vers le guide. Absent si la fiche n'en a pas. Serveur. */
export function LiensImprimeur({
  fiche,
  ctx,
}: {
  fiche: SupportCatalogue;
  ctx: ContexteEspace;
}): React.JSX.Element | null {
  if (!fiche.sorties.includes("imprimeur")) return null;
  const lien = lienDocument(ctx, `/supports/fiche/${fiche.cle}/pdf`);
  if (!lien) return null;
  return (
    <p className="mt-1 flex flex-wrap gap-x-5">
      <a href={`${lien}?sortie=imprimeur`} target="_blank" rel="noopener" className={LIEN}>
        {T.imprimeur.lien}
      </a>
      <a href="#commander-mes-fiches" className={LIEN}>
        {T.imprimeur.commentCommander}
      </a>
    </p>
  );
}
