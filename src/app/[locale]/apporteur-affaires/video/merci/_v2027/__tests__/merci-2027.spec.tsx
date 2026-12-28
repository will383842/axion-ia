// `/fr/apporteur-affaires/video/merci` v2027 : le billet de rendez-vous. Aucune logique ici : des valeurs reçues.
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/booking/CalendlyInlineWidget", () => ({
  CalendlyInlineWidget: (p: {
    calendlyUrl: string;
    utmContent: string;
    parametresDuChoix: string;
    reservationDirecte?: boolean;
  }) => (
    <div
      data-calendrier={p.calendlyUrl}
      data-utm={p.utmContent}
      data-parametres={p.parametresDuChoix}
      data-directe={String(p.reservationDirecte)}
    />
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/recrutement/VslMerciMesure", () => ({ VslMerciMesure: () => null }));

import { VSL_MERCI } from "@/content/recrutement/vsl-apporteur";

import {
  INTERDITS,
  fautesDeFeuille,
  feuille,
  texteVisible,
} from "../../../../_v2027/essais-communs";
import { CorpsMerci2027, type PropsCorpsMerci2027 } from "../Corps";

const BASE: PropsCorpsMerci2027 = {
  locale: "fr",
  dejaConnue: false,
  hrefCreneau: "/fr/appel/apporteur?depuis=vsl-apporteur",
  catalogueUrl: "https://axion-ia.com/fr/formations",
  calendrier: null,
};

const rendre = (p: Partial<PropsCorpsMerci2027> = {}) =>
  renderToStaticMarkup(<CorpsMerci2027 {...BASE} {...p} />);

describe("merci vidéo apporteurs v2027", () => {
  const html = rendre();
  const texte = texteVisible(html);

  it("porte le marqueur de la refonte, la clé et un seul h1", () => {
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="apporteur-video-merci"');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(texte).toContain(VSL_MERCI.title);
  });

  it("sans calendrier : UN bouton vers la page de réservation du site, jamais calendly.com", () => {
    expect(html.match(/data-cta="vsl-merci-creneau"/g)).toHaveLength(1);
    expect(html).toContain('href="/fr/appel/apporteur?depuis=vsl-apporteur"');
    expect(html).not.toContain("calendly.com");
    expect(html).not.toContain("data-calendrier");
  });

  it("avec calendrier : le même composant reçoit les valeurs calculées par la page", () => {
    const avec = rendre({
      calendrier: {
        url: "https://exemple.test/c",
        utmContent: "apporteur:vsl",
        parametres: "a=1",
        suivi: {},
      },
    });
    expect(avec).toContain('data-calendrier="https://exemple.test/c"');
    expect(avec).toContain('data-utm="apporteur:vsl"');
    expect(avec).toContain('data-parametres="a=1"');
    expect(avec).toContain('data-directe="true"');
    expect(avec).toContain("avm-hero--cal");
  });

  it("personne déjà connue : aucun e-mail promis", () => {
    expect(texte).toContain(VSL_MERCI.email);
    const connue = texteVisible(rendre({ dejaConnue: true }));
    expect(connue).not.toContain(VSL_MERCI.email);
    expect(connue).toContain(VSL_MERCI.texteDejaConnu);
  });

  it("le kit garde son lien et sa mesure ; aucun JSON-LD ; tunnel gardé", () => {
    expect(html).toContain('data-cta="vsl-merci-catalogue"');
    expect(html).toContain('href="https://axion-ia.com/fr/formations"');
    expect(html).not.toContain("application/ld+json");
    expect(html).toContain("tunnel-facebook");
  });

  it("aucun interdit public, aucun téléphone", () => {
    for (const re of INTERDITS) expect(texte).not.toMatch(re);
    expect(texte).not.toMatch(/0\d(\s?\d{2}){4}/);
  });

  it("feuille : jetons seulement, tout sous .p27", () => {
    expect(fautesDeFeuille(feuille("apporteur-video-merci"))).toEqual([]);
  });
});
