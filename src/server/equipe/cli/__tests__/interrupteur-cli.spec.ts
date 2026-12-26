// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as string | null,
  /** Clés dont la ligne `SiteSetting` dit « allumé » (lecture réelle de `refusPrerequisAllumage`). */
  allumees: [] as string[],
  ecrire: vi.fn(),
  autoriser: vi.fn(async () => ["cible-1"]),
  revaliderDistant: vi.fn(async (_c: readonly string[]) => true),
  provisoires: [] as Array<{
    slug: string;
    departmentCode: string | null;
    citySlug: string | null;
    afficherVille: boolean;
  }>,
}));

vi.mock("@/lib/equipe/revalider-distant", () => ({
  revaliderCheminsDepuisLeWorker: h.revaliderDistant,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findMany: async () => h.provisoires },
    adminUser: {
      findUnique: async ({ where }: { where: { email: string } }) =>
        where.email === "cible@exemple.test"
          ? { id: "cible-1", role: "admin" }
          : h.role
            ? { id: "admin-1", role: h.role }
            : null,
    },
  },
}));
vi.mock("../../interrupteurs", async (orig) => {
  const m = await orig<typeof import("../../interrupteurs")>();
  return {
    ...m,
    ecrireInterrupteurEquipe: h.ecrire,
    autoriserForcage: h.autoriser,
    lireInterrupteursEquipe: async (cles: readonly string[]) =>
      Object.fromEntries(
        cles.map((c) => [
          c,
          h.allumees.includes(c) ? { ...m.ETEINT, actif: true, depuis: new Date() } : m.ETEINT,
        ]),
      ),
  };
});

import {
  ALLUMAGE_PAGES_COLLABORATEURS,
  LIBELLES_INTERRUPTEURS,
  PHRASE_DEPENDANCE_RECEPTION_APPEL,
} from "../../interrupteurs";
import { lancer } from "../interrupteur";

const sortie: string[] = [];
const run = (...a: string[]) => lancer(a, (l) => sortie.push(l));

beforeEach(() => {
  h.role = "super_admin";
  h.ecrire.mockReset();
  h.allumees = [];
  h.autoriser.mockClear();
  h.revaliderDistant.mockClear();
  h.provisoires = [];
  h.allumees = [];
  sortie.length = 0;
});

describe("fiche locale par département : interrupteurs", () => {
  const PAR = ["--par", "a@exemple.test", "--appliquer"];
  it("le coupe-circuit des pages génériques s'actionne sans prérequis", async () => {
    expect(await run("equipe.pages_generiques_retirees", "allumer", ...PAR)).toBe(0);
    expect(h.ecrire).toHaveBeenCalledTimes(1);
  });
  it("éteindre n'est jamais refusé, même sans prérequis", async () => {
    expect(await run("equipe.pages_generiques_retirees", "eteindre", ...PAR)).toBe(0);
    expect(h.ecrire).toHaveBeenCalledTimes(1);
  });
  it("l'affichage et l'indexation rafraîchissent les pages, la recherche non", async () => {
    for (const cle of ["equipe.fiches_departement_affichage", "equipe.pages_generiques_retirees"]) {
      h.revaliderDistant.mockClear();
      h.allumees = ["equipe.fiches_departement_affichage", "equipe.page_provisoire"];
      expect(await run(cle, "eteindre", ...PAR)).toBe(0);
      expect(h.revaliderDistant).toHaveBeenCalledTimes(1);
    }
    h.revaliderDistant.mockClear();
    expect(await run("equipe.fiches_departement", "allumer", ...PAR)).toBe(0);
    expect(h.revaliderDistant).not.toHaveBeenCalled();
  });
});

describe("commande interrupteur", () => {
  it("sans --appliquer : aucune écriture", async () => {
    expect(await run("equipe.rappels", "allumer", "--par", "a@exemple.test")).toBe(0);
    expect(h.ecrire).not.toHaveBeenCalled();
  });
  it("« pages » : essai à blanc n'écrit rien ; --appliquer allume tout le registre", async () => {
    expect(await run("pages", "allumer", "--par", "a@exemple.test")).toBe(0);
    expect(h.ecrire).not.toHaveBeenCalled();
    expect(await run("pages", "allumer", "--par", "a@exemple.test", "--appliquer")).toBe(0);
    const cles = h.ecrire.mock.calls.map((c) => c[0]);
    expect(cles).toEqual([...ALLUMAGE_PAGES_COLLABORATEURS]);
    expect(cles).toEqual(
      expect.arrayContaining([
        "equipe.signalement_moteurs",
        "equipe.logo_photo",
        "equipe.llms_collaborateurs",
      ]),
    );
  });
  it("D6 : éteindre la page provisoire ou sa carte revalide la carte et chaque page provisoire", async () => {
    h.provisoires = [
      { slug: "carla-rhone", departmentCode: "69", citySlug: null, afficherVille: false },
    ];
    for (const cle of ["equipe.page_provisoire", "equipe.provisoire_sur_carte"]) {
      h.revaliderDistant.mockClear();
      expect(await run(cle, "eteindre", "--par", "a@exemple.test", "--appliquer")).toBe(0);
      expect(h.revaliderDistant).toHaveBeenCalledTimes(1);
      const chemins = h.revaliderDistant.mock.calls[0]![0];
      expect(chemins).toEqual(
        expect.arrayContaining([
          "/fr/equipe",
          "/fr/equipe/carla-rhone",
          "/fr/implantations/auvergne-rhone-alpes/departement/69",
        ]),
      );
    }
    expect(sortie.join("\n")).toContain("1 page(s) provisoire(s) revalidées");
  });
  it("D6 : revalidation distante en échec : la commande le dit, sans échouer", async () => {
    h.revaliderDistant.mockResolvedValueOnce(false);
    expect(
      await run("equipe.page_provisoire", "eteindre", "--par", "a@exemple.test", "--appliquer"),
    ).toBe(0);
    expect(sortie.join("\n")).toMatch(/échec.*sous 1 h/);
  });
  it("D6 : un autre interrupteur ne déclenche aucune revalidation distante", async () => {
    expect(await run("equipe.rappels", "eteindre", "--par", "a@exemple.test", "--appliquer")).toBe(
      0,
    );
    expect(h.revaliderDistant).not.toHaveBeenCalled();
  });
  it("clé inconnue → sortie 1", async () => {
    expect(await run("equipe.autre", "allumer", "--par", "a@exemple.test", "--appliquer")).toBe(1);
    expect(h.ecrire).not.toHaveBeenCalled();
  });
  it("--par d'un admin simple → sortie 1", async () => {
    h.role = "admin";
    expect(await run("equipe.rappels", "allumer", "--par", "a@exemple.test", "--appliquer")).toBe(
      1,
    );
    expect(h.ecrire).not.toHaveBeenCalled();
  });
  it("--par absent ou inconnu → sortie 1", async () => {
    expect(await run("equipe.rappels", "allumer", "--appliquer")).toBe(1);
    expect(sortie.join("\n")).toContain("--par");
    expect(sortie.join("\n")).not.toContain("Clé inconnue");
    sortie.length = 0;
    h.role = null;
    expect(await run("equipe.rappels", "allumer", "--par", "x@exemple.test", "--appliquer")).toBe(
      1,
    );
  });
  it("--appliquer : ecrireInterrupteurEquipe appelé une fois", async () => {
    expect(await run("equipe.rappels", "allumer", "--par", "a@exemple.test", "--appliquer")).toBe(
      0,
    );
    expect(h.ecrire).toHaveBeenCalledTimes(1);
    expect(h.ecrire).toHaveBeenCalledWith("equipe.rappels", true, "admin-1");
  });
  it("clé de page publique : rappel de revalidation", async () => {
    await run("equipe.contact_page", "allumer", "--par", "a@exemple.test", "--appliquer");
    expect(sortie.join("\n")).toContain("Pages à revalider : /fr/equipe et les fiches publiées");
  });
  it("hubs par type : aucune purge affirmée hors de Next, seulement « sous 24 h »", async () => {
    await run("equipe.hubs_par_type", "allumer", "--par", "a@exemple.test", "--appliquer");
    const texte = sortie.join("\n");
    expect(texte).toContain("mise à jour sous 24 h");
    expect(texte).not.toMatch(/purgées de l'edge/);
  });
  it("examen : allumage d'un interrupteur de la liste", async () => {
    expect(
      await run("equipe.examen_pages", "allumer", "--par", "a@exemple.test", "--appliquer"),
    ).toBe(0);
    expect(h.ecrire).toHaveBeenCalledWith("equipe.examen_pages", true, "admin-1");
  });
  it("--reglage : le sous-réglage vision est accepté, une clé de la liste ne l'est pas", async () => {
    h.allumees = ["equipe.examen_pages"];
    expect(
      await run(
        "equipe.examen_pages.vision",
        "allumer",
        "--reglage",
        "--par",
        "a@exemple.test",
        "--appliquer",
      ),
    ).toBe(0);
    expect(h.ecrire).toHaveBeenCalledWith("equipe.examen_pages.vision", true, "admin-1");
    expect(
      await run("equipe.rappels", "allumer", "--reglage", "--par", "a@exemple.test", "--appliquer"),
    ).toBe(1);
    expect(
      await run("equipe.examen_pages.vision", "allumer", "--par", "a@exemple.test", "--appliquer"),
    ).toBe(1);
  });
  it("prérequis : un enfant dont le parent est éteint est refusé, rien n'est écrit", async () => {
    expect(
      await run(
        "equipe.examen_pages.vision",
        "allumer",
        "--reglage",
        "--par",
        "a@exemple.test",
        "--appliquer",
      ),
    ).toBe(1);
    expect(
      await run("equipe.provisoire_sur_carte", "allumer", "--par", "a@exemple.test", "--appliquer"),
    ).toBe(1);
    expect(sortie.join("\n")).toMatch(/equipe\.page_provisoire est éteint/);
    expect(h.ecrire).not.toHaveBeenCalled();
  });
  it("prérequis : parent allumé ⇒ l'enfant s'allume ; éteindre un enfant n'est jamais refusé", async () => {
    h.allumees = ["equipe.page_provisoire"];
    expect(
      await run("equipe.provisoire_sur_carte", "allumer", "--par", "a@exemple.test", "--appliquer"),
    ).toBe(0);
    expect(h.ecrire).toHaveBeenCalledWith("equipe.provisoire_sur_carte", true, "admin-1");
    h.allumees = [];
    h.ecrire.mockClear();
    expect(
      await run(
        "equipe.provisoire_sur_carte",
        "eteindre",
        "--par",
        "a@exemple.test",
        "--appliquer",
      ),
    ).toBe(0);
    expect(h.ecrire).toHaveBeenCalledWith("equipe.provisoire_sur_carte", false, "admin-1");
  });
  it("--autoriser-forcage sans --appliquer : rien n'est écrit", async () => {
    expect(await run("--autoriser-forcage", "cible@exemple.test", "--par", "a@exemple.test")).toBe(
      0,
    );
    expect(h.autoriser).not.toHaveBeenCalled();
  });
  it("--autoriser-forcage demandé par un admin simple ⇒ sortie 1", async () => {
    h.role = "admin";
    expect(
      await run(
        "--autoriser-forcage",
        "cible@exemple.test",
        "--par",
        "a@exemple.test",
        "--appliquer",
      ),
    ).toBe(1);
    expect(h.autoriser).not.toHaveBeenCalled();
  });
  it("--autoriser-forcage par un super administrateur : écrit une fois", async () => {
    expect(
      await run(
        "--autoriser-forcage",
        "cible@exemple.test",
        "--par",
        "a@exemple.test",
        "--appliquer",
      ),
    ).toBe(0);
    expect(h.autoriser).toHaveBeenCalledWith("cible-1", "admin-1");
  });
});

describe("réception « appel » : la dépendance entre les deux interrupteurs est annoncée", () => {
  it.each(["equipe.appel_reception", "equipe.garde_demandes"])(
    "%s : la commande dit la dépendance en une phrase, même à blanc",
    async (cle) => {
      h.allumees = ["equipe.garde_demandes"];
      await run(cle, "allumer", "--par", "admin@exemple.test");
      expect(sortie).toContain(PHRASE_DEPENDANCE_RECEPTION_APPEL);
      // L'opérateur tape des clés : la phrase les donne, à côté des noms affichés.
      expect(PHRASE_DEPENDANCE_RECEPTION_APPEL).toContain("(equipe.garde_demandes)");
      expect(PHRASE_DEPENDANCE_RECEPTION_APPEL).toContain("(equipe.appel_reception)");
      expect(h.ecrire).not.toHaveBeenCalled();
    },
  );

  it("equipe.appel_reception ne s'allume pas tant que equipe.garde_demandes est éteint", async () => {
    const PAR = ["--par", "admin@exemple.test", "--appliquer"];
    expect(await run("equipe.appel_reception", "allumer", ...PAR)).toBe(1);
    expect(sortie.join("\n")).toContain("equipe.garde_demandes est éteint");
    expect(h.ecrire).not.toHaveBeenCalled();
    expect(await run("equipe.appel_reception", "eteindre", ...PAR)).toBe(0);
    h.allumees = ["equipe.garde_demandes"];
    expect(await run("equipe.appel_reception", "allumer", ...PAR)).toBe(0);
  });

  it("un interrupteur sans rapport ne l'affiche pas", async () => {
    await run("equipe.nouvel_arrivant", "allumer", "--par", "admin@exemple.test");
    expect(sortie).not.toContain(PHRASE_DEPENDANCE_RECEPTION_APPEL);
  });

  it("l'écran (libellé de l'interrupteur) l'annonce aussi", () => {
    expect(LIBELLES_INTERRUPTEURS["equipe.appel_reception"].allume).toContain(
      "equipe.garde_demandes",
    );
  });
});
