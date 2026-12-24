// @vitest-environment node
/**
 * Civilité, prénom et nom de famille (salutation des e-mails) saisis à l'ajout d'une personne :
 * depuis la fiche et depuis un compte rendu. Jamais tirés du nom complet.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ ajouter: vi.fn() }));

vi.mock("@/features/dossier-client/acces", () => ({
  exigerAccesEchanges: async () => ({ userId: "u1", role: "super_admin" }),
  AccesRefuse: class AccesRefuse extends Error {},
}));
vi.mock("@/server/qualiopi/crm/porte-client", async (original) => ({
  ...(await original<object>()),
  ajouterPersonneAFiche: m.ajouter,
}));
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT:${u}`);
  },
}));

import { ChampsIdentite } from "@/components/admin/dossier-client/ChampsIdentite";
import { ajouterPersonnePourVoix } from "@/server/visio/gestes-compte-rendu";

import { baseEspion } from "../../../../tests/outils/base-espion";
import { ajouterPersonneFormAction } from "../actions";

const CLI = "11111111-1111-4111-8111-111111111111";
const IDENTITE = { civilite: "madame", prenom: "Camille", nomFamille: "Fictive" };

describe("identité à l'ajout d'une personne", () => {
  it("les trois champs sont facultatifs", () => {
    const html = renderToStaticMarkup(<ChampsIdentite champ="c" etiquette="e" />);
    for (const nom of ["civilite", "prenom", "nomFamille"]) expect(html).toContain(`name="${nom}"`);
    expect(html).not.toContain("required");
  });

  it("formulaire de la fiche : l'identité arrive jusqu'à la porte", async () => {
    m.ajouter.mockResolvedValue({ contactId: "k1", cree: false });
    const fd = new FormData();
    for (const [k, v] of Object.entries({ clientId: CLI, nom: "Camille Fictive", ...IDENTITE }))
      fd.set(k, v);
    await expect(ajouterPersonneFormAction(fd)).rejects.toThrow("REDIRECT:");
    expect(m.ajouter.mock.calls[0]![2]).toEqual({ nom: "Camille Fictive", ...IDENTITE });
  });

  it("la porte écrit l'identité sur la personne créée", async () => {
    const { ajouterPersonneAFiche } = await vi.importActual<
      typeof import("@/server/qualiopi/crm/porte-client")
    >("@/server/qualiopi/crm/porte-client");
    const e = baseEspion({ "clientContact.create": () => ({ id: "k1" }) });
    await ajouterPersonneAFiche(e.base, CLI, { nom: "Camille Fictive", ...IDENTITE }, "u1");
    expect(e.de("clientContact", "create")[0]!.args).toMatchObject({ data: IDENTITE });
  });

  it.each([
    [IDENTITE, IDENTITE],
    [{ civilite: "autre", prenom: " ", nomFamille: "" }, {}],
  ])("depuis un compte rendu : %j", async (saisie, attendu) => {
    const e = baseEspion({
      "rencontre.findUnique": () => ({ id: "r1", clientId: "c1" }),
      "clientContact.create": () => ({ id: "k1" }),
      "rencontreParticipant.create": () => ({ id: "p2" }),
    });
    await ajouterPersonnePourVoix(e.base, {
      rencontreId: "r1",
      voix: "B",
      nom: "Camille Fictive",
      fonction: null,
      parAdminId: "a",
      maintenant: new Date(),
      ...saisie,
    });
    const data = (e.de("clientContact", "create")[0]!.args as { data: Record<string, unknown> })
      .data;
    expect(Object.fromEntries(Object.entries(data).filter(([k]) => k in IDENTITE))).toEqual(
      attendu,
    );
  });
});
