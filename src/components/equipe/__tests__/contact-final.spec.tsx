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
  const { fiche, contenu } = ficheDepuisMembre(membre(CAMILLE_V2), { anneeArrivee: 2026 });
  const publique = fichePublique(fiche);
  if (!publique) throw new Error("fiche refusée");
  return render(<ProfilCollaborateur fiche={publique} contenu={contenu} />);
}

const LEGALE = "Les collaborateurs d'Axion-IA.com exercent sous leur propre statut professionnel.";

describe("GAB-9 : contact en bas de page, barre collante, pied de fiche", () => {
  it("trois paires de boutons (haut, bas, barre) aux mêmes href", () => {
    const { container } = rendre();
    const paire = (zone: string) => [
      container.querySelector(`a[data-cta$="${zone}-contact"]`)?.getAttribute("href"),
      container.querySelector(`a[data-cta$="${zone}-appel"]`)?.getAttribute("href"),
    ];
    const haut = paire("hero");
    expect(haut[0]).toBeTruthy();
    expect(haut[1]).toBeTruthy();
    expect(paire("cta")).toEqual(haut);
    expect(paire("barre")).toEqual(haut);
    expect(container.querySelector('a[data-cta*="-barre-"]')?.getAttribute("data-cta")).toMatch(
      /^equipe-[a-z0-9-]+-barre-/,
    );
  });

  it("bandeau final : H2 et texte exacts", () => {
    const { container } = rendre();
    const h2 = container.querySelector("#appel-titre");
    expect(h2?.tagName).toBe("H2");
    expect(h2?.textContent).toBe("Parler de votre projet avec Axion-IA.com");
    expect(container.querySelector("#appel p")?.textContent).toBe(
      "Sans engagement. Axion-IA.com vous répond et organise la suite.",
    );
  });

  it("barre : nav au libellé exact, fixe, sous 768 px seulement, cibles de 48 px, sans JS", () => {
    const { container } = rendre();
    const nav = container.querySelector('nav[aria-label="Contacter Axion-IA.com"]');
    expect(nav).not.toBeNull();
    const c = nav?.className ?? "";
    expect(c).toContain("fixed");
    expect(c).toContain("bottom-0");
    expect(c).toContain("md:hidden");
    const liens = nav?.querySelectorAll("a") ?? [];
    expect(liens).toHaveLength(2);
    liens.forEach((a) => expect(a.className).toContain("min-h-12"));
    expect(container.querySelectorAll("button, script")).toHaveLength(0);
    // espace réservé : aucun contenu caché derrière la barre
    expect(container.querySelector("[data-barre-espace]")?.className).toContain("md:hidden");
  });

  it("pied : trois liens puis le lien discret, une seule occurrence de devenir-commercial-ia", () => {
    const { container } = rendre();
    const pied = container.querySelector('nav[aria-label="Pour aller plus loin"]') as HTMLElement;
    const liens = Array.from(pied.querySelectorAll("a")).map((a) => a.textContent);
    expect(liens.slice(0, 2)).toEqual(["Toute l'équipe", "La Journée IA"]);
    expect(liens[liens.length - 1]).toBe("Rejoindre le réseau Axion-IA.com");
    expect(container.innerHTML.match(/devenir-commercial-ia/g) ?? []).toHaveLength(1);
    const discret = pied.querySelector('a[href="/devenir-commercial-ia"]');
    expect(discret?.className).toContain("underline");
    expect(discret?.className).toContain("text-sm");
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
