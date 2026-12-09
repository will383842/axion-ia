// « MON KIT RÉSEAUX » : le parcours pas à pas par réseau, le descriptif commun, le lien de la page de la
// personne, les trois images et le prompt de photo. Composant SERVEUR, aucun JavaScript client : les réseaux
// sont des `<details>`, le texte à copier est un champ en lecture seule (sélection d'un geste).
// Les étapes arrivent par la prop `reseaux` (données typées) ; sans étape, « arrivent bientôt ».

import { lienTelechargement } from "@/lib/content-disposition";
import {
  descriptifKit,
  KIT_RESEAUX as T,
  type AccordKit,
} from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import {
  PIECES_KIT,
  type ReseauKit,
} from "@/features/apporteurs-reseau/supports/kit-reseaux-types";

import { lienDocument, lienOnglet, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";

const BOUTON =
  "border-terracotta text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center rounded-xl border-2 px-5 text-[18px] font-bold";
const CARTE = "bg-paper border-border flex min-w-0 flex-col rounded-2xl border p-5";
const H2 = "font-serif text-[26px] leading-tight font-medium scroll-mt-20";
const CHAMP =
  "border-border bg-paper mt-3 block w-full min-w-0 rounded-xl border p-4 text-[18px] leading-relaxed";

export interface PropsVueKitReseaux {
  readonly ctx: ContexteEspace;
  readonly reseaux: readonly ReseauKit[];
  readonly accord: AccordKit;
  /** Le lien public de la page de la personne ; `null` : pas encore de page. */
  readonly lienPage: string | null;
}

export function VueKitReseaux({
  ctx,
  reseaux,
  accord,
  lienPage,
}: PropsVueKitReseaux): React.JSX.Element {
  const q = accord === "f" ? "?accord=f" : "";
  return (
    <>
      <p className="mt-3 text-[18px] leading-relaxed">{T.intro}</p>
      <a href={lienOnglet(ctx, "/supports")} className={BOUTON}>
        {T.retour}
      </a>

      <section className="mt-8" aria-labelledby="kit-parcours">
        <h2 id="kit-parcours" className={H2}>
          {T.reseauxTitre}
        </h2>
        <ul className="mt-4 grid gap-4">
          {reseaux.map((r) => (
            <li key={r.cle} data-reseau={r.cle}>
              <details className={CARTE}>
                <summary className="min-h-[48px] cursor-pointer text-[20px] font-bold">
                  {r.nom}
                </summary>
                {r.etapes.length === 0 ? (
                  <p className="mt-3 text-[18px] leading-relaxed">{T.etapesBientot}</p>
                ) : (
                  <ol className="mt-3 grid gap-4">
                    {r.etapes.map((e, i) => (
                      <li key={`${r.cle}-${i}`} className="text-[18px] leading-relaxed">
                        <span className="text-fg-soft block font-bold">{T.etape(i + 1)}</span>
                        <span className="block font-bold">{e.titre}</span>
                        <span className="block">{e.texte}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8" aria-labelledby="kit-descriptif">
        <h2 id="kit-descriptif" className={H2}>
          {T.descriptifTitre}
        </h2>
        <p className="text-fg-soft mt-1 text-[18px]">{T.descriptifAide}</p>
        <textarea
          readOnly
          rows={4}
          aria-label={T.descriptifTitre}
          defaultValue={descriptifKit(accord)}
          className={CHAMP}
          data-descriptif=""
        />
        <h3 className="mt-6 font-serif text-[22px] leading-snug font-medium">{T.lienTitre}</h3>
        <p className="text-fg-soft mt-1 text-[18px]">{T.lienAide}</p>
        {lienPage ? (
          <input
            readOnly
            type="text"
            aria-label={T.lienTitre}
            defaultValue={lienPage}
            className={`${CHAMP} min-h-[48px]`}
            data-lien-page=""
          />
        ) : (
          <p className="mt-3 text-[18px] leading-relaxed">{T.bientot}</p>
        )}
      </section>

      <section className="mt-8" aria-labelledby="kit-images">
        <h2 id="kit-images" className={H2}>
          {T.imagesTitre}
        </h2>
        <p className="text-fg-soft mt-1 text-[18px]">{T.imagesAide}</p>
        <ul className="mt-4 grid gap-4 min-[900px]:grid-cols-3">
          {PIECES_KIT.map((p) => {
            const lien = lienDocument(ctx, `/supports/kit-reseaux/${p}/png${q}`);
            return (
              <li key={p} className={CARTE} data-piece={p}>
                <h3 className="font-serif text-[22px] leading-snug font-medium">
                  {T.pieces[p].titre}
                </h3>
                <p className="text-fg-soft mt-1 text-[18px]">{T.pieces[p].format}</p>
                <div className="mt-auto">
                  {lien ? (
                    <a href={lienTelechargement(lien)} className={BOUTON}>
                      {T.telecharger}
                    </a>
                  ) : (
                    <p className="mt-3 text-[18px] font-bold">
                      <LienInerte texte={T.telecharger} />
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-8" aria-labelledby="kit-prompt">
        <h2 id="kit-prompt" className={H2}>
          {T.promptTitre}
        </h2>
        <p className="text-fg-soft mt-1 text-[18px]">{T.promptAide}</p>
        <textarea
          readOnly
          rows={6}
          aria-label={T.promptEtiquette}
          defaultValue={T.prompt}
          className={CHAMP}
          data-prompt-photo=""
        />
      </section>
    </>
  );
}
