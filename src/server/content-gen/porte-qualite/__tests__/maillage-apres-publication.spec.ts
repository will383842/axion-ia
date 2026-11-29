import { describe, expect, it, vi } from "vitest";
import {
  JOURS_MAILLAGE_ENTRANT,
  LIENS_ENTRANTS_MIN,
  cheminDeContenu,
  evaluerLiensEntrants,
  evaluerMaillageApresPublication,
  joursDepuisPublication,
  tacheMaillageApresPublication,
  type PageSourceMaillage,
} from "../maillage-apres-publication";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const MAINTENANT = d("2026-11-28");
const PUBLIE_IL_Y_A = (jours: number) => new Date(MAINTENANT.getTime() - jours * 86_400_000);
const CIBLE = "https://axion-ia.com/fr/blog/cible";

function source(id: string, liensHtml: string): PageSourceMaillage {
  return { id, url: `https://axion-ia.com/fr/blog/${id}`, corpsHtml: liensHtml };
}

const lienVers =
  (url = CIBLE) =>
  (ancre = "lire") =>
    `<p>Voir <a href="${url}">${ancre}</a>.</p>`;

describe("comptage des liens entrants", () => {
  it("compte des PAGES SOURCES distinctes, pas les liens répétés", () => {
    const r = evaluerLiensEntrants({
      cible: CIBLE,
      sources: [
        source("a", lienVers()("un") + lienVers()("deux")),
        source("b", lienVers("/fr/blog/cible?utm=1")("trois")),
      ],
    });
    expect(r).toEqual({
      nombre: 2,
      sources: ["https://axion-ia.com/fr/blog/a", "https://axion-ia.com/fr/blog/b"],
    });
    expect(LIENS_ENTRANTS_MIN).toBe(2);
  });

  it("ignore un lien vers soi-même, les ancres et les liens externes", () => {
    const r = evaluerLiensEntrants({
      cible: CIBLE,
      sources: [
        source("cible", lienVers()("moi")),
        source("ancre", '<a href="#bas">bas</a>'),
        source("externe", '<a href="https://exemple.fr/fr/blog/cible">externe</a>'),
        source("ok", lienVers("/fr/blog/cible/")("bon")),
      ],
    });
    expect(r?.nombre).toBe(1);
    expect(r?.sources).toEqual(["https://axion-ia.com/fr/blog/ok"]);
  });

  it("accepte une cible relative au site", () => {
    const r = evaluerLiensEntrants({
      cible: "/fr/blog/cible",
      sources: [source("a", lienVers("/fr/blog/cible")("bon"))],
    });
    expect(r?.nombre).toBe(1);
  });

  it("accepte une URL sans schéma (« axion-ia.com/fr/blog/x »)", () => {
    expect(cheminDeContenu("axion-ia.com/fr/blog/cible")).toBe("/fr/blog/cible");
    expect(cheminDeContenu("www.axion-ia.com/fr/blog/cible/")).toBe("/fr/blog/cible");
  });

  it("une cible hors du site est non évaluée (null)", () => {
    expect(
      evaluerLiensEntrants({
        cible: "https://exemple.fr/fr/blog/cible",
        sources: [source("a", lienVers()("bon"))],
      }),
    ).toBeNull();
  });
});

describe("évaluation à J+7", () => {
  const avecSources = (sources: ReadonlyArray<PageSourceMaillage>) => ({
    cible: CIBLE,
    publieLe: PUBLIE_IL_Y_A(JOURS_MAILLAGE_ENTRANT),
    maintenant: MAINTENANT,
    liensEntrants: evaluerLiensEntrants({ cible: CIBLE, sources }),
  });

  it("avant J+7 : pas encore dû, aucune mesure", () => {
    const e = evaluerMaillageApresPublication({
      cible: CIBLE,
      publieLe: PUBLIE_IL_Y_A(JOURS_MAILLAGE_ENTRANT - 1),
      maintenant: MAINTENANT,
      liensEntrants: { nombre: 5, sources: [] },
    });
    expect(e.statut).toBe("pas_encore_du");
    expect(e.liensEntrants).toBeNull();
    expect(e.signalement).toBeNull();
  });

  it("2 pages sources à J+7 : conforme", () => {
    const e = evaluerMaillageApresPublication(
      avecSources([
        source("a", lienVers()("un")),
        source("b", lienVers()("deux")),
        source("c", "<p>rien</p>"),
      ]),
    );
    expect(e.statut).toBe("ok");
    expect(e.liensEntrants).toBe(2);
    expect(e.signalement).toBeNull();
  });

  it("1 page source : signalement pour un humain, aucun geste automatique", () => {
    const e = evaluerMaillageApresPublication(avecSources([source("a", lienVers()("un"))]));
    expect(e.statut).toBe("insuffisant");
    expect(e.signalement).toMatchObject({ famille: "liens-entrants", liensEntrants: 1 });
    expect(e.signalement?.motif).toMatch(/Maillage entrant insuffisant/);
    expect(Object.keys(e.signalement ?? {}).sort()).toEqual([
      "famille",
      "liensEntrants",
      "motif",
      "url",
    ]);
  });

  it("0 lien : insuffisant ; mesure indisponible : non évalué (jamais 0)", () => {
    expect(evaluerMaillageApresPublication(avecSources([])).statut).toBe("insuffisant");
    const indispo = evaluerMaillageApresPublication({
      cible: CIBLE,
      publieLe: PUBLIE_IL_Y_A(JOURS_MAILLAGE_ENTRANT),
      maintenant: MAINTENANT,
      liensEntrants: null,
    });
    expect(indispo.statut).toBe("non_evalue");
    expect(indispo.liensEntrants).toBeNull();
    expect(indispo.signalement).toBeNull();
  });

  it("une date invalide n'est pas jugée due", () => {
    const e = evaluerMaillageApresPublication({
      cible: CIBLE,
      publieLe: new Date("x"),
      maintenant: MAINTENANT,
      liensEntrants: { nombre: 0, sources: [] },
    });
    expect(e.statut).toBe("pas_encore_du");
    expect(Number.isNaN(joursDepuisPublication(new Date("x"), MAINTENANT))).toBe(true);
  });
});

describe("tâche de maillage après publication", () => {
  function deps(surcharge: Record<string, unknown> = {}) {
    const faits = new Set<string>();
    return {
      faits,
      lireSources: vi.fn(async () => [source("a", lienVers()("un"))]),
      signaler: vi.fn(async () => undefined),
      dejaFait: vi.fn(async (cle: string) => faits.has(cle)),
      marquer: vi.fn(async (cle: string) => void faits.add(cle)),
      maintenant: () => MAINTENANT,
      ...surcharge,
    };
  }
  const env = { CONTENT_PORTE_QUALITE: "true" };
  const entree = { cible: CIBLE, publieLe: PUBLIE_IL_Y_A(10) };

  it("interrupteur éteint : aucune lecture, aucune écriture", async () => {
    const dp = deps();
    const r = await tacheMaillageApresPublication(entree, dp, {});
    expect(r.issue).toBe("eteint");
    expect(dp.lireSources).not.toHaveBeenCalled();
    expect(dp.signaler).not.toHaveBeenCalled();
    expect(dp.marquer).not.toHaveBeenCalled();
  });

  it("avant J+7 : rien n'est mesuré", async () => {
    const dp = deps();
    const r = await tacheMaillageApresPublication(
      { cible: CIBLE, publieLe: PUBLIE_IL_Y_A(6) },
      dp,
      env,
    );
    expect(r.issue).toBe("pas_encore_du");
    expect(dp.lireSources).not.toHaveBeenCalled();
  });

  it("sous le seuil : un signalement, puis idempotence", async () => {
    const dp = deps();
    const r = await tacheMaillageApresPublication(entree, dp, env);
    expect(r).toEqual({ issue: "insuffisant", liensEntrants: 1 });
    expect(dp.signaler).toHaveBeenCalledTimes(1);
    expect(dp.marquer).toHaveBeenCalledWith(`maillage-j7:${CIBLE}`);
    const encore = await tacheMaillageApresPublication(entree, dp, env);
    expect(encore.issue).toBe("deja_fait");
    expect(dp.signaler).toHaveBeenCalledTimes(1);
  });

  it("corpus indisponible : non évalué, aucune marque (retenté plus tard)", async () => {
    const dp = deps({ lireSources: vi.fn(async () => null) });
    const r = await tacheMaillageApresPublication(entree, dp, env);
    expect(r.issue).toBe("non_evalue");
    expect(dp.signaler).not.toHaveBeenCalled();
    expect(dp.marquer).not.toHaveBeenCalled();
  });

  it("conforme : aucune marque de signalement, mais l'échéance est marquée", async () => {
    const dp = deps({
      lireSources: vi.fn(async () => [
        source("a", lienVers()("un")),
        source("b", lienVers()("deux")),
      ]),
    });
    const r = await tacheMaillageApresPublication(entree, dp, env);
    expect(r).toEqual({ issue: "ok", liensEntrants: 2 });
    expect(dp.signaler).not.toHaveBeenCalled();
    expect(dp.marquer).toHaveBeenCalledWith(`maillage-j7:${CIBLE}`);
  });
});
