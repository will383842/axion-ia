/**
 * Suite de `features/admin-calendly/__tests__/creneaux-des-candidats-par-role` : assistant de devis, pastille, saisie manuelle,
 * fiche, « à faire le point », visio et point après l'appel. Données inventées.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const h = vi.hoisted(() => ({
  role: "editor" as string,
  events: [] as Array<Record<string, unknown>>,
  fiches: [] as Array<Record<string, unknown>>,
  create: vi.fn(),
  enregistrerSuivi: vi.fn(),
  markInboxRead: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: h.role } }) }));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: {
      findMany: async () => h.events,
      findUnique: async ({ where }: { where: { id: string } }) =>
        h.events.find((e) => e.id === where.id) ?? null,
      // La requête « sans les candidats masqués » : tous les appels incomplets.
      count: async () => h.events.filter((e) => e.inviteeName === null).length,
      create: h.create,
    },
    submission: { findMany: async () => h.fiches, count: async () => 0 },
    jobApplication: { count: async () => 0 },
    podcastRequest: { findMany: async () => [], count: async () => 0 },
  },
}));
vi.mock("@/features/admin-submissions/reads", () => ({
  listSubmissions: async () => ({ items: [] }),
}));
vi.mock("@/features/admin-job-applications/reads", () => ({
  listApplications: async () => ({ items: [] }),
}));
vi.mock("@/features/admin-inbox/reads", () => ({
  ENTITY_BY_CHANNEL: { appel: "a", message: "m", candidature: "c", podcast: "p" },
  fetchReadIds: async () => ({ a: new Set(), m: new Set(), c: new Set(), p: new Set() }),
  markInboxRead: h.markInboxRead,
}));
vi.mock("@/features/apporteurs-reseau/contrat-envoye-le", () => ({
  lireContratEnvoyeLe: async () => new Map(),
  lireContratEnvoyeLeUn: async () => null,
}));
vi.mock("@/server/qualiopi/crm/entrees", () => ({ clientsParEmail: async () => new Map() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u1", role: h.role }),
}));
vi.mock("@/features/admin-rendezvous/suivi-ecriture", () => ({
  enregistrerSuivi: h.enregistrerSuivi,
}));

import { hashEmailForLookup } from "@/lib/security/email-hash";
import { listerSourcesPourQuiAction } from "@/server/actions/qualiopi/devis-assistant-sources";
import { listInbox } from "@/features/admin-inbox/queries";
import { getInboxActionCounts } from "@/features/admin-inbox/counters";
import { listRendezVousAFaireLePoint } from "@/features/admin-rendezvous/suivi-queries";
import { enregistrerSuiviAction } from "@/features/admin-rendezvous/suivi-actions";
import { GET as ouvrirVisio } from "@/app/api/admin/appels/[id]/visio/route";
import FicheAppel from "@/app/[locale]/(admin)/[adminPrefix]/contacts/appels/[id]/page";
import { createManualCalendlyEventAction } from "@/features/admin-calendly/actions";
import { masqueLesCandidats, peutVoirLesAppels } from "@/features/admin-calendly/acces";
import { reservationsDeCandidats } from "@/features/admin-calendly/candidats";

const HIER = new Date(Date.now() - 86_400_000);
const ADRESSE = "candidate@exemple.test";

function rdv(id: string, plus: Record<string, unknown>) {
  return {
    id,
    eventTypeName: "Diagnostic IA",
    typeRendezVous: "diagnostic",
    status: "scheduled",
    startTime: HIER,
    endTime: new Date(HIER.getTime() + 1_800_000),
    inviteeName: `Nom ${id}`,
    inviteeEmail: `${id}@exemple.test`,
    inviteePhone: "+33600000000",
    location: "https://meet.google.com/abc-defg-hij",
    notes: null,
    capturedAt: HIER,
    rawPayload: {},
    linkedSubmissionId: null,
    linkedJobApplicationId: null,
    ...plus,
  };
}

beforeEach(() => {
  h.role = "editor";
  vi.clearAllMocks();
  // Reconnu par la SEULE adresse : type client, aucune fiche rattachée.
  h.events = [rdv("parMail", { inviteeEmail: ADRESSE })];
  h.fiches = [{ id: "fiche-1", contactEmailHash: hashEmailForLookup(ADRESSE) }];
});

describe("reconnaissance par l'adresse", () => {
  it("un rendez-vous client d'une adresse de candidat est reconnu", async () => {
    const lignes = h.events as unknown as Parameters<typeof reservationsDeCandidats>[0];
    expect([...(await reservationsDeCandidats(lignes))]).toEqual(["parMail"]);
  });
});

describe("assistant de devis", () => {
  it.each(["super_admin", "admin"])("%s : le nom reste, et se cherche", async (role) => {
    h.role = role;
    const r = await listerSourcesPourQuiAction({ recherche: "Nom parMail" });
    expect("data" in r && r.data.map((s) => s.libelle)).toEqual(["Nom parMail"]);
  });

  it("rédacteur : la ligne neutre n'est pas proposée", async () => {
    const r = await listerSourcesPourQuiAction({ recherche: "" });
    expect("data" in r && r.data).toEqual([]);
  });
});

describe("pastille « à traiter »", () => {
  it.each([
    ["admin", 1],
    ["editor", 0],
  ])("%s : la pastille dit la même chose que la liste", async (role, attendu) => {
    h.role = role;
    h.events = [
      rdv("sansNom", {
        eventTypeName: "Échange apporteur",
        typeRendezVous: "apporteur",
        inviteeName: null,
        inviteeEmail: null,
        startTime: new Date(Date.now() + 86_400_000),
        endTime: new Date(Date.now() + 88_200_000),
      }),
    ];
    const liste = await listInbox({
      peutVoirAppels: peutVoirLesAppels(role),
      roleAdmin: role,
    });
    const pastille = await getInboxActionCounts(masqueLesCandidats(role));
    expect(liste.actionByChannel.appel).toBe(attendu);
    expect(pastille.appel).toBe(attendu);
  });
});

describe("saisie manuelle", () => {
  it("rédacteur : un échange apporteur n'est pas créé", async () => {
    const r = await createManualCalendlyEventAction({
      eventTypeName: "Échange apporteur",
      eventTypeSlug: "echange-apporteur",
      inviteeEmail: ADRESSE,
    });
    expect(r).toEqual({ ok: false, error: "forbidden" });
    expect(h.create).not.toHaveBeenCalled();
  });
});

describe("autres gardes", () => {
  it("fiche : ni nom, ni adresse, ni téléphone ; la lecture est notée", async () => {
    const page = await FicheAppel({
      params: Promise.resolve({ locale: "fr", adminPrefix: "x", id: "parMail" }),
    });
    const html = renderToStaticMarkup(page);
    expect(html).toContain("Réservé");
    for (const secret of ["Nom parMail", ADRESSE, "+33600000000", "meet.google"]) {
      expect(html).not.toContain(secret);
    }
    expect(h.markInboxRead).toHaveBeenCalledWith("u1", "calendly_event", "parMail");
  });

  it("« à faire le point » : ligne neutre", async () => {
    const [ligne] = await listRendezVousAFaireLePoint({ voitCandidats: false });
    expect(ligne).toMatchObject({
      titre: "Réservé",
      masque: true,
      contactName: null,
      contactEmail: null,
    });
  });

  it("visio : refusée", async () => {
    const r = await ouvrirVisio({} as never, { params: Promise.resolve({ id: "parMail" }) });
    expect(r.status).toBe(403);
  });

  it("point après l'appel : refusé, rien d'écrit", async () => {
    const fd = new FormData();
    fd.set("calendlyEventId", "3f2b1c9a-1111-4222-8333-444455556666");
    fd.set("issue", "eu_lieu");
    fd.set("suite", "aucune");
    h.events = [rdv("3f2b1c9a-1111-4222-8333-444455556666", { inviteeEmail: ADRESSE })];
    const r = await enregistrerSuiviAction({ etat: "initial" }, fd);
    expect(r).toMatchObject({
      etat: "erreur",
      message: "Votre rôle ne permet pas de faire le point de cet échange.",
    });
    expect(h.enregistrerSuivi).not.toHaveBeenCalled();
  });
});
