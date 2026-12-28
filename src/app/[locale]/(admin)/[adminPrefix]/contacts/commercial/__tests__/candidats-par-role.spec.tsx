// Candidats apporteurs : liste, fiche, saisie, pièces jointes et boîte de réception, rôle par rôle.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "editor" as string }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a1", role: h.role } }) }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT:${u}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/features/admin-inbox/reads", () => ({ markInboxRead: vi.fn() }));
vi.mock("@/features/admin-calendly/acces", () => ({
  peutInterdireReservation: () => false,
  peutVoirLesAppels: () => false,
}));
vi.mock("../_liste/ListeCandidatsApporteurs", () => ({
  ListeCandidatsApporteurs: () => <p>LISTE</p>,
}));
vi.mock("../../../submissions/_v2/SubmissionDetailContent", () => ({
  SubmissionDetailContent: () => <p>FICHE</p>,
}));
vi.mock("@/components/admin/campagnes/FormulaireContactManuel", () => ({
  FormulaireContactManuel: () => <p>SAISIE</p>,
}));
vi.mock("@/env", () => ({ env: {} }));

import Liste from "../page";
import Fiche from "../[id]/page";
import Nouveau from "../nouveau/page";

const params = Promise.resolve({ adminPrefix: "gestion", id: "x" });
const vide = Promise.resolve({});
const PAGES = [
  ["liste", () => Liste({ params, searchParams: vide })],
  ["fiche", () => Fiche({ params, searchParams: vide })],
  ["saisie", () => Nouveau({ params })],
] as const;

describe.each(["editor", "reader"])("rôle %s", (role) => {
  it.each(PAGES)("%s : refus nommé", async (_, page) => {
    h.role = role;
    const html = renderToStaticMarkup(await page());
    expect(html).toContain("Cet écran ne vous est pas ouvert");
    expect(html).not.toMatch(/LISTE|FICHE|SAISIE/);
  });
});

describe.each(["super_admin", "admin"])("rôle %s", (role) => {
  it.each(PAGES)("%s : ouverte", async (_, page) => {
    h.role = role;
    const html = renderToStaticMarkup(await page());
    expect(html).not.toContain("Cet écran ne vous est pas ouvert");
  });
});
