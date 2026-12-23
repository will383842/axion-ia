import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/equipe-garde-page", () => ({
  gardePageCollaborateurs: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("@/server/equipe/types/lecture-console", () => ({ lireTypesConsole: async () => [] }));
vi.mock("@/server/actions/equipe/types", () => ({ creerTypeAction: vi.fn() }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { hubsParType: "hubs_par_type" },
  interrupteurEquipeActif: async () => false,
}));
vi.mock("@/components/admin/collaborateurs/types/FormulaireType", () => ({
  FormulaireType: () => null,
}));

import TypesCollaborateurPage from "../page";

describe("liste des types : cadre défilant", () => {
  it("le cadre qui défile est atteignable au clavier, avec un rôle et un nom", async () => {
    const h = renderToStaticMarkup(
      await TypesCollaborateurPage({
        params: Promise.resolve({ locale: "fr", adminPrefix: "gestion" }),
        searchParams: Promise.resolve({}),
      }),
    );
    const cadre = h.match(/<div[^>]*data-cadre-liste-types[^>]*>/)?.[0] ?? "";
    expect(cadre).toContain('tabindex="0"');
    expect(cadre).toContain('role="region"');
    expect(cadre).toMatch(/aria-label="[^"]+"/);
  });
});
