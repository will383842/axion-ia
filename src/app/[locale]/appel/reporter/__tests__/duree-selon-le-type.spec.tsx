// @vitest-environment node
// LIBELLE-DIAG : le report ne retire la durée que pour les rendez-vous publics.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ligne = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { calendlyEvent: { findUnique: async () => ligne() } },
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => {} }));
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => false }));
vi.mock("@/server/calendly/liens-rendez-vous", async (orig) => ({
  ...(await orig<typeof import("@/server/calendly/liens-rendez-vous")>()),
  lireLeLien: async () => ({ ok: true, rendezVousId: "r" }),
}));
vi.mock("@/server/calendly/availability", () => ({
  fetchAvailableSlots: async () => ({ ok: true, days: [], dureeMinutes: 45 }),
}));
vi.mock("@/server/calendly/choix-rendez-vous", async (orig) => ({
  ...(await orig<typeof import("@/server/calendly/choix-rendez-vous")>()),
  urlDeReprogrammation: async () => "https://calendly.com/axion/x",
}));
vi.mock("@/components/booking/CalendlySlotPicker", () => ({
  CalendlySlotPicker: ({ dureeMinutes }: { dureeMinutes?: number }) => (
    <p>duree:{dureeMinutes ?? "aucune"}</p>
  ),
}));
vi.mock("@/components/layout/Container", () => ({
  Container: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/booking/parcours-ui", () => ({
  TeteDeParcours: () => null,
  SortiesDeParcours: () => null,
}));

import Page from "../page";

beforeEach(() => ligne.mockReset());

async function rendre(typeRendezVous: string | null, eventTypeName: string | null) {
  ligne.mockReturnValue({
    id: "r",
    startTime: new Date("2027-01-12T09:00:00Z"),
    status: "scheduled",
    location: "https://meet.example.invalid/x",
    rawPayload: {},
    eventTypeUri: null,
    typeRendezVous,
    eventTypeName,
    rescheduleUrl: null,
  });
  return renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ locale: "fr" }),
      searchParams: Promise.resolve({ t: "jeton" }),
    }),
  );
}

describe("/appel/reporter : la durée", () => {
  it.each([
    ["diagnostic", "Premier échange"],
    ["echange_projet", "Échange projet"],
    ["autre", "Premier contact"],
    [null, null],
  ])("public (%s) : aucune durée", async (t, nom) => {
    expect(await rendre(t, nom)).toContain("duree:aucune");
  });

  it.each([
    ["apporteur", "Échange apporteur d'affaires"],
    ["salon", "Rencontre au salon GOFAB"],
    ["autre", "Échange formateur indépendant"],
    ["tour_de_france_ia", "Tour France IA"],
    ["autre", "Tour France IA"],
  ])("%s (%s) : la durée reste", async (t, nom) => {
    expect(await rendre(t, nom)).toContain("duree:45");
  });
});
