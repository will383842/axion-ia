/** Lot 10D : rôle « alt » (R-alt), pur. Aucun réseau : l'appel au modèle est simulé. */
import { describe, expect, it, vi } from "vitest";
import {
  CONSIGNE_DONNEES,
  CompteurCout,
  encadrerDonnees,
  MODELES_ROLES,
  MODELE_SONNET,
  type AppelModele,
} from "./commun";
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
    ["nom de marque", '{"alt":"Logo Axion-IA sur un écran"}'],
    ["alt vide après retrait du préfixe", '{"alt":"Photo de "}'],
    ["JSON illisible", "pas du JSON"],
  ])("refuse (%s) sans lever : alt nul et erreur renseignée", async (_n, texte) => {
    const r = await reformulerAlt(ENTREE, appelRendant(texte), new CompteurCout());
    expect(r.alt).toBeNull();
    expect(r.erreur).toEqual(expect.any(String));
  });

  it("recopie anglaise refusée (description recopiée ou mots outils anglais)", async () => {
    const identique = await reformulerAlt(
      ENTREE,
      appelRendant(`{"alt":"A Laptop On A Wooden Desk Next To A Cup Of Coffee"}`),
      new CompteurCout(),
    );
    expect(identique.alt).toBeNull();
    const anglais = await reformulerAlt(
      ENTREE,
      appelRendant('{"alt":"Laptop on the desk"}'),
      new CompteurCout(),
    );
    expect(anglais.alt).toBeNull();
    expect(anglais.erreur).toBe("recopie anglaise");
  });

  it("la requête encadre les données et porte la consigne", async () => {
    const appel = appelRendant('{"alt":"Un bureau"}');
    await reformulerAlt(ENTREE, appel, new CompteurCout());
    const requete = (appel as ReturnType<typeof vi.fn>).mock.calls[0]![0] as {
      user: string;
      system: string;
    };
    expect(requete.user).toContain(encadrerDonnees("description-image", ENTREE.description));
    expect(requete.system).toContain(CONSIGNE_DONNEES);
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

  it("un coût supérieur à 0,02 $ : la réponse payée est utilisée, le dépassement est noté", async () => {
    const compteur = new CompteurCout();
    const r = await reformulerAlt(ENTREE, appelRendant('{"alt":"Un bureau"}', 0.05), compteur);
    expect(r.alt).toBe("Un bureau");
    expect(compteur.avertissements).toHaveLength(1);
  });
});
