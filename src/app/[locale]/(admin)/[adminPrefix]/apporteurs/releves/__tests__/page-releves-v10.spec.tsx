// DS-23 — page des relevés : éteint = rendu inchangé (instantané posé AVANT le code) ; allumé = cartes V10.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/statistiques", async (orig) => {
  const reel =
    await orig<typeof import("@/features/apporteurs-reseau/releve-mensuel/statistiques")>();
  return {
    ...reel,
    lireVueStatistiques: async () => ({
      cartes: {
        periode: "2026-11",
        apporteursSignes: 11,
        avecMouvement: 9,
        facturesHtCents: 950_000,
        viresTtcCents: 1_140_000,
        enAttenteHtCents: 420_000,
        cumulAnneeHtCents: 9_000_000,
        source: "releves",
      },
      serie: [
        {
          periode: "2026-10",
          source: "releves",
          facturesHtCents: 900_000,
          avoirsHtCents: 0,
          viresTtcCents: 1,
        },
        {
          periode: "2026-11",
          source: "releves",
          facturesHtCents: 950_000,
          avoirsHtCents: 0,
          viresTtcCents: 1,
        },
      ],
      periodes: [{ periode: "2026-11", prepares: 11, envoyes: 11, echecs: 0, ecartes: 0 }],
    }),
  };
});

import PageListe from "../page";

const ENV = "APPORTEUR_CONSOLE_V10_ENABLED";
afterEach(() => {
  delete process.env[ENV];
});
async function rendre(v10: boolean) {
  if (v10) process.env[ENV] = "true";
  else delete process.env[ENV];
  return renderToStaticMarkup(
    await PageListe({ params: Promise.resolve({ adminPrefix: "gestion" }) }),
  );
}

describe("relevés, interrupteur console éteint", () => {
  it("rendu identique à l'ancien (instantané)", async () => {
    expect(await rendre(false)).toMatchSnapshot();
  });
});

describe("relevés, interrupteur console allumé", () => {
  it("cartes V10 + série sur 12 mois + liste des périodes conservées", async () => {
    const html = await rendre(true);
    expect(html).toContain("data-cartes-releves-v10");
    expect(html).toContain("Évolution sur 12 mois");
    expect(html).toContain("/apporteurs/releves/2026-11");
    expect(html).toContain("data-barre");
  });
  it("mêmes repères que l'ancien rendu", async () => {
    const html = await rendre(true);
    for (const l of ["Apporteurs signés", "Facturé HT", "Viré TTC", "En attente HT"]) {
      expect(html).toContain(l);
    }
  });
});
