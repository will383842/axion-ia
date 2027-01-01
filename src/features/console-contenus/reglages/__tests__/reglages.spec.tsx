// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const getKillSwitch = vi.fn();
const activate = vi.fn();
const deactivate = vi.fn();
const prisma = vi.hoisted(() => ({
  keyword: { count: vi.fn() },
  imageAsset: { count: vi.fn() },
  knowledgeEntry: { count: vi.fn() },
}));

vi.mock("@/auth", () => ({ auth: (...a: unknown[]) => auth(...a) }));
vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("next/cache", () => ({
  unstable_cache: (f: unknown) => f,
  revalidatePath: vi.fn(),
}));
const rafraichirCompteurs = vi.hoisted(() => vi.fn());
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  rafraichirCompteurs,
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/features/console-contenus/reglages/reglages.css", () => ({}));
vi.mock("@/server/actions/content-gen/kill-switch", () => ({
  getKillSwitch: (...a: unknown[]) => getKillSwitch(...a),
  activateKillSwitch: (...a: unknown[]) => activate(...a),
  deactivateKillSwitch: (...a: unknown[]) => deactivate(...a),
}));
vi.mock("@/server/actions/content-gen/plan-365", () => ({
  getParJourPlan365: vi.fn(async () => 12),
}));
const listRss = vi.fn();
const getEcran = vi.fn();
const anciennes = vi.fn();
const getCosts = vi.fn();
vi.mock("@/server/actions/content-gen/rss-sources", () => ({
  listRssSourcesFromDb: (...a: unknown[]) => listRss(...a),
}));
vi.mock("@/server/actions/content-gen/plan-2027-console", () => ({
  getEcranPlan2027: (...a: unknown[]) => getEcran(...a),
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: (...a: unknown[]) => anciennes(...a),
}));
vi.mock("@/server/actions/content-gen/geo", () => ({
  getCostsStats: (...a: unknown[]) => getCosts(...a),
}));
vi.mock("@/server/actions/content-gen/banned-phrases", () => ({
  listBannedPhrases: vi.fn(async () => [{}, {}]),
}));

import PageReglages from "../../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/page";
import { mettreEnPause, reprendre } from "../actions";

const P = "pfx-essai";

async function rendre(role: string, erreur?: string) {
  auth.mockResolvedValue({ user: { role } });
  const ui = await PageReglages({
    params: Promise.resolve({ adminPrefix: P }),
    searchParams: Promise.resolve({ erreur }),
  });
  return render(ui);
}

const ecran = (lectureSeule: object, connu = true) => ({
  lectureSeule: {
    relectureObligatoire: true,
    publicationAutoAllumee: false,
    ...lectureSeule,
  },
  serveur: { connu },
});

beforeEach(() => {
  auth.mockReset();
  listRss.mockReset().mockResolvedValue([{}, {}, {}]);
  getEcran.mockReset().mockResolvedValue(ecran({}));
  anciennes.mockReset().mockResolvedValue([]);
  getCosts.mockReset().mockResolvedValue({
    totalMonthUsd: 62,
    providers: [
      { provider: "anthropic", monthlyCapUsd: 100, currentMonthSpentUsd: 62, enabled: true },
    ],
  });
  getKillSwitch.mockReset().mockResolvedValue({ active: false });
  activate.mockReset().mockResolvedValue({ ok: true });
  rafraichirCompteurs.mockReset();
  deactivate.mockReset().mockResolvedValue({ ok: true });
  prisma.keyword.count.mockReset().mockResolvedValue(40);
  prisma.imageAsset.count.mockReset().mockResolvedValue(1500);
  prisma.knowledgeEntry.count.mockReset().mockResolvedValue(7);
});
afterEach(cleanup);

describe("réglages de la console contenus", () => {
  it("affiche les six chiffres et un seul h1", async () => {
    await rendre("admin");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const liens = screen.getAllByRole("link").filter((a) => !a.closest(".cc-reg-techniques"));
    expect(liens).toHaveLength(6);
    const texte = liens.map((l) => l.textContent ?? "").join("|");
    for (const attendu of ["12", "40", "3", /1.500/, "7", "2"]) {
      expect(texte).toMatch(attendu instanceof RegExp ? attendu : new RegExp(attendu));
    }
  });

  it("« — » quand une lecture échoue, les autres tuiles restent", async () => {
    prisma.keyword.count.mockRejectedValue(new Error("base"));
    getKillSwitch.mockRejectedValue(new Error("base"));
    await rendre("admin");
    const tuile = screen.getByRole("link", { name: /Mots-clés/ });
    expect(within(tuile).getByText("—")).toBeTruthy();
    expect(screen.getByRole("link", { name: /banque de photos/ }).textContent).toMatch(/1.500/);
    expect(screen.getByText("État inconnu")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("administrateur : pause avec motif obligatoire et confirmation", async () => {
    const { container } = await rendre("admin");
    const motif = screen.getByLabelText(/Motif de la pause/) as HTMLInputElement;
    expect(motif.required).toBe(true);
    expect(motif.name).toBe("motif");
    expect(screen.getByText("Tout mettre en pause")).toBeTruthy();
    // Le motif est dans une petite fenêtre (<details>), fermée tant qu'on n'a pas cliqué.
    expect(motif.closest("details")?.hasAttribute("open")).toBe(false);
    expect(container.querySelector("form")).toBeTruthy();
  });

  it("pause active : « Reprendre » et le motif affiché", async () => {
    getKillSwitch.mockResolvedValue({
      active: true,
      activatedAt: "2026-12-20T10:00:00.000Z",
      reason: "Relecture générale",
    });
    const { container } = await rendre("super_admin");
    const inter = container.querySelector(".cc-inter");
    expect(inter?.className).toBe("cc-inter cc-off");
    expect(container.querySelector(".cc-off")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reprendre" })).toBeTruthy();
    expect(screen.getByText(/Relecture générale/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Tout mettre en pause" })).toBeNull();
  });

  it("« Reprendre » : confirmation de dépense, et la carte dit que la génération est arrêtée", async () => {
    getKillSwitch.mockResolvedValue({ active: true });
    const { container } = await rendre("admin");
    expect(container.textContent).toContain("Rien ne s’écrit ni ne part tant que la pause dure");
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(false);
    screen.getByRole("button", { name: "Reprendre" }).click();
    expect(confirmer).toHaveBeenCalledWith(
      "Relancer la génération ? Les tâches en attente reprendront et peuvent coûter de l'argent.",
    );
    expect(deactivate).not.toHaveBeenCalled();
    confirmer.mockRestore();
  });

  it("boutons masqués pour un lecteur et pour un éditeur", async () => {
    for (const role of ["reader", "editor"]) {
      await rendre(role);
      expect(screen.queryByRole("button")).toBeNull();
      expect(screen.getByText(/Seuls les administrateurs/)).toBeTruthy();
      cleanup();
    }
  });

  it("« Écrans techniques » : replié, administrateurs seulement", async () => {
    for (const role of ["admin", "super_admin"]) {
      const { container } = await rendre(role);
      const bloc = container.querySelector("details.cc-reg-techniques") as HTMLDetailsElement;
      expect(bloc.open).toBe(false);
      expect(bloc.querySelector("summary")!.textContent).toBe("Écrans techniques");
      expect(bloc.querySelectorAll("a")).toHaveLength(5);
      cleanup();
    }
    for (const role of ["editor", "reader"]) {
      const { container } = await rendre(role);
      expect(container.querySelector("details.cc-reg-techniques")).toBeNull();
      cleanup();
    }
  });

  it("les six cartes ouvrent leur page de la console contenus", async () => {
    await rendre("editor");
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(
      ["rythme", "mots-cles", "sources", "photos", "connaissances", "phrases"].map(
        (n) => `/fr/${P}/contenus/reglages/${n}`,
      ),
    );
  });

  it("part du budget : administrateurs seulement", async () => {
    await rendre("admin");
    expect(screen.getByRole("link", { name: /Rythme/ }).textContent).toMatch(/62 % du budget/);
    cleanup();
    getCosts.mockClear();
    await rendre("editor");
    expect(screen.getByRole("link", { name: /Rythme/ }).textContent).not.toMatch(/% du budget/);
    expect(getCosts).not.toHaveBeenCalled();
  });

  it("« Rien ne part sans votre accord » : seulement quand tout est lu et éteint", async () => {
    await rendre("admin");
    expect(screen.getByRole("heading", { name: "Publier dès que j’approuve" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Oui");
    expect(screen.getByText("Rien ne part sans votre accord.")).toBeTruthy();
    cleanup();

    const cas: Array<() => unknown> = [
      () => getEcran.mockResolvedValue(ecran({ relectureObligatoire: false })),
      () => getEcran.mockResolvedValue(ecran({ publicationAutoAllumee: true })),
      () => getEcran.mockResolvedValue(ecran({}, false)),
      () => getEcran.mockRejectedValue(new Error("forbidden")),
      () => listRss.mockResolvedValue([{ enabled: true, autoPublish: true }]),
      () => anciennes.mockResolvedValue([{ enabled: true, autoPublish: true }]),
    ];
    for (const casser of cas) {
      getEcran.mockResolvedValue(ecran({}));
      listRss.mockResolvedValue([]);
      anciennes.mockResolvedValue([]);
      casser();
      await rendre("admin");
      expect(screen.queryByText("Rien ne part sans votre accord.")).toBeNull();
      expect(
        screen.getByText(
          "Un article approuvé part en ligne tout de suite, dans la limite du jour.",
        ),
      ).toBeTruthy();
      cleanup();
    }
  });

  it("actions : motif rogné passé à l'action existante, puis rafraîchissement", async () => {
    const plein = new FormData();
    plein.set("motif", "  Contrôle  ");
    await mettreEnPause(plein);
    expect(activate).toHaveBeenCalledWith("Contrôle");
    expect(rafraichirCompteurs).toHaveBeenCalledTimes(1);

    await reprendre();
    expect(deactivate).toHaveBeenCalledTimes(1);
    expect(rafraichirCompteurs).toHaveBeenCalledTimes(2);
  });

  it("motif vide : pas d'appel, retour avec ?erreur=", async () => {
    const vide = new FormData();
    vide.set("motif", "   ");
    await expect(mettreEnPause(vide)).rejects.toThrow(/REDIRECT:.*\/reglages\?erreur=/);
    expect(activate).not.toHaveBeenCalled();
    expect(rafraichirCompteurs).not.toHaveBeenCalled();
  });

  it("refus ok:false : message en ?erreur=, aucun rafraîchissement", async () => {
    activate.mockResolvedValue({ ok: false, message: "Réservé aux administrateurs." });
    deactivate.mockResolvedValue({ ok: false, message: "Réservé aux administrateurs." });
    const f = new FormData();
    f.set("motif", "Essai");
    await expect(mettreEnPause(f)).rejects.toThrow(/erreur=R%C3%A9serv%C3%A9/);
    await expect(reprendre()).rejects.toThrow(/erreur=R%C3%A9serv%C3%A9/);
    expect(rafraichirCompteurs).not.toHaveBeenCalled();
  });

  it("la page affiche le message d'erreur reçu", async () => {
    await rendre("admin", "Réservé aux administrateurs.");
    expect(screen.getByRole("alert").textContent).toBe("Réservé aux administrateurs.");
  });
});

describe("réglages : corrections après relecture", () => {
  it("les photos supprimées ne sont pas comptées", async () => {
    await rendre("admin");
    expect(prisma.imageAsset.count).toHaveBeenCalledWith({ where: { deletedAt: null } });
  });
});
