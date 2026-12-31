// @vitest-environment node
// Lot L1 : la photo d'un avis n'est plus servie bouton éteint ; la page Réglages est
// réservée au super_admin (404 sinon).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  publies: false,
  photo: Buffer.from("x") as Buffer | null,
  role: "admin",
}));

vi.mock("@/server/reviews/presence", () => ({
  avisPublies: async () => h.publies,
  statsAvisPublies: async () => ({ count: 3, average: 5 }),
}));
vi.mock("@/server/reviews/photo-storage", () => ({ readReviewPhotoPublic: async () => h.photo }));
vi.mock("@/server/reviews/interrupteur", () => ({
  lireAffichageAvis: async () => true,
  lireLienAvisGoogle: async () => "",
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u", role: h.role } }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`REDIRECT:${u}`);
  },
}));
vi.mock("next/link", () => ({ default: () => null }));
vi.mock("@/components/admin/ui", () => ({
  AdminPageShell: () => null,
  AdminPageHeader: () => null,
  AdminCard: () => null,
}));
vi.mock("@/app/[locale]/(admin)/[adminPrefix]/avis/reglages/ReglagesAvisForms", () => ({
  BoutonGeneralForm: () => null,
  LienGoogleForm: () => null,
  NotificationRefusForm: () => null,
  NotificationPublicationForm: () => null,
}));
vi.mock("@/server/reviews/publication", () => ({
  lireReglagePublication: async () => ({ actif: false, depuis: null }),
}));
vi.mock("@/server/reviews/notification-refus", () => ({
  lireNotificationRefus: async () => false,
}));

import { GET } from "@/app/api/avis/photo/[id]/route";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import ReglagesAvisPage from "@/app/[locale]/(admin)/[adminPrefix]/avis/reglages/page";

beforeEach(() => {
  h.publies = true;
  h.photo = Buffer.from("x");
  h.role = "admin";
});

describe("photo d'un avis", () => {
  const appel = () => GET(new Request("http://t/x"), { params: Promise.resolve({ id: "abc" }) });
  it("bouton éteint + photo présente → 404", async () => {
    h.publies = false;
    expect((await appel()).status).toBe(404);
  });
  it("bouton allumé → 200, cache non immuable", async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("Cache-Control")).not.toContain("immutable");
  });
});

describe("garde de la page Réglages des avis", () => {
  const params = Promise.resolve({ adminPrefix: "x" });
  it("role admin → refus nommé, rien de lu", async () => {
    h.role = "admin";
    const rendu = await ReglagesAvisPage({ params });
    expect(rendu.type).toBe(AccesRefuse);
    expect((rendu.props as { motif: string }).motif).toContain("(administrateur)");
  });
  it("role super_admin → rendu", async () => {
    h.role = "super_admin";
    await expect(ReglagesAvisPage({ params })).resolves.toBeTruthy();
  });
});
