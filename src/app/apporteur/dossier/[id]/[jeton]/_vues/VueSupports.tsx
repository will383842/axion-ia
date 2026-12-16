// VUE « SUPPORTS » (carte de visite) : le corps de la page, partagé entre l'espace de l'apporteur et la
// vue administrateur (lecture seule). Composant SERVEUR, sans JavaScript client, sans nouvelle feuille de style :
// dimensions fixes par `aspect-ratio`, couleurs en `style`. Le QR d'aperçu est un SVG `data:` fabriqué ici.
//
// L'aperçu n'est PAS un lien : aucun `<a href>` vers le lien court du QR. Il montre le logo, le prénom, le nom complet,
// l'initiale dans l'arche, le téléphone, l'e-mail et la mention : le même modèle pur que le PDF (`modeleCarte`).

import QRCode from "qrcode";

import { urlCarte } from "@/features/apporteurs-reseau/carte-code";
import {
  type ModeleCarte,
  type IdentiteCarte,
  modeleCarte,
} from "@/features/apporteurs-reseau/carte-visite";
import type { ContexteCarte } from "@/features/apporteurs-reseau/carte-visite-donnees";
import {
  COULEURS_FIXES_CARTE as C,
  PALETTES_CARTE,
  apparenceCarte,
} from "@/features/apporteurs-reseau/carte-visite-palettes";
import {
  PICTO_EMAIL,
  PICTO_TELEPHONE,
  TRAIT_ONDULE,
} from "@/features/apporteurs-reseau/carte-visite-pictos";

import { estConsole, lienDocument, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";
import { SUPPORTS_TEXTES as T } from "./textes-supports";

const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4";
const BOUTON_PRINCIPAL =
  "bg-terracotta-deep inline-flex min-h-[48px] max-w-full items-center rounded-xl px-5 text-[18px] font-bold text-white";
const BOUTON_SECONDAIRE =
  "border-terracotta text-terracotta-deep inline-flex min-h-[48px] max-w-full items-center rounded-xl border-2 px-5 text-[18px] font-bold";

/** Cotes de la maquette : 1 mm = 100/85 de la largeur de la carte (85 mm), 1 pt = 1/241 (85 mm = 241 pt). */
const mm = (v: number): string => `${((v * 100) / 85).toFixed(3)}cqw`;
const pt = (v: number): string => `${((v / 241) * 100).toFixed(3)}cqw`;

export async function qrEnDonnees(url: string): Promise<string> {
  const svg = await QRCode.toString(url, {
    type: "svg",
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: C.nuit, light: C.blanc },
  });
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

const CADRE = {
  // Grande et lisible : jusqu'à 460 px de large, jamais plus que l'écran (le dessin suit en unités `cqw`).
  width: "min(100%, 460px)",
  aspectRatio: "85 / 55",
  containerType: "inline-size",
} as const;

const LOGO_COULEUR = "/images/axion-ia-logo-vectoriel-couleur.svg";
const PAPIER = C.papier;

/** Trait ondulé de la maquette, étiré sur sa boîte (viewBox 100 × 12). */
function Trait({
  couleur,
  epaisseur,
  style,
}: {
  couleur: string;
  epaisseur: number;
  style: React.CSSProperties;
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 100 12"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      style={{ position: "absolute", overflow: "visible", pointerEvents: "none", ...style }}
    >
      <path
        d={TRAIT_ONDULE}
        fill="none"
        stroke={couleur}
        strokeWidth={epaisseur}
        strokeLinecap="round"
      />
    </svg>
  );
}

function PictoRond({ d, couleur }: { d: string; couleur: string }): React.JSX.Element {
  return (
    <b
      className="grid place-items-center rounded-full"
      style={{ flex: "none", width: mm(4.4), height: mm(4.4), background: couleur }}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        style={{ width: mm(2.6), height: mm(2.6), fill: PAPIER }}
      >
        <path d={d} />
      </svg>
    </b>
  );
}

export function Recto({ m }: { m: ModeleCarte }): React.JSX.Element {
  const p = m.palette;
  const abs = { position: "absolute" } as const;
  return (
    <div
      data-carte="recto"
      className="relative overflow-hidden rounded-md"
      style={{
        ...CADRE,
        fontFamily: "var(--font-sans)",
        lineHeight: 1.2,
        color: C.encre,
        background: `radial-gradient(70mm 52mm at -4% 110%, ${p.halo}, transparent 72%), radial-gradient(58mm 44mm at 104% -6%, rgba(178,63,22,.85), transparent 70%), linear-gradient(160deg, ${C.nuit} 35%, ${p.nuit})`,
      }}
    >
      {/* Trame de points : un point tous les 2 mm. */}
      <div
        aria-hidden="true"
        style={{
          ...abs,
          inset: 0,
          backgroundImage: "radial-gradient(rgba(255,255,255,.08) 0.22mm, transparent 0.38mm)",
          backgroundSize: `${mm(2)} ${mm(2)}`,
        }}
      />
      {/* Logo officiel : 25 mm, sa pastille blanche est dans le dessin. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        data-carte-logo=""
        src={LOGO_COULEUR}
        alt="Axion-IA.com"
        width={1229}
        height={521}
        loading="lazy"
        decoding="async"
        style={{ ...abs, left: mm(4.5), top: mm(4.5), width: mm(25), height: "auto" }}
      />
      {/* Arche : bord ivoire de 0,8 mm, dégradé tendre → sol, ombre portée ; l'initiale en serif italique. */}
      <div
        data-carte-arche=""
        className="grid content-start justify-items-center"
        style={{
          ...abs,
          right: mm(5),
          bottom: 0,
          width: mm(23),
          height: mm(34),
          boxSizing: "border-box",
          borderRadius: "999px 999px 0 0",
          background: `linear-gradient(170deg, ${p.tendre}, ${p.sol})`,
          border: `${mm(0.8)} solid ${PAPIER}`,
          borderBottom: 0,
          boxShadow: `0 ${mm(3)} ${mm(5)} ${mm(-2)} rgba(0,0,0,.55)`,
        }}
      >
        <span
          aria-hidden="true"
          style={{
            fontFamily: "var(--font-serif)",
            fontStyle: "italic",
            fontWeight: 400,
            fontSize: pt(46),
            lineHeight: 1,
            color: p.nuit,
            marginTop: mm(4),
          }}
        >
          {m.initiale}
        </span>
      </div>
      <i
        aria-hidden="true"
        style={{
          ...abs,
          right: mm(26.5),
          top: mm(13),
          width: mm(3.6),
          height: mm(3.6),
          borderRadius: "50%",
          background: p.sol,
        }}
      />
      <i
        aria-hidden="true"
        style={{
          ...abs,
          right: mm(3.5),
          top: mm(9),
          width: mm(6),
          height: mm(6),
          boxSizing: "border-box",
          borderRadius: "50%",
          border: `${mm(0.6)} solid ${p.clair}`,
        }}
      />
      {/* Identité : prénom 22 pt (trait ondulé dessous), nom 13 pt (9,5 pt si long). */}
      <div
        className="flex flex-col"
        style={{ ...abs, left: mm(4.5), bottom: mm(12.2), maxWidth: mm(52), color: PAPIER }}
      >
        {m.prenomLignes.map((l, i) => (
          <span
            key={i}
            className="relative font-extrabold"
            style={{ fontSize: pt(m.taillePrenom), letterSpacing: "-.045em", lineHeight: 0.95 }}
          >
            {l}
            {i === m.prenomLignes.length - 1 ? (
              <Trait
                couleur={C.corail}
                epaisseur={3.2}
                style={{ left: mm(-0.8), bottom: mm(-1.9), width: mm(10), height: mm(2.2) }}
              />
            ) : null}
          </span>
        ))}
        {m.nomLignes.map((l, i) => (
          <span
            key={i}
            className="font-extrabold"
            style={{
              color: p.solc,
              fontSize: pt(m.tailleNom),
              letterSpacing: "-.03em",
              lineHeight: 1,
              marginTop: i === 0 ? mm(2) : 0,
            }}
          >
            {l}
          </span>
        ))}
      </div>
      {/* Pilule safran inclinée de 2°, portant la mention. */}
      <p
        data-carte-bandeau=""
        className="font-bold"
        style={{
          ...abs,
          left: mm(4),
          bottom: mm(4.6),
          zIndex: 2,
          background: p.sol,
          color: C.nuit,
          fontSize: pt(8),
          lineHeight: 1.15,
          padding: `${mm(0.9)} ${mm(2.6)}`,
          borderRadius: 999,
          rotate: "-2deg",
          whiteSpace: "nowrap",
          boxShadow: `0 ${mm(1.2)} ${mm(2)} ${mm(-1)} rgba(0,0,0,.55)`,
        }}
      >
        {m.mention}
      </p>
    </div>
  );
}

export function Verso({ m, qr }: { m: ModeleCarte; qr: string }): React.JSX.Element {
  const p = m.palette;
  const abs = { position: "absolute" } as const;
  const [premier = "", ...reste] = m.phrase.split(" ");
  return (
    <div
      data-carte="verso"
      className="relative overflow-hidden rounded-md"
      style={{
        ...CADRE,
        fontFamily: "var(--font-sans)",
        lineHeight: 1.2,
        color: C.encre,
        background: p.fond,
      }}
    >
      <div
        aria-hidden="true"
        style={{
          ...abs,
          right: mm(2.5),
          bottom: 0,
          width: mm(31),
          height: mm(42),
          borderRadius: "999px 999px 0 0",
          background: p.tendre,
        }}
      />
      {/* Phrase : « Transformez » en serif italique 12,5 pt, souligné d'un trait orange. */}
      <p
        className="font-extrabold"
        style={{
          ...abs,
          left: mm(4.5),
          top: mm(4.8),
          margin: 0,
          fontSize: pt(10.5),
          letterSpacing: "-.025em",
          lineHeight: 1.1,
          maxWidth: mm(47),
        }}
      >
        <em
          style={{
            position: "relative",
            fontFamily: "var(--font-serif)",
            fontStyle: "italic",
            fontWeight: 400,
            fontSize: pt(12.5),
            letterSpacing: 0,
            color: p.vif,
          }}
        >
          {premier}
          <Trait
            couleur={C.orange}
            epaisseur={3}
            style={{ left: 0, bottom: mm(-1.3), width: "100%", height: mm(1.8) }}
          />
        </em>
        {` ${reste.join(" ")}`}
      </p>
      <ul
        className="grid"
        style={{
          ...abs,
          left: mm(4.5),
          bottom: mm(10.5),
          margin: 0,
          padding: 0,
          listStyle: "none",
          gap: mm(1.5),
          maxWidth: mm(46),
        }}
      >
        {m.telephone ? (
          <li
            className="flex items-center font-bold"
            style={{ gap: mm(1.7), fontSize: pt(9), lineHeight: 1.15 }}
          >
            <PictoRond d={PICTO_TELEPHONE} couleur={p.vif} />
            {m.telephone}
          </li>
        ) : null}
        <li
          className="flex items-center font-semibold"
          style={{ gap: mm(1.7), fontSize: pt(m.email.taille), lineHeight: 1.15 }}
        >
          <PictoRond d={PICTO_EMAIL} couleur={p.vif} />
          <span>
            {m.email.lignes.map((l, i) => (
              <span key={i} className="block">
                {l}
              </span>
            ))}
          </span>
        </li>
      </ul>
      <p
        className="font-extrabold"
        style={{
          ...abs,
          left: mm(4.5),
          bottom: mm(4.3),
          margin: 0,
          fontSize: pt(8.5),
          letterSpacing: "-.01em",
          color: C.brique,
        }}
      >
        {m.marque}
      </p>
      {/* QR : boîte blanche de 26 mm, angles de 2,5 mm, liseré de 2,2 mm, ombre teintée. */}
      <div
        style={{
          ...abs,
          right: mm(6.5),
          top: mm(8),
          width: mm(26),
          height: mm(26),
          boxSizing: "border-box",
          padding: mm(2.2),
          background: C.blanc,
          borderRadius: mm(2.5),
          boxShadow: `0 ${mm(2.5)} ${mm(4)} ${mm(-2)} color-mix(in srgb, ${p.vif} 65%, transparent)`,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="" width={120} height={120} className="block h-full w-full" />
      </div>
      <p
        className="font-extrabold"
        style={{
          ...abs,
          right: mm(6.5),
          top: mm(36.3),
          width: mm(26),
          margin: 0,
          textAlign: "center",
          background: p.vif,
          color: PAPIER,
          fontSize: pt(8),
          padding: `${mm(0.8)} ${mm(1)}`,
          borderRadius: 999,
          rotate: "-3deg",
          whiteSpace: "nowrap",
        }}
      >
        {m.libelleQr}
      </p>
    </div>
  );
}

export interface PropsVueSupports {
  readonly ctx: ContexteEspace;
  readonly identite: IdentiteCarte;
  /** Le code de carte de l'apporteur ; `null` : aucun (console) — l'espace de l'apporteur n'appelle pas la vue sans code. */
  readonly code: string | null;
  readonly contexteCarte: ContexteCarte;
  /** Le choix EXPLICITE de l'onglet (« f » ou « m »), `null` sinon : la fiche, si elle tranche, passe avant. */
  readonly accord: "f" | "m" | null;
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
  const apparence = apparenceCarte(contexteCarte, accord);
  const modele = modeleCarte(identite, {
    palette: apparence.cle,
    accord: apparence.accord,
    pageEnLigne: contexteCarte.pageEnLigne,
    urlQr: urlCarte(code),
  });
  const qr = await qrEnDonnees(modele.urlQr);
  const choix = contexteCarte.accordPage === "n";
  const lienPdf = (format: "recto" | "verso" | "complet"): string | null =>
    lienDocument(
      ctx,
      `/supports/carte/pdf?format=${format}${apparence.connu ? `&accord=${apparence.accord}` : ""}&dl=1`,
    );
  const boutons = [
    { format: "recto", texte: T.telechargerRecto },
    { format: "verso", texte: T.telechargerVerso },
    { format: "complet", texte: T.telechargerComplet },
  ] as const;

  return (
    <>
      <p className="text-fg-soft mt-3 text-[18px] leading-relaxed">{T.intro}</p>
      {enConsole ? <p className="text-fg-soft mt-2 text-[18px]">{T.consoleLecture}</p> : null}

      <section className="mt-6 grid gap-5 min-[700px]:grid-cols-2" aria-label={T.apercuAlt}>
        <figure className="min-w-0">
          <figcaption className="mb-2 text-[18px] font-bold">{T.recto}</figcaption>
          <Recto m={modele} />
        </figure>
        <figure className="min-w-0">
          <figcaption className="mb-2 text-[18px] font-bold">{T.verso}</figcaption>
          <Verso m={modele} qr={qr} />
        </figure>
      </section>

      <section className="mt-5" aria-labelledby="telecharger-carte">
        <h3 id="telecharger-carte" className="sr-only">
          {T.telechargerTitre}
        </h3>
        <ul className="flex flex-wrap gap-3">
          {boutons.map((b) => {
            const lien = lienPdf(b.format);
            return (
              <li key={b.format} className="max-w-full">
                {lien ? (
                  <a
                    href={lien}
                    className={b.format === "complet" ? BOUTON_PRINCIPAL : BOUTON_SECONDAIRE}
                    data-telechargement={b.format}
                  >
                    ↓ {b.texte}
                  </a>
                ) : (
                  <p className="text-fg-soft text-[18px]">
                    <LienInerte texte={b.texte} />
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {choix ? (
        enConsole ? null : (
          <form method="get" className="border-border bg-paper mt-6 rounded-2xl border p-5">
            <fieldset>
              <legend className="font-serif text-[20px] font-medium">{T.accordTitre}</legend>
              <p className="text-fg-soft mt-2 text-[18px]">{T.accordAide}</p>
              <div className="mt-3 grid gap-3 min-[560px]:grid-cols-2">
                {(["f", "m"] as const).map((v) => (
                  <button
                    key={v}
                    type="submit"
                    name="accord"
                    value={v}
                    aria-pressed={accord === v}
                    data-choix-accord={v}
                    className={`min-h-[64px] rounded-2xl border-2 px-5 text-[22px] font-bold ${
                      accord === v
                        ? "border-transparent text-white"
                        : "border-border text-fg bg-white"
                    }`}
                    style={
                      accord === v
                        ? {
                            background:
                              PALETTES_CARTE[v === "f" ? "collaboratrice" : "collaborateur"].vif,
                          }
                        : undefined
                    }
                  >
                    {v === "f" ? T.choixF : T.choixM}
                  </button>
                ))}
              </div>
            </fieldset>
          </form>
        )
      ) : (
        <p className="text-fg-soft mt-4 text-[18px]">{T.accordVerrouille}</p>
      )}

      <details
        className="bg-paper border-border mt-6 rounded-2xl border p-5"
        data-conseils-carte=""
      >
        <summary className="min-h-[48px] cursor-pointer text-[20px] font-bold">
          {T.conseilsReplie}
        </summary>
        <p className="text-fg-soft mt-2 text-[18px]">{T.telechargerAide}</p>
        <p className="text-fg-soft mt-2 text-[18px]">{T.completAide}</p>
        <h4 id="guide-commande" className="mt-4 font-serif text-[20px] font-medium">
          {T.guideTitre}
        </h4>
        <ol className="mt-2 list-decimal pl-6 text-[18px] leading-relaxed">
          {T.guideEtapes.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ol>
        <h4 id="conseils-impression" className="mt-4 font-serif text-[20px] font-medium">
          {T.conseilsTitre}
        </h4>
        <ul className="mt-2 list-disc pl-6 text-[18px] leading-relaxed">
          {T.conseils.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </details>

      {enConsole ? null : (
        <a href={ctx.base} className={`${LIEN} mt-8`}>
          {T.retour}
        </a>
      )}
    </>
  );
}
