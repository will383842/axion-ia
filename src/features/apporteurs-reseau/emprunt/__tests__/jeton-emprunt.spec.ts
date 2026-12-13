/** « Voir en tant que » : le cookie signé, le segment d'adresse, les rôles, la détection d'écriture. */
import { beforeEach, describe, expect, it } from "vitest";

import { lienDossierBienForme } from "../../jeton";
import {
  adresseEspaceEmprunte,
  cheminCookieEmprunt,
  estRequeteEcriture,
  JETON_EMPRUNT,
  lireEmprunt,
  peutEmprunterEspace,
  signerEmprunt,
} from "../jeton-emprunt";

const ADMIN = "aaaaaaaa-1111-4111-8111-111111111111";
const A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const B = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const MAINTENANT = 1_800_000_000;

beforeEach(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-de-plus-de-trente-deux-caracteres";
});

const signe = (o: Partial<Parameters<typeof signerEmprunt>[0]> = {}) =>
  signerEmprunt({
    adminId: ADMIN,
    apporteurId: A,
    mode: "consultation",
    expireA: MAINTENANT + 1800,
    ...o,
  })!;

describe("le segment d'adresse", () => {
  it("n'est JAMAIS un jeton personnel bien formé", () => {
    expect(lienDossierBienForme(A, JETON_EMPRUNT)).toBe(false);
  });
  it("le cookie est limité à l'espace emprunté de CET apporteur", () => {
    expect(cheminCookieEmprunt(A.toUpperCase())).toBe(`/apporteur/dossier/${A}/voir-en-tant-que`);
    expect(adresseEspaceEmprunte(A, "/supports/kit-reseaux/")).toBe(
      `/apporteur/dossier/${A}/voir-en-tant-que/supports/kit-reseaux`,
    );
  });
});

describe("le cookie signé", () => {
  it("se relit tel qu'il a été posé", () => {
    expect(lireEmprunt(signe({ mode: "action" }), A, MAINTENANT)).toEqual({
      adminId: ADMIN,
      apporteurId: A,
      mode: "action",
      expireA: MAINTENANT + 1800,
    });
  });
  it("ne contient aucun jeton personnel (rien de 43 caractères isolé hors signature)", () => {
    const v = signe();
    expect(v.startsWith(`${ADMIN}.${A}.c.`)).toBe(true);
  });
  it("expiré : null", () => {
    expect(lireEmprunt(signe({ expireA: MAINTENANT }), A, MAINTENANT)).toBeNull();
  });
  it("fait pour un autre apporteur : null", () => {
    expect(lireEmprunt(signe(), B, MAINTENANT)).toBeNull();
  });
  it("altéré (mode, échéance, apporteur, admin) : null", () => {
    const v = signe();
    expect(lireEmprunt(v.replace(".c.", ".a."), A, MAINTENANT)).toBeNull();
    expect(
      lireEmprunt(v.replace(`.${MAINTENANT + 1800}.`, `.${MAINTENANT + 99999}.`), A, MAINTENANT),
    ).toBeNull();
    expect(
      lireEmprunt(v.replace(ADMIN, "cccccccc-1111-4111-8111-111111111111"), A, MAINTENANT),
    ).toBeNull();
  });
  it("sans secret en production : rien n'est signé ni accepté", () => {
    const v = signe();
    const avant = process.env.NODE_ENV;
    delete process.env["AUTH_SECRET"];
    (process.env as Record<string, string>).NODE_ENV = "production";
    try {
      expect(
        signerEmprunt({ adminId: ADMIN, apporteurId: A, mode: "action", expireA: MAINTENANT + 10 }),
      ).toBeNull();
      expect(lireEmprunt(v, A, MAINTENANT)).toBeNull();
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = avant;
    }
  });
  it("valeurs absentes ou folles : null", () => {
    for (const v of [undefined, null, "", "x", "a".repeat(500)]) {
      expect(lireEmprunt(v, A, MAINTENANT)).toBeNull();
    }
  });
});

describe("les rôles", () => {
  it.each(["super_admin", "admin"])("%s peut emprunter", (r) =>
    expect(peutEmprunterEspace(r)).toBe(true),
  );
  it.each(["responsable_qualite", "secretaire", "editor", "reader", "", null, undefined])(
    "%s ne peut pas",
    (r) => expect(peutEmprunterEspace(r)).toBe(false),
  );
});

describe("écriture ou lecture", () => {
  const e = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });
  it("Server Action (next-action) : écriture, quelle que soit la méthode", () => {
    expect(estRequeteEcriture(e({ "next-action": "x" }), "POST")).toBe(true);
    expect(estRequeteEcriture(e({ "next-action": "x", rsc: "1" }), "GET")).toBe(true);
  });
  it("POST : écriture, même avec `rsc: 1` et sans next-action (B1)", () => {
    expect(
      estRequeteEcriture(e({ "content-type": "multipart/form-data; boundary=a" }), "POST"),
    ).toBe(true);
    expect(
      estRequeteEcriture(
        e({ "content-type": "multipart/form-data; boundary=a", rsc: "1" }),
        "POST",
      ),
    ).toBe(true);
    expect(estRequeteEcriture(e({}), "PUT")).toBe(true);
  });
  it("méthode non attestée (proxy non passé, attestation forgée ou expirée) : écriture", () => {
    expect(estRequeteEcriture(e({}), null)).toBe(true);
    expect(estRequeteEcriture(e({ rsc: "1" }), null)).toBe(true);
  });
  it("page, PDF, navigation RSC (GET/HEAD attestés) : lecture", () => {
    expect(estRequeteEcriture(e({}), "GET")).toBe(false);
    expect(estRequeteEcriture(e({ rsc: "1" }), "GET")).toBe(false);
    expect(estRequeteEcriture(e({}), "HEAD")).toBe(false);
  });
  it("GET interne après la redirection d'une action (content-type recopié, rsc: 1) : lecture", () => {
    expect(estRequeteEcriture(e({ "content-type": "text/plain", rsc: "1" }), "GET")).toBe(false);
  });
});
