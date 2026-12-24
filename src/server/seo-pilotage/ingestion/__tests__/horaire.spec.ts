import { describe, expect, it, vi } from "vitest";
import { CLE_HORAIRE, tacheHoraire } from "../horaire";

const maintenant = () => new Date("2026-12-23T05:00:00.000Z"); // 22/12 à 21 h, heure du Pacifique
const allume = { GSC_HORAIRE_ENABLED: "true" };
const prisma = () => ({ contentGenConfig: { upsert: vi.fn() } });
const heure = (i: number) => new Date(Date.UTC(2026, 11, 19, 8 + i)).toISOString();
const ligne = (h: string) => ({ keys: [h], clicks: 1, impressions: 10, ctr: 0.1, position: 3 });

describe("tâche gsc-horaire (P-gsc-4)", () => {
  it("éteinte (défaut, ou valeur approchante) : aucun appel, aucune écriture", async () => {
    for (const env of [{}, { GSC_HORAIRE_ENABLED: "1" }, { GSC_HORAIRE_ENABLED: "TRUE" }]) {
      const p = prisma();
      const recherche = vi.fn();
      const r = await tacheHoraire({ prisma: p as never, recherche, env });
      expect(r).toEqual({ issue: "saute", motif: "eteinte" });
      expect(recherche).not.toHaveBeenCalled();
      expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
    }
  });

  it("demande 3 jours (Pacifique), garde 72 points au plus et marque les partiels", async () => {
    const p = prisma();
    const rows = Array.from({ length: 80 }, (_, i) => ligne(heure(i))).reverse();
    const recherche = vi.fn().mockResolvedValue({
      etat: "ok",
      rows,
      complet: true,
      premiereHeureIncomplete: heure(78),
    });
    const r = await tacheHoraire({ prisma: p as never, recherche, env: allume, maintenant });
    expect(r).toEqual({ issue: "fait", points: 72, partiels: 2 });
    expect(recherche.mock.calls[0]![0]).toEqual({
      startDate: "2026-12-20",
      endDate: "2026-12-22",
      dimensions: ["hour"],
      dataState: "hourly_all",
      type: "web",
    });
    const arg = p.contentGenConfig.upsert.mock.calls[0]![0];
    expect(arg.where).toEqual({ key: CLE_HORAIRE });
    const points = arg.create.value.points;
    expect(points).toHaveLength(72);
    expect(points[0]).toEqual({ heure: heure(8), clics: 1, impressions: 10, partiel: false });
    expect(points.filter((x: { partiel: boolean }) => x.partiel)).toHaveLength(2);
  });

  it("quota ou erreur : le dernier relevé est conservé", async () => {
    for (const etat of ["quota", "refus", "erreur", "identifiants_absents"]) {
      const p = prisma();
      const recherche = vi.fn().mockResolvedValue({ etat, rows: [], complet: false });
      const r = await tacheHoraire({ prisma: p as never, recherche, env: allume, maintenant });
      expect(r).toEqual({ issue: "saute", motif: etat });
      expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
    }
  });

  it("« ok » sans aucune ligne : le relevé précédent est conservé", async () => {
    const p = prisma();
    const recherche = vi.fn().mockResolvedValue({ etat: "ok", rows: [], complet: true });
    const r = await tacheHoraire({ prisma: p as never, recherche, env: allume, maintenant });
    expect(r).toEqual({ issue: "saute", motif: "vide" });
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
  });
});
