// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { coverageCampaign: { findMany } } }));
vi.mock("../campagnes-mois.css", () => ({}));

import { CampagnesDuMois } from "../CampagnesDuMois";
import {
  intervalleCampagne,
  lireCampagnesDuMois,
  type CampagneCalendrier,
} from "../lire-campagnes-mois";

afterEach(() => {
  cleanup();
  findMany.mockReset();
});

const P = "pfx-essai";
const MAINTENANT = new Date("2026-12-20T10:00:00Z");

function camp(id: string, status: string, extra: Partial<CampagneCalendrier> = {}) {
  return {
    id,
    name: `Camp ${id}`,
    status,
    dailyArticles: 2,
    totalTargetCount: 10,
    generatedCount: 0,
    durationMode: "fixed",
    startDate: null,
    startedAt: null,
    endDate: null,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    ...extra,
  } as CampagneCalendrier;
}

const d = (iso: string) => new Date(iso);

async function du(campagnes: CampagneCalendrier[], debut: string, fin: string) {
  findMany.mockResolvedValue(campagnes);
  return lireCampagnesDuMois(debut, fin, MAINTENANT);
}

describe("intervalle d'une campagne", () => {
  it("en cours : du début réel à aujourd'hui + restant / rythme", () => {
    const c = camp("r", "running", {
      startedAt: d("2026-12-10T08:00:00Z"),
      generatedCount: 3,
    });
    expect(intervalleCampagne(c, MAINTENANT)).toEqual({ debut: "2026-12-10", fin: "2026-12-24" });
  });

  it("programmée et brouillon : début + total / rythme - 1", () => {
    const c = camp("s", "scheduled", { startDate: d("2027-01-04T08:00:00Z") });
    expect(intervalleCampagne(c, MAINTENANT)).toEqual({ debut: "2027-01-04", fin: "2027-01-08" });
  });

  it("brouillon sans date : aucun intervalle", () => {
    expect(intervalleCampagne(camp("d", "draft"), MAINTENANT)).toEqual({ debut: null, fin: null });
  });

  it("en pause : début réel, sans fin estimée ; la date de fin borne", () => {
    const c = camp("p", "paused", { startedAt: d("2026-11-02T08:00:00Z") });
    expect(intervalleCampagne(c, MAINTENANT)).toEqual({ debut: "2026-11-02", fin: null });
    expect(intervalleCampagne({ ...c, endDate: d("2026-11-30T08:00:00Z") }, MAINTENANT).fin).toBe(
      "2026-11-30",
    );
  });

  it("sans limite : fin ouverte, même avec un total énorme", () => {
    const c = camp("u", "running", {
      durationMode: "unlimited",
      totalTargetCount: 2_000_000_000,
    });
    expect(intervalleCampagne(c, MAINTENANT).fin).toBeNull();
    expect(() =>
      intervalleCampagne({ ...c, durationMode: "fixed", dailyArticles: 1 }, MAINTENANT),
    ).not.toThrow();
  });

  it("jours de Paris : minuit passé à Paris compte pour le lendemain, été comme hiver", () => {
    const hiver = camp("h", "scheduled", { startDate: d("2027-01-31T23:30:00Z") });
    expect(intervalleCampagne(hiver, MAINTENANT).debut).toBe("2027-02-01");
    const ete = camp("e", "scheduled", { startDate: d("2027-03-31T22:30:00Z") });
    expect(intervalleCampagne(ete, MAINTENANT).debut).toBe("2027-04-01");
  });

  it("le changement d'heure ne décale pas la fin", () => {
    const c = camp("s", "scheduled", { startDate: d("2027-03-27T12:00:00Z") });
    expect(intervalleCampagne(c, MAINTENANT)).toEqual({ debut: "2027-03-27", fin: "2027-03-31" });
  });
});

describe("campagnes du mois", () => {
  it("ne lit que les campagnes non archivées des quatre statuts, en une requête", async () => {
    await du([], "2026-12-01", "2026-12-31");
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0]![0].where).toEqual({
      archivedAt: null,
      status: { in: ["running", "scheduled", "draft", "paused"] },
    });
  });

  it("une campagne à cheval apparaît dans les deux mois, pas dans le troisième", async () => {
    const c = camp("s", "scheduled", { startDate: d("2027-01-29T08:00:00Z") });
    expect((await du([c], "2027-01-01", "2027-01-31")).programmees).toHaveLength(1);
    expect((await du([c], "2027-02-01", "2027-02-28")).programmees).toHaveLength(1);
    expect((await du([c], "2027-03-01", "2027-03-31")).programmees).toHaveLength(0);
  });

  it("un brouillon n'est jamais dans « Programmées » ni « En cours »", async () => {
    const r = await du(
      [camp("d", "draft", { startDate: d("2026-12-22T08:00:00Z") })],
      "2026-12-01",
      "2026-12-31",
    );
    expect(r.brouillons.map((c) => c.id)).toEqual(["d"]);
    expect(r.programmees).toEqual([]);
    expect(r.enCours).toEqual([]);
  });

  it("brouillon sans date : seulement dans le mois courant", async () => {
    const c = camp("d", "draft");
    expect((await du([c], "2026-12-01", "2026-12-31")).brouillons).toHaveLength(1);
    expect((await du([c], "2027-01-01", "2027-01-31")).brouillons).toHaveLength(0);
  });
});

describe("bloc « Campagnes du mois »", () => {
  async function rendre(campagnes: CampagneCalendrier[]) {
    const donnees = await du(campagnes, "2026-12-01", "2026-12-31");
    return render(<CampagnesDuMois adminPrefix={P} donnees={donnees} />);
  }

  it("quatre listes, textes exacts, chaque nom mène à la fiche, aucun « Lancer »", async () => {
    await rendre([
      camp("r", "running", { startedAt: d("2026-12-10T08:00:00Z") }),
      camp("s", "scheduled", { startDate: d("2026-12-28T08:00:00Z") }),
      camp("p", "paused", { startedAt: d("2026-12-02T08:00:00Z") }),
      camp("d", "draft", { startDate: d("2026-12-22T08:00:00Z") }),
      camp("e", "draft"),
    ]);
    const bloc = screen.getByRole("region", { name: "Campagnes du mois" });
    expect(
      within(bloc)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(["En cours", "Programmées", "En pause", "Brouillons, non lancés"]);
    const lignes = within(bloc)
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(lignes).toEqual([
      "Camp r — jusqu'au 25 décembre environ, 2 par jour",
      "Camp s — démarre le 28 décembre",
      "Camp p — en pause, rien ne s'écrit",
      "Camp d — début prévu le 22 décembre, non lancée",
      "Camp e — sans date, non lancée",
    ]);
    expect(within(bloc).getByRole("link", { name: "Camp r" }).getAttribute("href")).toBe(
      `/fr/${P}/content-gen/coverage/r`,
    );
    expect(within(bloc).queryByRole("link", { name: /Lancer/ })).toBeNull();
  });

  it("sans limite, et programmée dont la date est passée", async () => {
    await rendre([
      camp("u", "running", { durationMode: "unlimited" }),
      camp("s", "scheduled", { startDate: d("2026-12-19T08:00:00Z") }),
    ]);
    const texte = screen.getByRole("region", { name: "Campagnes du mois" }).textContent;
    expect(texte).toContain("Camp u — sans date de fin, 2 par jour");
    expect(texte).toContain("Camp s — démarre dans quelques minutes");
  });

  it("listes vides masquées ; rien du tout : « Aucune campagne ce mois-ci. »", async () => {
    await rendre([camp("e", "draft")]);
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(1);
    cleanup();
    await rendre([]);
    expect(screen.getByText("Aucune campagne ce mois-ci.")).toBeTruthy();
    expect(screen.queryAllByRole("list")).toHaveLength(0);
  });
});

describe("ce qui traîne reste visible au mois courant (relectures du 28/12)", () => {
  it("brouillon à date dépassée depuis des mois", async () => {
    const c = camp("v", "draft", { startDate: d("2026-09-01T08:00:00Z") });
    expect((await du([c], "2026-12-01", "2026-12-31")).brouillons).toHaveLength(1);
    // Jamais dans un autre mois que le sien ou le courant.
    expect((await du([c], "2027-01-01", "2027-01-31")).brouillons).toHaveLength(0);
  });

  it("en cours, date de fin passée : visible, et dite dépassée", async () => {
    const c = camp("w", "running", {
      startedAt: d("2026-09-01T08:00:00Z"),
      endDate: d("2026-10-15T08:00:00Z"),
    });
    const donnees = await du([c], "2026-12-01", "2026-12-31");
    expect(donnees.enCours).toHaveLength(1);
    render(<CampagnesDuMois adminPrefix={P} donnees={donnees} ecriture={true} />);
    expect(screen.getByText(/date de fin dépassée/)).toBeTruthy();
    expect((await du([c], "2027-01-01", "2027-01-31")).enCours).toHaveLength(0);
  });

  it("un brouillon propose « Lancer », seulement à qui peut écrire", async () => {
    const donnees = await du([camp("d", "draft")], "2026-12-01", "2026-12-31");
    const vue = render(<CampagnesDuMois adminPrefix={P} donnees={donnees} ecriture={true} />);
    const lien = screen.getByRole("link", { name: /Lancer Camp d/ });
    expect(lien.getAttribute("href")).toContain("?lancer=d#lancer");
    vue.rerender(<CampagnesDuMois adminPrefix={P} donnees={donnees} ecriture={false} />);
    expect(screen.queryByRole("link", { name: /Lancer/ })).toBeNull();
  });
});
