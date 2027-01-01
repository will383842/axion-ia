// « MON KIT À IMPRIMER » : quoi remettre à qui, combien, comment commander. SERVEUR, zéro JavaScript client :
// liens simples et <details>. Remplace « Bien imprimer » quand le réglage du kit est allumé.

import { apparenceCarte } from "@/features/apporteurs-reseau/carte-visite-palettes";
import {
  couvertureDepliant,
  type DonneesFlyers,
} from "@/features/apporteurs-reseau/supports/flyers-2027/vue";
import {
  CLES_KIT,
  DOCUMENTS_KIT,
  type CleKit,
} from "@/features/apporteurs-reseau/supports/kit-imprimer/documents";
import { OPTIONS_IMPRIMEUR } from "@/features/apporteurs-reseau/supports/kit-imprimer/options-imprimeur";

import { lienDocument, lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { Bloc, type Fond } from "../blocs/Bloc";
import { Chevron } from "../blocs/Chevron";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_KIT as T } from "../textes-v10/kit-imprimer";
import type { DonneesCarte } from "./CarteDeVisite";

const BOUTON =
  "inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full px-6 text-[18px] font-bold";
const ICONES_ETAPES: readonly NomIcone[] = [
  "telecharger",
  "fiche",
  "partager",
  "recherche",
  "coche",
];

/** La carte de visite en petit : un rectangle brique, le logo, un motif de QR. Décoratif. */
function MiniCarte(): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="bg-terracotta flex aspect-[85/55] w-full items-center justify-between gap-1 rounded-lg px-[8%]"
    >
      <span className="bg-paper flex w-[48%] items-center rounded-full px-1 py-0.5">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG officiel, jamais redessiné. */}
        <img src="/images/axion-ia-logo-vectoriel-couleur.svg" alt="" width={1229} height={521} />
      </span>
      <svg viewBox="0 0 7 7" className="text-paper w-[22%]" fill="currentColor">
        <path d="M0 0h3v3H0zM4 0h3v3H4zM0 4h3v3H0zM4 4h1v1H4zM6 4h1v1H6zM5 5h1v1H5zM4 6h1v1H4zM6 6h1v1H6z" />
      </svg>
    </span>
  );
}

/** Un titre de section précédé de son dessin, comme sur la maquette. */
function Titre({ icone, texte }: { icone: NomIcone; texte: string }): React.JSX.Element {
  return (
    <h2 className="text-fg flex items-center gap-2 text-[24px] leading-tight font-extrabold md:text-[28px]">
      <Icone nom={icone} taille={26} />
      {texte}
    </h2>
  );
}

function Vignette({
  cle,
  flyers,
  className,
}: {
  cle: CleKit;
  flyers: DonneesFlyers;
  className: string;
}): React.JSX.Element {
  const recto =
    cle === "depliant" ? couvertureDepliant() : flyers.flyers.find((f) => f.cle === cle)?.recto;
  return (
    <span className={`shrink-0 ${className}`}>
      {recto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={recto}
          alt=""
          width={cle === "depliant" ? 320 : 640}
          height={cle === "depliant" ? 456 : 898}
          loading="lazy"
          decoding="async"
          className="h-auto w-full rounded-md shadow-md"
        />
      ) : (
        <MiniCarte />
      )}
    </span>
  );
}

export function KitImprimer({
  ctx,
  carte,
  flyers,
  erreur = false,
  sansQuoi = false,
}: {
  ctx: ContexteEspace;
  carte: DonneesCarte;
  flyers: DonneesFlyers;
  /** Le dossier compressé vient d'échouer (`?kit=erreur`). */
  erreur?: boolean;
  /** L'écran en tiroirs range déjà les supports par personne : « À qui je donne quoi ? » sort du kit. */
  sansQuoi?: boolean;
}): React.JSX.Element {
  const telephone = flyers.personne !== null;
  const apparence = apparenceCarte(carte.contexteCarte, carte.accord);
  const accord = apparence.connu ? `accord=${apparence.accord}` : "";
  const zip = telephone
    ? lienDocument(ctx, `/supports/kit/zip${accord ? `?${accord}` : ""}`)
    : null;
  const pdfCarte = lienDocument(
    ctx,
    `/supports/carte/pdf?format=complet${accord ? `&${accord}` : ""}&dl=1`,
  );

  return (
    <section
      id="bien-imprimer"
      data-kit-imprimer=""
      aria-label={`${T.titre.debut} ${T.titre.accent}`}
      className="sb-ancre mt-8"
    >
      {erreur ? (
        <Bloc fond="peche" className="mb-4">
          <p role="alert" data-kit-erreur="" className="text-[18px] leading-relaxed font-bold">
            {T.tete.erreur}
          </p>
        </Bloc>
      ) : null}

      <Bloc fond="safran">
        <div className="flex flex-col items-center gap-5 min-[900px]:flex-row">
          <div
            aria-hidden="true"
            className="flex w-full max-w-md min-w-0 items-center justify-center px-2 min-[900px]:flex-1"
          >
            {CLES_KIT.map((cle, i) => (
              <Vignette
                key={cle}
                cle={cle}
                flyers={flyers}
                className={`w-[21%] ${i ? "-ml-[3%]" : ""} ${i % 2 ? "rotate-3" : "-rotate-3"}`}
              />
            ))}
          </div>
          <div className="min-w-0 min-[900px]:flex-1">
            <h2 className="text-[26px]! leading-tight font-extrabold">{T.tete.titre}</h2>
            <p className="mt-2 text-[18px] leading-relaxed">{T.tete.phrase}</p>
            {telephone ? (
              <>
                <p className="mt-4">
                  {zip ? (
                    <a href={zip} className={`${BOUTON} bg-mocha text-mocha-fg`}>
                      <Icone nom="telecharger" taille={22} />
                      {T.tete.telecharger}
                    </a>
                  ) : (
                    <LienInerte texte={T.tete.telecharger} />
                  )}
                </p>
                <details className="mt-1">
                  <summary className="min-h-[48px] cursor-pointer py-3 text-[18px] font-bold">
                    {T.tete.dossiersTitre}
                  </summary>
                  <p className="text-[18px] leading-relaxed">{T.tete.dossiers}</p>
                </details>
              </>
            ) : (
              <div data-kit-sans-telephone="" className="mt-3">
                <p className="text-[18px] leading-relaxed font-bold">{T.tete.sansTelephone}</p>
                <a
                  href={lienOnglet(ctx, "/aide")}
                  className={`${BOUTON} bg-mocha text-mocha-fg mt-3`}
                >
                  {T.tete.ecrire}
                </a>
              </div>
            )}
          </div>
        </div>
      </Bloc>

      {sansQuoi ? null : (
        <div className="mt-6">
          <Titre icone="clients" texte={T.quoi.titre} />
          <ul className="mt-3 grid gap-3 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-3">
            {T.quoi.moments.map((m) => (
              <li key={m.titre} className="flex min-w-0 flex-col">
                <Bloc className="h-full">
                  <div className="grid h-full grid-cols-[6rem_minmax(0,1fr)] content-start gap-x-3 gap-y-2 min-[640px]:flex min-[640px]:flex-col">
                    <div className="bg-sand row-span-2 flex flex-col items-center justify-center gap-2 self-start rounded-2xl p-2 min-[640px]:h-36 min-[640px]:flex-row min-[640px]:gap-3 min-[640px]:self-stretch">
                      {m.cles.map((cle) => (
                        <Vignette
                          key={cle}
                          cle={cle}
                          flyers={flyers}
                          className={
                            cle === "carte" ? "w-full min-[640px]:w-32" : "w-16 min-[640px]:w-20"
                          }
                        />
                      ))}
                    </div>
                    <h3 className="text-[20px] leading-snug font-extrabold">{m.titre}</h3>
                    <p className="text-terracotta-deep text-[18px] leading-snug font-extrabold">
                      {m.cles.map((c) => DOCUMENTS_KIT[c].nom).join(" + ")}
                    </p>
                    <blockquote className="bg-terracotta-soft col-span-2 mt-auto rounded-2xl p-3 text-[18px] leading-snug font-bold">
                      {`«\u00a0${m.phrase}\u00a0»`}
                    </blockquote>
                  </div>
                </Bloc>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6">
        <Titre icone="imprimer" texte={T.combien.titre} />
        <ul className="mt-3 grid gap-3 min-[900px]:grid-cols-3">
          {T.combien.kits.map((k) => (
            <li key={k.titre} className="flex min-w-0 flex-col">
              <Bloc fond={k.fond as Fond} className="h-full">
                <h3 className="text-[20px] font-extrabold">{k.titre}</h3>
                <p className="text-[18px]">{k.phrase}</p>
                <ul className="mt-2">
                  {k.lignes.map(([n, quoi]) => (
                    <li key={quoi} className="flex items-baseline gap-3 text-[18px]">
                      <b className="w-14 shrink-0 text-right text-[22px] font-extrabold">{n}</b>
                      <span>{quoi}</span>
                    </li>
                  ))}
                </ul>
              </Bloc>
            </li>
          ))}
        </ul>
        <Bloc className="mt-3">
          <p className="flex items-center gap-3 text-[18px] leading-relaxed">
            <span
              aria-hidden="true"
              className="bg-mocha text-mocha-fg flex size-11 shrink-0 items-center justify-center rounded-full text-[20px] font-extrabold"
            >
              i
            </span>
            {T.combien.conseil}
          </p>
        </Bloc>
      </div>

      <div id="commander-mes-fiches" className="sb-ancre mt-6">
        <Titre icone="fiche" texte={T.commande.titre} />
        <Bloc fond="peche" className="mt-3">
          <p className="text-[18px] leading-relaxed">
            {T.commande.imprimeurAvant}
            <b>{T.commande.imprimeur}</b>
            {T.commande.imprimeurApres}
          </p>
        </Bloc>
        <ol className="mt-3 grid gap-3 min-[900px]:grid-cols-5">
          {T.commande.etapes.map(([titre, texte], i) => (
            <li
              key={titre}
              className="bg-paper border-border flex items-start gap-3 rounded-2xl border p-4 min-[900px]:flex-col"
            >
              <span
                aria-hidden="true"
                className="bg-terracotta flex size-11 shrink-0 items-center justify-center rounded-full text-white"
              >
                <Icone nom={ICONES_ETAPES[i] ?? "coche"} taille={22} />
              </span>
              <span className="min-w-0 text-[18px] leading-snug">
                <b className="block">{titre}</b>
                {texte}
              </span>
            </li>
          ))}
        </ol>

        <h3 className="mt-5 text-[20px] font-extrabold">{T.commande.options}</h3>
        <div className="mt-2 grid items-start gap-3 min-[900px]:grid-cols-2">
          {CLES_KIT.map((cle) => {
            const lien = telephone ? lienDocument(ctx, `/supports/flyer/${cle}/pdf`) : null;
            const options = { ...OPTIONS_IMPRIMEUR[cle], fichier: DOCUMENTS_KIT[cle].fichier };
            return (
              <details
                key={cle}
                data-kit-document={cle}
                className="group bg-paper border-border rounded-2xl border p-4"
              >
                <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-4 text-[20px] font-bold">
                  <Vignette
                    cle={cle}
                    flyers={flyers}
                    className={cle === "carte" ? "w-16" : "w-10"}
                  />
                  <span className="min-w-0">{DOCUMENTS_KIT[cle].nom}</span>
                  <Chevron className="text-terracotta-deep ml-auto" />
                </summary>
                <dl className="mt-2">
                  {(Object.keys(T.commande.libelles) as (keyof typeof T.commande.libelles)[]).map(
                    (k) => (
                      <div key={k} className="border-border flex flex-wrap gap-x-3 border-t py-2">
                        <dt className="text-fg-soft w-40 text-[18px]">{T.commande.libelles[k]}</dt>
                        <dd className="min-w-0 flex-1 basis-40 text-[18px] font-bold">
                          {options[k]}
                        </dd>
                      </div>
                    ),
                  )}
                </dl>
                <div className="mt-2 flex flex-wrap gap-2">
                  {cle === "carte" ? (
                    pdfCarte ? (
                      <a href={pdfCarte} className={`${BOUTON} bg-terracotta text-white`}>
                        <Icone nom="telecharger" taille={20} />
                        {T.commande.pdfCarte}
                      </a>
                    ) : null
                  ) : lien ? (
                    <>
                      <a
                        href={`${lien}?sortie=imprimeur`}
                        target="_blank"
                        rel="noopener"
                        className={`${BOUTON} bg-terracotta text-white`}
                      >
                        <Icone nom="telecharger" taille={20} />
                        {T.commande.pdfImprimeur}
                      </a>
                      <a
                        href={lien}
                        target="_blank"
                        rel="noopener"
                        className={`${BOUTON} border-terracotta text-terracotta-deep border-2`}
                      >
                        {T.commande.pdfChezMoi}
                      </a>
                    </>
                  ) : null}
                </div>
              </details>
            );
          })}
        </div>
      </div>

      <Bloc fond="vertdoux" className="mt-6">
        <h3 className="flex items-center gap-2 text-[20px] font-extrabold">
          <Icone nom="accueil" taille={22} />
          {T.chezMoi.titre}
        </h3>
        <p className="text-[18px] leading-relaxed">{T.chezMoi.phrase}</p>
      </Bloc>
    </section>
  );
}
