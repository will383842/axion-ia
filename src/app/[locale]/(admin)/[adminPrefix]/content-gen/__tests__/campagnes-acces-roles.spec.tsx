// @vitest-environment jsdom
// Rôles sans droit sur les campagnes : un message, aucune lecture gardée, aucun geste.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());
const listCampaigns = vi.hoisted(() => vi.fn());
const lireCampagnesDuMois = vi.hoisted(() => vi.fn());

vi.mock("@/auth", () => ({ auth }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/actions/content-gen/coverage", () => ({ listCampaigns }));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  lireCalendrier: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/features/console-contenus/calendrier/lire-campagnes-mois", () => ({
  lireCampagnesDuMois,
}));
vi.mock("@/features/console-contenus/calendrier/Mois", () => ({
  Mois: () => null,
  moisDemande: () => "2026-12",
}));
vi.mock("@/features/console-contenus/calendrier/campagnes-mois.css", () => ({}));
vi.mock("@/features/console-contenus/campagnes/campagnes.css", () => ({}));
vi.mock("@/features/console-contenus/campagnes/titres.css", () => ({}));
vi.mock("@/app/[locale]/(admin)/[adminPrefix]/content-gen/coverage/_v2/CoverageListV2", () => ({
  CoverageListV2: () => <p>liste des campagnes</p>,
}));
vi.mock(
  "@/app/[locale]/(admin)/[adminPrefix]/content-gen/campaigns/new/_v2/CampaignWizardV2",
  () => ({
    CampaignWizardV2: () => <p>assistant ouvert</p>,
  }),
);

import { requireAdmin } from "@/server/actions/content-gen/_auth";
import PageAssistant from "@/app/[locale]/(admin)/[adminPrefix]/content-gen/campaigns/new/page";
import PageCouverture from "@/app/[locale]/(admin)/[adminPrefix]/content-gen/coverage/page";
import PageCalendrier from "@/app/[locale]/(console-contenus)/[adminPrefix]/contenus/calendrier/page";
import PageCampagnes from "@/app/[locale]/(console-contenus)/[adminPrefix]/contenus/campagnes/page";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";

const SANS_DROIT = ["reader", "secretaire", "responsable_qualite"];
const AVEC_DROIT = ["super_admin", "admin", "editor"];
const MESSAGE = "Votre accès ne permet pas de voir les campagnes.";
const params = Promise.resolve({ locale: "fr", adminPrefix: "pfx" });

const session = (role: string) => ({ user: { id: "u1", email: "a@b.test", role } });

beforeEach(() => {
  listCampaigns.mockImplementation(async () => {
    const role = ((await auth()) as ReturnType<typeof session>).user.role;
    if (!AVEC_DROIT.includes(role)) throw new Error("forbidden");
    return { rows: [] };
  });
  lireCampagnesDuMois.mockResolvedValue({
    aujourdhui: "2026-12-20",
    enCours: [],
    programmees: [],
    enPause: [],
    brouillons: [{ id: "c1", nom: "Brouillon", debut: null, fin: null }],
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("la condition d'affichage est le droit réel des actions (requireAdmin)", async () => {
  for (const role of [...AVEC_DROIT, ...SANS_DROIT]) {
    auth.mockResolvedValue(session(role));
    const permis = await requireAdmin().then(
      () => true,
      () => false,
    );
    expect(peutLancerCampagne(role), role).toBe(permis);
  }
});

describe.each(SANS_DROIT)("rôle %s", (role) => {
  beforeEach(() => auth.mockResolvedValue(session(role)));

  it("Contenus > Campagnes : message, sans lecture gardée ni nouvelle campagne", async () => {
    render(await PageCampagnes({ params, searchParams: Promise.resolve({ nouvelle: "1" }) }));
    expect(screen.getByText(MESSAGE)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(listCampaigns).not.toHaveBeenCalled();
  });

  it("ancienne liste de couverture et assistant : message seul", async () => {
    render(await PageCouverture({ params, searchParams: Promise.resolve({}) }));
    render(await PageAssistant({ params, searchParams: Promise.resolve({}) }));
    expect(screen.getAllByText(MESSAGE)).toHaveLength(2);
    expect(screen.queryByText("liste des campagnes")).toBeNull();
    expect(screen.queryByText("assistant ouvert")).toBeNull();
  });

  it("Calendrier : pas de « Lancer »", async () => {
    render(await PageCalendrier({ params, searchParams: Promise.resolve({}) }));
    expect(screen.queryByRole("link", { name: /^Lancer/ })).toBeNull();
  });
});

describe.each(AVEC_DROIT)("rôle %s", (role) => {
  beforeEach(() => auth.mockResolvedValue(session(role)));

  it("garde la liste, l'assistant et « Lancer »", async () => {
    render(await PageCouverture({ params, searchParams: Promise.resolve({}) }));
    render(await PageAssistant({ params, searchParams: Promise.resolve({}) }));
    render(await PageCalendrier({ params, searchParams: Promise.resolve({}) }));
    expect(screen.getByText("liste des campagnes")).toBeTruthy();
    expect(screen.getByText("assistant ouvert")).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Lancer/ })).toBeTruthy();
    expect(screen.queryByText(MESSAGE)).toBeNull();
  });
});
