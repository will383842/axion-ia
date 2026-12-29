import {
  BASE_MANROPE,
  CHAMPS,
  PAGE_FLYER,
} from "@/features/apporteurs-reseau/supports/flyers-2027/modele";
import type {
  DonneesFlyers,
  FlyerPourVue,
} from "@/features/apporteurs-reseau/supports/flyers-2027/vue";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { Bloc } from "../blocs/Bloc";
import { Icone } from "../icones";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";

const PT_EN_MM = 25.4 / 72;
const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4";

/** Le verso avec le nom, le téléphone et le QR de la personne, cadré sur la page finie (A4). */
function ApercuVerso({
  flyer,
  personne,
}: {
  flyer: FlyerPourVue;
  personne: NonNullable<DonneesFlyers["personne"]>;
}): React.JSX.Element {
  const { fondPerdu, largeur, hauteur } = PAGE_FLYER;
  const ligne = (
    champ: { x: number; haut: number },
    corps: number,
    texte: string,
    lettrage = 0,
  ): React.JSX.Element => (
    <text
      x={champ.x}
      y={champ.haut + flyer.decalage + BASE_MANROPE * corps * PT_EN_MM}
      style={{
        fill: "var(--color-fg)",
        font: `800 ${corps * PT_EN_MM}px/1 var(--font-manrope, sans-serif)`,
        letterSpacing: lettrage * corps * PT_EN_MM,
        whiteSpace: "pre",
      }}
    >
      {texte}
    </text>
  );
  return (
    <svg
      data-apercu-flyer={flyer.cle}
      viewBox={`${fondPerdu} ${fondPerdu} ${largeur - 2 * fondPerdu} ${hauteur - 2 * fondPerdu}`}
      width={largeur - 2 * fondPerdu}
      height={hauteur - 2 * fondPerdu}
      role="img"
      aria-label={`${T.flyers.verso} : ${flyer.titre}, ${personne.nom}, ${personne.telephone}`}
      className="border-border block h-auto w-full rounded-xl border"
    >
      <image href={flyer.verso} width={largeur} height={hauteur} />
      {ligne(CHAMPS.nom, personne.corps.nom, personne.nom)}
      {ligne(
        CHAMPS.telephone,
        personne.corps.telephone,
        personne.telephone,
        CHAMPS.telephone.lettrageEm,
      )}
      {personne.qr.map((r) => (
        <rect
          key={`${r.x}-${r.y}`}
          x={CHAMPS.qr.x + r.x}
          y={CHAMPS.qr.haut + flyer.decalage + r.y}
          width={r.l}
          height={r.h}
          style={{ fill: "var(--color-fg)" }}
        />
      ))}
    </svg>
  );
}

/** Un flyer dans le mur des vignettes : son recto, l'aperçu à son nom, les PDF. Serveur. */
export function CarteFlyer({
  flyer,
  personne,
  ctx,
}: {
  flyer: FlyerPourVue;
  personne: DonneesFlyers["personne"];
  ctx: ContexteEspace;
}): React.JSX.Element {
  const lien = personne ? lienDocument(ctx, `/supports/flyer/${flyer.cle}/pdf`) : null;
  return (
    <li data-carte-support="" data-carte-flyer={flyer.cle} className="flex min-w-0 flex-col gap-1">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={flyer.recto}
        alt={`Première page : ${flyer.titre}`}
        width={640}
        height={898}
        loading="lazy"
        decoding="async"
        className="sb-miniature border-terracotta block h-auto w-full max-w-full rounded-xl border-b-[6px]"
      />
      <h3 className="text-fg mt-2 text-[20px] leading-snug font-extrabold [overflow-wrap:anywhere] hyphens-auto">
        {flyer.titre}
      </h3>
      <p className="text-fg-soft text-[18px] leading-snug">{flyer.phrase}</p>
      <p className="text-terracotta-deep text-[18px] font-extrabold">{T.flyers.format}</p>
      {personne ? (
        <details>
          <summary className="min-h-[48px] cursor-pointer py-3 text-[18px] font-bold">
            {T.flyers.apercu}
          </summary>
          <ApercuVerso flyer={flyer} personne={personne} />
        </details>
      ) : (
        <p data-sans-telephone="" className="text-[18px] leading-snug">
          {T.flyers.sansTelephone}
        </p>
      )}
      <div className="mt-auto flex flex-col items-start pt-1">
        {lien ? (
          <>
            <a
              href={lien}
              target="_blank"
              rel="noopener"
              className="bg-terracotta hover:bg-terracotta-deep inline-flex min-h-[48px] items-center justify-center gap-1 rounded-full px-2 text-[18px] font-bold text-white min-[420px]:gap-2 min-[420px]:px-4"
            >
              <Icone nom="telecharger" taille={20} />
              {T.ouvrirPdf}
            </a>
            <a href={`${lien}?sortie=imprimeur`} target="_blank" rel="noopener" className={LIEN}>
              {T.imprimeur.lien}
            </a>
          </>
        ) : personne ? (
          <p className="text-[18px] font-bold">
            <LienInerte texte={T.ouvrirPdf} />
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** Le flyer La Journée IA en tête, dans le bloc safran : la mise en avant de la maquette jugée. */
export function CarteFlyerVedette({
  flyer,
  personne,
  ctx,
}: {
  flyer: FlyerPourVue;
  personne: DonneesFlyers["personne"];
  ctx: ContexteEspace;
}): React.JSX.Element {
  const lien = personne ? lienDocument(ctx, `/supports/flyer/${flyer.cle}/pdf`) : null;
  return (
    <section
      data-fiche-vedette=""
      data-carte-flyer={flyer.cle}
      aria-labelledby="fiche-vedette"
      className="mt-6"
    >
      <Bloc fond="safran">
        <div className="flex flex-col items-start gap-5 sm:flex-row">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={flyer.recto}
            alt={`Première page : ${flyer.titre}`}
            width={640}
            height={898}
            decoding="async"
            className="h-auto w-32 shrink-0 rounded-xl"
          />
          <div className="min-w-0">
            <p className="bg-mocha text-mocha-fg inline-flex items-center gap-2 rounded-full px-4 py-1 text-[18px] font-bold">
              <Icone nom="etoile" taille={20} />
              {T.vedette.titre}
            </p>
            <h2 id="fiche-vedette" className="mt-2 text-[28px]! leading-tight font-extrabold">
              {flyer.titre}
            </h2>
            <p className="mt-1 text-[18px] leading-relaxed">{T.vedette.phrase}</p>
            {personne ? (
              <>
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
                <details className="mt-2">
                  <summary className="min-h-[48px] cursor-pointer py-3 text-[18px] font-bold">
                    {T.flyers.apercu}
                  </summary>
                  <div className="max-w-[320px]">
                    <ApercuVerso flyer={flyer} personne={personne} />
                  </div>
                </details>
                {lien ? (
                  <a
                    href={`${lien}?sortie=imprimeur`}
                    target="_blank"
                    rel="noopener"
                    className={LIEN}
                  >
                    {T.imprimeur.lien}
                  </a>
                ) : null}
              </>
            ) : (
              <p data-sans-telephone="" className="mt-2 text-[18px]">
                {T.flyers.sansTelephone}
              </p>
            )}
          </div>
        </div>
      </Bloc>
    </section>
  );
}
