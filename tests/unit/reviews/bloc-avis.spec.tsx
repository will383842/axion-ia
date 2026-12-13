// @vitest-environment node
// Lot L3 — le bloc d'avis d'une page : seuil de 3, 3 cartes au plus, sans balisage, sans moyenne.
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  unAvis,
  avisNonPublies,
  type FauxAvis,
} from "@/app/[locale]/avis/__tests__/faux-prisma-avis";

const h = vi.hoisted(() => ({ base: { avis: [] as unknown[] }, bouton: { actif: true } }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock("@/lib/prisma", async () => {
  const { fauxCustomerReview: faux, fauxSiteSetting } =
    await import("@/app/[locale]/avis/__tests__/faux-prisma-avis");
  return {
    prisma: {
      customerReview: faux(h.base as { avis: FauxAvis[] }),
      siteSetting: fauxSiteSetting(h.bouton),
    },
  };
});
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: ReactNode }) => (
    <a href={typeof href === "string" ? href : JSON.stringify(href)}>{children}</a>
  ),
}));
vi.mock("@/components/layout/Section", () => ({
  Section: ({ children }: { children?: ReactNode }) => <section>{children}</section>,
}));
vi.mock("next/image", () => ({ default: () => null }));

import { BlocAvis } from "@/components/reviews/BlocAvis";
import { PORTEES, porteeVille } from "@/lib/reviews/portees";
import { __viderCacheAvisPublies } from "@/server/reviews/presence";
import { viderCacheInterrupteur } from "@/server/reviews/interrupteur";

function poser(avis: FauxAvis[]) {
  h.base.avis = avis;
  h.bouton.actif = true;
  __viderCacheAvisPublies();
  viderCacheInterrupteur();
}
const n = (k: number, p: Partial<FauxAvis>) => Array.from({ length: k }, () => unAvis(p));
const rendre = async (portee: Parameters<typeof BlocAvis>[0]["portee"]) => {
  const el = await BlocAvis({ portee });
  return el ? renderToStaticMarkup(el) : null;
};

beforeEach(() => {
  process.env["DATABASE_URL"] = "postgresql://test:test@localhost:5432/test";
  poser([]);
});

describe("seuil de 3", () => {
  it("2 avis → aucun bloc", async () => {
    poser(n(2, {}));
    expect(await rendre(PORTEES.accueil)).toBeNull();
  });
  it("3 avis → un bloc avec un h2 et une liste", async () => {
    poser(n(3, {}));
    const html = (await rendre(PORTEES.accueil))!;
    expect(html).toContain("<h2");
    expect(html).toContain("<ul");
    expect(html.match(/<article/g)).toHaveLength(3);
  });
  it("au plus 3 cartes, même avec 6 avis", async () => {
    poser(n(6, {}));
    expect((await rendre(PORTEES.accueil))!.match(/<article/g)).toHaveLength(3);
  });
  it("bouton général éteint + 10 avis → aucun bloc", async () => {
    poser(n(10, {}));
    h.bouton.actif = false;
    __viderCacheAvisPublies();
    viderCacheInterrupteur();
    expect(await rendre(PORTEES.accueil)).toBeNull();
  });
  it("les avis non publiés ne comptent pas", async () => {
    poser([...n(2, {}), ...avisNonPublies()]);
    expect(await rendre(PORTEES.accueil)).toBeNull();
  });
});

describe("portées", () => {
  it("Journée IA : seulement les avis de la Journée IA", async () => {
    poser([...n(2, { offre: "journee_ia" }), ...n(5, { offre: "audit" })]);
    expect(await rendre(PORTEES["journee-ia"])).toBeNull();
    poser([...n(3, { offre: "journee_ia" }), ...n(5, { offre: "audit" })]);
    expect(await rendre(PORTEES["journee-ia"])).not.toBeNull();
  });
  it("la transformation s'affiche sur la mise en place", async () => {
    poser([...n(1, { offre: "implementation" }), ...n(2, { offre: "transformation" })]);
    expect(await rendre(PORTEES.implementation)).not.toBeNull();
    // et pas sur la page formation
    expect(await rendre(PORTEES.formations)).toBeNull();
  });
  it("un avis ancien (sans offre, ligne de service) compte pour sa prestation", async () => {
    poser(n(3, { offre: null, serviceLine: "audits" }));
    expect(await rendre(PORTEES.audit)).not.toBeNull();
  });
  it("ville < 3 et département ≥ 3 → bloc titré « Avis de clients du département »", async () => {
    poser([
      ...n(1, { citySlug: "lyon", departmentCode: "69" }),
      ...n(2, { citySlug: "villeurbanne", departmentCode: "69" }),
    ]);
    const html = (await rendre(porteeVille("lyon", "69")))!;
    expect(html).toContain("Avis de clients du département");
  });
  it("ville < 3 sans repli possible → rien", async () => {
    poser(n(2, { citySlug: "lyon", departmentCode: "69" }));
    expect(await rendre(porteeVille("lyon", "69"))).toBeNull();
    expect(await rendre(porteeVille("lyon"))).toBeNull();
  });
});

describe("contenu du bloc", () => {
  it("aucun JSON-LD, aucune note moyenne", async () => {
    poser(n(5, { rating: 4 }));
    const html = (await rendre(PORTEES.accueil))!;
    expect(html).not.toContain("application/ld+json");
    expect(html).not.toMatch(/avis clients\b.*sur 5|moyenne|\/ 5/i);
  });
  it("lien vers « Comment nous contrôlons les avis »", async () => {
    poser(n(3, {}));
    expect(await rendre(PORTEES.accueil)).toContain("Comment nous contrôlons les avis");
  });
  it("la réponse d'Axion-IA apparaît sur la carte (M03)", async () => {
    poser([...n(2, {}), unAvis({ replyBody: "Merci pour ce retour détaillé." })]);
    expect(await rendre(PORTEES.accueil)).toContain("Merci pour ce retour détaillé.");
  });
  it("lien vers la facette quand la portée est une seule prestation", async () => {
    poser(n(3, { offre: "journee_ia" }));
    expect(await rendre(PORTEES["journee-ia"])).toContain("journee-ia");
  });
});
