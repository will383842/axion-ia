import type { SupportCatalogue } from "@/features/apporteurs-reseau/supports/catalogue";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { Bloc } from "../blocs/Bloc";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { Icone } from "../icones";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";

const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4";

/** « Bien imprimer » : chez moi, chez un imprimeur (les étapes), puis les fichiers pour l'imprimeur. Serveur. */
export function BienImprimer({
  ctx,
  fiches,
  flyers = [],
}: {
  ctx: ContexteEspace;
  fiches: readonly SupportCatalogue[];
  flyers?: readonly { cle: string; titre: string }[];
}): React.JSX.Element {
  const [chezMoi, ...autresConseils] = T.imprimer.conseils;
  const pourImprimeur = [
    ...fiches.flatMap((f) => {
      const lien = f.sorties.includes("imprimeur")
        ? lienDocument(ctx, `/supports/fiche/${f.cle}/pdf`)
        : null;
      return lien ? [{ cle: f.cle, titre: f.titre, lien }] : [];
    }),
    ...flyers.flatMap((f) => {
      const lien = lienDocument(ctx, `/supports/flyer/${f.cle}/pdf`);
      return lien ? [{ cle: `flyer-${f.cle}`, titre: f.titre, lien }] : [];
    }),
  ];
  return (
    <section id="bien-imprimer" aria-label={T.imprimer.titre} className="sb-ancre mt-8">
      <EnTeteSection titre={T.imprimer.titre} />
      <Bloc fond="peche" className="mt-4">
        <h3 className="text-[20px] font-extrabold">{T.chezMoi}</h3>
        <p className="text-[18px] leading-relaxed">{chezMoi}</p>
      </Bloc>
      <div id="commander-mes-fiches" className="sb-ancre mt-6">
        <h3 className="text-fg text-[22px] font-extrabold">{T.chezImprimeur}</h3>
        <p className="mt-1 text-[18px] leading-relaxed">{T.imprimeur.intro}</p>
        <ol className="mt-3 grid gap-3 min-[900px]:grid-cols-5">
          {T.imprimeur.etapes.map((e, i) => (
            <li
              key={e}
              className="bg-paper border-border flex items-start gap-3 rounded-2xl border p-4 text-[18px] leading-snug min-[900px]:flex-col"
            >
              <span
                aria-hidden="true"
                className="bg-terracotta flex size-10 shrink-0 items-center justify-center rounded-full font-extrabold text-white"
              >
                {i + 1}
              </span>
              <span>{e}</span>
            </li>
          ))}
        </ol>
      </div>
      <ul className="mt-4 list-disc pl-6 text-[18px] leading-relaxed">
        {autresConseils.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      {pourImprimeur.length > 0 ? (
        <details className="bg-paper border-border mt-4 rounded-2xl border p-5">
          <summary className="min-h-[48px] cursor-pointer text-[20px] font-bold">
            {T.pdfImprimeur}
          </summary>
          <ul className="mt-2">
            {pourImprimeur.map((f) => (
              <li key={f.cle}>
                <a
                  href={`${f.lien}?sortie=imprimeur`}
                  target="_blank"
                  rel="noopener"
                  className={LIEN}
                >
                  <Icone nom="telecharger" taille={20} />
                  {f.titre} : {T.imprimeur.lien}
                </a>
              </li>
            ))}
          </ul>
          <a href="#commander-mes-fiches" className={LIEN}>
            {T.imprimeur.commentCommander}
          </a>
        </details>
      ) : null}
    </section>
  );
}
