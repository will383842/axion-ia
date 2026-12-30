import { describe, expect, it } from "vitest";

import { COPY_RESILIATION_EFFECTIVE } from "../apporteur-resiliation-effective";
import { renderEmailTemplate } from "../index";

const INTERDITS = ["reproche", "objectif", "relance", "n'oubliez pas"];

async function rendu(payload: Record<string, unknown>) {
  const r = await renderEmailTemplate("apporteur-resiliation-effective" as never, "fr", payload);
  return { ...r, t: r.text.replace(/\s+/g, " "), html: r.html };
}

describe("apporteur-resiliation-effective", () => {
  it("dit la prise d'effet et les commissions acquises, sans mot interdit", async () => {
    const r = await rendu({ prenom: "Claire", effetLe: "25 décembre 2026" });
    expect(r.t).toContain("25 décembre 2026");
    expect(r.t).toContain("article 12.3");
    expect(r.t).toContain("article 12.2");
    for (const mot of INTERDITS) expect(r.t.toLowerCase()).not.toContain(mot.toLowerCase());
  });

  it("sans argent en jeu : aucun lien", async () => {
    const r = await rendu({ prenom: "Claire", effetLe: "25 décembre 2026" });
    expect(r.html).not.toContain("https://exemple.test/espace");
  });

  it("ne dit jamais que l'espace reste accessible : le lien est coupé à la fin du contrat", async () => {
    for (const argentEnJeu of [false, true]) {
      const r = await rendu({
        prenom: "Claire",
        effetLe: "25 décembre 2026",
        argentEnJeu,
        lien: "https://exemple.test/espace",
      });
      expect(r.t).not.toContain("reste accessible");
      expect(r.t).toContain("Votre accès à l'espace prend fin avec votre contrat");
      expect(r.html).not.toContain("https://exemple.test/espace");
    }
  });

  it("de l'argent reste dû et la page reste ouverte (`lienEspace` posé) : l'e-mail le dit, sans se contredire avec son bouton", async () => {
    const r = await rendu({
      prenom: "Claire",
      effetLe: "25 décembre 2026",
      argentEnJeu: true,
      lienEspace: "https://exemple.test/espace",
    });
    expect(r.t).toContain("Votre espace reste ouvert tant que des commissions vous restent dues");
    // En mode restreint, l'espace actuel ne montre pas les commissions : l'e-mail ne le promet pas.
    expect(r.t).not.toContain("suivre vos commissions");
    expect(r.t).not.toContain("prend fin avec votre contrat");
  });

  it("dit que autofactures, avoirs et décomptes continuent d'arriver par e-mail (art. 12.3) : la coupure de l'espace n'est pas celle des commissions", async () => {
    for (const argentEnJeu of [false, true]) {
      const r = await rendu({ prenom: "Claire", effetLe: "25 décembre 2026", argentEnJeu });
      expect(r.t).toContain("autofactures, vos avoirs et vos décomptes");
      expect(r.t).toContain("par e-mail");
    }
  });

  it("page retirée : la phrase est présente, mot pour mot, seulement avec pageRetiree: true", async () => {
    const phrase =
      "Votre page sur le site d'Axion-IA.com est retirée ce jour, et votre photo n'y est plus visible. Son adresse mène désormais à la liste des collaborateurs.";
    const avec = await rendu({ prenom: "Claire", effetLe: "25 décembre 2026", pageRetiree: true });
    expect(avec.t).toContain(phrase);
    expect(avec.t.indexOf(phrase)).toBeGreaterThan(avec.t.indexOf("Votre accès à l'espace"));
    for (const p of [{}, { pageRetiree: false }, { pageRetiree: "true" }]) {
      const sans = await rendu({ prenom: "Claire", effetLe: "25 décembre 2026", ...p });
      expect(sans.t).not.toContain("est retirée ce jour");
    }
  });

  it("salue par le prénom seul", async () => {
    const r = await rendu({ prenom: "Claire", effetLe: "25 décembre 2026" });
    expect(r.t).toContain("Bonjour Claire,");
  });
});

describe("textes du gabarit : mots exclus", () => {
  it("ne contient ni « Grenoble » ni « gain garanti »", () => {
    const s = JSON.stringify(Object.values(COPY_RESILIATION_EFFECTIVE).map(String)).toLowerCase();
    expect(s).not.toContain("grenoble");
    expect(s).not.toContain("gain garanti");
    expect(s).not.toContain("aucun gain");
  });
});

describe("phrase des réservations maintenues", () => {
  const extra = { prenom: "Claire", effetLe: "25 décembre 2026" };

  it("présente quand la charge le dit", async () => {
    const r = await rendu({ ...extra, reservationsMaintenues: true });
    expect(r.t).toContain(COPY_RESILIATION_EFFECTIVE.maintenues);
  });

  it("par engagement : même droit, sans citer un article absent du contrat", async () => {
    const r = await rendu({ ...extra, reservationsMaintenues: true, maintienParEngagement: true });
    expect(r.t).toContain(COPY_RESILIATION_EFFECTIVE.maintenuesParEngagement);
    expect(r.t).not.toContain("12.1 bis");
  });

  it("sinon : e-mail identique au caractère près", async () => {
    const sans = await rendu(extra);
    const faux = await rendu({ ...extra, reservationsMaintenues: false });
    expect(faux.html).toBe(sans.html);
    expect(faux.text).toBe(sans.text);
    expect(sans.t).not.toContain("12.1 bis");
  });
});
