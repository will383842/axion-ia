// Jeton signé de la page client (lot L5) : valide, expiré, falsifié, autre action, autre demande.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DUREE_LIEN_CLIENT_JOURS,
  adresseLienClient,
  lireLienClient,
  signerLienClient,
} from "../lien-demande-client";
import { libelleCreneau } from "../libelle-creneau";

const ID = "11111111-2222-4333-8444-555555555555";
const AUTRE = "99999999-2222-4333-8444-555555555555";
const RECUE = new Date("2026-12-16T10:00:00Z");
const maintenant = (jours: number) => Math.floor(RECUE.getTime() / 1000) + jours * 86_400;

beforeEach(() => vi.stubEnv("AUTH_SECRET", "secret-de-test-assez-long"));
afterEach(() => vi.unstubAllEnvs());

describe("lien signé du client", () => {
  it("un jeton valide ouvre l'action pour laquelle il a été signé, et elle seule", () => {
    const rien = signerLienClient(ID, "rien_recu", RECUE)!;
    const creneau = signerLienClient(ID, "creneau", RECUE)!;
    expect(lireLienClient(ID, rien, maintenant(1))).toEqual({ ok: true, action: "rien_recu" });
    expect(lireLienClient(ID, creneau, maintenant(1))).toEqual({ ok: true, action: "creneau" });
    expect(rien).not.toBe(creneau);
  });

  it("expire 30 jours après la réception", () => {
    const j = signerLienClient(ID, "creneau", RECUE)!;
    expect(lireLienClient(ID, j, maintenant(DUREE_LIEN_CLIENT_JOURS - 1)).ok).toBe(true);
    expect(lireLienClient(ID, j, maintenant(DUREE_LIEN_CLIENT_JOURS))).toEqual({
      ok: false,
      motif: "expire",
    });
    expect(lireLienClient(ID, j, maintenant(DUREE_LIEN_CLIENT_JOURS + 5))).toEqual({
      ok: false,
      motif: "expire",
    });
  });

  it("refuse un jeton falsifié, tronqué, vide ou d'une autre demande", () => {
    const j = signerLienClient(ID, "creneau", RECUE)!;
    const [echeance, mac] = j.split(".") as [string, string];
    const faux = [
      `${echeance}.${mac.slice(0, -1)}${mac.endsWith("A") ? "B" : "A"}`,
      // échéance repoussée à la main, signature inchangée
      `${Number(echeance) + 86_400 * 365}.${mac}`,
      mac,
      j.slice(0, 20),
      "",
      "../../etc/passwd",
    ];
    for (const f of faux) {
      const r = lireLienClient(ID, f, maintenant(1));
      expect(r).toEqual({ ok: false, motif: "invalide" });
    }
    expect(lireLienClient(AUTRE, j, maintenant(1))).toEqual({ ok: false, motif: "invalide" });
  });

  it("refuse un identifiant qui n'est pas un UUID, et ne signe pas pour lui", () => {
    expect(signerLienClient("abc", "creneau", RECUE)).toBeNull();
    expect(lireLienClient("abc", "x", 0)).toEqual({ ok: false, motif: "invalide" });
  });

  it("sans secret en production, rien n'est signé ni valide", () => {
    vi.stubEnv("AUTH_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(signerLienClient(ID, "creneau", RECUE)).toBeNull();
  });

  it("l'adresse ne porte qu'un identifiant opaque et le jeton", () => {
    const j = signerLienClient(ID, "rien_recu", RECUE)!;
    const url = adresseLienClient("https://axion-ia.com/", ID, j);
    expect(url).toBe(`https://axion-ia.com/fr/demande/${ID}/${j}`);
    expect(url).not.toMatch(/@|\?|=/);
  });
});

describe("libellés de créneau", () => {
  it("jour de la semaine lu dans le code", () => {
    expect(libelleCreneau("2026-12-17_matin")).toEqual({
      court: "jeudi matin",
      long: "jeudi matin (17 décembre)",
    });
    expect(libelleCreneau("2026-12-18_apres_midi")?.court).toBe("vendredi après-midi");
    expect(libelleCreneau("peu_importe")?.court).toBe("peu importe");
  });
  it("refuse un code inconnu ou une date impossible", () => {
    expect(libelleCreneau("2026-02-31_matin")).toBeNull();
    expect(libelleCreneau("n'importe quoi")).toBeNull();
  });
});
