import { urlCarte } from "@/features/apporteurs-reseau/carte-code";
import { modeleCarte, type IdentiteCarte } from "@/features/apporteurs-reseau/carte-visite";
import type { ContexteCarte } from "@/features/apporteurs-reseau/carte-visite-donnees";
import { apparenceCarte } from "@/features/apporteurs-reseau/carte-visite-palettes";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { qrEnDonnees, Recto, Verso } from "../../_vues/VueSupports";
import { Bloc } from "../blocs/Bloc";
import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { Icone } from "../icones";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";

export interface DonneesCarte {
  readonly identite: IdentiteCarte;
  readonly code: string;
  readonly contexteCarte: ContexteCarte;
  /** Le choix explicite de la personne (`?accord=`), « f » ou « m » ; null si elle n'a pas choisi. */
  readonly accord: "f" | "m" | null;
}

const BOUTON =
  "border-terracotta text-terracotta-deep inline-flex min-h-[56px] items-center gap-2 rounded-full border-2 bg-paper px-5 text-[18px] font-bold";

/**
 * La carte de visite : aperçu recto/verso (empilés sous 768 px, côte à côte au-dessus), mention, trois PDF de
 * la route existante, guide d'impression en cinq étapes. AUCUNE photo : le QR code est la seule image.
 * Serveur. On « télécharge » sa carte, on ne la commande jamais ici.
 */
export async function CarteDeVisite({
  ctx,
  carte,
  q,
}: {
  ctx: ContexteEspace;
  carte: DonneesCarte;
  q: string;
}): Promise<React.JSX.Element> {
  const { accord, contexteCarte } = carte;
  const apparence = apparenceCarte(contexteCarte, accord);
  const modele = modeleCarte(carte.identite, {
    palette: apparence.cle,
    accord: apparence.accord,
    pageEnLigne: contexteCarte.pageEnLigne,
    urlQr: urlCarte(carte.code),
  });
  const qr = await qrEnDonnees(modele.urlQr);
  const pdf = (format: string): string | null =>
    lienDocument(
      ctx,
      `/supports/carte/pdf?format=${format}${apparence.connu ? `&accord=${apparence.accord}` : ""}&dl=1`,
    );
  const boutons = [
    ["recto", T.carte.recto_pdf],
    ["verso", T.carte.verso_pdf],
    ["complet", T.carte.complet_pdf],
  ] as const;
  return (
    <section id="ma-carte" aria-labelledby="titre-carte" className="sb-ancre mt-8">
      <EnTeteSection id="titre-carte" titre={T.carte.titre} phrase={T.carte.phrase} />
      <Bloc fond="safran" className="mt-4">
        <div
          data-apercu-carte=""
          aria-label={T.carte.apercu}
          className="grid grid-cols-1 gap-5 md:grid-cols-2"
        >
          <figure>
            <figcaption className="mb-2 text-[18px] font-bold">{T.carte.recto}</figcaption>
            <Recto m={modele} />
          </figure>
          <figure>
            <figcaption className="mb-2 text-[18px] font-bold">{T.carte.verso}</figcaption>
            <Verso m={modele} qr={qr} />
          </figure>
        </div>
      </Bloc>
      <p className="text-fg-soft mt-3 text-[18px]">{T.carte.sansPhoto}</p>

      {contexteCarte.accordPage !== "n" ? (
        <p className="text-fg-soft mt-3 text-[18px]">{T.carte.mentionVerrou}</p>
      ) : ctx.mode === "console" ? null : (
        <form method="get" action="#ma-carte" className="mt-4">
          {q ? <input type="hidden" name="q" value={q} /> : null}
          <Carte>
            <fieldset>
              <legend className="text-fg text-[20px] font-extrabold">{T.carte.mentionTitre}</legend>
              <p className="text-fg-soft mt-1 text-[18px]">{T.carte.mentionAide}</p>
              {(["m", "f"] as const).map((v) => (
                <label key={v} className="mt-2 flex min-h-[48px] items-center gap-3 text-[18px]">
                  <input
                    type="radio"
                    name="accord"
                    value={v}
                    defaultChecked={accord === v}
                    className="size-5"
                  />
                  {v === "m" ? T.carte.mentionM : T.carte.mentionF}
                </label>
              ))}
            </fieldset>
            <button
              type="submit"
              className="bg-terracotta mt-3 inline-flex min-h-[56px] items-center rounded-xl px-5 text-[18px] font-bold text-white"
            >
              {T.carte.mentionMaj}
            </button>
          </Carte>
        </form>
      )}

      <Bloc fond="peche" className="mt-6">
        <h3 className="text-fg text-[22px] font-extrabold">{T.carte.telecharger}</h3>
        <p className="text-fg-soft mt-1 text-[18px]">{T.carte.pdfAide}</p>
        <ul className="mt-3 flex flex-wrap gap-3">
          {boutons.map(([f, libelle]) => {
            const lien = pdf(f);
            return (
              <li key={f}>
                {lien ? (
                  <a href={lien} className={BOUTON} data-telechargement={f}>
                    <Icone nom="telecharger" taille={20} />
                    {libelle}
                  </a>
                ) : (
                  <p className="text-[18px] font-bold">
                    <LienInerte texte={libelle} />
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </Bloc>

      <details
        data-guide-impression=""
        className="bg-paper border-border mt-6 rounded-2xl border p-5"
      >
        <summary className="min-h-[48px] cursor-pointer text-[20px] font-bold">
          {T.carte.guide}
        </summary>
        <ol className="mt-3 flex flex-col gap-3">
          {T.carte.guideEtapes.map((e, i) => (
            <li key={e} className="flex items-start gap-3 text-[18px] leading-relaxed">
              <span className="bg-sand text-terracotta-deep flex size-8 shrink-0 items-center justify-center rounded-full font-extrabold">
                {i + 1}
              </span>
              <span>{e}</span>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
