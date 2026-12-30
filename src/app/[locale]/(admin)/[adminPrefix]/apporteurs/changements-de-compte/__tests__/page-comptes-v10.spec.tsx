// DS-23 — liste « Comptes bancaires » : éteint = rendu inchangé (instantané posé AVANT le code) ; allumé = V10.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "super_admin" as string }));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/features/apporteurs-reseau/requetes-changements-iban", () => ({
  etatConsole: () => ({ secretAbsent: false, interrupteurAllume: true }),
  listerDemandesConsole: async () => [
    {
      id: "d1",
      apporteurId: "a1",
      statut: "a_confirmer",
      fin4: "1234",
      ancienFin4: null,
      origine: "apporteur",
      demandeeAt: new Date("2026-12-03T10:00:00Z"),
      confirmeeAt: null,
      decidable: true,
      motifRefus: null,
    },
    {
      id: "d2",
      apporteurId: "a2",
      statut: "validee",
      fin4: "9876",
      ancienFin4: "1111",
      origine: "apporteur",
      demandeeAt: new Date("2026-11-20T10:00:00Z"),
      confirmeeAt: null,
      decidable: false,
      motifRefus: null,
    },
  ],
}));

vi.mock("@/features/apporteurs-reseau/noms-des-demandes", () => ({
  lireNomsDesDemandes: async () => new Map([["a1", "Nora Inventée"]]),
}));
vi.mock("@/server/auth/habilitations", () => ({
  peutOuvrirDossierApporteur: (role: string) => role === "super_admin",
}));

import Page from "../page";

const ENV = "APPORTEUR_CONSOLE_V10_ENABLED";
afterEach(() => {
  delete process.env[ENV];
});
async function rendre(v10: boolean) {
  if (v10) process.env[ENV] = "true";
  else delete process.env[ENV];
  return renderToStaticMarkup(await Page({ params: Promise.resolve({ adminPrefix: "gestion" }) }));
}

describe("comptes bancaires, interrupteur console éteint", () => {
  it("rendu identique à l'ancien (instantané)", async () => {
    expect(await rendre(false)).toMatchSnapshot();
  });
});

describe("comptes bancaires, interrupteur console allumé", () => {
  it("le nom n'apparaît que pour un rôle qui ouvre les dossiers", async () => {
    expect(await rendre(true)).toContain("Nora Inventée");
    h.role = "reader";
    expect(await rendre(true)).not.toContain("Nora Inventée");
    h.role = "super_admin";
    expect(await rendre(false)).not.toContain("Nora Inventée");
  });

  it("mêmes demandes, mêmes liens, mêmes états", async () => {
    const eteint = await rendre(false);
    const allume = await rendre(true);
    for (const id of ["d1", "d2"]) {
      expect(allume).toContain(`/changements-de-compte/${id}`);
      expect(eteint).toContain(`/changements-de-compte/${id}`);
    }
    expect(allume).toContain("Validée");
    expect(allume).toContain("À décider");
    expect(allume).toContain("Reprise des empreintes");
    expect(allume).not.toMatch(/FR\d{2}\s?\d/);
  });

  it("chaque ligne du tableau mène à sa demande par un vrai lien (clavier compris), sans donnée de plus", async () => {
    const allume = await rendre(true);
    const lignes = allume.match(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*<\/tr>/g) ?? [];
    const corps = lignes.filter((l) => l.includes("<td"));
    expect(corps.length).toBeGreaterThanOrEqual(2);
    for (const l of corps) {
      expect(l).toMatch(/<a [^>]*href="[^"]*\/changements-de-compte\/d\d"/);
      expect(l).toContain("relative");
    }
  });
});
