/** Plans récurrents : un brouillon sans TTC est proposé à l'émission en HT + TVA. */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PlanItem } from "@/components/admin/qualiopi/PlansRecurrentsPanel";

vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("@/server/qualiopi/config/flag", () => ({ isFacturationHubEnabled: () => true }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: () => Promise.resolve({ autorise: true, role: "admin" }),
}));
vi.mock("@/server/qualiopi/crm/clients", () => ({ listClients: () => Promise.resolve([]) }));
vi.mock("@/components/admin/qualiopi/PlansRecurrentsPanel", () => ({
  PlansRecurrentsPanel: ({ plans }: { plans: PlanItem[] }) => (
    <span>
      {plans.flatMap((p) => p.brouillons.map((b) => `${b.numero}=${b.montantTtcCents};`))}
    </span>
  ),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    planRecurrent: {
      findMany: () =>
        Promise.resolve([
          {
            id: "p1",
            activite: "audit",
            statut: "actif",
            periodiciteMois: 3,
            prochaineGenerationAt: new Date("2030-01-01T00:00:00Z"),
            finAt: null,
            nbMaxFactures: null,
            proposeAt: null,
            valideAt: null,
            client: null,
            factures: [
              {
                id: "f1",
                numero: "AXI-FAC-TEST-1",
                statut: "brouillon",
                montantHtCents: 100_000,
                montantTvaCents: 20_000,
                montantTtcCents: null,
              },
            ],
          },
        ]),
    },
  },
}));

import QualiopiPlansRecurrentsPage from "../plans/page";

afterEach(cleanup);

describe("plans récurrents, brouillon sans TTC", () => {
  it("montant du brouillon en HT + TVA", async () => {
    const { container } = render(
      await QualiopiPlansRecurrentsPage({
        params: Promise.resolve({ locale: "fr", adminPrefix: "adm" }),
      }),
    );
    expect(container.textContent).toContain("AXI-FAC-TEST-1=120000;");
  });
});
