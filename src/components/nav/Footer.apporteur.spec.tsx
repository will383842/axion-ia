/**
 * Pied de page — le réseau de collaborateurs (ex-« apporteurs d'affaires »).
 *
 * 🔴 POURQUOI. Un apporteur d'affaires n'est ni embauché ni recruté : c'est un indépendant qui recommande. Le
 * ranger parmi les emplois, sur TOUTES les pages du site, contredisait le contrat (aucun lien de subordination)
 * (décision Will 2026-09-19, B5). Depuis le 09/12/2026 (maquette v5, décision de Williams), le mot « apporteur »
 * disparaît des libellés : « Devenir collaborateur Axion-IA.com » et « Espace collaborateur » — mêmes adresses.
 *
 * On rend le pied et on lit ses liens : les sous-composants (réseaux, bouton des cookies) n'ont rien à faire ici.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

let langue = "fr";
vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(async () => langue),
  getTranslations: vi.fn(async () => (k: string) => k),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    prefetch: _prefetch,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    prefetch?: boolean;
    [k: string]: unknown;
  }) => (
    <a href={`/${langue}${href === "/" ? "" : href}`} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    prefetch: _prefetch,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    prefetch?: boolean;
    [k: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} />
  ),
}));
vi.mock("@/components/analytics/CookieConsent", () => ({ resetAnalyticsConsent: vi.fn() }));
vi.mock("@/content/preuves-sociales", () => ({ CAS_CONCRETS_AFFICHES: false }));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: vi.fn(async () => false) }));

import { Footer } from "./Footer";

const CIBLE = "/devenir-commercial-ia";
const RETROUVER = "/apporteur/dossier/retrouver";

async function rendre(l: "fr" | "en"): Promise<Document> {
  langue = l;
  return new DOMParser().parseFromString(renderToStaticMarkup(await Footer()), "text/html");
}

/** Le groupe du pied qui porte ce titre. */
const groupe = (doc: Document, titre: string): Element | undefined =>
  [...doc.querySelectorAll(".pd-grp")].find(
    (g) => g.querySelector(".pd-grp-t")?.textContent?.trim() === titre,
  );

describe("pied de page — le réseau de collaborateurs n'est pas rangé parmi les emplois", () => {
  it("/devenir-commercial-ia apparaît UNE seule fois, dans « Nous rejoindre »", async () => {
    const doc = await rendre("fr");
    // TÉMOIN — les quatre groupes sont bien lus : un parcours qui ne trouverait rien verdirait sur l'absence.
    expect([...doc.querySelectorAll(".pd-grp-t")].map((t) => t.textContent?.trim())).toEqual([
      "Prestations",
      "Ressources",
      "Qui sommes-nous",
      "Nous rejoindre",
    ]);
    const tous = [...doc.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    expect(tous.filter((h) => h === `/fr${CIBLE}`)).toHaveLength(1);
    const rejoindre = groupe(doc, "Nous rejoindre")!;
    expect(
      rejoindre.querySelector(`a[href='/fr${CIBLE}']`)?.textContent?.replace(/\s+/g, " ").trim(),
    ).toBe("Devenir collaborateur Axion-IA.com");
  });

  it("le mot « apporteur » n'apparaît dans aucun libellé visible ni accessible", async () => {
    const doc = await rendre("fr");
    const textes = [
      doc.body.textContent ?? "",
      ...[...doc.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label") ?? ""),
    ].join(" ");
    expect(textes).not.toMatch(/apporteur/i);
  });

  it("« Nous rejoindre » : les offres d'emploi (seul emploi salarié) puis les deux espaces", async () => {
    const doc = await rendre("fr");
    const liens = [...groupe(doc, "Nous rejoindre")!.querySelectorAll("a")].map((a) =>
      a.getAttribute("href"),
    );
    expect(liens).toEqual([`/fr${CIBLE}`, "/fr/carrieres", "/fr/espace-formateur", RETROUVER]);
  });

  it("libellé anglais : « Become an Axion-IA.com partner »", async () => {
    const doc = await rendre("en");
    const rejoindre = groupe(doc, "Join us")!;
    expect(rejoindre.querySelector(`a[href='/en${CIBLE}']`)?.textContent).toBe(
      "Become an Axion-IA.com partner",
    );
  });
});

describe("pied de page — le collaborateur retrouve son espace (2026-10-10)", () => {
  it("en français, le lien mène à « Retrouver mon espace », hors routage localisé, en nofollow", async () => {
    const doc = await rendre("fr");
    const a = doc.querySelector(`a[href='${RETROUVER}']`);
    expect(a).not.toBeNull();
    expect(a?.getAttribute("rel")).toBe("nofollow");
    expect(a?.getAttribute("aria-label")).toBe("Espace collaborateur, connexion");
  });

  it("en anglais, le lien n'apparaît pas (l'espace n'existe pas en anglais)", async () => {
    const doc = await rendre("en");
    expect(doc.querySelector(`a[href='${RETROUVER}']`)).toBeNull();
  });
});
