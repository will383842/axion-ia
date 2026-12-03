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
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: {
      count: async () =>
        h.lignes.filter((l) => l.linkedSubmissionId || l.linkedJobApplicationId).length,
      findMany: async (a: { cursor?: { id: string }; take: number }) => {
        const libres = h.lignes
          .filter((l) => !l.linkedSubmissionId && !l.linkedJobApplicationId)
          .sort((x, y) => x.id.localeCompare(y.id));
        const debut = a.cursor ? libres.findIndex((l) => l.id === a.cursor!.id) + 1 : 0;
        return libres.slice(debut, debut + a.take);
      },
      updateMany: (a: { where: { id: string } }) => h.updateMany(a),
    },
  },
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string | null | undefined) => (e ? `h:${e.toLowerCase()}` : null),
}));
vi.mock("@/server/calendly/rattachement-apporteur", () => ({
  ADAPTATEUR_APPORTEUR: {
    estEchange: () => true,
    ficheParEmpreinte: async (emp: string) =>
      h.fiches.find((f) => `h:${f.email}` === emp)?.id ?? null,
    fichesParNom: async () => [],
    colonne: "linkedSubmissionId",
  },
  chargerFichesPourNoms: async () => h.fiches,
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
});
