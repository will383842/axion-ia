import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import type { FicheV2Fixture } from "@/lib/equipe/__fixtures__/camille-v2";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { fichePublique } from "@/lib/equipe";
import { ProfilCollaborateur } from "../ProfilCollaborateur";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));
vi.mock("react-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-dom")>()),
  preload: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: unknown; children?: unknown }) => (
    <a href={typeof href === "string" ? href : JSON.stringify(href)} {...(props as object)}>
      {children as never}
    </a>
  ),
}));
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));

const D = new Date("2026-11-01T10:00:00Z");
const JETON = "1a2b3c4d" + "5".repeat(24);

function membre(f: FicheV2Fixture): MembrePublic {
  return {
    slug: `${f.prenom.toLowerCase()}-${f.ville.toLowerCase()}`,
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: f.jobTitle,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: f.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: f.ville.toLowerCase(),
    afficherVille: true,
    departmentCode: f.departementCode,
    locationLabel: f.ville,
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: `/api/equipe/photo/${JETON}/256`,
    photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
    photoAlt: "x",
    photoConsentAt: D,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
  };
}

function rendre() {
  const { fiche, contenu } = ficheDepuisMembre(membre(CAMILLE_V2), {
    arriveeLe: new Date("2026-12-14T10:00:00Z"),
  });
  const publique = fichePublique(fiche);
  if (!publique) throw new Error("fiche refusée");
  return render(<ProfilCollaborateur fiche={publique} contenu={contenu} contactPage />);
}

const LEGALE = "Les collaborateurs d'Axion-IA.com exercent sous leur propre statut professionnel.";

describe("GAB-9 : contact en bas de page, barre collante, pied de fiche", () => {
  it("un bouton (haut, bas) au même href ; la barre collante du téléphone porte le même bouton", () => {
    const { container } = rendre();
    const bouton = (zone: string) =>
      container.querySelector(`a[data-cta$="${zone}-contact"]`)?.getAttribute("href");
    const haut = bouton("hero");
    expect(haut).toBe("/equipe/camille-lyon/contact");
    expect(bouton("cta")).toBe(haut);
    expect(container.querySelector('a[data-cta$="-appel"]')).toBeNull();
    // Sous 600 px, le bouton du héros reste DANS le flux (il ne recouvre plus le texte) ; la barre collante
    // « Écrire à X » n'apparaît qu'après le héros et s'efface sur le bandeau final (CSS seule).
    const barre = container.querySelector('nav[aria-label="Écrire à Camille"]');
    expect(barre).not.toBeNull();
    expect(barre?.querySelector("a")?.getAttribute("href")).toBe(haut);
    expect(container.querySelector('nav[aria-label="Contacter Axion-IA.com"]')).toBeNull();
    const css = container.querySelector("style")?.textContent ?? "";
    expect(css).not.toMatch(/\.fv4 \.hero \.actions\{position:fixed/);
  });

  it("bandeau final : « Écrire à X », encart citation de la fiche", () => {
    const { container } = rendre();
    const h2 = container.querySelector("#appel-titre");
    expect(h2?.tagName).toBe("H2");
    expect(h2?.textContent).toBe("Écrire à Camille");
    expect(container.querySelector("#appel .ch")?.textContent).toBe("Sans engagement.");
    expect(container.querySelector("#appel .ras")?.textContent).toContain(
      "Votre message arrive chez Axion-IA.com, qui vous répond.",
    );
    expect(container.querySelector("#appel .ras")?.textContent).not.toContain("visio");
    // L'encart reprend un texte de la fiche (sa région) ; sans texte, pas d'encart.
    const encart = container.querySelector("#appel blockquote.enc");
    if (encart) expect(encart.getAttribute("data-origine")).toBe("personne");
    expect(container.textContent).not.toContain("Parler de votre projet");
  });

  it("bandeau « Devenir collaborateur d'Axion-IA.com » : fond mocha, seul lien « Rejoindre l'équipe »", () => {
    const { container } = rendre();
    const bandeau = container.querySelector("#devenir-collaborateur") as HTMLElement;
    expect(bandeau.querySelector("h2")?.textContent).toBe("Devenir collaborateur d'Axion-IA.com");
    expect(bandeau.getAttribute("data-fond")).toBe("fonce");
    expect(bandeau.className).toMatch(/\bnoir\b.*\brej\b/);
    expect(bandeau.querySelector("a")?.textContent).toBe("Rejoindre l'équipe Axion-IA.com");
    expect(container.innerHTML.match(/devenir-commercial-ia/g) ?? []).toHaveLength(1);
    expect(bandeau.querySelector('a[href="/devenir-commercial-ia"]')?.className).toContain("lt");
  });

  it("liens voisins : trois liens dans le bandeau, puis le bandeau de fin avec la ligne légale", () => {
    const { container } = rendre();
    const nav = container.querySelector(
      '#devenir-collaborateur nav[aria-label="Pour aller plus loin"]',
    ) as HTMLElement;
    const liens = Array.from(nav.querySelectorAll("a")).map((a) => a.textContent);
    expect(liens[0]).toBe("Toute l'équipe");
    expect(liens.at(-1)).toBe("La Journée IA");
    expect(liens).toHaveLength(3);
    expect(nav.querySelector('a[href="/devenir-commercial-ia"]')).toBeNull();
    const pied = container.querySelector("footer.ps") as HTMLElement;
    expect(pied.textContent).toContain(LEGALE);
    // le pied vient après le bandeau
    const suivants = (
      container.querySelector("#devenir-collaborateur") as HTMLElement
    ).compareDocumentPosition(pied);
    expect(suivants & Node.DOCUMENT_POSITION_FOLLOWING).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("aucun « apporteur » dans <main>, ligne légale une fois, aucun « indépendant » ni « freelance »", () => {
    const { container } = rendre();
    const texte = container.textContent ?? "";
    expect(texte.toLowerCase()).not.toContain("apporteur");
    expect(texte.split(LEGALE)).toHaveLength(2);
    expect(texte.toLowerCase()).not.toContain("indépendant");
    expect(texte.toLowerCase()).not.toContain("freelance");
  });
});
