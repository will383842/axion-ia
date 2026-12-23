import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  lignes: new Map<string, string | null>(),
  erreur: null as string | null,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        if (bd.erreur) throw Object.assign(new Error("x"), { code: bd.erreur });
        return bd.lignes.has(where.id) ? { codeReservation: bd.lignes.get(where.id) } : null;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { codeReservation: string };
      }) => {
        if (bd.erreur) throw Object.assign(new Error("x"), { code: bd.erreur });
        if (bd.lignes.get(where.id) == null && bd.lignes.has(where.id)) {
          bd.lignes.set(where.id, data.codeReservation);
          return { count: 1 };
        }
        return { count: 0 };
      },
    },
  },
}));

import { assurerCodeReservation } from "../code-reservation-base";
import {
  ALPHABET_RESERVATION,
  codeDepuisEmplacement,
  nouveauCodeReservation,
  normaliserCodeReservation,
} from "../code-reservation";
import { lienReservationActif } from "../interrupteur-lien-reservation";
import { cibleLienReservation } from "../lien-reservation";
import { messagesLienReservation } from "../messages-lien-reservation";
import { lireDepuis } from "@/server/calendly/choix-rendez-vous";

beforeEach(() => {
  bd.lignes.clear();
  bd.erreur = null;
  vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "true");
});

describe("code de réservation", () => {
  it("8 signes de l'alphabet, uniques sur 5000 tirages", () => {
    const vus = new Set<string>();
    for (let i = 0; i < 5000; i++) {
      const c = nouveauCodeReservation();
      expect(c).toHaveLength(8);
      expect([...c].every((x) => ALPHABET_RESERVATION.includes(x))).toBe(true);
      vus.add(c);
    }
    expect(vus.size).toBe(5000);
  });

  it("insensible à la casse ; forme invalide refusée", () => {
    expect(normaliserCodeReservation("K3M9P2QZ")).toBe("k3m9p2qz");
    expect(normaliserCodeReservation("k3m9p2q")).toBeNull();
    expect(normaliserCodeReservation("k3m9p2qi")).toBeNull(); // « i » hors alphabet
    expect(codeDepuisEmplacement("DECL-K3M9P2QZ")).toBe("k3m9p2qz");
    expect(codeDepuisEmplacement("accueil-hero")).toBeNull();
    expect(lireDepuis("decl-K3M9P2QZ")).toBe("decl-k3m9p2qz");
  });

  it("interrupteur : seule la valeur exacte « true » allume", () => {
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "TRUE");
    expect(lienReservationActif()).toBe(false);
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "");
    expect(lienReservationActif()).toBe(false);
  });

  it("pose un code une fois, le garde ensuite", async () => {
    bd.lignes.set("p1", null);
    const a = await assurerCodeReservation("p1");
    expect(a).toMatch(/^[0-9a-hjkmnp-tv-z]{8}$/);
    expect(await assurerCodeReservation("p1")).toBe(a);
  });

  it("éteint : ne pose rien", async () => {
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "false");
    bd.lignes.set("p1", null);
    expect(await assurerCodeReservation("p1")).toBeNull();
    expect(bd.lignes.get("p1")).toBeNull();
  });

  it("colonne absente (P2022) ou table absente (P2021) : tolérée, rend null", async () => {
    bd.lignes.set("p1", null);
    for (const code of ["P2022", "P2021"]) {
      bd.erreur = code;
      await expect(assurerCodeReservation("p1")).resolves.toBeNull();
    }
    bd.erreur = "P1001";
    await expect(assurerCodeReservation("p1")).rejects.toMatchObject({ code: "P1001" });
  });
});

describe("redirection /rdv/<code>", () => {
  it("code conforme (casse ignorée) → calendrier du Diagnostic avec depuis=decl-<code>", () => {
    expect(cibleLienReservation(["K3M9P2QZ"])).toBe(
      "/fr/appel?rdv=diagnostic&depuis=decl-k3m9p2qz",
    );
  });
  it("code inconnu, mal formé ou segments en trop → même calendrier, sans emplacement", () => {
    for (const s of [[], ["nimporte"], ["k3m9p2qz", "x"]])
      expect(cibleLienReservation(s)).toBe("/fr/appel?rdv=diagnostic");
  });
});

describe("textes du bloc", () => {
  const m = messagesLienReservation({
    prenom: "Claire",
    entreprise: "Acme",
    lien: "https://axion-ia.com/rdv/k3m9p2qz",
    prenomApporteur: "Paul",
  });
  it("objet et contenus attendus", () => {
    expect(m.emailObjet).toBe("Le premier échange gratuit dont je vous ai parlé");
    expect(m.emailTexte).toContain("Bonjour Claire, suite à notre échange");
    expect(m.emailTexte).toContain("chez Acme");
    expect(m.emailTexte.endsWith("Bien à vous, Paul")).toBe(true);
    expect(m.court).toContain("comme promis");
    expect(m.linkedin).toContain("https://axion-ia.com/rdv/k3m9p2qz Au plaisir, Paul");
    for (const t of [m.emailTexte, m.court, m.linkedin]) expect(t).toContain("/rdv/k3m9p2qz");
  });
  it("aucun !, « garanti », prix, toute formule d’ancienneté « depuis » + année ni « Axion-IA » seul", () => {
    for (const t of [m.emailObjet, m.emailTexte, m.court, m.linkedin]) {
      expect(t).not.toContain("!");
      expect(t.toLowerCase()).not.toContain("garanti");
      expect(t).not.toMatch(/Axion-IA(?!\.com)/);
      expect(t).not.toMatch(/€|euros?|depuis\s+20\d\d/i);
    }
  });
});
