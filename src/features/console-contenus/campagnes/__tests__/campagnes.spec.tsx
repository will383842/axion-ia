// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pause = vi.fn();
const reprise = vi.fn();
const role = vi.fn();
const revalidatePath = vi.fn();
const revalidateTag = vi.fn();

vi.mock("../campagnes.css", () => ({}));
vi.mock("@/features/console-contenus/Cadre", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: role() } }) }));
vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
  unstable_cache: (f: unknown) => f,
}));
vi.mock("@/server/actions/content-gen/coverage", () => ({
  pauseCampaign: (...a: unknown[]) => pause(...a),
  resumeCampaign: (...a: unknown[]) => reprise(...a),
  listCampaigns: async () => ({ rows: [] }),
}));

import { Cartes, groupeDe, trierEnGroupes, type Campagne } from "../Cartes";
import { mettreEnPause, reprendre } from "../actions";
import PageCampagnes from "@/app/[locale]/(console-contenus)/[adminPrefix]/contenus/campagnes/page";

const MAINTENANT = new Date("2026-12-20T10:00:00Z");
function camp(id: string, status: string, startDate: Date | null = null): Campagne {
  return {
    id,
    name: `Camp ${id}`,
    status: status as Campagne["status"],
    totalTargetCount: 10,
    publishedCount: 4,
    startDate,
    endDate: null,
  };
}
const FUTUR = new Date("2027-01-10T00:00:00Z");
const TOUTES = [
  camp("r", "running"),
  camp("p", "paused"),
  camp("s", "scheduled", FUTUR),
  camp("d", "draft", FUTUR),
  camp("c", "completed"),
  camp("f", "failed"),
  camp("x", "cancelled"),
];

describe("tri des campagnes", () => {
  it("trois groupes selon le statut et la date de début", () => {
    const g = trierEnGroupes(TOUTES, MAINTENANT);
    expect(g.en_cours.map((c) => c.id)).toEqual(["r", "p"]);
    expect(g.a_venir.map((c) => c.id)).toEqual(["s", "d"]);
    expect(g.terminees.map((c) => c.id)).toEqual(["c", "f", "x"]);
  });
  it("une programmée dont la date est passée est en cours", () => {
    expect(groupeDe(camp("z", "scheduled", new Date("2026-12-01")), MAINTENANT)).toBe("en_cours");
  });
});

describe("cartes", () => {
  const P = "pfx-essai";
  function rendre(ecriture: boolean) {
    return render(
      <Cartes campagnes={TOUTES} adminPrefix={P} ecriture={ecriture} maintenant={MAINTENANT} />,
    );
  }

  it("affiche les trois titres, un seul niveau h2 sous le h1 attendu, et la barre", () => {
    rendre(true);
    expect(screen.getByRole("heading", { level: 2, name: "En cours (2)" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "À venir (2)" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Terminées (3)" })).toBeTruthy();
    const barre = screen.getAllByRole("progressbar")[0] as HTMLElement;
    expect(barre.getAttribute("aria-valuenow")).toBe("4");
    expect(barre.getAttribute("aria-valuemax")).toBe("10");
    expect(screen.getAllByText("4 / 10 publiés").length).toBe(TOUTES.length);
  });

  it("boutons selon le statut : pause seulement en cours, reprise seulement en pause", () => {
    rendre(true);
    expect(screen.getAllByRole("button", { name: /Mettre en pause/ })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /Reprendre/ })).toHaveLength(1);
  });

  it("aucun bouton d'écriture pour un rôle sans écriture, mais « Ouvrir » reste", () => {
    rendre(false);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getAllByRole("link", { name: /Ouvrir/ })).toHaveLength(TOUTES.length);
  });

  it("« Ouvrir » vise la fiche existante avec le préfixe reçu", () => {
    rendre(true);
    const lien = screen.getByRole("link", { name: /Ouvrir la campagne Camp r/ });
    expect(lien.getAttribute("href")).toBe(`/fr/${P}/content-gen/coverage/r`);
  });

  it("le formulaire envoie l'id de la campagne", () => {
    const { container } = rendre(true);
    const forme = within(
      screen.getByRole("button", { name: /Mettre en pause Camp r/ }).closest("form") as HTMLElement,
    );
    void forme;
    const f = screen
      .getByRole("button", { name: /Reprendre Camp p/ })
      .closest("form") as HTMLFormElement;
    const donnees = new FormData(f);
    expect(donnees.get("id")).toBe("p");
    expect(donnees.get("adminPrefix")).toBe(P);
    expect(container.querySelectorAll("form")).toHaveLength(2);
  });
});

describe("actions serveur", () => {
  beforeEach(() => {
    pause.mockReset().mockResolvedValue({ ok: true });
    reprise.mockReset().mockResolvedValue({ ok: true });
    revalidatePath.mockReset();
    revalidateTag.mockReset();
    role.mockReset();
  });
  function formulaire(id: string) {
    const f = new FormData();
    f.set("id", id);
    f.set("adminPrefix", "pfx-essai");
    return f;
  }

  it("pause : appelle pauseCampaign avec l'id puis rafraîchit page et pastilles", async () => {
    role.mockReturnValue("admin");
    await mettreEnPause(formulaire("abc"));
    expect(pause).toHaveBeenCalledWith("abc");
    expect(revalidatePath).toHaveBeenCalledWith("/fr/pfx-essai/contenus/campagnes");
    expect(revalidateTag.mock.calls[0]?.[0]).toBe("console-contenus:compteurs");
  });

  it("reprise : appelle resumeCampaign", async () => {
    role.mockReturnValue("super_admin");
    await reprendre(formulaire("abc"));
    expect(reprise).toHaveBeenCalledWith("abc");
  });

  it("rôle sans écriture : rien n'est appelé", async () => {
    role.mockReturnValue("lecteur");
    await mettreEnPause(formulaire("abc"));
    expect(pause).not.toHaveBeenCalled();
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});

describe("page", () => {
  it("« + Nouvelle campagne » est un simple lien vers l'assistant existant, un seul h1", async () => {
    role.mockReturnValue("admin");
    render(await PageCampagnes({ params: Promise.resolve({ adminPrefix: "pfx-essai" }) }));
    const lien = document.getElementById("nouvelle") as HTMLAnchorElement;
    expect(lien.tagName).toBe("A");
    expect(lien.getAttribute("href")).toBe("/fr/pfx-essai/content-gen/campaigns/new");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });
});
