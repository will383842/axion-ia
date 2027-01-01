// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());
const rss = vi.hoisted(() => ({
  listRssSourcesFromDb: vi.fn(),
  getRssSourceByIdFromDb: vi.fn(),
  addRssSourceToDb: vi.fn(),
  updateRssSourceInDb: vi.fn(),
  toggleRssSourceInDb: vi.fn(),
  removeRssSourceFromDb: vi.fn(),
}));
const rafraichirCompteurs = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: (...a: unknown[]) => auth(...a) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/actions/content-gen/rss-sources", () => rss);
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  rafraichirCompteurs,
}));

import PageSources from "../../../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/sources/page";
import {
  ajouterSource,
  basculerSource,
  eteindrePublicationAuto,
  modifierSource,
  retirerSource,
} from "../actions";

const P = "pfx-essai";
const SOURCE = {
  id: "s1",
  name: "Journal officiel",
  url: "https://www.exemple.fr/flux.xml",
  enabled: true,
  verticale: "audit",
  tags: ["ia"],
  pollIntervalMin: 90,
  autoPublish: false,
  language: "fr",
};

function formulaire(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}

async function rendre(role: string) {
  auth.mockResolvedValue({ user: { role } });
  return render(await PageSources({ params: Promise.resolve({ adminPrefix: P }) }));
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { role: "admin" } });
  rss.listRssSourcesFromDb.mockResolvedValue([SOURCE]);
  rss.getRssSourceByIdFromDb.mockResolvedValue(SOURCE);
  rss.removeRssSourceFromDb.mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("page Sources", () => {
  it("une ligne par source, un seul h1, aucune case « publication automatique »", async () => {
    const { container } = await rendre("admin");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("Journal officiel")).toBeTruthy();
    expect(screen.getByRole("link", { name: "exemple.fr" })).toBeTruthy();
    expect(container.textContent).not.toMatch(/publication automatique/i);
    expect(container.querySelector('input[name="autoPublish"]')).toBeNull();
    expect(screen.getByRole("button", { name: "Retirer Journal officiel" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "← Réglages" }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/reglages`,
    );
  });

  it("publication automatique cochée : on peut l'éteindre, jamais l'allumer", async () => {
    rss.listRssSourcesFromDb.mockResolvedValue([{ ...SOURCE, autoPublish: true }]);
    rss.getRssSourceByIdFromDb.mockResolvedValue({ ...SOURCE, autoPublish: true });
    await rendre("editor");
    expect(screen.getByText("Publication automatique : cochée")).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: "Éteindre la publication automatique : Journal officiel",
      }),
    ).toBeTruthy();
    // Même si le formulaire demande le contraire : seule la valeur « éteinte » part.
    await eteindrePublicationAuto(null, formulaire({ id: "s1", autoPublish: "true" }));
    expect(rss.updateRssSourceInDb).toHaveBeenCalledWith(
      "s1",
      expect.objectContaining({ autoPublish: false, enabled: true, name: SOURCE.name }),
    );
    rss.updateRssSourceInDb.mockClear();
    auth.mockResolvedValue({ user: { role: "reader" } });
    expect((await eteindrePublicationAuto(null, formulaire({ id: "s1" }))).ok).toBe(false);
    expect(rss.updateRssSourceInDb).not.toHaveBeenCalled();
  });

  it("vide et panne sont distincts", async () => {
    rss.listRssSourcesFromDb.mockResolvedValue([]);
    await rendre("admin");
    expect(screen.getByText(/Aucune source/)).toBeTruthy();
    cleanup();
    rss.listRssSourcesFromDb.mockRejectedValue(new Error("base"));
    await rendre("admin");
    expect(screen.getByText(/indisponible/)).toBeTruthy();
    expect(screen.queryByText(/Aucune source/)).toBeNull();
  });

  it("éditeur sans retrait ; lecteur sans rien", async () => {
    await rendre("editor");
    expect(screen.queryByRole("button", { name: /Retirer/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Couper Journal officiel" })).toBeTruthy();
    cleanup();
    await rendre("reader");
    expect(screen.queryByRole("button")).toBeNull();
    expect(rss.listRssSourcesFromDb).toHaveBeenCalledTimes(1);
  });

  it("ajout : publication automatique toujours éteinte, même si le formulaire la demande", async () => {
    const r = await ajouterSource(
      null,
      formulaire({ name: "N", url: "https://a.fr/f", autoPublish: "on" }),
    );
    expect(r).toMatchObject({ ok: true });
    expect(rss.addRssSourceToDb).toHaveBeenCalledWith(
      expect.objectContaining({ autoPublish: false }),
    );
    expect(rafraichirCompteurs).toHaveBeenCalled();
  });

  it("refus levé rendu en phrase lisible (doublon, P2002)", async () => {
    for (const e of [
      new Error("url_already_added"),
      Object.assign(new Error("x"), { code: "P2002" }),
    ]) {
      rss.addRssSourceToDb.mockRejectedValueOnce(e);
      expect(await ajouterSource(null, formulaire({ name: "N", url: "https://a.fr/f" }))).toEqual({
        ok: false,
        message: "Cette adresse de flux est déjà dans la liste.",
      });
    }
    rss.toggleRssSourceInDb.mockRejectedValue(new Error("rate_limited:x"));
    const r = await basculerSource(null, formulaire({ id: "s1", enabled: "false" }));
    expect(r.ok).toBe(false);
    expect(rafraichirCompteurs).not.toHaveBeenCalled();
  });

  it("modification : le reste de la source est repris de la base", async () => {
    await modifierSource(
      null,
      formulaire({ id: "s1", name: "Neuf", url: SOURCE.url, autoPublish: "on" }),
    );
    expect(rss.updateRssSourceInDb).toHaveBeenCalledWith("s1", {
      name: "Neuf",
      url: SOURCE.url,
      enabled: true,
      verticale: "audit",
      tags: ["ia"],
      pollIntervalMin: 90,
      autoPublish: false,
      language: "fr",
    });
  });

  it("un lecteur ne déclenche aucune action", async () => {
    auth.mockResolvedValue({ user: { role: "reader" } });
    for (const action of [ajouterSource, basculerSource, modifierSource, retirerSource]) {
      expect((await action(null, formulaire({ id: "s1" })))?.ok).toBe(false);
    }
    expect(rss.addRssSourceToDb).not.toHaveBeenCalled();
    expect(rss.toggleRssSourceInDb).not.toHaveBeenCalled();
    expect(rss.updateRssSourceInDb).not.toHaveBeenCalled();
    expect(rss.removeRssSourceFromDb).not.toHaveBeenCalled();
  });
});
