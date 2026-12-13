/**
 * Lot 4 du plan `PLAN-CHANGEMENT-EMAIL-APPORTEUR-2026-12-12` : ce que la console LIT des changements d'adresse
 * e-mail (historique de la fiche, alerte de l'écran de validation d'IBAN). Base simulée ; règles pures réelles.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const APPORTEUR = "33333333-3333-4333-8333-333333333333";
const ADMIN = "55555555-5555-4555-8555-555555555555";
const JOUR = 86_400_000;

const bd = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  admins: [] as Array<{ id: string; name: string }>,
  erreur: null as null | { code?: string },
  selects: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurChangementEmail: {
      findMany: vi.fn(async (a: { select: Record<string, unknown> }) => {
        bd.selects.push(a.select);
        if (bd.erreur) throw Object.assign(new Error("panne"), bd.erreur);
        return bd.lignes;
      }),
      findFirst: vi.fn(async () => {
        if (bd.erreur) throw Object.assign(new Error("panne"), bd.erreur);
        return bd.lignes[0] ?? null;
      }),
    },
    adminUser: { findMany: vi.fn(async () => bd.admins) },
  },
}));

import {
  adresseChangeeDepuisMoinsDe30Jours,
  lireChangementsAdresse,
} from "../changements-adresse-console";
import {
  adresseChangeeRecemment,
  libelleAuteurChangementAdresse,
  libelleStatutChangementAdresse,
} from "../changements-adresse-libelles";
import { STATUTS_CHANGEMENT_EMAIL } from "../changement-email-regles";

const MAINTENANT = new Date("2026-12-20T10:00:00Z");
const il = (jours: number) => new Date(MAINTENANT.getTime() - jours * JOUR);

function ligne(sur: Record<string, unknown>) {
  return {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    statut: "confirmee",
    origine: "espace",
    acteurId: null,
    ancienMasque: "a***@exemple.invalid",
    nouveauMasque: "n***@exemple.invalid",
    demandeeAt: il(2),
    confirmeeAt: il(2),
    opposeeAt: null,
    motifAbandon: null,
    ...sur,
  };
}

beforeEach(() => {
  bd.lignes = [];
  bd.admins = [];
  bd.erreur = null;
  bd.selects = [];
});

describe("libellés et règle de l'alerte (purs)", () => {
  it("chaque état connu a un libellé français lisible, jamais le code interne", () => {
    for (const s of STATUTS_CHANGEMENT_EMAIL) {
      const l = libelleStatutChangementAdresse(s);
      expect(l).not.toBe("État inconnu");
      expect(l).not.toContain("_");
    }
    expect(libelleStatutChangementAdresse("n_importe_quoi")).toBe("État inconnu");
  });

  it("l'auteur : l'apporteur depuis son espace, ou l'administrateur de la console", () => {
    expect(libelleAuteurChangementAdresse("espace", null)).toBe("L'apporteur, depuis son espace");
    expect(libelleAuteurChangementAdresse("console", "Will")).toBe("Console : Will");
    expect(libelleAuteurChangementAdresse("console", null)).toBe("Console : un administrateur");
  });

  it("l'alerte vaut STRICTEMENT moins de 30 jours", () => {
    expect(adresseChangeeRecemment(il(10), MAINTENANT)).toBe(true);
    expect(adresseChangeeRecemment(il(29.99), MAINTENANT)).toBe(true);
    expect(adresseChangeeRecemment(il(30), MAINTENANT)).toBe(false);
    expect(adresseChangeeRecemment(il(60), MAINTENANT)).toBe(false);
    expect(adresseChangeeRecemment(null, MAINTENANT)).toBe(false);
    // Une date future n'est pas un changement passé.
    expect(adresseChangeeRecemment(new Date(MAINTENANT.getTime() + JOUR), MAINTENANT)).toBe(false);
  });
});

describe("lireChangementsAdresse (fiche de l'apporteur)", () => {
  it("ne lit JAMAIS une adresse en clair : seuls les masques sont demandés à la base", async () => {
    bd.lignes = [ligne({})];
    await lireChangementsAdresse(APPORTEUR, MAINTENANT);
    const demande = Object.keys(bd.selects[0] ?? {});
    expect(demande).toEqual(expect.arrayContaining(["ancienMasque", "nouveauMasque"]));
    for (const interdit of ["ancienEmail", "nouvelEmail", "ancienEmailHash", "nouvelEmailHash"]) {
      expect(demande).not.toContain(interdit);
    }
  });

  it("opposition « sans retour » : `aVerifier` vrai et date d'opposition rendue ; ligne ordinaire : faux", async () => {
    bd.lignes = [
      ligne({ motifAbandon: "opposition_sans_retour", opposeeAt: il(1) }),
      ligne({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }),
    ];
    const r = await lireChangementsAdresse(APPORTEUR, MAINTENANT);
    expect(r.lignes.map((l) => l.aVerifier)).toEqual([true, false]);
    expect(r.lignes[0]!.opposeeAt).toEqual(il(1));
    expect(r.lignes[1]!.opposeeAt).toBeNull();
  });

  it("N1 : la marque « à vérifier » est LEVÉE par une correction console postérieure (adresse vérifiée)", async () => {
    bd.lignes = [
      ligne({
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        origine: "console",
        confirmeeAt: il(0.5),
      }),
      ligne({ motifAbandon: "opposition_sans_retour", opposeeAt: il(1) }),
    ];
    const r = await lireChangementsAdresse(APPORTEUR, MAINTENANT);
    expect(r.lignes.map((l) => l.aVerifier)).toEqual([false, false]);
    // Une correction console ANTÉRIEURE à l'opposition ne lève rien.
    bd.lignes = [
      ligne({ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", origine: "console", confirmeeAt: il(3) }),
      ligne({ motifAbandon: "opposition_sans_retour", opposeeAt: il(1) }),
    ];
    expect(
      (await lireChangementsAdresse(APPORTEUR, MAINTENANT)).lignes.map((l) => l.aVerifier),
    ).toEqual([false, true]);
  });

  it("rend date, origine, auteur (nom de l'administrateur), masques et état", async () => {
    bd.lignes = [ligne({ origine: "console", acteurId: ADMIN })];
    bd.admins = [{ id: ADMIN, name: "Williams" }];
    const r = await lireChangementsAdresse(APPORTEUR, MAINTENANT);
    expect(r.panne).toBe(false);
    expect(r.lignes).toEqual([
      expect.objectContaining({
        origine: "console",
        nomAdmin: "Williams",
        ancienMasque: "a***@exemple.invalid",
        nouveauMasque: "n***@exemple.invalid",
        statut: "confirmee",
      }),
    ]);
  });

  it("une demande à confirmer, non expirée : « demande en attente » avec son échéance (24 h)", async () => {
    const demandeeAt = new Date(MAINTENANT.getTime() - 2 * 3_600_000);
    bd.lignes = [ligne({ statut: "a_confirmer", demandeeAt, confirmeeAt: null })];
    const r = await lireChangementsAdresse(APPORTEUR, MAINTENANT);
    expect(r.enAttente?.nouveauMasque).toBe("n***@exemple.invalid");
    expect(r.enAttente?.echeance.getTime()).toBe(demandeeAt.getTime() + 24 * 3_600_000);
  });

  it("une demande à confirmer de plus de 24 h n'est plus « en attente »", async () => {
    bd.lignes = [ligne({ statut: "a_confirmer", demandeeAt: il(2), confirmeeAt: null })];
    expect((await lireChangementsAdresse(APPORTEUR, MAINTENANT)).enAttente).toBeNull();
  });

  it("table absente (P2021) : historique vide, sans panne", async () => {
    bd.erreur = { code: "P2021" };
    expect(await lireChangementsAdresse(APPORTEUR, MAINTENANT)).toEqual({
      lignes: [],
      enAttente: null,
      panne: false,
    });
  });

  it("autre panne : signalée, sans exception ni détail", async () => {
    bd.erreur = { code: "P1001" };
    expect(await lireChangementsAdresse(APPORTEUR, MAINTENANT)).toEqual({
      lignes: [],
      enAttente: null,
      panne: true,
    });
  });
});

describe("adresseChangeeDepuisMoinsDe30Jours (alerte orange de la validation d'IBAN)", () => {
  it("changement confirmé il y a 10 jours : la date est rendue", async () => {
    bd.lignes = [ligne({ confirmeeAt: il(10) })];
    expect(await adresseChangeeDepuisMoinsDe30Jours(APPORTEUR, MAINTENANT)).toEqual(il(10));
  });

  it("29,99 jours : alerte ; 30 jours pile ou plus : pas d'alerte", async () => {
    bd.lignes = [ligne({ confirmeeAt: il(29.99) })];
    expect(await adresseChangeeDepuisMoinsDe30Jours(APPORTEUR, MAINTENANT)).toEqual(il(29.99));
    bd.lignes = [ligne({ confirmeeAt: il(30) })];
    expect(await adresseChangeeDepuisMoinsDe30Jours(APPORTEUR, MAINTENANT)).toBeNull();
    bd.lignes = [ligne({ confirmeeAt: il(45) })];
    expect(await adresseChangeeDepuisMoinsDe30Jours(APPORTEUR, MAINTENANT)).toBeNull();
  });

  it("retour en arrière : daté par l'opposition (confirmé il y a 40 jours, remis en arrière il y a 5 jours)", async () => {
    bd.lignes = [ligne({ statut: "annulee_retour", confirmeeAt: il(40), opposeeAt: il(5) })];
    expect(await adresseChangeeDepuisMoinsDe30Jours(APPORTEUR, MAINTENANT)).toEqual(il(5));
  });

  it("aucun changement : pas d'alerte ; table absente : pas d'alerte", async () => {
    expect(await adresseChangeeDepuisMoinsDe30Jours(APPORTEUR, MAINTENANT)).toBeNull();
    bd.erreur = { code: "P2021" };
    expect(await adresseChangeeDepuisMoinsDe30Jours(APPORTEUR, MAINTENANT)).toBeNull();
  });

  it("une autre panne remonte (l'écran ne masque pas une alerte de sécurité par erreur)", async () => {
    bd.erreur = { code: "P1001" };
    await expect(adresseChangeeDepuisMoinsDe30Jours(APPORTEUR, MAINTENANT)).rejects.toBeTruthy();
  });
});
