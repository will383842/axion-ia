/**
 * Les réservations liées à un candidat apporteur, pour un rôle qui voit les appels sans avoir la
 * rubrique « Apporteurs d'affaires » : le créneau reste, rien ne dit qui. Données inventées.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "editor" as string,
  events: [] as Array<Record<string, unknown>>,
  fiches: [] as Array<Record<string, unknown>>,
  update: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: h.role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: {
      findMany: async () => h.events,
      findUnique: async ({ where }: { where: { id: string } }) =>
        h.events.find((e) => e.id === where.id) ?? null,
      update: h.update,
    },
    submission: {
      findMany: async () => h.fiches,
      findUnique: async () => null,
    },
  },
}));
vi.mock("@/server/google-calendar/auth", () => ({ isGoogleCalendarConfigured: () => false }));
vi.mock("@/features/apporteurs-reseau/contrat-envoye-le", () => ({
  lireContratEnvoyeLe: async () => new Map(),
}));

import { masqueLesCandidats } from "../acces";
import { rechercherFichesRattachables } from "../fiches-rattachables";
import { updateCalendlyEventAction, rechercherFichesRattachablesAction } from "../actions";
import { listRendezVous, listRendezVousAVenir } from "@/features/admin-rendezvous/queries";
import { getAgendaFenetre } from "@/features/admin-agenda/queries";

const DEBUT = new Date(Date.now() + 86_400_000);

function rdv(id: string, plus: Record<string, unknown>) {
  return {
    id,
    eventTypeName: "Diagnostic IA",
    typeRendezVous: "diagnostic",
    status: "scheduled",
    startTime: DEBUT,
    endTime: new Date(DEBUT.getTime() + 1_800_000),
    inviteeName: `Nom ${id}`,
    inviteeEmail: `${id}@exemple.test`,
    inviteePhone: "+33600000000",
    location: null,
    notes: null,
    capturedAt: new Date(),
    rawPayload: {},
    linkedSubmissionId: null,
    linkedJobApplicationId: null,
    ...plus,
  };
}

const LECTEUR = () => ({ voitCandidats: !masqueLesCandidats(h.role) });

beforeEach(() => {
  h.role = "editor";
  h.update.mockReset();
  h.events = [
    rdv("parType", { eventTypeName: "Échange apporteur", typeRendezVous: "apporteur" }),
    rdv("parFiche", { linkedSubmissionId: "fiche-1" }),
    rdv("client", {}),
  ];
  h.fiches = [{ id: "fiche-1", contactEmailHash: null }];
});

describe("qui est concerné", () => {
  it("le rédacteur seul : il voit les appels sans avoir la rubrique", () => {
    expect(masqueLesCandidats("editor")).toBe(true);
    for (const r of ["super_admin", "admin", "reader"]) expect(masqueLesCandidats(r)).toBe(false);
  });
});

describe("listes et agenda", () => {
  it("rédacteur : le créneau reste, nom, e-mail et téléphone absents", async () => {
    const { rows, total } = await listRendezVous({}, LECTEUR());
    expect(total).toBe(3);
    for (const id of ["parType", "parFiche"]) {
      const r = rows.find((x) => x.sourceRecordId === id)!;
      expect(r).toMatchObject({
        masque: true,
        title: "Réservé",
        contactName: null,
        contactEmail: null,
        contactPhone: null,
        startTime: DEBUT,
      });
    }
    expect(rows.find((x) => x.sourceRecordId === "client")!.contactName).toBe("Nom client");
  });

  it("la recherche ne retrouve pas un nom caché ; sans lecteur, masqué aussi", async () => {
    expect((await listRendezVous({ q: "Nom parFiche" }, LECTEUR())).total).toBe(0);
    expect((await listRendezVous({ q: "Nom parFiche" })).total).toBe(0);
  });

  it("à venir : ni entreprise, ni réponses, ni autres invités", async () => {
    const cartes = await listRendezVousAVenir(LECTEUR());
    const c = cartes.find((x) => x.sourceRecordId === "parType")!;
    expect(c).toMatchObject({ entreprise: null, besoin: [], autresInvites: [], suivi: null });
    expect(c.contactName).toBeNull();
  });

  it("agenda : occupé, sans personne ni lien", async () => {
    const { items } = await getAgendaFenetre(DEBUT, DEBUT, true, !masqueLesCandidats(h.role));
    const i = items.find((x) => x.key === "cal_parFiche")!;
    expect(i).toMatchObject({
      titre: "Réservé",
      occupe: true,
      contact: null,
      telephone: null,
      detailHref: null,
    });
    expect(items.find((x) => x.key === "cal_client")!.contact).toBe("Nom client");
  });

  it.each(["super_admin", "admin"])("%s : rien ne change", async (role) => {
    h.role = role;
    const { rows } = await listRendezVous({}, LECTEUR());
    expect(rows.every((r) => !r.masque && r.contactName?.startsWith("Nom "))).toBe(true);
  });
});

describe("serveur : rattacher une fiche", () => {
  it("rédacteur : aucune fiche de candidat proposée", async () => {
    expect(await rechercherFichesRattachables("nom", true)).toEqual([]);
    expect(await rechercherFichesRattachablesAction({ id: "parType", q: "nom" })).toEqual({
      ok: true,
      fiches: [],
    });
  });

  it("rédacteur : le créneau d'un candidat ne se modifie pas", async () => {
    expect(await updateCalendlyEventAction({ id: "parFiche", notes: "x" })).toEqual({
      ok: false,
      error: "forbidden",
    });
    expect(h.update).not.toHaveBeenCalled();
  });
});
