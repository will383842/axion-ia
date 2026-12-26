/** C44 : panne de l'API pendant la relance de collecte. Le bilan de la 1re passe n'est pas perdu. */
import { describe, expect, it } from "vitest";

import { collecterFaits } from "./collecteur-faits";
import { CompteurCout, type AppelModele } from "./commun";

const entree = {
  sujet: "Adopter l'IA dans une PME",
  questionsFactuelles: ["Quelle part des PME utilise l'IA ?"],
  sujetSensible: false,
  maintenant: new Date("2026-11-27T10:00:00Z"),
};

const panneApres = (erreur: unknown): AppelModele => {
  let n = 0;
  return async () => {
    if (++n > 1) throw erreur;
    return {
      texte: '{"faits":[]}',
      coutUsd: 0.2,
      sources: [{ url: "https://www.insee.fr/a", titre: "A", texte: "Texte lu." }],
      lecturesRatees: [{ code: "url_not_accessible" }],
      erreursLecture: ["url_not_accessible"],
    };
  };
};
const erreurApi = (status: number | undefined, code = "appel") =>
  Object.assign(new Error(`API Anthropic : HTTP ${status}`), {
    name: "FactCheckClaudeError",
    code,
    status,
  });

describe("panne pendant la relance de collecte", () => {
  it.each([
    [erreurApi(529), "HTTP 529"],
    [erreurApi(undefined), "réponse illisible ou coupure"],
    [Object.assign(new Error("délai"), { name: "TimeoutError" }), "délai dépassé"],
    [new TypeError("fetch failed"), "réseau"],
  ])("garde le bilan et nomme la panne (%#)", async (erreur, libelle) => {
    const r = await collecterFaits(entree, panneApres(erreur), new CompteurCout());
    expect(r.verdict).toBe("dossier_insuffisant");
    expect(r.panne).toContain("Panne de l'API pendant la relance de collecte");
    expect(r.panne).toContain(libelle);
    expect(r.bilan).toContain("pages lues avec texte 1");
    expect(r.bilan).toContain("erreurs web_fetch 1");
    expect(r.bilan).toContain("relance : interrompue par une panne de l'API");
    expect(r.bilan).toContain("coût dépensé par la collecte 0.20 $");
    expect(r.diagnostic).toContain("pages lues avec texte 1");
  });

  it.each([
    erreurApi(400),
    erreurApi(undefined, "cle_absente"),
    Object.assign(new Error("annulé"), { name: "JobAnnuleError" }),
    new Error("autre chose"),
  ])("ce qui n'est pas une panne remonte comme avant (%#)", async (erreur) => {
    await expect(collecterFaits(entree, panneApres(erreur), new CompteurCout())).rejects.toBe(
      erreur,
    );
  });
});
