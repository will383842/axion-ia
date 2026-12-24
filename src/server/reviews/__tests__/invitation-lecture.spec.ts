// Lecture d'une invitation : « expiré » seulement si la signature est JUSTE ; sinon toujours « invalide ».
// Vrais jetons, signés par le module du site ; seule la base est remplacée.
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { reviewInvitation: { findUnique: m.findUnique } } }));

import { signerInvitation } from "@/lib/reviews/jeton-invitation";
import { fabriqueLienSigne } from "@/lib/security/lien-signe";
import { lireInvitation } from "../invitation-lecture";

const ID = randomUUID();
const maintenant = () => Math.floor(Date.now() / 1000);
const EXPIRE = () => signerInvitation(ID, maintenant() - 86_400)!;
const VALABLE = () => signerInvitation(ID, maintenant() + 86_400)!;
const ligne = (extra: Record<string, unknown> = {}) => ({
  id: ID,
  publicCible: "client",
  utiliseeAt: null,
  revoqueeAt: null,
  expireAt: new Date(Date.now() - 86_400_000),
  ...extra,
});
const etat = async (jeton: string, id = ID, cible: "client" | "collaborateur" = "client") => {
  const r = await lireInvitation(id, jeton, cible);
  return r.ok ? "ouverte" : r.etat;
};

beforeEach(() => {
  m.findUnique.mockReset().mockResolvedValue(ligne());
});

describe("lireInvitation : jeton expiré", () => {
  it("vrai jeton expiré : « expirée »", async () => {
    expect(await etat(EXPIRE())).toBe("expiree");
  });
  it("vrai jeton expiré : l'avis déjà donné ou la demande retirée gardent leur vrai message", async () => {
    m.findUnique.mockResolvedValue(ligne({ utiliseeAt: new Date() }));
    expect(await etat(EXPIRE())).toBe("utilisee");
    m.findUnique.mockResolvedValue(ligne({ revoqueeAt: new Date() }));
    expect(await etat(EXPIRE())).toBe("revoquee");
  });
  it("jeton expiré alors que la ligne a été prolongée : jamais ouvert", async () => {
    m.findUnique.mockResolvedValue(ligne({ expireAt: new Date(Date.now() + 86_400_000) }));
    expect(await etat(EXPIRE())).toBe("expiree");
    expect(await etat(VALABLE())).toBe("ouverte");
  });
  it("jeton expiré de l'autre public, ou ligne absente : « invalide »", async () => {
    expect(await etat(EXPIRE(), ID, "collaborateur")).toBe("invalide");
    m.findUnique.mockResolvedValue(null);
    expect(await etat(EXPIRE())).toBe("invalide");
  });
});

describe("lireInvitation : jeton falsifié, toujours « invalide » et jamais lu en base", () => {
  const cas: Record<string, () => string> = {
    "signature altérée, échéance passée": () => {
      const j = EXPIRE();
      const i = j.indexOf(".") + 1;
      return j.slice(0, i) + (j[i] === "A" ? "B" : "A") + j.slice(i + 1);
    },
    "échéance passée modifiée": () => `${maintenant() - 5}.${EXPIRE().split(".")[1]}`,
    "échéance repoussée": () => `${maintenant() + 86_400}.${EXPIRE().split(".")[1]}`,
    "échéance remise à zéro": () => `0.${EXPIRE().split(".")[1]}`,
    "jeton expiré d'une autre invitation": () => signerInvitation(randomUUID(), maintenant() - 9)!,
    "jeton expiré d'un autre domaine": () =>
      fabriqueLienSigne({ domaine: "autre", version: 1, cle: "axion-autre" }).signer(ID, {
        expireA: maintenant() - 9,
      })!,
    "signature sans échéance": () => EXPIRE().split(".")[1]!,
    vide: () => "",
  };
  it.each(Object.entries(cas))("%s", async (_nom, jeton) => {
    expect(await etat(jeton())).toBe("invalide");
    expect(m.findUnique).not.toHaveBeenCalled();
  });
});
