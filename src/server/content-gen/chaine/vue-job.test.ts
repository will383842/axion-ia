/** Lot L7 (conception § 6, test 29) : panneau « Chaîne », contenus en cours, alarme de la porte. */
import { describe, expect, it } from "vitest";
import {
  ECHANTILLON_MIN_PORTE,
  SEUIL_ALARME_PORTE,
  construireContenusEnCours,
  construirePanneauChaine,
  evaluerAlarmePorte,
  type RefusJob,
} from "./vue-job";

const ok = <T>(valeur: T) => ({ etat: "ok", valeur }) as const;
const indispo = { etat: "indisponible", raison: "Lecture impossible." } as const;
const refus: RefusJob = {
  role: "porte",
  code: "lien_mort",
  critere: "B13",
  section: "2",
  preuve: "/fr/x : 404",
  tentative: 1,
  versionPorte: "v1",
  createdAt: new Date("2026-12-05T10:00:00Z"),
};

describe("construirePanneauChaine : cause", () => {
  it("reprend le détail écrit par la chaîne, null s'il n'y en a pas", () => {
    const avec = construirePanneauChaine(
      { chaine: { issue: "repli_humain", detail: "plafond du blog Claude atteint" } },
      ok([]),
      ok([]),
    );
    const sans = construirePanneauChaine({ chaine: { issue: "reporte" } }, ok([]), ok([]));
    expect(avec.etat === "ok" && avec.valeur.detail).toBe("plafond du blog Claude atteint");
    expect(sans.etat === "ok" && sans.valeur.detail).toBeNull();
  });
});

describe("construirePanneauChaine", () => {
  it("test 29 : sortie absente, sans objet chaîne ou illisible : « indisponible », jamais un panneau à zéro", () => {
    for (const sortie of [null, undefined, {}, { chaine: null }, { chaine: {} }, "x", []]) {
      const r = construirePanneauChaine(sortie, ok([]), ok([]));
      expect(r.etat).toBe("indisponible");
    }
  });

  it("lit l'état, le coût, les réécritures, la note et la version de la porte", () => {
    const r = construirePanneauChaine(
      { chaine: { issue: "a_relire", coutUsd: 1.5, reecritures: 1, note: 88, versionPorte: "v1" } },
      ok([refus]),
      ok([{ role: "redacteur", usd: 0.4 }]),
    );
    expect(r.etat).toBe("ok");
    if (r.etat !== "ok") return;
    expect(r.valeur).toMatchObject({
      issue: "a_relire",
      voie: "api",
      coutUsd: 1.5,
      reecritures: 1,
      note: 88,
      versionPorte: "v1",
    });
    expect(r.valeur.refus).toEqual({ etat: "ok", valeur: [refus] });
    expect(r.valeur.parRole).toEqual({ etat: "ok", valeur: [{ role: "redacteur", usd: 0.4 }] });
  });

  it("un chiffre manquant reste null (affiché « indisponible »), jamais 0", () => {
    const r = construirePanneauChaine(
      { chaine: { issue: "abandonne", code: "dossier_insuffisant" } },
      ok([]),
      ok([]),
    );
    if (r.etat !== "ok") throw new Error("attendu ok");
    expect(r.valeur.coutUsd).toBeNull();
    expect(r.valeur.reecritures).toBeNull();
    expect(r.valeur.note).toBeNull();
    expect(r.valeur.code).toBe("dossier_insuffisant");
  });

  it("voie dépôt : corrections non appliquées et texte d'avant", () => {
    const r = construirePanneauChaine(
      {
        chaine: {
          issue: "a_relire",
          voie: "depot",
          corrections: [
            { section: 1, probleme: "chiffre sans source", demandeePar: "verificateur" },
            { nimporte: 1 },
          ],
          avant: { directAnswer: "Avant.", bodyHtml: "<p>avant</p>" },
        },
      },
      ok([]),
      ok([]),
    );
    if (r.etat !== "ok") throw new Error("attendu ok");
    expect(r.valeur.voie).toBe("depot");
    expect(r.valeur.corrections).toEqual([
      { section: "1", probleme: "chiffre sans source", demandeePar: "verificateur" },
    ]);
    expect(r.valeur.avant?.bodyHtml).toBe("<p>avant</p>");
  });

  it("relecture 1c : refus ou coûts illisibles restent « indisponible » jusqu'à l'écran, jamais une liste vide", () => {
    const r = construirePanneauChaine({ chaine: { issue: "reporte" } }, indispo, indispo);
    expect(r.etat).toBe("ok");
    if (r.etat !== "ok") return;
    expect(r.valeur.refus).toEqual(indispo);
    expect(r.valeur.parRole).toEqual(indispo);
  });

  it("relecture 1c : la voie se déduit du créateur quand l'écrivain ne l'a pas posée", () => {
    const sortie = { chaine: { issue: "a_relire" } };
    const voie = (createdBy: string | null, s: unknown = sortie) => {
      const r = construirePanneauChaine(s, ok([]), ok([]), { createdBy });
      return r.etat === "ok" ? r.valeur.voie : null;
    };
    expect(voie("depot-manuel")).toBe("depot");
    expect(voie(null)).toBe("api");
    expect(voie("depot-manuel", { chaine: { issue: "a_relire", voie: "api" } })).toBe("api");
    expect(voie(null, { chaine: { issue: "a_relire", voie: "depot" } })).toBe("depot");
  });
});

describe("construireContenusEnCours", () => {
  const maintenant = new Date("2026-12-05T12:00:00Z");
  const job = (o: Partial<Parameters<typeof construireContenusEnCours>[0][number]>) => ({
    id: "j",
    status: "running_qa",
    createdAt: new Date("2026-12-05T11:00:00Z"),
    createdBy: null,
    titre: "Un sujet",
    issue: null,
    ...o,
  });

  it("garde running_qa et les jobs sans issue ; écarte ceux qui ont une issue ou un autre statut", () => {
    const r = construireContenusEnCours(
      [
        job({ id: "a", status: "running_qa", createdBy: "depot-manuel" }),
        job({ id: "b", status: "running" }),
        job({ id: "c", status: "running", issue: "a_relire" }),
        job({ id: "d", status: "needs_review" }),
        job({ id: "e", status: "published" }),
      ],
      maintenant,
    );
    expect(r.map((x) => x.id).sort()).toEqual(["a", "b"]);
    expect(r.find((x) => x.id === "a")).toMatchObject({ voie: "depot", depuisMinutes: 60 });
    expect(r.find((x) => x.id === "b")?.voie).toBe("api");
  });

  it("le plus ancien d'abord ; jamais de durée négative", () => {
    const r = construireContenusEnCours(
      [
        job({ id: "n", createdAt: new Date("2026-12-05T13:00:00Z") }),
        job({ id: "v", createdAt: new Date("2026-12-05T08:00:00Z") }),
      ],
      maintenant,
    );
    expect(r.map((x) => x.id)).toEqual(["v", "n"]);
    expect(r.find((x) => x.id === "n")?.depuisMinutes).toBe(0);
  });
});

describe("evaluerAlarmePorte", () => {
  it("source indisponible : indisponible, jamais 0 %", () => {
    expect(evaluerAlarmePorte({ arrivesALaPorte: indispo, refusesParLaPorte: ok(1) }).niveau).toBe(
      "indisponible",
    );
    expect(evaluerAlarmePorte({ arrivesALaPorte: ok(10), refusesParLaPorte: indispo }).niveau).toBe(
      "indisponible",
    );
  });
  it("sous l'échantillon minimal : aucun taux", () => {
    expect(ECHANTILLON_MIN_PORTE).toBe(5);
    expect(evaluerAlarmePorte({ arrivesALaPorte: ok(4), refusesParLaPorte: ok(4) }).niveau).toBe(
      "echantillon_faible",
    );
  });
  it("plus de la moitié refusée : alarme ; la moitié pile : pas d'alarme", () => {
    expect(SEUIL_ALARME_PORTE).toBe(0.5);
    expect(evaluerAlarmePorte({ arrivesALaPorte: ok(10), refusesParLaPorte: ok(6) }).niveau).toBe(
      "alarme",
    );
    expect(evaluerAlarmePorte({ arrivesALaPorte: ok(10), refusesParLaPorte: ok(5) }).niveau).toBe(
      "ok",
    );
    const a = evaluerAlarmePorte({ arrivesALaPorte: ok(10), refusesParLaPorte: ok(2) });
    expect(a).toMatchObject({ niveau: "ok", taux: 0.2 });
  });
  it("comptes incohérents : indisponible", () => {
    expect(evaluerAlarmePorte({ arrivesALaPorte: ok(5), refusesParLaPorte: ok(9) }).niveau).toBe(
      "indisponible",
    );
    expect(
      evaluerAlarmePorte({ arrivesALaPorte: ok(Number.NaN), refusesParLaPorte: ok(1) }).niveau,
    ).toBe("indisponible");
  });
});
