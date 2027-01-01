// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin",
  lister: vi.fn(),
  retirer: vi.fn(),
  journal: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/actions/content-gen/_auth", () => ({
  requireAdmin: async () => {
    if (h.role === "reader") throw new Error("forbidden");
    return { userId: "u1", email: "a@example.test", role: h.role };
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT:${u}`);
  },
}));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "px" }));
vi.mock("../../contrat-serveur", () => ({ rafraichirCompteurs: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: h.journal }));
vi.mock("@/server/content-gen/publication/retrait-jamais-publies", () => ({
  listerCandidatsRetrait: h.lister,
  retirerJamaisPublies: h.retirer,
}));

import { AnciensJamaisPublies, PRECISION_SUPPRESSION } from "../AnciensJamaisPublies";
import { supprimerAnciensDepuisConsole } from "../actions-retrait";
import { lireAnciensJamaisPublies } from "../lire-retrait";

const liste = {
  lignes: [
    {
      reviewId: "r1",
      jobId: "j1",
      titre: "Un vieux titre",
      type: "blog_article",
      date: new Date("2026-10-01T08:00:00Z"),
    },
  ],
  total: 1,
  jobIds: ["j1"],
  empreinte: "e".repeat(64),
};
const form = (champs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
};
const bon = { adminPrefix: "px", nombre: "1", empreinte: liste.empreinte };

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "admin";
  h.lister.mockResolvedValue(liste);
  h.retirer.mockResolvedValue({ ok: true, nombre: 1, jobIds: ["j1"] });
});

describe("partie « Anciens articles jamais publiés »", () => {
  const rendre = async () =>
    renderToStaticMarkup(
      <AnciensJamaisPublies adminPrefix="px" donnees={await lireAnciensJamaisPublies()} />,
    );

  it("repliée, liste complète, copie, nombre à retaper, précision", async () => {
    const html = await rendre();
    expect(html).toContain("<details");
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(html).toContain("Anciens articles jamais publiés (1)");
    expect(html).toContain("Un vieux titre");
    expect(html).toContain("1 octobre 2026");
    expect(html).toContain('href="/api/content-gen/export?type=jamais-publies"');
    expect(html).toContain("Télécharger une copie");
    expect(html).toContain('name="nombre"');
    expect(html).toContain(`value="${liste.empreinte}"`);
    expect(html).toContain("Supprimer définitivement");
    expect(html).toContain(PRECISION_SUPPRESSION.replaceAll("'", "&#x27;"));
  });

  it("absente sans candidate", async () => {
    h.lister.mockResolvedValue({ ...liste, lignes: [], total: 0, jobIds: [] });
    expect(await rendre()).toBe("");
  });

  it("Redis muet : dit indisponible, aucun bouton", async () => {
    h.lister.mockRejectedValue(new Error("redis_delai"));
    const html = await rendre();
    expect(html).toContain('role="alert"');
    expect(html).not.toContain("Supprimer");
  });
});

describe("suppression depuis la console", () => {
  it("administrateur : retire, journalise qui, combien, lesquels", async () => {
    await expect(supprimerAnciensDepuisConsole(null, form(bon))).rejects.toThrow(
      "NEXT_REDIRECT:/fr/px/contenus/relire?supprimes=1",
    );
    expect(h.retirer).toHaveBeenCalledWith(expect.anything(), {
      nombre: 1,
      empreinte: liste.empreinte,
    });
    expect(h.journal).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "content-gen.jamais-publies.retrait",
        session: expect.objectContaining({ userId: "u1" }),
        changes: { nombre: 1, identifiants: ["j1"] },
      }),
    );
  });

  it("éditeur refusé", async () => {
    h.role = "editor";
    const r = await supprimerAnciensDepuisConsole(null, form(bon));
    expect(r).toMatchObject({ ok: false });
    expect(h.retirer).not.toHaveBeenCalled();
  });

  it.each([
    ["nombre", "Le nombre retapé ne correspond pas"],
    ["liste", "La liste a changé"],
  ])("refus « %s » : dit pourquoi, rien journalisé", async (raison, debut) => {
    h.retirer.mockResolvedValue({ ok: false, raison });
    const r = await supprimerAnciensDepuisConsole(null, form(bon));
    expect(r.ok ? "" : r.message).toContain(debut);
    expect(h.journal).not.toHaveBeenCalled();
  });

  it("nombre vide ou illisible : rien", async () => {
    for (const nombre of ["", "un", "1.5"]) {
      const r = await supprimerAnciensDepuisConsole(null, form({ ...bon, nombre }));
      expect(r.ok).toBe(false);
    }
    expect(h.retirer).not.toHaveBeenCalled();
  });

  it("Redis muet : rien n'a été fait", async () => {
    h.retirer.mockRejectedValue(new Error("redis_delai : getJob"));
    const r = await supprimerAnciensDepuisConsole(null, form(bon));
    expect(r.ok ? "" : r.message).toContain("rien n'a été supprimé");
  });
});

describe("textes de la partie", () => {
  const html = () =>
    renderToStaticMarkup(
      <AnciensJamaisPublies adminPrefix="px" donnees={{ indisponible: false, ...liste }} />,
    );

  it("dit exactement ce qui reste", () => {
    expect(PRECISION_SUPPRESSION).toBe(
      "Les textes sont effacés pour toujours. Il ne reste que le titre, le type, le mot-clé, la date et le coût, pour la comptabilité. Aucune page du site n'est touchée.",
    );
  });

  it("le titre reste un titre pour le lecteur d'écran : hors de summary", () => {
    const boite = document.createElement("div");
    boite.innerHTML = html();
    expect(boite.querySelector("summary h2")).toBeNull();
    const titre = boite.querySelector("h2#titre-anciens")!;
    expect(titre.closest("details")).toBeNull();
    expect(titre.textContent).toBe("Anciens articles jamais publiés (1)");
    expect(boite.querySelector("summary")!.textContent).toBe("Anciens articles jamais publiés (1)");
  });
});
