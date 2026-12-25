/**
 * `/fr/preferences-cookies` v2027 : corps SERVEUR. Le seul morceau client est `CookieConsentControl`, déjà servi par
 * l'ancienne page, INCHANGÉ (le mécanisme de consentement n'est pas touché : lecture, écriture, retrait).
 * Rendu seulement si `pageNouvelle("preferences-cookies", locale)`. Structure et textes : maquette
 * 47-legal-rgpd-complements. Feuilles : `legal.css` (héros, « voir aussi », partagés) + `preferences-cookies.css`.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CookieConsentControl } from "@/components/analytics/CookieConsentControl";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { buildWebPageJsonLd } from "@/lib/seo";

import {
  CHEMIN,
  CHIFFRES,
  COURRIEL,
  DATE_MAJ_ISO,
  DESCRIPTION_META,
  EN_BREF,
  LIENS_VOIR,
  NOM_PAGE,
  OUTILS,
  PUCE,
  TEXTE_CHOIX,
  TEXTE_DROITS_AVANT,
  TITRE_CHOIX,
  TITRE_H1,
  TITRE_META,
  TITRE_OUTILS,
  TITRE_SANS_ACCORD,
  TITRE_VOIR,
  TUILES,
  type Tuile,
} from "./contenu-2027";

function Illustration() {
  return (
    <svg
      className="l-ill"
      viewBox="0 0 320 280"
      width="320"
      height="280"
      role="img"
      aria-label="Illustration : un cookie et deux interrupteurs"
    >
      <path
        d="M160 28a112 112 0 1 0 112 112 48 48 0 0 1-48-48 48 48 0 0 1-48-48 16 16 0 0 1-16-16z"
        fill="var(--color-pep-safran)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <circle cx="112" cy="120" r="9" fill="var(--color-mocha)" />
      <circle cx="170" cy="168" r="9" fill="var(--color-mocha)" />
      <circle cx="118" cy="190" r="7" fill="var(--color-mocha)" />
      <circle cx="208" cy="124" r="7" fill="var(--color-mocha)" />
      <rect
        x="190"
        y="206"
        width="96"
        height="44"
        rx="22"
        fill="var(--color-paper)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
      />
      <circle cx="268" cy="228" r="15" fill="var(--color-terracotta)" />
      <rect
        x="34"
        y="226"
        width="80"
        height="36"
        rx="18"
        fill="var(--color-sand-deep)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
      />
      <circle
        cx="52"
        cy="244"
        r="12"
        fill="var(--color-paper)"
        stroke="var(--color-mocha)"
        strokeWidth="3"
      />
    </svg>
  );
}

function Picto({ nom }: { nom: Tuile["picto"] }) {
  const base = {
    width: 24,
    height: 24,
    viewBox: "0 0 24 24",
    "aria-hidden": true,
    focusable: "false",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  if (nom === "bouclier")
    return (
      <svg {...base}>
        <path d="M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z" />
        <path d="M9 12l2.2 2.2L15.5 10" />
      </svg>
    );
  if (nom === "courbe")
    return (
      <svg {...base}>
        <path d="M4 4v16h16M8 15l3.5-4.5 3 3L19 8" />
      </svg>
    );
  return (
    <svg {...base}>
      <path d="M5 21V4M5 4h12l-2 4 2 4H5" />
    </svg>
  );
}

function Segments({ texte }: { texte: ReadonlyArray<string | { code: string }> }): ReactNode {
  return texte.map((s, i) =>
    typeof s === "string" ? <span key={i}>{s}</span> : <code key={i}>{s.code}</code>,
  );
}

export function CorpsPreferencesCookies2027() {
  const pageJsonLd = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });
  return (
    <CadrePage2027 cle="preferences-cookies">
      <FeuillePage2027 cle="legal" />
      <FeuillePage2027 cle="preferences-cookies" />
      <JsonLd graphe={[pageJsonLd]} />
      <section className="l-hero" aria-labelledby="hero-heading">
        <div className="p27-in l-hero-g">
          <div className="l-hero-tx">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: NOM_PAGE, href: CHEMIN },
              ]}
            />
            <p className="l-chip">{PUCE}</p>
            <Titre id="hero-heading" niveau={1} texte={TITRE_H1} />
            <p className="l-intro" data-en-bref>
              {EN_BREF}
            </p>
            <ul className="l-chiffres">
              {CHIFFRES.map((c) => (
                <li key={c.libelle}>
                  <b>{c.valeur}</b>
                  <span>{c.libelle}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="l-vis">
            <Illustration />
          </div>
        </div>
      </section>

      <Section etiquette="t-sans-accord">
        <Titre id="t-sans-accord" niveau={2} texte={TITRE_SANS_ACCORD} />
        <ul className="x-tuiles">
          {TUILES.map((t) => (
            <li key={t.titre} className={`x-tuile x-tuile--${t.ton}`}>
              <span className="ic">
                <Picto nom={t.picto} />
              </span>
              <b>{t.titre}</b>
              <span className="d">{t.texte}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section fond="sable" etiquette="t-outils">
        <Titre id="t-outils" niveau={2} texte={TITRE_OUTILS} />
        <ul className="x-outils">
          {OUTILS.map((o) => (
            <li key={o.nom} className="x-outil">
              <span className="k">{o.etiquette}</span>
              <b>{o.nom}</b>
              <p>
                <Segments texte={o.texte} />
              </p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="choix-cookies" etiquette="t-choix">
        <Titre id="t-choix" niveau={2} texte={TITRE_CHOIX} />
        <p className="x-choix-texte">{TEXTE_CHOIX}</p>
        <div className="x-choix">
          <CookieConsentControl />
        </div>
        <p className="x-droits">
          {TEXTE_DROITS_AVANT}
          <a href={`mailto:${COURRIEL}`}>{COURRIEL}</a>.
        </p>
      </Section>

      <section className="l-voir" aria-label={TITRE_VOIR}>
        <div className="p27-in l-voir-g">
          <nav aria-label={TITRE_VOIR}>
            <p className="l-voir-t">{TITRE_VOIR}</p>
            <ul className="l-lies">
              {LIENS_VOIR.map((l) => (
                <li key={l.href}>
                  <Link href={`/fr${l.href}`} prefetch={false}>
                    {l.libelle}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </section>
    </CadrePage2027>
  );
}
