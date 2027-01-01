// @vitest-environment jsdom
// Fiche d'une campagne : boutons selon l'état, confirmation d'ajout reprise à l'identique, rôle.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const role = vi.fn<() => string>(() => "admin");
const ajout = vi.fn();
const date = vi.fn();
const increment = vi.fn();
const programme = vi.fn();
const annuler = vi.fn();
const supprimer = vi.fn();
const pause = vi.fn();
const campagne = vi.fn();

vi.mock("../campagne.css", () => ({}));
vi.mock("../../campagnes/campagnes.css", () => ({}));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  rafraichirCompteurs: () => undefined,
}));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "pfx-essai" }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: role() } }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/prisma", () => ({
  prisma: { coverageCampaign: { findUnique: () => campagne() } },
}));
vi.mock("@/features/console-contenus/campagnes/lire-stats", () => ({
  lireStatsCampagnes: async () =>
    new Map([["c1", { depenseUsd: 3.5, echecs: 2, bloques: 1, annules: 0, aRelire: 1 }]]),
}));
vi.mock("@/features/console-contenus/campagnes/lire-lancer", () => ({
  lireLancement: async () => ({
    ok: true,
    recap: { restant: 6, coutEstimeUsd: 9, coutMaxUsd: 18 },
  }),
}));
vi.mock("@/features/console-contenus/campagne/lire-articles", () => ({
  lireArticlesCampagne: async () => ({
    total: 2,
    page: 1,
    pages: 1,
    lignes: [
      { cle: "a-art1", titre: "Mon guide", sorte: "Guide", etat: "Publié" },
      { cle: "j-job2", titre: null, sorte: "Guide", etat: "En file d'attente" },
    ],
  }),
}));
vi.mock("@/server/content-gen/campaigns/ajout", () => ({
  lireAjout: (...a: unknown[]) => ajout(...a),
}));
vi.mock("@/server/content-gen/campaigns/lancement", () => ({
  controlerSousVerrou: (...a: unknown[]) => date(...a),
}));
vi.mock("@/server/actions/content-gen/coverage", () => ({
  getCampaign: (...a: unknown[]) => campagne(...a),
  archiveCampaign: async () => undefined,
  unarchiveCampaign: async () => undefined,
  cancelCampaign: (...a: unknown[]) => annuler(...a),
  deleteCampaignPermanently: (...a: unknown[]) => supprimer(...a),
  incrementCampaignTarget: (...a: unknown[]) => increment(...a),
  scheduleCampaign: (...a: unknown[]) => programme(...a),
  pauseCampaign: (...a: unknown[]) => pause(...a),
  resumeCampaign: async () => ({ ok: true }),
  launchCampaign: async () => ({ ok: true }),
  listCampaigns: async () => ({ rows: [] }),
}));
vi.mock("@/server/actions/content-gen/campaign-wizard", () => ({
  createCampaignFromWizard: async () => ({ ok: false, message: "" }),
}));

import { mettreEnPause } from "../../campagnes/actions";
import { ajouterArticles, arreterCampagne, changerDateDebut, supprimerCampagne } from "../actions";
import PageCampagne from "@/app/[locale]/(console-contenus)/[adminPrefix]/contenus/campagnes/[id]/page";

const P = "pfx-essai";
const FICHE = `/fr/${P}/contenus/campagnes/c1`;

function detail(status: string, plus: Record<string, unknown> = {}) {
  return {
    id: "c1",
    name: "Villes de Bretagne",
    status,
    scope: "national",
    villeScopeMode: "global_queue",
    nbVillesChoisies: 0,
    nbVillesAncrees: 0,
    anchorVilleSlugs: [],
    anchorDepartementCodes: [],
    anchorRegionSlugs: [],
    typeDistribution: { blog_article: 100 },
    audienceMix: { default: 100 },
    searchIntentMix: null,
    durationMode: "fixed",
    totalTargetCount: 10,
    publishedCount: 4,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    startDate: null,
    startedAt: null,
    endDate: null,
    completedAt: null,
    archivedAt: null,
    ...plus,
  };
}

async function rendre(requete: Record<string, string> = {}, id = "c1") {
  return render(
    await PageCampagne({
      params: Promise.resolve({ adminPrefix: P, id }),
      searchParams: Promise.resolve(requete),
    }),
  );
}

async function destination(p: Promise<void>): Promise<string> {
  try {
    await p;
    return "";
  } catch (e) {
    return decodeURIComponent((e as Error).message.replace("NEXT_REDIRECT:", "")).replace(
      /\+/g,
      " ",
    );
  }
}

const formulaire = (champs: Record<string, string>): FormData => {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
};

const AVERTISSEMENT = { montants: "5+10:7.50|12.00||", phrases: ["Articles ajoutés : 5."] };

beforeEach(() => {
  role.mockReset().mockReturnValue("admin");
  campagne.mockReset().mockResolvedValue(detail("running"));
  ajout.mockReset().mockResolvedValue({
    ok: true,
    nombre: 5,
    totalAvant: 10,
    villeParVille: false,
    depassement: false,
    avertissement: AVERTISSEMENT,
  });
  date.mockReset().mockResolvedValue({ ok: true, avertissement: null });
  increment.mockReset().mockResolvedValue({ ok: true });
  programme.mockReset().mockResolvedValue({ ok: true });
  annuler.mockReset().mockResolvedValue({});
  supprimer.mockReset().mockResolvedValue({ ok: true });
  pause.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("fiche d'une campagne", () => {
  it("haut de page : un seul titre, quatre chiffres, articles cliquables", async () => {
    const { container } = await rendre();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(container.querySelector("dl.cc-fc-chiffres")?.textContent).toContain("4 / 10");
    expect(container.textContent).toContain("3,50 $");
    expect(screen.getByRole("link", { name: "Mon guide" }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/article/a-art1`,
    );
    expect(container.textContent).toContain("pas encore écrit");
    for (const a of container.querySelectorAll("a")) {
      expect(a.getAttribute("href")).toMatch(new RegExp(`^/fr/${P}/contenus`));
    }
  });

  it.each([
    ["draft", "Lancer"],
    ["paused", "Reprendre"],
    ["scheduled", "Démarrer maintenant"],
  ])("%s : « %s » est un LIEN vers l'écran de coût, jamais un bouton", async (statut, nom) => {
    campagne.mockResolvedValue(detail(statut));
    await rendre();
    expect(screen.getByRole("link", { name: nom }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/campagnes?lancer=c1#lancer`,
    );
    expect(screen.queryByRole("button", { name: nom })).toBeNull();
  });

  it("en cours : « Mettre en pause » ; terminée ou archivée : aucune action principale", async () => {
    await rendre();
    expect(screen.getByRole("button", { name: "Mettre en pause" })).toBeTruthy();
    cleanup();
    for (const c of [detail("completed"), detail("paused", { archivedAt: new Date() })]) {
      campagne.mockResolvedValue(c);
      await rendre();
      expect(screen.queryByRole("link", { name: /^(Lancer|Reprendre)$/ })).toBeNull();
      expect(screen.queryByRole("button", { name: /Mettre en pause|Arrêter/ })).toBeNull();
      cleanup();
    }
  });

  it("date de début : programmée seulement, jamais sur un brouillon", async () => {
    campagne.mockResolvedValue(detail("draft"));
    await rendre({ date: "2999-01-01" });
    expect(screen.queryByRole("heading", { name: "Date de début" })).toBeNull();
    cleanup();
    campagne.mockResolvedValue(detail("scheduled", { startDate: new Date("2999-01-01") }));
    date.mockResolvedValue({ ok: true, avertissement: AVERTISSEMENT });
    await rendre({ date: "2999-02-01" });
    expect(screen.getByRole("button", { name: "Enregistrer la date" })).toBeTruthy();
    expect(screen.getByRole("checkbox").hasAttribute("required")).toBe(true);
    expect(programme).not.toHaveBeenCalled();
  });

  it("sans « Voir le coût », aucun bouton d'ajout ; avec, mêmes champs cachés que l'ancien écran", async () => {
    await rendre();
    expect(screen.queryByRole("button", { name: /Ajouter/ })).toBeNull();
    cleanup();
    await rendre({ ajouter: "5" });
    const forme = screen
      .getByRole("button", { name: "Ajouter 5 articles" })
      .closest("form") as HTMLFormElement;
    const d = new FormData(forme);
    expect(d.get("delta")).toBe("5");
    expect(d.get("montantsAffiches")).toBe(AVERTISSEMENT.montants);
    expect(screen.getByRole("checkbox").getAttribute("name")).toBe("confirmeDepense");
    expect(increment).not.toHaveBeenCalled();
  });

  it("ajout : programmée ou brouillon, aucune zone d'ajout", async () => {
    for (const statut of ["draft", "scheduled", "completed"]) {
      campagne.mockResolvedValue(detail(statut));
      await rendre({ ajouter: "5" });
      expect(screen.queryByRole("heading", { name: "Ajouter des articles" })).toBeNull();
      cleanup();
    }
  });

  it("éditeur : tout sauf « Supprimer » ; autre rôle : ni campagne ni bouton", async () => {
    role.mockReturnValue("editor");
    await rendre();
    expect(screen.getByRole("button", { name: "Arrêter la campagne" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Supprimer" })).toBeNull();
    cleanup();
    role.mockReturnValue("secretary");
    campagne.mockClear();
    await rendre();
    expect(screen.queryByRole("button")).toBeNull();
    expect(campagne).not.toHaveBeenCalled();
  });

  it("campagne inconnue : 404", async () => {
    campagne.mockResolvedValue(null);
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(rendre({}, "../x")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("gestes de la fiche", () => {
  it("confirmation manquante ou montants changés : dits sur la fiche, montants relus", async () => {
    increment.mockResolvedValue({
      ok: false,
      message: "Les chiffres ont changé. Rien n'a été ajouté.",
    });
    const vers = await destination(
      ajouterArticles(formulaire({ id: "c1", delta: "5", montantsAffiches: "vieux" })),
    );
    expect(increment).toHaveBeenCalledWith("c1", 5, { confirmee: false, montants: "vieux" });
    expect(vers).toContain(`${FICHE}?ajouter=5&erreur=Les chiffres ont changé`);
  });

  it("ajout confirmé : la demande sort de l'adresse", async () => {
    const vers = await destination(
      ajouterArticles(
        formulaire({ id: "c1", delta: "5", montantsAffiches: "m", confirmeDepense: "oui" }),
      ),
    );
    expect(increment).toHaveBeenCalledWith("c1", 5, { confirmee: true, montants: "m" });
    expect(vers).toBe(`${FICHE}?ajoute=5`);
  });

  it("date passée : rien n'est appelé ; dépense à confirmer : retour sur la même date", async () => {
    let vers = await destination(changerDateDebut(formulaire({ id: "c1", date: "2000-01-01" })));
    expect(programme).not.toHaveBeenCalled();
    expect(vers).toContain("erreur=");
    campagne.mockResolvedValue(detail("scheduled"));
    programme.mockResolvedValue({ ok: false, message: "À confirmer.", confirmation: {} });
    vers = await destination(changerDateDebut(formulaire({ id: "c1", date: "2999-02-01" })));
    expect(vers).toContain(`${FICHE}?date=2999-02-01&erreur=À confirmer.`);
  });

  it("arrêter : annule seulement ce qui est en file ; pause depuis la fiche : retour sur la fiche", async () => {
    await destination(arreterCampagne(formulaire({ id: "c1" })));
    expect(annuler).toHaveBeenCalledWith("c1", "running_only");
    const vers = await destination(mettreEnPause(formulaire({ id: "c1", retour: "fiche" })));
    expect(vers).toBe(FICHE);
  });

  it("supprimer : retour à la liste ; refus : sur la fiche", async () => {
    let vers = await destination(supprimerCampagne(formulaire({ id: "c1" })));
    expect(vers).toContain(`/fr/${P}/contenus/campagnes?fait=Campagne supprimée.`);
    supprimer.mockResolvedValue({ ok: false, message: "Réservé aux administrateurs." });
    vers = await destination(supprimerCampagne(formulaire({ id: "c1" })));
    expect(vers).toContain(`${FICHE}?erreur=`);
  });

  it("rôle sans droit : aucune écriture, aucune redirection", async () => {
    role.mockReturnValue("secretary");
    await ajouterArticles(formulaire({ id: "c1", delta: "5" }));
    await supprimerCampagne(formulaire({ id: "c1" }));
    expect(increment).not.toHaveBeenCalled();
    expect(supprimer).not.toHaveBeenCalled();
  });
});

describe("corrections après relecture", () => {
  it("« En panne » compte aussi les mis de côté, et son lien reste sur cette campagne", async () => {
    await rendre();
    expect(screen.getByRole("link", { name: "3" }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/relire?campagne=c1#en-panne`,
    );
  });

  it("archiver une campagne active demande confirmation et dit qu'elle s'arrête", async () => {
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(false);
    await rendre();
    screen.getByRole("button", { name: "Archiver" }).click();
    expect(confirmer).toHaveBeenCalledWith(expect.stringContaining("La campagne s'arrête"));
    confirmer.mockClear();
    cleanup();
    campagne.mockResolvedValue(detail("completed"));
    await rendre();
    screen.getByRole("button", { name: "Archiver" }).click();
    expect(confirmer).not.toHaveBeenCalled();
    confirmer.mockRestore();
  });

  it.each(["draft", "running", "paused", "completed"])(
    "date de début refusée côté serveur sur une campagne %s",
    async (statut) => {
      campagne.mockResolvedValue(detail(statut));
      const vers = await destination(
        changerDateDebut(formulaire({ id: "c1", date: "2999-02-01" })),
      );
      expect(programme).not.toHaveBeenCalled();
      expect(vers).toContain("n'est pas programmée");
    },
  );
});
