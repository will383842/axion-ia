// Lot 2 de la déclaration : avenant n° 2, compte à rebours, e-mails de réservation (éteints par défaut),
// textes interdits.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formulesInterdites } from "../challenge-textes-interdits";
import { etatPourApporteur, joursRestantsParis } from "../declaration-regles";
import { avenantEnVigueur, dateEffetAvenant, regleDe } from "../regle-attribution";

const avenant = (numero: number, enregistreAt: string, versionCible = "2.8") => ({
  numero,
  statut: "enregistre",
  enregistreAt: new Date(enregistreAt),
  versionCible,
});

describe("avenant n° 2 : le DERNIER avenant en vigueur", () => {
  const a1 = avenant(1, "2026-12-01T10:00:00Z", "2.8");
  const a2 = avenant(2, "2027-03-01T10:00:00Z", "2.9");

  it("sans date d'effet atteinte, l'avenant n° 2 à effet futur laisse la règle de l'avenant n° 1", () => {
    const avant = new Date("2027-01-15T10:00:00Z");
    expect(avenantEnVigueur([a1, a2], avant)).toBe(a1);
    expect(regleDe({ version: "2.6" }, true, [a1, a2], avant)).toBe("rendez_vous");
  });

  it("un avenant à effet futur seul = ancienne règle", () => {
    expect(regleDe({ version: "2.6" }, true, [a2], new Date("2027-01-15T10:00:00Z"))).toBeNull();
    expect(regleDe({ version: "2.6" }, true, a2, new Date("2027-01-15T10:00:00Z"))).toBeNull();
  });

  it("à sa date d'effet, le dernier avenant devient celui qui compte", () => {
    const apres = new Date("2027-03-02T10:00:00Z");
    expect(avenantEnVigueur([a1, a2], apres)).toBe(a2);
    // Sur une LISTE, la date d'effet est celle du PREMIER avenant (c'est elle qui date la bascule de
    // grille, art. 13.5) : un avenant postérieur ne la déplace jamais.
    expect(dateEffetAvenant([a1, a2])?.getTime()).toBe(dateEffetAvenant(a1)?.getTime());
  });

  it("une liste d'avenants sans `recueAt` lève, comme un avenant seul", () => {
    expect(() => regleDe({ version: "2.6" }, true, [a1])).toThrow();
  });
});

describe("compte à rebours : jours de Paris, côté serveur", () => {
  const fin = new Date("2027-01-24T22:59:59.999Z"); // 23:59:59 Paris, hiver
  it("jours restants entre aujourd'hui (Paris) et le jour du terme", () => {
    expect(joursRestantsParis("reservee", fin, new Date("2027-01-14T09:00:00Z"))).toBe(10);
    expect(joursRestantsParis("reservee", fin, new Date("2027-01-23T09:00:00Z"))).toBe(1);
    expect(joursRestantsParis("reservee", fin, new Date("2027-01-24T05:00:00Z"))).toBe(0);
  });
  it("tard le soir à Paris, le jour est celui de Paris et non d'UTC", () => {
    // 23h30 à Paris le 23 = 22h30 UTC le 23.
    expect(joursRestantsParis("reservee", fin, new Date("2027-01-23T22:30:00Z"))).toBe(1);
    // 00h30 à Paris le 24 = 23h30 UTC le 23 : déjà le dernier jour.
    expect(joursRestantsParis("reservee", fin, new Date("2027-01-23T23:30:00Z"))).toBe(0);
  });
  it("aucun compte à rebours hors « Réservée »", () => {
    expect(joursRestantsParis("expiree", fin, new Date("2027-01-14T09:00:00Z"))).toBeNull();
    expect(joursRestantsParis("reservee", null, new Date("2027-01-14T09:00:00Z"))).toBeNull();
  });
  it("etatPourApporteur porte `joursRestants` et garde l'état et la date d'avant", () => {
    const le = new Date("2027-01-14T09:00:00Z");
    const r = etatPourApporteur(
      {
        statut: "reservee",
        contactEnvoyeAt: le,
        recueAt: new Date("2026-11-25T09:00:00Z"),
        protegeeJusquAt: null,
      },
      le,
      { recueAt: new Date("2026-11-25T09:00:00Z"), reserveeJusquAt: fin } as never,
    );
    expect(r?.etat).toBe("reservee");
    expect(r?.jusquAu).toEqual(fin);
    expect(r?.joursRestants).toBe(10);
  });
});

describe("textes du compte à rebours et du lot", () => {
  it("passent le filtre des formules interdites", async () => {
    const { TEXTES_DECLARATION: T } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/textes-declaration");
    const { COPY_RESERVATION: C } = await import("@/lib/email/templates/apporteur-reservation");
    const textes = [
      T.resteJours(10, "24 janvier 2027"),
      T.resteJours(1, "24 janvier 2027"),
      T.dernierJour,
      C.accuse.corps("Atelier Lumen", "24 janvier 2027"),
      C.accuse.suite,
      C.j10.corps("Atelier Lumen", "24 janvier 2027"),
      C.terminee.corps("Atelier Lumen", "24 janvier 2027"),
    ];
    for (const t of textes) {
      expect(formulesInterdites(t)).toEqual([]);
      expect(t).not.toMatch(/!|garanti|€/i);
      expect(t).not.toMatch(new RegExp(["depuis", "2023"].join("\\s+"), "i"));
    }
    expect(T.dernierJour).toBe("Dernier jour : un rendez-vous réservé avant minuit compte.");
    expect(C.j10.corps("X", "24 janvier 2027")).toContain(
      "Réservée jusqu'au 24 janvier 2027. Aucun rendez-vous".replace("Réservée", "réservée"),
    );
  });

  it("texteEtatAvecReste : « Réservée · Il reste N jours pour un rendez-vous (jusqu'au …) »", async () => {
    const { texteEtatAvecReste } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/textes-declaration");
    const d = new Date("2027-01-24T12:00:00Z");
    const f = () => "24/01/2027";
    expect(texteEtatAvecReste("reservee", d, 5, f)).toBe(
      "Réservée · Il reste 5 jours pour un rendez-vous (jusqu'au 24/01/2027)",
    );
    expect(texteEtatAvecReste("reservee", d, 0, f)).toBe(
      "Réservée · Dernier jour : un rendez-vous réservé avant minuit compte.",
    );
    expect(texteEtatAvecReste("confirmee", d, null, f)).toBe("Confirmée jusqu'au 24/01/2027");
  });
});

// Jour où le terme (24/01/2027 23 h 59 Paris) passe à 10 jours ; fin = lendemain du terme.
const J10 = new Date("2027-01-14T23:30:00Z");
const APRES_TERME = new Date("2027-01-25T06:00:00Z");

// ── E-mails de réservation ────────────────────────────────────────────────────────────────────────
const h = vi.hoisted(() => ({
  envois: [] as Array<Record<string, unknown>>,
  journal: new Set<string>(),
  statut: "reservee",
  echueAt: new Date("2027-01-24T23:00:00Z") as Date | null,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: {
      findUnique: async () => ({
        id: "p1",
        statut: h.statut,
        denomination: "Atelier Lumen",
        apporteur: {
          id: "11111111-1111-4111-8111-111111111111",
          prenom: "Camille",
          nom: "Durand",
          email: "camille@exemple.invalid",
          siren: null,
          versionLien: 1,
        },
      }),
    },
    presentationReservation: {
      findUnique: async () => ({
        reserveeJusquAt: new Date("2027-01-24T22:59:59.999Z"),
        echueAt: h.echueAt,
      }),
    },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("../jeton", () => ({
  urlDossier: (id: string, v: number) =>
    `https://exemple.invalid/apporteur/dossier/${id}/jeton-v${v}`,
}));
vi.mock("../commissions", () => ({ dejaEnvoye: async (k: string) => h.journal.has(k) }));
vi.mock("../envois", () => ({
  envoyer: async (e: Record<string, unknown>) => {
    h.envois.push(e);
    h.journal.add(String(e["jobId"]));
    return "envoye";
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: () => undefined }));

describe("e-mails de réservation à l'apporteur", () => {
  beforeEach(() => {
    h.envois.length = 0;
    h.journal.clear();
    h.statut = "reservee";
    h.echueAt = new Date("2027-01-24T23:00:00Z");
  });
  afterEach(() => {
    delete process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED;
  });

  it.each([undefined, "", "TRUE", "1", " true", "false"])(
    "interrupteur éteint par défaut (valeur « %s ») : rien ne part",
    async (valeur) => {
      if (valeur === undefined) delete process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED;
      else process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED = valeur;
      const m = await import("../emails-reservation");
      expect(m.emailsReservationActifs()).toBe(false);
      expect(await m.envoyerAccuseDeclaration("p1")).toBe(false);
      expect(await m.envoyerRappelDixJours("p1", J10)).toBe(false);
      expect(h.envois).toEqual([]);
    },
  );

  it("allumé : l'accusé porte la date LUE en base et un repli neutre", async () => {
    process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED = "true";
    const m = await import("../emails-reservation");
    expect(await m.envoyerAccuseDeclaration("p1")).toBe(true);
    const e = h.envois[0]!;
    expect(e["gabarit"]).toBe("apporteur-declaration-accuse");
    expect(e["jobId"]).toBe("apporteur-declaration-accuse-p1");
    const payload = e["payload"] as Record<string, unknown>;
    expect(payload["dateFin"]).toBe("24 janvier 2027");
    expect(payload["gabaritRepli"]).toBe("apporteur-lien-espace");
  });

  it("un seul rappel des 10 jours sur deux passages", async () => {
    process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED = "true";
    const m = await import("../emails-reservation");
    expect(await m.envoyerRappelDixJours("p1", J10)).toBe(true);
    expect(await m.envoyerRappelDixJours("p1", J10)).toBe(false);
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]!["gabarit"]).toBe("apporteur-reservation-j10");
  });

  it("D1 : le point des 10 jours ne part que le jour où le terme passe à 10 jours (rattrapage 2 jours)", async () => {
    process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED = "true";
    const m = await import("../emails-reservation");
    // Terme à 4 jours (allumage tardif) : rien. À 11 jours (trop tôt) : rien.
    expect(await m.envoyerRappelDixJours("p1", new Date("2027-01-20T23:30:00Z"))).toBe(false);
    expect(await m.envoyerRappelDixJours("p1", new Date("2027-01-13T22:00:00Z"))).toBe(false);
    // À 7 j 23 h : au-delà du rattrapage de 2 jours : rien.
    expect(await m.envoyerRappelDixJours("p1", new Date("2027-01-16T23:30:00Z"))).toBe(false);
    expect(h.envois).toEqual([]);
    // Rattrapage : à 8 j 1 h du terme, un envoi.
    expect(await m.envoyerRappelDixJours("p1", new Date("2027-01-16T22:00:00Z"))).toBe(true);
    expect(h.envois).toHaveLength(1);
  });

  it("D2 : la fin n'est pas envoyée pour une réservation terminée depuis plus de 2 jours, ni sans date de fin", async () => {
    process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED = "true";
    const m = await import("../emails-reservation");
    h.statut = "terminee";
    h.echueAt = new Date("2027-01-25T00:00:00Z");
    expect(await m.envoyerFinReservation("p1", new Date("2027-01-28T00:00:00Z"))).toBe(false);
    h.echueAt = null;
    expect(await m.envoyerFinReservation("p1", APRES_TERME)).toBe(false);
    expect(h.envois).toEqual([]);
    h.echueAt = new Date("2027-01-25T00:00:00Z");
    expect(await m.envoyerFinReservation("p1", new Date("2027-01-26T23:00:00Z"))).toBe(true);
    expect(await m.envoyerFinReservation("p1", new Date("2027-01-26T23:30:00Z"))).toBe(false);
    expect(h.envois).toHaveLength(1);
  });

  it("la fin de réservation ne part que pour une présentation terminée, une seule fois", async () => {
    process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED = "true";
    const m = await import("../emails-reservation");
    expect(await m.envoyerFinReservation("p1", APRES_TERME)).toBe(false); // encore « reservee »
    h.statut = "terminee";
    expect(await m.envoyerFinReservation("p1", APRES_TERME)).toBe(true);
    expect(await m.envoyerFinReservation("p1", APRES_TERME)).toBe(false);
    expect(h.envois).toHaveLength(1);
  });

  it("même date partout : accusé, rappel et fin portent la même date en clair", async () => {
    process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED = "true";
    const m = await import("../emails-reservation");
    await m.envoyerAccuseDeclaration("p1");
    await m.envoyerRappelDixJours("p1", J10);
    h.statut = "terminee";
    await m.envoyerFinReservation("p1", APRES_TERME);
    const dates = h.envois.map((e) => (e["payload"] as Record<string, unknown>)["dateFin"]);
    expect(new Set(dates)).toEqual(new Set(["24 janvier 2027"]));
  });
});

describe("e-mail de fin de réservation : trente jours de repos, dits une seule fois", () => {
  it("le texte dit les 30 jours une fois, sans « Si elle n'est pas validée »", async () => {
    const { COPY_RESERVATION: C } = await import("@/lib/email/templates/apporteur-reservation");
    const t = C.terminee.corps("Société X", "24 janvier 2027");
    expect(t).not.toContain("Si elle n'est pas validée");
    expect(t.match(/30 jours/g)).toHaveLength(1);
    expect(t).not.toMatch(/trente jours/);
    expect(t).toContain("personne d'autre ne peut la déclarer");
    expect(t).toContain("daté après le 24 janvier 2027");
    expect(C.terminee).not.toHaveProperty("repos");
  });
});
