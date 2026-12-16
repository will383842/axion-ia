import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ROLES_VOIE_API,
  ROLES_VOIE_DEPOT,
  chaineDoitTraiter,
  chaineDoitTraiterDepot,
  type EnvChaine,
} from "./selection";

const PLAN = { plan365: { id: "E04" } };

const toutAllume = (surcharge: EnvChaine = {}): EnvChaine => ({
  CONTENT_CHAINE_EDITORIALE: "true",
  CONTENT_CHAINE_ROLE_CHERCHEUR: "true",
  CONTENT_CHAINE_ROLE_STRATEG: "true",
  CONTENT_CHAINE_ROLE_COLLECTEUR: "true",
  CONTENT_CHAINE_ROLE_REDACTEUR: "true",
  CONTENT_CHAINE_ROLE_EXPERT: "true",
  CONTENT_CHAINE_ROLE_VERIFICATEUR: "true",
  CONTENT_CHAINE_ROLE_EDITEUR: "true",
  ...surcharge,
});

describe("chaineDoitTraiter (voie API)", () => {
  it("allume quand l'interrupteur général, l'origine plan 365 et tous les rôles de la voie sont là", () => {
    expect(chaineDoitTraiter(PLAN, toutAllume())).toBe(true);
  });

  it("seul « true » exact allume l'interrupteur général", () => {
    for (const valeur of [" true", "true ", "TRUE", "True", "1", "yes", "false", "", "on"]) {
      expect(
        chaineDoitTraiter(PLAN, toutAllume({ CONTENT_CHAINE_EDITORIALE: valeur })),
        JSON.stringify(valeur),
      ).toBe(false);
    }
    const sans = { ...toutAllume() } as Record<string, string | undefined>;
    delete sans.CONTENT_CHAINE_EDITORIALE;
    expect(chaineDoitTraiter(PLAN, sans)).toBe(false);
    expect(chaineDoitTraiter(PLAN, {})).toBe(false);
  });

  it("un rôle de la voie éteint (ou mal écrit) rend faux : la chaîne ne démarre pas", () => {
    expect(ROLES_VOIE_API).toEqual([
      "strateg",
      "collecteur",
      "redacteur",
      "expert",
      "verificateur",
      "editeur",
    ]);
    for (const role of ROLES_VOIE_API) {
      const cle = `CONTENT_CHAINE_ROLE_${role.toUpperCase()}`;
      expect(chaineDoitTraiter(PLAN, toutAllume({ [cle]: "false" })), cle).toBe(false);
      expect(chaineDoitTraiter(PLAN, toutAllume({ [cle]: "TRUE" })), cle).toBe(false);
      expect(chaineDoitTraiter(PLAN, toutAllume({ [cle]: undefined })), cle).toBe(false);
    }
  });

  it("R1 (chercheur) n'est pas un rôle de la voie : l'éteindre n'empêche pas la chaîne", () => {
    expect(chaineDoitTraiter(PLAN, toutAllume({ CONTENT_CHAINE_ROLE_CHERCHEUR: "false" }))).toBe(
      true,
    );
  });

  it("une origine qui n'est pas le plan 365 rend faux", () => {
    for (const charge of [
      undefined,
      null,
      {},
      "plan365",
      42,
      { plan365: null },
      { plan365: "E04" },
      { plan365: ["E04"] },
      { title: "x", primaryKeyword: "x" },
    ]) {
      expect(chaineDoitTraiter(charge, toutAllume()), JSON.stringify(charge)).toBe(false);
    }
  });
});

describe("chaineDoitTraiterDepot (voie dépôt)", () => {
  it("R3, R5, R6, R7 et R4 (réécriture permise, par défaut) sont exigés", () => {
    expect(chaineDoitTraiterDepot(toutAllume())).toBe(true);
    for (const role of [...ROLES_VOIE_DEPOT, "redacteur"]) {
      const cle = `CONTENT_CHAINE_ROLE_${role.toUpperCase()}`;
      expect(chaineDoitTraiterDepot(toutAllume({ [cle]: "false" })), cle).toBe(false);
    }
  });

  it("R2 n'est pas exigé sur la voie dépôt : l'auteur humain est la matière", () => {
    expect(chaineDoitTraiterDepot(toutAllume({ CONTENT_CHAINE_ROLE_STRATEG: "false" }))).toBe(true);
  });

  it("sans réécriture permise, R4 n'est pas exigé", () => {
    const env = toutAllume({ CONTENT_CHAINE_ROLE_REDACTEUR: "false" });
    expect(chaineDoitTraiterDepot(env)).toBe(false);
    expect(chaineDoitTraiterDepot(env, { reecritureAutorisee: false })).toBe(true);
  });

  it("seul « true » exact allume", () => {
    for (const valeur of [" true", "TRUE", "1", "", "false"]) {
      expect(
        chaineDoitTraiterDepot(toutAllume({ CONTENT_CHAINE_EDITORIALE: valeur })),
        JSON.stringify(valeur),
      ).toBe(false);
    }
    expect(chaineDoitTraiterDepot({})).toBe(false);
  });
});

describe("pureté de la sélection", () => {
  it("ne lit ni process.env, ni la base, ni Redis, ni le réseau", () => {
    const source = readFileSync(join(__dirname, "selection.ts"), "utf8");
    expect(source).not.toMatch(
      /process\.env|\bfetch\(|@\/lib\/(prisma|redis)|@prisma|ioredis|bullmq/i,
    );
  });

  it("ne dépend pas de process.env : même réponse quel que soit l'environnement du processus", () => {
    const avant = process.env.CONTENT_CHAINE_EDITORIALE;
    process.env.CONTENT_CHAINE_EDITORIALE = "true";
    try {
      expect(chaineDoitTraiter(PLAN, {})).toBe(false);
      expect(chaineDoitTraiterDepot({})).toBe(false);
    } finally {
      if (avant === undefined) delete process.env.CONTENT_CHAINE_EDITORIALE;
      else process.env.CONTENT_CHAINE_EDITORIALE = avant;
    }
  });
});
