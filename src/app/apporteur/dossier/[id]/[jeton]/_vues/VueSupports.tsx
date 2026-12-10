// VUE « SUPPORTS » (carte de visite) : le corps de la page, partagé entre l'espace de l'apporteur et la
// vue administrateur (lecture seule). Composant SERVEUR, sans JavaScript client, sans nouvelle feuille de style :
// dimensions fixes par `aspect-ratio`, couleurs en `style`. Le QR d'aperçu est un SVG `data:` fabriqué ici.
//
// L'aperçu n'est PAS un lien : aucun `<a href>` vers le lien court du QR. Il ne montre que le prénom, le nom complet, le
// téléphone, l'e-mail et la mention : le même modèle pur que le PDF (`modeleCarte`).

import QRCode from "qrcode";

import { urlCarte } from "@/features/apporteurs-reseau/carte-code";
import {
  type ModeleCarte,
  type IdentiteCarte,
  modeleCarte,
} from "@/features/apporteurs-reseau/carte-visite";
import type { ContexteCarte } from "@/features/apporteurs-reseau/carte-visite-donnees";
import { clePalette } from "@/features/apporteurs-reseau/carte-visite-palettes";

import { estConsole, lienDocument, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";
import { SUPPORTS_TEXTES as T } from "./textes-supports";

const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4";

/** Corps d'une ligne de la carte, en points, rapporté à la largeur de la carte (85 mm = 241 pt). */
const cqw = (pt: number): string => `${((pt / 241) * 100).toFixed(2)}cqw`;

export async function qrEnDonnees(url: string): Promise<string> {
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

const CADRE = {
  width: "min(100%, 85mm)",
  aspectRatio: "85 / 55",
  containerType: "inline-size",
} as const;

export function Recto({ m }: { m: ModeleCarte }): React.JSX.Element {
  const p = m.palette;
  return (
    <div
      data-carte="recto"
      className="relative overflow-hidden rounded-md"
      style={{ ...CADRE, background: `linear-gradient(135deg, ${p.nuit}, ${p.nuit})` }}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: `radial-gradient(circle at 80% 0%, ${p.halo}, transparent 60%)` }}
      />
      <div
        aria-hidden="true"
        className="absolute top-0 right-0 left-0"
        style={{ height: "2.4%", background: p.vif }}
      />
      <div className="absolute" style={{ left: "8%", top: "36%", right: "8%" }}>
        {m.prenomLignes.map((l, i) => (
          <p
            key={i}
            className="font-serif font-bold"
            style={{ color: "white", fontSize: cqw(m.taillePrenom), lineHeight: 1.05 }}
          >
            {l}
          </p>
        ))}
        {m.nomLignes.map((l, i) => (
          <p
            key={i}
            className="font-bold"
            style={{ color: p.solc, fontSize: cqw(m.tailleNom), lineHeight: 1.1 }}
          >
            {l}
          </p>
        ))}
        <p style={{ color: p.tendre, fontSize: cqw(7), marginTop: "1.5%" }}>{m.mention}</p>
      </div>
      <div className="absolute text-right" style={{ right: "8%", bottom: "9%", color: "white" }}>
        {m.telephone ? (
          <p className="font-bold" style={{ fontSize: cqw(8) }}>
            {m.telephone}
          </p>
        ) : null}
        {m.email.lignes.map((l, i) => (
          <p key={i} style={{ fontSize: cqw(m.email.taille) }}>
            {l}
          </p>
        ))}
      </div>
    </div>
  );
}

export function Verso({ m, qr }: { m: ModeleCarte; qr: string }): React.JSX.Element {
  const p = m.palette;
  return (
    <div
      data-carte="verso"
      className="relative overflow-hidden rounded-md"
      style={{ ...CADRE, background: `linear-gradient(135deg, ${p.fond}, ${p.tendre})` }}
    >
      <div
        aria-hidden="true"
        className="absolute top-0 right-0 left-0"
        style={{ height: "2.4%", background: p.vif }}
      />
      <div className="absolute" style={{ left: "8%", top: "14%", width: "46%" }}>
        <p
          className="font-serif font-bold"
          style={{ color: p.nuit, fontSize: cqw(11), lineHeight: 1.2 }}
        >
          {m.phrase}
        </p>
        <p className="font-bold" style={{ color: p.vif, fontSize: cqw(8), marginTop: "6%" }}>
          {m.marque}
        </p>
      </div>
      <div
        className="absolute flex flex-col items-center"
        style={{ right: "8%", top: "12%", width: "31%" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={qr}
          alt=""
          width={120}
          height={120}
          className="block w-full bg-white"
          style={{ aspectRatio: "1 / 1" }}
        />
        <p
          className="mt-1 rounded-full px-2 font-bold"
          style={{ background: p.vif, color: "white", fontSize: cqw(7) }}
        >
          {m.libelleQr}
        </p>
      </div>
    </div>
  );
}

export interface PropsVueSupports {
  readonly ctx: ContexteEspace;
  readonly identite: IdentiteCarte;
  /** Le code de carte de l'apporteur ; `null` : aucun (console) — l'espace de l'apporteur n'appelle pas la vue sans code. */
  readonly code: string | null;
  readonly contexteCarte: ContexteCarte;
  /** « f » ou « m » : celui de la fiche si elle tranche, sinon le choix de l'onglet. */
  readonly accord: "f" | "m";
}

export async function VueSupports({
  ctx,
  identite,
  code,
  contexteCarte,
  accord,
}: PropsVueSupports): Promise<React.JSX.Element> {
  const enConsole = estConsole(ctx);
  if (!code) {
    return (
      <div data-supports-sans-code="">
        <p className="mt-5 text-[18px] leading-relaxed">{T.consoleSansCode}</p>
        <p className="mt-3 text-[18px] leading-relaxed">{T.consoleSansCodeAide}</p>
      </div>
    );
  }
  const modele = modeleCarte(identite, {
    palette: clePalette(contexteCarte.pageEnLigne, contexteCarte.palette),
    accord,
    pageEnLigne: contexteCarte.pageEnLigne,
    urlQr: urlCarte(code),
  });
  const qr = await qrEnDonnees(modele.urlQr);
  const choix = contexteCarte.accordPage === "n";
  const lienPdf = (format: "recto" | "verso" | "complet"): string | null =>
    lienDocument(ctx, `/supports/carte/pdf?format=${format}&accord=${accord}&dl=1`);
  const boutons = [
    { format: "recto", texte: T.telechargerRecto, aide: null },
    { format: "verso", texte: T.telechargerVerso, aide: null },
    { format: "complet", texte: T.telechargerComplet, aide: T.completAide },
  ] as const;

  return (
    <>
      <p className="text-fg-soft mt-3 text-[18px] leading-relaxed">{T.intro}</p>
      {enConsole ? <p className="text-fg-soft mt-2 text-[18px]">{T.consoleLecture}</p> : null}

      <section className="mt-6 grid gap-5 min-[700px]:grid-cols-2" aria-label={T.apercuAlt}>
        <figure>
          <figcaption className="mb-2 text-[18px] font-bold">{T.recto}</figcaption>
          <Recto m={modele} />
        </figure>
        <figure>
          <figcaption className="mb-2 text-[18px] font-bold">{T.verso}</figcaption>
          <Verso m={modele} qr={qr} />
        </figure>
      </section>

      {choix ? (
        enConsole ? null : (
          <form method="get" className="border-border bg-paper mt-6 rounded-2xl border p-5">
            <fieldset>
              <legend className="font-serif text-[20px] font-medium">{T.accordTitre}</legend>
              <p className="text-fg-soft mt-1 text-[18px]">{T.accordAide}</p>
              {(["m", "f"] as const).map((v) => (
                <label key={v} className="mt-2 flex min-h-[48px] items-center gap-3 text-[18px]">
                  <input
                    type="radio"
                    name="accord"
                    value={v}
                    defaultChecked={accord === v}
                    className="h-5 w-5"
                  />
                  {v === "m" ? T.accordM : T.accordF}
                </label>
              ))}
            </fieldset>
            <button
              type="submit"
              className="bg-terracotta mt-3 inline-flex min-h-[48px] items-center rounded-xl px-5 text-[18px] font-bold text-white"
            >
              {T.majApercu}
            </button>
          </form>
        )
      ) : (
        <p className="text-fg-soft mt-4 text-[18px]">{T.accordVerrouille}</p>
      )}

      <section
        className="border-border bg-paper mt-6 rounded-2xl border p-5"
        aria-labelledby="telecharger-carte"
      >
        <h2 id="telecharger-carte" className="font-serif text-[22px] font-medium">
          {T.telechargerTitre}
        </h2>
        <p className="text-fg-soft mt-2 text-[18px]">{T.telechargerAide}</p>
        <ul className="mt-2">
          {boutons.map((b) => {
            const lien = lienPdf(b.format);
            return (
              <li key={b.format} className="mt-2">
                {lien ? (
                  <a href={lien} className={LIEN} data-telechargement={b.format}>
                    ↓ {b.texte}
                  </a>
                ) : (
                  <p className="text-fg-soft text-[18px]">
                    <LienInerte texte={b.texte} />
                  </p>
                )}
                {b.aide ? <p className="text-fg-soft text-[18px]">{b.aide}</p> : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-6" aria-labelledby="guide-commande">
        <h2 id="guide-commande" className="font-serif text-[22px] font-medium">
          {T.guideTitre}
        </h2>
        <p className="text-fg-soft mt-1 text-[18px]">{T.guideIntro}</p>
        <ol className="mt-2 list-decimal pl-6 text-[18px] leading-relaxed">
          {T.guideEtapes.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ol>
      </section>

      <section className="mt-6" aria-labelledby="conseils-impression">
        <h2 id="conseils-impression" className="font-serif text-[22px] font-medium">
          {T.conseilsTitre}
        </h2>
        <ul className="mt-2 list-disc pl-6 text-[18px] leading-relaxed">
          {T.conseils.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </section>

      {enConsole ? null : (
        <a href={ctx.base} className={`${LIEN} mt-8`}>
          {T.retour}
        </a>
      )}
    </>
  );
}
