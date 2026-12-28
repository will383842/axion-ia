// @vitest-environment node
/** Espace client (ADR 0086, lot L4) : règles pures, chemins, interrupteur, origine des formulaires. */
import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ lire: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { setting: { findUnique: d.lire } } }));

import { lienEspaceClientValide } from "@/lib/email/lien-espace-client";
import { SITE_URL } from "@/lib/site-url";
import { refuserSiFerme, vientDuSite, versPage } from "../acces/http";
import {
  aFormeDeJeton,
  estBoitePartagee,
  lienUtilisable,
  nouveauJeton,
  plafondLiensParHeure,
  sessionVivante,
} from "../acces/regles";
import {
  etatDepuisReglage,
  lireEtatEspaceClient,
  lireInterrupteur,
  ouvertPour,
} from "../interrupteur";
import {
  CHEMIN_ACCES,
  CHEMIN_ACCES_INVALIDE,
  CHEMIN_DEMANDER,
  CHEMIN_DEMANDER_ENVOI,
  CHEMIN_ENTRER,
  CHEMIN_QUITTER,
  CHEMIN_QUITTER_PARTOUT,
  CHEMIN_VALIDER,
  COOKIE_PRE_ENTREE,
  COOKIE_SESSION,
  estEspaceClient,
  exigeSessionEspaceClient,
} from "../routes";

const T = new Date("2026-12-27T12:00:00Z");
const avant = (ms: number) => new Date(T.getTime() - ms);
const JOUR = 86_400_000;

describe("jetons", () => {
  it("256 bits, jamais deux fois le même, et l'e-mail accepte l'adresse", () => {
    const tires = Array.from({ length: 200 }, nouveauJeton);
    expect(new Set(tires).size).toBe(200);
    for (const j of tires) {
      expect(aFormeDeJeton(j)).toBe(true);
      expect(Buffer.from(j, "base64url")).toHaveLength(32);
    }
    const adresse = `${SITE_URL}${CHEMIN_ACCES}/${tires[0]}`;
    expect(lienEspaceClientValide(adresse)).toBe(adresse);
  });

  it.each([undefined, null, "", "a".repeat(42), "a".repeat(44), `${"a".repeat(42)};`, ["a"], 12])(
    "refuse la forme %j",
    (v) => expect(aFormeDeJeton(v)).toBe(false),
  );

  it("un lien : ni servi, ni révoqué, ni expiré à la seconde près", () => {
    const l = { expiresAt: new Date(T.getTime() + 1), revokedAt: null, usedAt: null };
    expect(lienUtilisable(l, T)).toBe(true);
    expect(lienUtilisable({ ...l, expiresAt: T }, T)).toBe(false);
    expect(lienUtilisable({ ...l, usedAt: T }, T)).toBe(false);
    expect(lienUtilisable({ ...l, revokedAt: T }, T)).toBe(false);
  });

  it("une session jamais relue s'éteint sept jours après son ouverture", () => {
    const s = {
      creeLe: avant(7 * JOUR - 1),
      expiresAt: new Date(T.getTime() + JOUR),
      revokedAt: null,
      lastUsedAt: null,
    };
    expect(sessionVivante(s, T)).toBe(true);
    expect(sessionVivante({ ...s, creeLe: avant(7 * JOUR) }, T)).toBe(false);
    expect(sessionVivante({ ...s, revokedAt: T }, T)).toBe(false);
    expect(sessionVivante({ ...s, expiresAt: T }, T)).toBe(false);
  });
});

describe("boîtes partagées", () => {
  it.each([
    "contact@x.fr",
    "RH@x.fr",
    "compta.lyon@x.fr",
    "info+devis@x.fr",
    " facturation-2@x.fr",
  ])("%s", (e) => expect(estBoitePartagee(e)).toBe(true));
  it.each(["camille.dupre@x.fr", "rhea@x.fr", "contactin@x.fr", "c.info@x.fr"])("pas %s", (e) =>
    expect(estBoitePartagee(e)).toBe(false),
  );
});

describe("interrupteur : fermé par défaut", () => {
  it.each([null, undefined, "ouvert", true, [], {}, { etat: "actif" }, { etat: "OUVERT" }])(
    "%j vaut éteint",
    (v) => expect(etatDepuisReglage(v)).toBe("eteint"),
  );

  it("illisible se distingue d'éteint, et n'ouvre rien : 404, ou la réponse prévue", async () => {
    d.lire.mockRejectedValue(new Error("panne"));
    expect(await lireInterrupteur()).toBe("illisible");
    expect((await refuserSiFerme("fr"))?.status).toBe(404);
    const prevue = versPage("/fr/espace-client/documents?echec=1");
    expect(await refuserSiFerme("fr", prevue)).toBe(prevue);
    expect((await refuserSiFerme("en", prevue))?.status).toBe(404);
    d.lire.mockReset().mockResolvedValue(null);
    expect((await refuserSiFerme("fr", prevue))?.status).toBe(404);
    d.lire.mockReset();
  });

  it("base illisible : éteint", async () => {
    d.lire.mockRejectedValueOnce(new Error("panne"));
    expect(await lireEtatEspaceClient()).toBe("eteint");
    d.lire.mockResolvedValueOnce({ value: { etat: "ouvert" } });
    expect(await lireEtatEspaceClient()).toBe("ouvert");
  });

  it("essai : la fiche de test seulement", () => {
    expect([ouvertPour("essai", true), ouvertPour("essai", false)]).toEqual([true, false]);
    expect([ouvertPour("eteint", true), ouvertPour("ouvert", false)]).toEqual([false, true]);
  });
});

describe("chemins", () => {
  it("seules les pages d'accès s'ouvrent sans session", () => {
    for (const c of [
      `${CHEMIN_ACCES}/unJeton`,
      CHEMIN_ENTRER,
      CHEMIN_VALIDER,
      CHEMIN_ACCES_INVALIDE,
      CHEMIN_DEMANDER,
      CHEMIN_DEMANDER_ENVOI,
      CHEMIN_QUITTER,
    ]) {
      expect(exigeSessionEspaceClient(c), c).toBe(false);
      expect(estEspaceClient(c), c).toBe(true);
    }
    for (const c of [
      "/fr/espace-client",
      "/fr/espace-client/",
      "/fr/espace-client/documents",
      CHEMIN_QUITTER_PARTOUT,
      "/fr/espace-client/acces-invalide/x",
      "/fr/espace-client/demander-acces/x",
      "/fr/espace-client/accessoires",
    ]) {
      expect(exigeSessionEspaceClient(c), c).toBe(true);
    }
  });

  it("le reste du site n'est pas concerné", () => {
    for (const c of [
      "/fr",
      "/fr/espace-clients",
      "/fr/espace-client-presentation",
      "/fr/portail/mon-espace",
      "/fr/blog/espace-client",
      "/espace-client",
    ]) {
      expect(estEspaceClient(c), c).toBe(false);
      expect(exigeSessionEspaceClient(c), c).toBe(false);
    }
  });

  it("deux cookies distincts, au préfixe __Secure-", () => {
    expect(COOKIE_PRE_ENTREE).not.toBe(COOKIE_SESSION);
    for (const c of [COOKIE_PRE_ENTREE, COOKIE_SESSION]) expect(c).toMatch(/^__Secure-/);
  });
});

describe("origine d'un formulaire", () => {
  const de = (h: Record<string, string>) => vientDuSite(new Headers(h));
  it("notre site, avec ou sans les en-têtes récents", () => {
    expect(de({ "sec-fetch-site": "same-origin", origin: "null" })).toBe(true);
    expect(de({ origin: new URL(SITE_URL).origin })).toBe(true);
    expect(de({})).toBe(true);
  });
  it.each([
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
    { "sec-fetch-site": "none" },
    { origin: "https://exemple.invalid" },
    { "sec-fetch-site": "same-origin", origin: "https://exemple.invalid" },
  ])("refuse %j", (h) => expect(de(h)).toBe(false));
});

describe("plafond de liens redemandés par heure", () => {
  it.each([
    [0, 15],
    [1, 15],
    [150, 15],
    [151, 16],
    [240, 24],
    [300, 30],
    [100_000, 30],
    [Number.NaN, 15],
  ])("%s membres actifs : %s liens", (membres, attendu) => {
    expect(plafondLiensParHeure(membres)).toBe(attendu);
  });

  it("reste sous la limite d'envoi du worker, partagée avec les convocations et les factures", () => {
    const worker = readFileSync("src/server/queue/workers/email-worker.ts", "utf8");
    const limite = Number(/LIMITE_ENVOIS_PAR_HEURE = (\d+)/.exec(worker)?.[1]);
    expect(plafondLiensParHeure(Number.MAX_SAFE_INTEGER)).toBeLessThan(limite);
  });
});
