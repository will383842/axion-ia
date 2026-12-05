// Lot 6 — journal des autofactures : lien de retour, libellé du total, exports cachés sans le droit.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "super_admin" as string }));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/apporteurs-reseau/journal-autofactures", () => ({
  lireJournal: async () => ({ lignes: [], trous: [] }),
}));

import PageJournal from "../journal/page";

async function rendre(role: string) {
  h.role = role;
  return renderToStaticMarkup(
    await PageJournal({
      params: Promise.resolve({ adminPrefix: "admin-x" }),
      searchParams: Promise.resolve({ du: "2026-01-01", au: "2026-12-04" }),
    }),
  );
}

describe("journal des autofactures", () => {
  it("rôle avec le droit : exports CSV et FEC, lien de retour, libellé du total", async () => {
    const html = await rendre("super_admin");
    expect(html).toContain("← Commissions");
    expect(html).toMatch(/href="[^"]*\/apporteurs\/commissions"/);
    expect(html).toMatch(/format=csv/);
    expect(html).toMatch(/format=fec/);
    expect(html).toContain("Total net (autofactures moins avoirs)");
    expect(html).not.toContain("Total net des avoirs");
  });

  it("rôle secretaire : aucun lien d'export", async () => {
    const html = await rendre("secretaire");
    expect(html).not.toMatch(/format=csv|format=fec/);
    expect(html).toContain("← Commissions");
  });
});
