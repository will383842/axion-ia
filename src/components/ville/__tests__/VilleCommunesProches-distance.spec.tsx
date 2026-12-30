// REFONTE-476 : une commune n'est « proche » qu'à 60 km au plus ; aucune en deçà = aucun bloc.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href }: { href: string }) => href,
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { VILLES } from "@/content/villes";
import { DISTANCE_MAX_COMMUNES_KM, VilleCommunesProches } from "../VilleCommunesProches";

const distances = async (slug: string): Promise<number[]> => {
  const ville = VILLES.find((v) => v.slug === slug)!;
  const rendu = await VilleCommunesProches({ ville, isFr: true });
  if (!rendu) return [];
  return [...renderToStaticMarkup(rendu).matchAll(/>(\d+)(?:<!-- -->)? km/g)].map((m) =>
    Number(m[1]),
  );
};

describe("VilleCommunesProches : distance", () => {
  it("la limite est figée à 60 km", () => {
    expect(DISTANCE_MAX_COMMUNES_KM).toBe(60);
  });

  it("aucune commune au-delà de la limite (Rennes n'affiche plus Brest)", async () => {
    for (const slug of ["rennes", "lyon", "paris", "beziers", "antibes", "brest"])
      for (const d of await distances(slug)) expect(d, slug).toBeLessThanOrEqual(60);
    const html = await VilleCommunesProches({
      ville: VILLES.find((v) => v.slug === "rennes")!,
      isFr: true,
    });
    const rennes = html ? renderToStaticMarkup(html) : "";
    expect(rennes).not.toMatch(/211(?:<!-- -->)? km/);
    expect(await distances("lyon")).not.toHaveLength(0);
  });

  it("aucune commune à 60 km : pas de titre « Communes proches », les villes de la région", async () => {
    const ville = { ...VILLES.find((v) => v.slug === "rennes")!, geo: { lat: 0, lon: 0 } };
    const html = renderToStaticMarkup(await VilleCommunesProches({ ville, isFr: true }));
    expect(html).not.toContain("Communes proches");
    expect(html).not.toMatch(/ km/);
    expect(html).toContain("Autres villes de la région");
  });
});
