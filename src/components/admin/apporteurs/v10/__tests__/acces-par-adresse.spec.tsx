/**
 * Pour CHAQUE rôle : les pages de coûts et de provenance ne s'ouvrent pas non plus PAR L'ADRESSE
 * à qui la rubrique « Apporteurs d'affaires » est fermée (lecteur, rédacteur) ; rien n'est lu.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  lecture: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: () => m.auth() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/admin-job-applications/annonces-stats", () => ({
  getAnnoncesStats: m.lecture,
}));
vi.mock("@/features/admin-job-applications/provenance-stats", () => ({
  construireBilanProvenance: m.lecture,
}));
vi.mock("@/features/campagnes/campagnes-vues", () => ({
  lireCampagnesVues: m.lecture,
}));
vi.mock("@/features/admin-tunnels/apporteurs", () => ({
  chargerTableauApporteurs: m.lecture,
  lirePeriode: () => "4s",
}));

import Provenance from "@/app/[locale]/(admin)/[adminPrefix]/annonces/page";
import Liens from "@/app/[locale]/(admin)/[adminPrefix]/annonces/liens/page";
import Tunnel from "@/app/[locale]/(admin)/[adminPrefix]/tunnels/apporteurs/page";
import TunnelsLayout from "@/app/[locale]/(admin)/[adminPrefix]/tunnels/layout";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { peutOuvrirRubriqueApporteurs, ROLES_ADMIN } from "@/server/auth/habilitations";

const params = Promise.resolve({ locale: "fr", adminPrefix: "console" });
const searchParams = Promise.resolve({});

const PAGES = {
  "Provenance des annonces": () => Provenance({ params } as never),
  "Liens de campagne": () => Liens({ params } as never),
  "Tunnel apporteurs": () => Tunnel({ params, searchParams } as never),
};

describe.each(ROLES_ADMIN)("accès par l'adresse, rôle %s", (role) => {
  beforeEach(() => {
    m.auth.mockResolvedValue({ user: { role } });
    // La lecture n'aboutit pas : il suffit de savoir si la page l'a demandée.
    m.lecture.mockReset().mockRejectedValue(new Error("LECTURE"));
  });

  it.each(Object.keys(PAGES) as (keyof typeof PAGES)[])("%s", async (nom) => {
    if (peutOuvrirRubriqueApporteurs(role)) {
      await expect(PAGES[nom]()).rejects.toThrow("LECTURE");
    } else {
      expect(((await PAGES[nom]()) as { type: unknown }).type).toBe(AccesRefuse);
      expect(m.lecture).not.toHaveBeenCalled();
    }
  });

  it("onglet « Tunnel apporteurs » : montré seulement à qui peut l'ouvrir", async () => {
    const el = await TunnelsLayout({ params, children: null });
    expect(JSON.stringify(el).includes("Tunnel apporteurs")).toBe(
      peutOuvrirRubriqueApporteurs(role),
    );
  });
});
