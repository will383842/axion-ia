// @vitest-environment node
// LIBELLE-DIAG : la confirmation d'un rendez-vous public (y compris non classé) ne dit aucune durée ;
// apporteur, salon, formateur et tour la gardent.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const classer = vi.fn();
vi.mock("@/server/calendly/type-rendez-vous", async (orig) => ({
  ...(await orig<typeof import("@/server/calendly/type-rendez-vous")>()),
  classerRendezVous: (...a: unknown[]) => classer(...a),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => {} }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_p: string, m: unknown) => m,
}));
vi.mock("@/server/calendly/annonces-echange-formateur", () => ({
  nosEmailsPourEchangeFormateur: async () => false,
}));
vi.mock("@/components/layout/Container", () => ({
  Container: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/booking/parcours-ui", () => ({
  TeteDeParcours: () => null,
  SortiesDeParcours: () => null,
}));
vi.mock("@/components/booking/RemonterAuMessage", () => ({ RemonterAuMessage: () => null }));

import Page from "../page";

beforeEach(() => {
  vi.stubEnv("CALENDLY_API_TOKEN", "jeton-test");
  vi.stubGlobal("fetch", async () =>
    Response.json({
      resource: {
        start_time: "2027-01-12T09:00:00.000000Z",
        end_time: "2027-01-12T09:45:00.000000Z",
        location: { type: "google_conference", join_url: "https://meet.example.invalid/x" },
      },
    }),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function rendre(type: string, rdv?: string) {
  classer.mockResolvedValue(type);
  return renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ locale: "fr" }),
      searchParams: Promise.resolve({
        e: "11111111-2222-3333-4444-555555555555",
        ...(rdv ? { rdv } : {}),
      }),
    }),
  );
}

describe("/appel/confirme : la durée", () => {
  it.each([["diagnostic"], ["echange_projet"], ["autre"]])(
    "public (%s) : aucune durée",
    async (t) => {
      const html = await rendre(t);
      expect(html).toContain("Heure de Paris");
      expect(html).not.toContain("45 minutes");
    },
  );

  it.each([
    ["apporteur", undefined],
    ["salon", undefined],
    ["tour_de_france_ia", undefined],
    ["autre", "formateur"],
    ["autre", "tour"],
  ])("%s %s : la durée reste", async (t, rdv) => {
    expect(await rendre(t, rdv)).toContain("45 minutes");
  });
});
