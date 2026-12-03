// Rattrapage des rendez-vous apporteur non rattachés : ancien rendez-vous rattaché, jamais
// d'écrasement (même en course), non-apporteur ignoré, ambigu = rien, idempotent, essai sans
// écriture, aucune adresse dans les logs. Adresses fictives example.com.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = {
  id: string;
  eventTypeName: string;
  typeRendezVous: string | null;
  inviteeEmail: string;
  linkedSubmissionId: string | null;
  linkedJobApplicationId: string | null;
  rawPayload: unknown;
};
const h = vi.hoisted(() => ({
  lignes: [] as Ligne[],
  fiches: [] as { id: string; nom: string; email: string }[],
  updateMany: vi.fn(),
  course: false,
  plafond: false,
  empreinteEnPanne: null as string | null,
  wheres: [] as unknown[],
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: {
      findMany: async (a: {
        where: { id?: { gt?: string }; linkedSubmissionId?: null };
        cursor?: unknown;
        skip?: number;
        take: number;
      }) => {
        h.wheres.push(a.where);
        expect(a.cursor).toBeUndefined();
        expect(a.skip).toBeUndefined();
        const libre = a.where.linkedSubmissionId === null;
        const gt = a.where.id?.gt;
        return h.lignes
          .filter((l) => (libre ? !l.linkedSubmissionId && !l.linkedJobApplicationId : true))
          .filter((l) => libre || l.linkedSubmissionId || l.linkedJobApplicationId)
          .filter((l) => gt === undefined || l.id > gt)
          .sort((x, y) => (x.id < y.id ? -1 : 1))
          .slice(0, a.take);
      },
      updateMany: (a: { where: { id: string } }) => h.updateMany(a),
    },
  },
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string | null | undefined) => {
    if (e && e === h.empreinteEnPanne) throw new Error("clé absente");
    return e ? `h:${e.toLowerCase()}` : null;
  },
}));
vi.mock("@/server/calendly/rattachement-apporteur", () => ({
  ADAPTATEUR_APPORTEUR: {
    estEchange: () => true,
    ficheParEmpreinte: async (emp: string) =>
      h.fiches.find((f) => `h:${f.email}` === emp)?.id ?? null,
    fichesParNom: async () => [],
    colonne: "linkedSubmissionId",
  },
  chargerFichesPourNomsAvecPlafond: async () => ({
    fiches: h.fiches,
    plafondAtteint: h.plafond,
  }),
  fichesAuNomDans: (liste: typeof h.fiches, nom: string | null) =>
    liste.filter((f) => nom && f.nom.toLowerCase() === nom.toLowerCase()).map((f) => f.id),
}));

import { rattraperRendezVousApporteurs } from "../rattrapage-rendez-vous";

const rdv = (id: string, email: string, nom: string, over: Partial<Ligne> = {}): Ligne => ({
  id,
  eventTypeName: "Échange apporteur d'affaires",
  typeRendezVous: "apporteur",
  inviteeEmail: email,
  linkedSubmissionId: null,
  linkedJobApplicationId: null,
  rawPayload: { invitee: { email, name: nom } },
  ...over,
});

beforeEach(() => {
  h.lignes = [];
  h.fiches = [];
  h.course = false;
  h.plafond = false;
  h.empreinteEnPanne = null;
  h.wheres = [];
  h.updateMany.mockReset();
  h.updateMany.mockImplementation(async (a: { where: { id: string } }) => {
    const l = h.lignes.find((x) => x.id === a.where.id)!;
    if (h.course) return { count: 0 };
    l.linkedSubmissionId = "fiche";
    return { count: 1 };
  });
});

describe("rattraperRendezVousApporteurs", () => {
  it("rattache un ancien rendez-vous non rattaché, par adresse", async () => {
    h.fiches = [{ id: "s1", nom: "Claire Test", email: "claire@example.com" }];
    h.lignes = [rdv("e1", "claire@example.com", "Claire Test")];
    const b = await rattraperRendezVousApporteurs();
    expect(b).toMatchObject({ examines: 1, rattaches: 1, ambigus: 0, sansFiche: 0 });
    expect(h.updateMany.mock.calls[0]![0]).toMatchObject({ where: { id: "e1" } });
  });

  it("ne touche jamais un rendez-vous déjà rattaché (compté, pas examiné)", async () => {
    h.fiches = [{ id: "s1", nom: "A", email: "a@example.com" }];
    h.lignes = [rdv("e1", "a@example.com", "A", { linkedJobApplicationId: "j" })];
    const b = await rattraperRendezVousApporteurs();
    expect(b).toMatchObject({ examines: 0, rattaches: 0, dejaRattaches: 1 });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("course : un lien posé entre la lecture et l'écriture gagne", async () => {
    h.fiches = [{ id: "s1", nom: "A", email: "a@example.com" }];
    h.lignes = [rdv("e1", "a@example.com", "A")];
    h.course = true;
    const b = await rattraperRendezVousApporteurs();
    expect(b.rattaches).toBe(0);
    expect(b.dejaRattaches).toBe(1);
  });

  it("ignore les rendez-vous non apporteur", async () => {
    h.fiches = [{ id: "s1", nom: "A", email: "a@example.com" }];
    h.lignes = [
      rdv("e1", "a@example.com", "A", { eventTypeName: "Appel client", typeRendezVous: "client" }),
    ];
    const b = await rattraperRendezVousApporteurs();
    expect(b.examines).toBe(0);
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("adresse non confirmée par Calendly (colonne forgée) : rien", async () => {
    h.fiches = [{ id: "s1", nom: "A", email: "victime@example.com" }];
    h.lignes = [
      rdv("e1", "victime@example.com", "A", {
        rawPayload: { invitee: { email: "autre@example.com" } },
      }),
    ];
    const b = await rattraperRendezVousApporteurs();
    expect(b).toMatchObject({ rattaches: 0, sansFiche: 1 });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("plusieurs fiches au même nom, sans adresse commune : ambigu, rien", async () => {
    h.fiches = [
      { id: "s1", nom: "Paul Test", email: "p1@example.com" },
      { id: "s2", nom: "Paul Test", email: "p2@example.com" },
    ];
    h.lignes = [rdv("e1", "relais@example.com", "Paul Test")];
    const b = await rattraperRendezVousApporteurs();
    expect(b).toMatchObject({ ambigus: 1, rattaches: 0 });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("aucune fiche : compté « sans fiche », aucune création", async () => {
    h.lignes = [rdv("e1", "x@example.com", "Inconnu")];
    const b = await rattraperRendezVousApporteurs();
    expect(b).toMatchObject({ sansFiche: 1, rattaches: 0 });
  });

  it("idempotent : le 2e passage ne rattache rien", async () => {
    h.fiches = [{ id: "s1", nom: "A", email: "a@example.com" }];
    h.lignes = [rdv("e1", "a@example.com", "A")];
    await rattraperRendezVousApporteurs();
    const b2 = await rattraperRendezVousApporteurs();
    expect(b2.rattaches).toBe(0);
    expect(h.updateMany).toHaveBeenCalledTimes(1);
  });

  it("essai : compte sans rien écrire", async () => {
    h.fiches = [{ id: "s1", nom: "A", email: "a@example.com" }];
    h.lignes = [rdv("e1", "a@example.com", "A")];
    const b = await rattraperRendezVousApporteurs({ essai: true });
    expect(b.rattaches).toBe(1);
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.lignes[0]!.linkedSubmissionId).toBeNull();
  });

  it("par lots : tout est examiné, et aucune adresse n'est journalisée", async () => {
    const spies = [vi.spyOn(console, "log"), vi.spyOn(console, "info"), vi.spyOn(console, "error")];
    h.fiches = [{ id: "s1", nom: "A", email: "a0@example.com" }];
    h.lignes = Array.from({ length: 5 }, (_, i) => rdv(`e${i}`, `a${i}@example.com`, `N${i}`));
    const b = await rattraperRendezVousApporteurs({ lot: 2 });
    expect(b.examines).toBe(5);
    for (const s of spies) {
      expect(JSON.stringify(s.mock.calls)).not.toContain("example.com");
    }
  });

  it("pagine par id > curseur : la dernière ligne d'un lot rattachée en cours de route ne fait sauter personne", async () => {
    h.fiches = Array.from({ length: 5 }, (_, i) => ({
      id: `s${i}`,
      nom: `N${i}`,
      email: `a${i}@example.com`,
    }));
    h.lignes = Array.from({ length: 5 }, (_, i) => rdv(`e${i}`, `a${i}@example.com`, `N${i}`));
    const reel = await rattraperRendezVousApporteurs({ lot: 2 });
    expect(reel).toMatchObject({ examines: 5, rattaches: 5 });
    h.lignes.forEach((l) => {
      l.linkedSubmissionId = null;
    });
    const essai = await rattraperRendezVousApporteurs({ lot: 2, essai: true });
    expect(essai.examines).toBe(reel.examines);
    expect(essai.rattaches).toBe(reel.rattaches);
  });

  it("reconnaît un rendez-vous par le seul nom du type (typeRendezVous null)", async () => {
    h.fiches = [{ id: "s1", nom: "A", email: "a@example.com" }];
    h.lignes = [rdv("e1", "a@example.com", "A", { typeRendezVous: null })];
    const b = await rattraperRendezVousApporteurs();
    expect(b).toMatchObject({ examines: 1, rattaches: 1 });
  });

  it("dejaRattaches passe par le tri en mémoire : un rattaché non apporteur n'est pas compté", async () => {
    h.lignes = [
      rdv("e1", "a@example.com", "A", { linkedJobApplicationId: "j" }),
      rdv("e2", "b@example.com", "B", {
        eventTypeName: "Appel client",
        typeRendezVous: "client",
        linkedJobApplicationId: "j",
      }),
    ];
    const b = await rattraperRendezVousApporteurs();
    expect(b.dejaRattaches).toBe(1);
  });

  it("exception (clé absente) : compté « erreurs », pas « sans fiche »", async () => {
    h.fiches = [{ id: "s1", nom: "A", email: "a@example.com" }];
    h.lignes = [rdv("e1", "a@example.com", "A")];
    h.empreinteEnPanne = "a@example.com";
    const b = await rattraperRendezVousApporteurs();
    expect(b).toMatchObject({ erreurs: 1, sansFiche: 0, rattaches: 0 });
  });

  it("plafond de lecture des fiches atteint : « ambigu », rien de rattaché", async () => {
    h.fiches = [{ id: "s1", nom: "Paul Test", email: "p1@example.com" }];
    h.plafond = true;
    h.lignes = [rdv("e1", "relais@example.com", "Paul Test")];
    const b = await rattraperRendezVousApporteurs();
    expect(b).toMatchObject({ ambigus: 1, rattaches: 0 });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("console.warn ne contient aucune donnée personnelle", async () => {
    const w = vi.spyOn(console, "warn");
    h.fiches = [{ id: "s1", nom: "Claire Test", email: "claire@example.com" }];
    h.lignes = [rdv("e1", "claire@example.com", "Claire Test")];
    h.empreinteEnPanne = "claire@example.com";
    await rattraperRendezVousApporteurs();
    const sortie = JSON.stringify(w.mock.calls);
    expect(sortie).not.toContain("example.com");
    expect(sortie).not.toContain("Claire");
  });
});
