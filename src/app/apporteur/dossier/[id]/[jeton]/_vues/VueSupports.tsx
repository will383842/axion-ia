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
import { COULEURS_CARTE, clePalette } from "@/features/apporteurs-reseau/carte-visite-palettes";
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

/** Corps d'une ligne de la carte, en points, rapporté à la largeur de la carte (85 mm = 241 pt). */
const cqw = (pt: number): string => `${((pt / 241) * 100).toFixed(2)}cqw`;

async function qrEnDonnees(url: string): Promise<string> {
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

const CADRE = {
  width: "min(100%, 85mm)",
  aspectRatio: "85 / 55",
  containerType: "inline-size",
} as const;

const LOGO_BLANC = "/images/axion-ia-logo-vectoriel-blanc-fond-sombre.svg";

/** Millimètres de la carte (85 mm = 100 cqw) : l'aperçu garde les proportions de la maquette à toute largeur. */
const mmq = (v: number): string => `${((v / 85) * 100).toFixed(3)}cqw`;

const IVOIRE = COULEURS_CARTE.ivoire;
const ENCRE = COULEURS_CARTE.encre;

function Picto({ d, couleur }: { d: string; couleur: string }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      style={{ width: mmq(2.6), height: mmq(2.6), flex: "none" }}
    >
      <path d={d} fill={couleur} />
    </svg>
  );
}

function Recto({ m }: { m: ModeleCarte }): React.JSX.Element {
  const p = m.palette;
  const nom = m.nomLignes.filter(Boolean);
  return (
    <div
      data-carte="recto"
      className="relative overflow-hidden"
      style={{ ...CADRE, color: COULEURS_CARTE.texte, lineHeight: 1.2 }}
    >
      {/* Fond perdu : déborde de 3 mm, rogné par la carte. */}
      <div
        aria-hidden="true"
        className="absolute"
        style={{
          inset: mmq(-3),
          background: `radial-gradient(${mmq(70)} ${mmq(52)} at -4% 110%, ${p.halo}, transparent 72%), radial-gradient(${mmq(58)} ${mmq(44)} at 104% -6%, rgba(178,63,22,.85), transparent 70%), linear-gradient(160deg, ${ENCRE} 35%, ${p.nuit})`,
        }}
      />
      {/* Trame de points. */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(rgba(255,255,255,.08) ${mmq(0.22)}, transparent ${mmq(0.38)})`,
          backgroundSize: `${mmq(2)} ${mmq(2)}`,
        }}
      />
      {/* Logo officiel, blanc, sur le fond. */}
      <div
        data-carte-logo=""
        className="absolute"
        style={{ left: mmq(4.5), top: mmq(4.5), width: mmq(25) }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={LOGO_BLANC}
          alt="Axion-IA.com"
          width={1229}
          height={521}
          loading="lazy"
          decoding="async"
          className="block h-auto w-full"
        />
      </div>
      {/* Bulles. */}
      <div
        aria-hidden="true"
        className="absolute rounded-full"
        style={{
          right: mmq(26.5),
          top: mmq(13),
          width: mmq(3.6),
          height: mmq(3.6),
          background: p.sol,
        }}
      />
      <div
        aria-hidden="true"
        className="absolute rounded-full"
        style={{
          right: mmq(3.5),
          top: mmq(9),
          width: mmq(6),
          height: mmq(6),
          border: `${mmq(0.6)} solid ${p.clair}`,
        }}
      />
      {/* Arche : de pâle à safran, bord ivoire (jamais en bas), l'initiale en serif italique. */}
      <div
        data-carte-arche=""
        className="absolute flex justify-center"
        style={{
          right: mmq(5),
          bottom: mmq(-3),
          width: mmq(23),
          height: mmq(37),
          borderRadius: "999px 999px 0 0",
          background: `linear-gradient(170deg, ${p.tendre}, ${p.sol})`,
          border: `${mmq(0.8)} solid ${IVOIRE}`,
          borderBottom: 0,
          boxShadow: `0 ${mmq(3)} ${mmq(5)} ${mmq(-2)} rgba(0,0,0,.55)`,
        }}
      >
        <span
          aria-hidden="true"
          className="font-serif italic"
          style={{ color: p.nuit, fontSize: cqw(46), lineHeight: 1, marginTop: mmq(4) }}
        >
          {m.initiale}
        </span>
      </div>
      {/* Identité : prénom serré, trait ondulé, nom. */}
      <div
        className="absolute"
        style={{ left: mmq(4.5), bottom: mmq(12.2), color: IVOIRE, maxWidth: mmq(52) }}
      >
        {m.prenomLignes.map((l, i) => (
          <p
            key={i}
            style={{
              fontWeight: 800,
              fontSize: cqw(m.taillePrenom),
              letterSpacing: "-.045em",
              lineHeight: 0.95,
            }}
          >
            {l}
          </p>
        ))}
        <svg
          viewBox="0 0 48 6"
          aria-hidden="true"
          focusable="false"
          style={{ width: mmq(10), height: "auto", display: "block", marginTop: mmq(0.8) }}
        >
          <path d={TRAIT_ONDULE} stroke={p.clair} strokeWidth="3.2" fill="none" />
        </svg>
        {nom.map((l, i) => (
          <p
            key={i}
            style={{
              fontWeight: 800,
              color: p.solc,
              fontSize: cqw(m.tailleNom),
              lineHeight: 1.1,
              marginTop: i === 0 ? mmq(2) : 0,
            }}
          >
            {l}
          </p>
        ))}
      </div>
      {/* Pilule safran inclinée portant la mention. */}
      <p
        data-carte-bandeau=""
        className="absolute"
        style={{
          left: mmq(4),
          bottom: mmq(4.6),
          background: p.sol,
          color: ENCRE,
          fontWeight: 700,
          fontSize: cqw(8),
          padding: `${mmq(0.9)} ${mmq(2.6)}`,
          transform: "rotate(-2deg)",
          borderRadius: 999,
          boxShadow: "0 .4cqw 1cqw rgba(0,0,0,.35)",
        }}
      >
        {m.mention}
      </p>
    </div>
  );
}

function Verso({ m, qr }: { m: ModeleCarte; qr: string }): React.JSX.Element {
  const p = m.palette;
  const [premier = "", ...reste] = m.phrase.split(" ");
  const rond: React.CSSProperties = {
    width: mmq(4.4),
    height: mmq(4.4),
    background: p.vif,
    flex: "none",
  };
  return (
    <div
      data-carte="verso"
      className="relative overflow-hidden"
      style={{ ...CADRE, background: p.fond, color: COULEURS_CARTE.texte, lineHeight: 1.2 }}
    >
      {/* Tache : arche pâle derrière les coordonnées. */}
      <div
        aria-hidden="true"
        className="absolute"
        style={{
          right: mmq(2.5),
          bottom: mmq(-3),
          width: mmq(31),
          height: mmq(45),
          borderRadius: "999px 999px 0 0",
          background: p.tendre,
        }}
      />
      <p
        className="absolute"
        style={{
          left: mmq(4.5),
          top: mmq(4.8),
          maxWidth: mmq(47),
          fontWeight: 800,
          fontSize: cqw(10.5),
          lineHeight: 1.25,
        }}
      >
        <span className="relative inline-block">
          <em className="font-serif" style={{ color: p.vif, fontSize: cqw(12.5), fontWeight: 400 }}>
            {premier}
          </em>
          <svg
            viewBox="0 0 48 6"
            aria-hidden="true"
            focusable="false"
            className="absolute left-0"
            style={{ bottom: mmq(-1.2), width: "100%", height: mmq(2.4) }}
            preserveAspectRatio="none"
          >
            <path
              d={TRAIT_ONDULE}
              stroke={COULEURS_CARTE.traitVerso}
              strokeWidth="1.6"
              fill="none"
            />
          </svg>
        </span>
        {` ${reste.join(" ")}`}
      </p>
      <div className="absolute" style={{ left: mmq(4.5), bottom: mmq(10.5) }}>
        {m.telephone ? (
          <p
            className="flex items-center"
            style={{ gap: mmq(1.6), fontWeight: 700, fontSize: cqw(9), marginTop: mmq(1.4) }}
          >
            <span className="flex items-center justify-center rounded-full" style={rond}>
              <Picto d={PICTO_TELEPHONE} couleur={COULEURS_CARTE.blanc} />
            </span>
            {m.telephone}
          </p>
        ) : null}
        <div className="flex items-center" style={{ gap: mmq(1.6), marginTop: mmq(1.4) }}>
          <span className="flex items-center justify-center rounded-full" style={rond}>
            <Picto d={PICTO_EMAIL} couleur={COULEURS_CARTE.blanc} />
          </span>
          <div>
            {m.email.lignes.map((l, i) => (
              <p key={i} style={{ fontWeight: 600, fontSize: cqw(m.email.taille) }}>
                {l}
              </p>
            ))}
          </div>
        </div>
      </div>
      <p
        className="absolute"
        style={{
          left: mmq(4.5),
          bottom: mmq(4.3),
          fontWeight: 800,
          fontSize: cqw(8.5),
          color: COULEURS_CARTE.marque,
        }}
      >
        {m.marque}
      </p>
      {/* QR : carte blanche arrondie, ombre teintée. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={qr}
        alt=""
        width={120}
        height={120}
        className="absolute block bg-white"
        style={{
          right: mmq(6.5),
          top: mmq(8),
          width: mmq(26),
          aspectRatio: "1 / 1",
          padding: mmq(2.2),
          boxSizing: "border-box",
          borderRadius: mmq(2.5),
          boxShadow: `0 ${mmq(1)} ${mmq(2.5)} ${p.vif}55`,
        }}
      />
      <p
        className="absolute text-center"
        style={{
          right: mmq(6.5),
          top: mmq(36.3),
          width: mmq(26),
          background: p.vif,
          color: IVOIRE,
          fontWeight: 800,
          fontSize: cqw(8),
          padding: `${mmq(0.9)} 0`,
          transform: "rotate(-3deg)",
          borderRadius: 999,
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
