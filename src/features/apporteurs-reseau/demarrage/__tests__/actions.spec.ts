// @vitest-environment node
// « Bien démarrer » (DS-16) : les Server Actions. Interrupteur éteint = 404 neutre sans lecture ; jeton revérifié ;
// IDOR (jeton de A, identifiant de B) = 404 neutre et aucune écriture ; l'identifiant écrit est celui du dossier lu par le
// jeton ; étape et case validées ; double clic = une seule ligne (upsert sur la clé unique) ; photo et page jamais écrites.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  upsert: vi.fn(async (..._a: unknown[]) => ({})),
  deleteMany: vi.fn(async (..._a: unknown[]) => ({ count: 1 })),
  lireDossierParLien: vi.fn(),
  lireCases: vi.fn(),
  lireVuePageEquipe: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurDemarrageEtape: { upsert: h.upsert, deleteMany: h.deleteMany } },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT ${u}`);
  },
}));
vi.mock("../../donnees", () => ({ lireDossierParLien: h.lireDossierParLien }));
vi.mock("../lecture", () => ({ lireCases: h.lireCases }));
vi.mock("../../page-equipe-lecture", () => ({ lireVuePageEquipe: h.lireVuePageEquipe }));

import {
  cocherEtapeDemarrage,
  rangerParcoursDemarrage,
  repondreGoogleBusiness,
  rouvrirParcoursDemarrage,
} from "../actions";

const A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const B = "7a2d3b4c-5e6f-4071-9b8c-0d1e2f3a4b5c";
const JETON_A = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCd";

const form = (o: Record<string, string>): FormData => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const attrape = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
    return "retour";
  } catch (e) {
    return (e as Error).message;
  }
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED = "true";
  h.lireDossierParLien.mockImplementation(async (id: string, jeton: string) =>
    id === A && jeton === JETON_A ? { id: A, statut: "signe", restreint: false } : null,
  );
  h.lireCases.mockResolvedValue({ cases: {}, range: false });
  h.lireVuePageEquipe.mockResolvedValue({ aUnePhoto: false, etat: "aucune", slug: null });
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED;
});

describe("interrupteur éteint", () => {
  it("chaque action rend le 404 neutre SANS rien lire ni écrire", async () => {
    delete process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED;
    const f = form({ etape: "carte", choix: "fait" });
    for (const p of [
      cocherEtapeDemarrage(A, JETON_A, f),
      repondreGoogleBusiness(A, JETON_A, form({ reponse: "non" })),
      rangerParcoursDemarrage(A, JETON_A),
      rouvrirParcoursDemarrage(A, JETON_A),
    ]) {
      expect(await attrape(p)).toBe("NEXT_NOT_FOUND");
    }
    expect(h.lireDossierParLien).not.toHaveBeenCalled();
    expect(h.upsert).not.toHaveBeenCalled();
    expect(h.deleteMany).not.toHaveBeenCalled();
  });
});

describe("IDOR : jeton de A, identifiant de B", () => {
  it("chaque action rend le même 404 neutre et n'écrit rien", async () => {
    for (const p of [
      cocherEtapeDemarrage(B, JETON_A, form({ etape: "carte", choix: "fait" })),
      repondreGoogleBusiness(B, JETON_A, form({ reponse: "non" })),
      rangerParcoursDemarrage(B, JETON_A),
      rouvrirParcoursDemarrage(B, JETON_A),
    ]) {
      expect(await attrape(p)).toBe("NEXT_NOT_FOUND");
    }
    expect(h.upsert).not.toHaveBeenCalled();
    expect(h.deleteMany).not.toHaveBeenCalled();
  });

  it("dossier non signé ou mode restreint : 404 neutre aussi", async () => {
    for (const d of [
      { id: A, statut: "dossier_en_cours", restreint: false },
      { id: A, statut: "signe", restreint: true },
    ]) {
      h.lireDossierParLien.mockResolvedValueOnce(d);
      expect(
        await attrape(cocherEtapeDemarrage(A, JETON_A, form({ etape: "carte", choix: "fait" }))),
      ).toBe("NEXT_NOT_FOUND");
    }
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("un identifiant glissé dans le formulaire n'est jamais écrit : seul celui du dossier lu par le jeton", async () => {
    await attrape(
      cocherEtapeDemarrage(A, JETON_A, form({ etape: "carte", choix: "fait", apporteurId: B })),
    );
    expect(h.upsert).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(h.upsert.mock.calls[0])).not.toContain(B);
    expect(JSON.stringify(h.upsert.mock.calls[0])).toContain(A);
  });
});

describe("cocher une étape", () => {
  it("fait : upsert sur la clé unique (apporteur, étape), puis retour sur l'étape", async () => {
    const r = await attrape(
      cocherEtapeDemarrage(A, JETON_A, form({ etape: "linkedin", choix: "fait" })),
    );
    expect(h.upsert).toHaveBeenCalledWith({
      where: { apporteurId_etape: { apporteurId: A, etape: "linkedin" } },
      create: { apporteurId: A, etape: "linkedin", etat: "fait" },
      update: expect.objectContaining({ etat: "fait" }),
    });
    expect(r).toBe(
      `NEXT_REDIRECT /apporteur/dossier/${A}/${JETON_A}/demarrer?ouvrir=linkedin#et-linkedin`,
    );
  });

  it("double clic = UNE ligne : deux appels visent la même clé unique, jamais un create seul", async () => {
    const f = () => form({ etape: "facebook", choix: "deja" });
    await attrape(cocherEtapeDemarrage(A, JETON_A, f()));
    await attrape(cocherEtapeDemarrage(A, JETON_A, f()));
    expect(h.upsert).toHaveBeenCalledTimes(2);
    expect(h.upsert.mock.calls[0]).toEqual(h.upsert.mock.calls[1]);
    for (const [arg] of h.upsert.mock.calls as unknown as [{ where: object }][]) {
      expect(arg.where).toEqual({ apporteurId_etape: { apporteurId: A, etape: "facebook" } });
    }
  });

  it("« Pas pour moi » est écrit tel quel (c'est le calcul qui retire l'étape du total)", async () => {
    await attrape(
      cocherEtapeDemarrage(A, JETON_A, form({ etape: "tiktok", choix: "pas_pour_moi" })),
    );
    expect(h.upsert.mock.calls[0]?.[0]).toMatchObject({ create: { etat: "pas_pour_moi" } });
  });

  it("annuler = « Pas encore » : la ligne est retirée, rien n'est écrit", async () => {
    await attrape(cocherEtapeDemarrage(A, JETON_A, form({ etape: "carte", choix: "annuler" })));
    expect(h.deleteMany).toHaveBeenCalledWith({ where: { apporteurId: A, etape: "carte" } });
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("la photo et la page ne s'écrivent JAMAIS (lues, jamais stockées), même forcées par le formulaire", async () => {
    for (const etape of ["photo", "page"]) {
      for (const choix of ["fait", "deja", "pas_pour_moi", "annuler"]) {
        await attrape(cocherEtapeDemarrage(A, JETON_A, form({ etape, choix })));
      }
    }
    expect(h.upsert).not.toHaveBeenCalled();
    expect(h.deleteMany).not.toHaveBeenCalled();
  });

  it("étape inconnue, case inconnue ou case non proposée : aucune écriture", async () => {
    await attrape(
      cocherEtapeDemarrage(A, JETON_A, form({ etape: "parcours_range", choix: "fait" })),
    );
    await attrape(
      cocherEtapeDemarrage(A, JETON_A, form({ etape: "carte", choix: "pas_pour_moi" })),
    );
    await attrape(cocherEtapeDemarrage(A, JETON_A, form({ etape: "fiches", choix: "deja" })));
    await attrape(cocherEtapeDemarrage(A, JETON_A, form({ etape: "linkedin", choix: "x" })));
    expect(h.upsert).not.toHaveBeenCalled();
    expect(h.deleteMany).not.toHaveBeenCalled();
  });
});

describe("question Google Business", () => {
  it("« Non » = Pas pour moi", async () => {
    await attrape(repondreGoogleBusiness(A, JETON_A, form({ reponse: "non" })));
    expect(h.upsert.mock.calls[0]?.[0]).toMatchObject({
      create: { apporteurId: A, etape: "google_business", etat: "pas_pour_moi" },
    });
  });
  it("« Oui » n'écrit rien : il ouvre seulement le pas à pas", async () => {
    const r = await attrape(repondreGoogleBusiness(A, JETON_A, form({ reponse: "oui" })));
    expect(h.upsert).not.toHaveBeenCalled();
    expect(r).toContain("google=oui");
  });
});

describe("ranger le parcours", () => {
  it("refusé tant que tout n'est pas fait (revérifié côté serveur)", async () => {
    await attrape(rangerParcoursDemarrage(A, JETON_A));
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("accepté quand tout est fait : une ligne parcours_range à « fait »", async () => {
    h.lireCases.mockResolvedValue({
      cases: {
        carte: "fait",
        fiches: "fait",
        linkedin: "deja",
        facebook: "pas_pour_moi",
        google_business: "pas_pour_moi",
        instagram: "pas_pour_moi",
        tiktok: "pas_pour_moi",
      },
      range: false,
    });
    h.lireVuePageEquipe.mockResolvedValue({ aUnePhoto: true, etat: "en_ligne", slug: "camille" });
    await attrape(rangerParcoursDemarrage(A, JETON_A));
    expect(h.upsert.mock.calls[0]?.[0]).toMatchObject({
      create: { apporteurId: A, etape: "parcours_range", etat: "fait" },
    });
  });

  it("rouvrir retire seulement la ligne de rangement", async () => {
    await attrape(rouvrirParcoursDemarrage(A, JETON_A));
    expect(h.deleteMany).toHaveBeenCalledWith({
      where: { apporteurId: A, etape: "parcours_range" },
    });
  });
});

describe("rien d'autre que les étapes à cocher n'est écrit", () => {
  it("aucune étape automatique n'apparaît dans une écriture, quoi qu'on envoie", async () => {
    for (const etape of ["photo", "page", "carte", "linkedin", "tiktok"]) {
      await attrape(cocherEtapeDemarrage(A, JETON_A, form({ etape, choix: "fait" })));
    }
    const ecrites = (h.upsert.mock.calls as unknown as [{ create: { etape: string } }][]).map(
      ([a]) => a.create.etape,
    );
    expect(ecrites).toEqual(["carte", "linkedin", "tiktok"]);
  });
});
