/**
 * Habillage 2027 des pages à lien personnel et « Écrire à » : textes de consentement inchangés, `noindex` et
 * `no-referrer`, un seul `h1`, aucun lien sur les pages à jeton, pas de second `<main>`, en-tête ni pied.
 */
import { cleanup, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { indexable } from "@/lib/equipe/__fixtures__/hub-type";

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"] } }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: ReactNode }) => (
    <a href={typeof href === "string" ? href : "/fr"}>{children}</a>
  ),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("introuvable");
  },
  redirect: () => {
    throw new Error("renvoi");
  },
}));
vi.mock("@/server/equipe/retrait/retrait", () => ({
  MESSAGE_NEUTRE_RETRAIT: "Message neutre retrait.",
  lireLienRetrait: async () => ({
    etat: "ok",
    peutRetirerPhoto: true,
    peutRetirerLinkedin: true,
  }),
}));
vi.mock("@/server/equipe/questionnaire/questionnaire", () => ({
  MESSAGE_NEUTRE: "Message neutre questionnaire.",
  lireInvitation: async () => ({ etat: "ok", invitation: { questions: [] } }),
}));
vi.mock("@/server/actions/equipe/retrait", () => ({ retirerParLienAction: vi.fn() }));
vi.mock("@/server/actions/equipe/questionnaire", () => ({ envoyerQuestionnaireAction: vi.fn() }));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/forms/TurnstileWidget", () => ({
  useTurnstileToken: () => ({ token: "", widget: null, reset: () => undefined, blocked: false }),
}));
vi.mock("@/features/unified-contact/actions-equipe", () => ({
  submitContactEquipeAction: vi.fn(),
}));
vi.mock("@/lib/seo", () => ({
  buildProductMetadata: async () => ({}),
  SITE_URL: "https://x.invalid",
}));
vi.mock("@/server/equipe/demandes/promesse", () => ({ promesseInformation: async () => false }));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  lireReperesFiche: async () => null,
  resoudreFicheEquipe: async () => ({
    type: "membre",
    membre: indexable({ slug: "camille-lyon" }),
  }),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { logoPhoto: "equipe.logo_photo" },
  interrupteurEquipeActif: async () => true,
}));
vi.mock("@/lib/equipe/repli-fiche", () => ({
  apporteurDeLaFiche: async () => "a",
  ficheApporteurSollicitable: async () => true,
  ficheEnPause: async () => false,
}));

import ContactPage, { generateMetadata } from "@/app/[locale]/equipe/[slug]/contact/page";
import QuestionnairePage, {
  metadata as metaQuestionnaire,
} from "@/app/[locale]/equipe/questionnaire/[jeton]/page";
import RetraitPage, { metadata as metaRetrait } from "@/app/[locale]/equipe/retrait/[jeton]/page";

afterEach(cleanup);

const jeton = { params: Promise.resolve({ locale: "fr", jeton: "j".repeat(43) }) };

async function rendre(page: Promise<unknown>): Promise<HTMLElement> {
  return render((await page) as ReactElement).container;
}

const texte = (c: HTMLElement) => (c.textContent ?? "").replace(/\s+/g, " ");

/** Commun aux pages à jeton : privées, un seul titre, aucun lien, pas de repère de page en double. */
function pageAJeton(c: HTMLElement) {
  expect(c.querySelectorAll("h1")).toHaveLength(1);
  expect(c.querySelectorAll("a")).toHaveLength(0);
  expect(c.querySelectorAll("main, header, footer")).toHaveLength(0);
  expect(c.querySelectorAll('input[type="checkbox"]:checked')).toHaveLength(0);
}

/** L'habillage lui-même : cadre 2027 et feuille propre à ces pages. */
function habillage(c: ParentNode) {
  expect(c.querySelector('.p27[data-refonte="2027"]')).not.toBeNull();
  expect(c.querySelector('style[data-feuille="/refonte/pages/equipe-liens.css"]')).not.toBeNull();
}

const PRIVEE = { robots: { index: false, follow: false }, referrer: "no-referrer" };

describe("questionnaire, habillage 2027", () => {
  it("privée, un seul h1, aucun lien, consentements au mot près", async () => {
    expect(metaQuestionnaire).toMatchObject(PRIVEE);
    const c = await rendre(QuestionnairePage(jeton));
    pageAJeton(c);
    habillage(c);
    for (const phrase of [
      "Une dizaine de minutes. Seul votre prénom sera affiché. Cette page remplace votre page générique : elle est relue avant sa mise en ligne, et votre photo et vos réponses ne sont publiées qu'avec votre accord.",
      "Vos accords, un par un",
      "Je souhaite apparaître sur la carte (l'équipe décide de l'afficher ou non).",
      "Je certifie l'exactitude des informations fournies et j'en assume la responsabilité.",
    ]) {
      expect(texte(c)).toContain(phrase);
    }
    expect(c.querySelectorAll('input[type="checkbox"]')).toHaveLength(5);
  });
});

describe("retrait, habillage 2027", () => {
  it("privée, un seul h1, aucun lien, textes au mot près", async () => {
    expect(metaRetrait).toMatchObject(PRIVEE);
    const c = await rendre(RetraitPage(jeton));
    pageAJeton(c);
    habillage(c);
    for (const phrase of [
      "Le retrait est immédiat. Vous pouvez retirer toute la page, ou seulement votre photo ou votre lien LinkedIn.",
      "Que voulez-vous retirer ?",
      "Toute ma page web (elle disparaît du site tout de suite)",
      "Seulement ma photo (un avatar la remplace)",
      "Seulement mon lien LinkedIn",
    ]) {
      expect(texte(c)).toContain(phrase);
    }
  });
});

describe("« Écrire à », habillage 2027", () => {
  const params = Promise.resolve({ locale: "fr", slug: "camille-lyon" });

  it("noindex, un seul h1, pas de main en double, consentements au mot près", async () => {
    expect((await generateMetadata({ params })).robots).toEqual({ index: false, follow: true });
    const html = renderToStaticMarkup(await ContactPage({ params }));
    const c = document.createElement("div");
    c.innerHTML = html;
    habillage(c);
    expect(c.querySelectorAll("h1")).toHaveLength(1);
    expect(c.querySelectorAll("main")).toHaveLength(0);
    expect(c.querySelectorAll('input[type="checkbox"]:checked')).toHaveLength(0);
    expect(texte(c)).toContain(
      "J'accepte que mes données servent à traiter ce message, conformément à la politique de confidentialité. Axion-IA.com peut transmettre votre message et vos coordonnées à",
    );
    expect(texte(c)).toContain("au sujet de cette demande.");
  });
});
