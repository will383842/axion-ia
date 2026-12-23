/** F2 (lot L4) : collision adresse de hub ↔ slug de fiche, dans les deux sens. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/equipe/redirections", () => ({
  estSlugRedirige: async (_db: unknown, s: string) => s === "ancienne-fiche-retiree",
}));

import { estSlugReserve } from "@/lib/equipe/donnees";
import { motifAdresseHubPrise, slugEstUnHub } from "../slugs-hubs";

function db(o: {
  hubs?: Record<string, string>;
  anciennes?: Record<string, string>;
  fiches?: string[];
  auteurs?: string[];
}) {
  return {
    teamMemberType: {
      findFirst: async ({ where }: { where: { hubSlug: string; NOT?: { slug: string } } }) => {
        const type = o.hubs?.[where.hubSlug];
        return type && type !== where.NOT?.slug ? { slug: type } : null;
      },
    },
    siteSetting: {
      findUnique: async () => (o.anciennes ? { value: { adresses: o.anciennes } } : null),
    },
    teamMember: {
      findFirst: async ({ where }: { where: { OR: Array<Record<string, unknown>> } }) => {
        const s = (where.OR[0] as { slug: string }).slug;
        return o.fiches?.includes(s) ? { id: "x" } : null;
      },
    },
    authorProfile: {
      findUnique: async ({ where }: { where: { slug: string } }) =>
        o.auteurs?.includes(where.slug) ? { id: "a" } : null,
    },
    teamMemberRedirection: { findUnique: async () => null, createMany: async () => ({ count: 0 }) },
  };
}

describe("une FICHE ne prend jamais l'adresse d'un hub", () => {
  it("adresses amorcées : réservées dès la validation Zod (estSlugReserve)", () => {
    for (const s of ["mise-en-relation", "developpement", "specialistes-ia", "partenaires"]) {
      expect(estSlugReserve(s)).toBe(true);
    }
    expect(estSlugReserve("camille-lyon")).toBe(false);
  });

  it("adresse d'un type créé en console, actuelle ou ancienne : prise", async () => {
    const d = db({ hubs: { comptabilite: "comptable" }, anciennes: { "compta-old": "comptable" } });
    expect(await slugEstUnHub(d, "comptabilite")).toBe(true);
    expect(await slugEstUnHub(d, "compta-old")).toBe(true);
    expect(await slugEstUnHub(d, "camille-lyon")).toBe(false);
  });

  it("client sans le modèle ou en erreur : « pas un hub » (jamais d'exception)", async () => {
    expect(await slugEstUnHub({}, "comptabilite")).toBe(false);
    const casse = {
      teamMemberType: {
        findFirst: async () => {
          throw new Error("base");
        },
      },
    };
    expect(await slugEstUnHub(casse, "comptabilite")).toBe(false);
  });
});

describe("un TYPE ne prend jamais l'adresse d'une page existante", () => {
  const D = db({
    hubs: { "mise-en-relation": "apporteur", comptabilite: "comptable" },
    fiches: ["camille-lyon"],
    auteurs: ["manon-auteur"],
  });

  it.each([
    ["camille-lyon", "page d'une personne"],
    ["manon-auteur", "page d'auteur"],
    ["ancienne-fiche-retiree", "page retirée"],
    ["williams", "réservée"],
    ["manon", "réservée"],
    ["questionnaire", "réservée"],
    ["carte", "réservée"],
    ["mise-en-relation", "autre type"],
    ["comptabilite", "autre type"],
    ["developpement", "autre type"],
    ["apporteur", "autre type"],
  ])("« %s » refusée (%s)", async (adresse) => {
    expect(await motifAdresseHubPrise(D, adresse, "juriste")).not.toBeNull();
  });

  it("adresse libre : acceptée ; un type garde ses propres adresses", async () => {
    expect(await motifAdresseHubPrise(D, "droit-des-affaires", "juriste")).toBeNull();
    expect(await motifAdresseHubPrise(D, "mise-en-relation", "apporteur")).toBeNull();
    expect(await motifAdresseHubPrise(D, "developpement", "developpeur")).toBeNull();
  });
});
