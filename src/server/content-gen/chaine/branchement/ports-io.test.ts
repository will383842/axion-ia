/** Lot L4 : parties testables sans base ni réseau des ports réels (conception § 6, tests 18, 19, 23). */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../../shared/generation-log", () => ({ logStep: vi.fn() }));
vi.mock("../../strategie/carte-requetes-source", () => ({ chargerCarteRequetes: vi.fn() }));
vi.mock("../../config-store", () => ({ readContentGenConfigDirect: vi.fn() }));
vi.mock("../../porte-qualite-contexte-reel-io", () => ({ enrichirContexteReel: vi.fn() }));

import { BlogClaudeRefusError } from "../../providers/blog-claude-ledger";
import { PlafondAtteintError } from "../roles/commun";
import { ChaineEteinteError } from "../roles/interrupteur";
import { adressePrivee, appelQuiReporte, briefPretDepuisJson, testerLienExterne } from "./ports-io";

const requete = { role: "strateg", modele: "m", system: "s", user: "u", maxTokens: 1 } as never;

describe("appelQuiReporte : un plafond reporte, il n'abandonne jamais", () => {
  for (const code of [
    "plafond_jour",
    "plafond_mois",
    "suspendu",
    "eteint",
    "credit_refuse",
  ] as const) {
    it(`« ${code} » devient un report (ChaineEteinteError)`, async () => {
      const appel = appelQuiReporte(async () => {
        throw new BlogClaudeRefusError("refus", code);
      });
      await expect(appel(requete)).rejects.toBeInstanceOf(ChaineEteinteError);
    });
  }
  for (const code of ["modele_interdit", "config_invalide"] as const) {
    it(`« ${code} » reste une erreur franche`, async () => {
      const appel = appelQuiReporte(async () => {
        throw new BlogClaudeRefusError("refus", code);
      });
      await expect(appel(requete)).rejects.toBeInstanceOf(BlogClaudeRefusError);
    });
  }
  it("plafond du job entier : abandon motivé « plafond atteint », pas une erreur inattendue", async () => {
    const appel = appelQuiReporte(async () => {
      throw new BlogClaudeRefusError("refus", "plafond_job");
    });
    await expect(appel(requete)).rejects.toBeInstanceOf(PlafondAtteintError);
  });
  it("une réponse normale passe telle quelle", async () => {
    const r = { texte: "x", coutUsd: 0.1, sources: [] };
    expect(await appelQuiReporte(async () => r)(requete)).toBe(r);
  });
});

describe("briefPretDepuisJson (points de reprise, test 18)", () => {
  it("refuse tout ce qui n'est pas une enveloppe valide : pas de demi-rejeu", () => {
    expect(briefPretDepuisJson(null)).toBeNull();
    expect(briefPretDepuisJson([])).toBeNull();
    expect(briefPretDepuisJson({ version: 2 })).toBeNull();
    expect(briefPretDepuisJson({ version: 1, brief: {}, structure: {} })).toBeNull();
  });
});

describe("adressePrivee (anti-SSRF)", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "pas-une-ip",
  ])("%s est refusée", (a) => expect(adressePrivee(a)).toBe(true));
  it.each(["93.184.216.34", "172.32.0.1", "8.8.8.8", "2606:4700:4700::1111"])(
    "%s est publique",
    (a) => expect(adressePrivee(a)).toBe(false),
  );
});

describe("testerLienExterne", () => {
  const publique = async () => ["93.184.216.34"];

  it("suit les redirections à la main et rend le statut et l'URL finale", async () => {
    const requeter = vi
      .fn()
      .mockResolvedValueOnce({ status: 301, location: "https://www.exemple.fr/b" })
      .mockResolvedValueOnce({ status: 200, location: null });
    const r = await testerLienExterne("https://exemple.fr/a", { resoudre: publique, requeter });
    expect(r).toEqual({ statut: 200, urlFinale: "https://www.exemple.fr/b" });
  });

  it("refuse un hôte non public AVANT toute requête", async () => {
    const requeter = vi.fn();
    await expect(
      testerLienExterne("http://localhost/x", { resoudre: publique, requeter }),
    ).rejects.toThrow();
    expect(requeter).not.toHaveBeenCalled();
  });

  it("refuse un nom public qui se résout vers une adresse privée", async () => {
    const requeter = vi.fn();
    await expect(
      testerLienExterne("https://piege.exemple.fr/x", {
        resoudre: async () => ["10.0.0.5"],
        requeter,
      }),
    ).rejects.toThrow(/non publique/);
    expect(requeter).not.toHaveBeenCalled();
  });

  it("une redirection vers une adresse privée est refusée au saut suivant", async () => {
    const resoudre = vi
      .fn()
      .mockResolvedValueOnce(["93.184.216.34"])
      .mockResolvedValueOnce(["127.0.0.1"]);
    const requeter = vi
      .fn()
      .mockResolvedValue({ status: 302, location: "https://interne.exemple.fr/" });
    await expect(
      testerLienExterne("https://exemple.fr/a", { resoudre, requeter }),
    ).rejects.toThrow();
    expect(requeter).toHaveBeenCalledTimes(1);
  });

  it("trop de redirections : jamais 200", async () => {
    const requeter = vi.fn().mockResolvedValue({ status: 302, location: "https://exemple.fr/z" });
    const r = await testerLienExterne("https://exemple.fr/a", { resoudre: publique, requeter });
    expect(r.statut).not.toBe(200);
  });

  it("HEAD refusé (405) : le GET tranche", async () => {
    const requeter = vi
      .fn()
      .mockResolvedValueOnce({ status: 405, location: null })
      .mockResolvedValueOnce({ status: 200, location: null });
    const r = await testerLienExterne("https://exemple.fr/a", { resoudre: publique, requeter });
    expect(r.statut).toBe(200);
    expect(requeter.mock.calls.map((c) => c[1])).toEqual(["HEAD", "GET"]);
  });

  it("schéma non http(s) refusé", async () => {
    await expect(
      testerLienExterne("file:///etc/passwd", { resoudre: publique, requeter: vi.fn() }),
    ).rejects.toThrow();
  });
});
