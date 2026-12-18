/** Lot 10D : rôle « alt » (R-alt), pur. Aucun réseau : l'appel au modèle est simulé. */
import { describe, expect, it, vi } from "vitest";
import { CompteurCout, MODELES_ROLES, MODELE_SONNET, type AppelModele } from "./commun";
import { LONGUEUR_ALT_MAX, reformulerAlt } from "./texte-alternatif";

const appelRendant = (texte: string, coutUsd = 0.003): AppelModele =>
  vi.fn(async () => ({ texte, coutUsd }));
const ENTREE = {
  description: "a laptop on a wooden desk next to a cup of coffee",
  titre: "Piloter ses tâches",
};

describe("rôle alt : texte alternatif", () => {
  it("tourne en Sonnet, jamais Opus", () => {
    expect(MODELES_ROLES.alt).toBe(MODELE_SONNET);
  });

  it("rend l'alt reformulé et le coût, via le rôle « alt »", async () => {
    const appel = appelRendant(
      '{"alt":"Ordinateur portable posé sur un bureau en bois, à côté d\'une tasse de café"}',
    );
    const compteur = new CompteurCout();
    const r = await reformulerAlt(ENTREE, appel, compteur);
    expect(r.erreur).toBeNull();
    expect(r.alt).toBe(
      "Ordinateur portable posé sur un bureau en bois, à côté d'une tasse de café",
    );
    expect(compteur.parRole.alt).toBeCloseTo(0.003);
    expect(appel).toHaveBeenCalledWith(
      expect.objectContaining({ role: "alt", modele: MODELE_SONNET }),
    );
  });

  it("retire le préfixe « Image de / Photo de » et les espaces superflus", async () => {
    const r = await reformulerAlt(
      ENTREE,
      appelRendant('{"alt":"  Photo de  un bureau en bois  "}'),
      new CompteurCout(),
    );
    expect(r.alt).toBe("Un bureau en bois");
  });

  it.each([
    ["trop long", `{"alt":"${"mot ".repeat(60)}"}`],
    ["vide", '{"alt":"   "}'],
    ["HTML", '{"alt":"<b>Un bureau</b>"}'],
    ["adresse web", '{"alt":"Un bureau, voir https://exemple.org/x"}'],
    ["règle de marque", '{"alt":"Un bureau réservez en ligne"}'],
    ["JSON illisible", "pas du JSON"],
  ])("refuse (%s) sans lever : alt nul et erreur renseignée", async (_n, texte) => {
    const r = await reformulerAlt(ENTREE, appelRendant(texte), new CompteurCout());
    expect(r.alt).toBeNull();
    expect(r.erreur).toEqual(expect.any(String));
  });

  it("respecte la longueur maximale", () => {
    expect(LONGUEUR_ALT_MAX).toBe(125);
  });

  it("une description vide n'appelle pas le modèle", async () => {
    const appel = appelRendant('{"alt":"x"}');
    const r = await reformulerAlt({ description: "  ", titre: "t" }, appel, new CompteurCout());
    expect(r.alt).toBeNull();
    expect(appel).not.toHaveBeenCalled();
  });

  it("un coût supérieur à 0,02 $ dépasse le plafond du rôle (lève, c'est l'E/S qui replie)", async () => {
    await expect(
      reformulerAlt(ENTREE, appelRendant('{"alt":"Un bureau"}', 0.05), new CompteurCout()),
    ).rejects.toThrow(/plafond/i);
  });
});
