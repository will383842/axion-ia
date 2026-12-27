// Lot 5-E1 : la demande d'accord se lit dans le texte publié. Textes INVENTÉS.
import { afterEach, describe, expect, it, vi } from "vitest";

import { accordAffiche } from "../accord-affiche";
import { accordDuReglement } from "../challenge-regles";
import { genererReglement } from "../challenge-reglement-genere";
import { vueDeChallenge } from "../challenge-vue-console";

const DEF = {
  debutLe: "2031-03-01",
  finLe: "2031-03-31",
  paiementJusquAu: "2031-05-15",
  marches: [
    { seuil: 3, montantHtCents: 12_300, typeRecompense: "argent", libelleRecompense: null },
  ],
  prixNetMinimumCents: null,
  carenceJours: null,
} as const;

describe("accordDuReglement", () => {
  it("règlement généré : « demande » seulement quand l'accord est exigé", () => {
    expect(accordDuReglement(genererReglement({ ...DEF, acceptationExigee: true }))).toBe(
      "demande",
    );
    expect(accordDuReglement(genererReglement(DEF))).toBe("aucun");
  });

  it("accents décomposés (copie depuis un Mac) : la même phrase vaut demande", () => {
    expect(
      accordDuReglement(genererReglement({ ...DEF, acceptationExigee: true }).normalize("NFD")),
    ).toBe("demande");
  });

  it("l'acceptation d'un avenant n'est pas une demande d'accord", () => {
    expect(accordDuReglement("Ce challenge s’ouvre à vous si vous acceptez l’avenant.")).toBe(
      "aucun",
    );
  });

  it.each([
    "Vous devez accepter le règlement.",
    "Sans inscription. Vous acceptez ce règlement dans votre espace avant le versement d'une prime.",
  ])("« douteux » : %s", (t) => expect(accordDuReglement(t)).toBe("douteux"));
});

describe("accordAffiche", () => {
  afterEach(() => vi.unstubAllEnvs());
  const texte = genererReglement({ ...DEF, acceptationExigee: true });

  it("allumé et demandé : l'affiche le sait ; éteint ou sans demande : rien ne change", () => {
    expect(accordAffiche(texte)).toEqual({});
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    expect(accordAffiche(texte)).toEqual({ acceptationRequise: true });
    expect(accordAffiche(genererReglement(DEF))).toEqual({});
  });
});

describe("console : l'aperçu de l'affiche suit le même texte", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("demandé : l'aperçu le sait ; sans demande : rien de plus", () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    const vue = (reglement: string) => vueDeChallenge({ reglement } as never);
    expect(vue(genererReglement({ ...DEF, acceptationExigee: true }))).toMatchObject({
      acceptationRequise: true,
    });
    expect(vue(genererReglement(DEF))).not.toHaveProperty("acceptationRequise");
  });
});
