// `/fr/apporteur-affaires/video` v2027 : même contenu, mêmes îles, mêmes ancres ; seule la présentation change.
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/lp/VslVideoDiffere", () => ({
  VslVideoDiffere: ({ src }: { src: string }) => <video data-film="" src={src} />,
}));
// Le formulaire est l'île d'origine, inchangée (son texte de consentement n'appartient pas à la présentation).
vi.mock("@/components/recrutement/VslFormulaire", () => ({
  VslFormulaire: () => <div id="vsl-formulaire" data-formulaire="" />,
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import {
  VSL_ANCRE,
  VSL_ETAPES,
  VSL_HERO,
  VSL_PAS_CA,
  VSL_PATH,
  VSL_POUR_QUI,
  commissionVsl,
  faqVsl,
} from "@/content/recrutement/vsl-apporteur";

import { INTERDITS, fautesDeFeuille, feuille, texteVisible } from "../../../_v2027/essais-communs";
import { CorpsVideo2027 } from "../Corps";

const refus = async () => ({ ok: false as const, error: "unknown" as const });

function rendre(montant: string | null, film = false): string {
  return renderToStaticMarkup(
    <CorpsVideo2027
      film={film}
      sousTitres={undefined}
      transcription={[]}
      commission={commissionVsl(montant)}
      faq={faqVsl(montant, "15 %")}
      capturer={refus as never}
      completer={refus as never}
    />,
  );
}

describe("vidéo apporteurs v2027", () => {
  const html = rendre("500 €");
  const texte = texteVisible(html);

  it("porte le marqueur de la refonte, la clé et un seul h1 (la promesse d'origine)", () => {
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="apporteur-video"');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(texte).toContain(VSL_HERO.h1);
    expect(texte).toContain(VSL_HERO.h1Em);
  });

  it("chaque bouton mène au formulaire, avec son emplacement mesuré ; l'ancre existe", () => {
    const ancre = `${VSL_PATH}#${VSL_ANCRE}`;
    expect(html).toContain(`id="${VSL_ANCRE}"`);
    expect(html).toContain("data-formulaire");
    expect(html).toContain('data-cta="vsl-vsl-apporteur-v1-hero"');
    expect(html).toContain('data-cta="vsl-vsl-apporteur-v1-milieu"');
    expect(html.split(`href="${ancre}"`).length - 1).toBeGreaterThanOrEqual(2);
  });

  it("reprend les contenus de la page d'origine", () => {
    for (const t of [...VSL_POUR_QUI, ...VSL_PAS_CA, ...VSL_ETAPES.map((e) => e.titre)])
      expect(texte).toContain(t);
    for (const f of faqVsl("500 €", "15 %")) expect(texte).toContain(f.question);
  });

  it("le seul montant est celui reçu en paramètre ; sans montant, aucun chiffre en euros", () => {
    expect(texte).toContain("500 € HT");
    expect(texte.match(/\d+\s?€/g)?.every((m) => m.startsWith("500"))).toBe(true);
    expect(texteVisible(rendre(null))).not.toMatch(/€/);
  });

  it("le film n'apparaît que s'il existe ; l'emplacement du bouton suit", () => {
    expect(html).not.toContain("data-film");
    const avec = rendre("500 €", true);
    expect(avec).toContain("data-film");
    expect(avec).toContain('data-cta="vsl-vsl-apporteur-v1-sous-video"');
  });

  it("page noindex : aucun JSON-LD ; tunnel gardé", () => {
    expect(html).not.toContain("application/ld+json");
    expect(html).toContain("tunnel-facebook");
  });

  it("aucun interdit public ni mot refusé du tunnel", () => {
    for (const re of INTERDITS) expect(texte).not.toMatch(re);
  });

  it("feuille : jetons seulement, tout sous .p27", () => {
    expect(fautesDeFeuille(feuille("apporteur-video"))).toEqual([]);
  });
});
