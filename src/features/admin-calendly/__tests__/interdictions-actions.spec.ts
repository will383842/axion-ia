// @vitest-environment node
// Actions « Adresses interdites » : droits, doublon, motif, levée par update, journal sans adresse.
// Base simulée en mémoire ; adresses de test en example.com seulement.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { encryptPii } from "@/lib/pii-crypto";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

type Ligne = {
  id: string;
  emailHash: string;
  emailChiffre: string | null;
  motif: string;
  creePar: string | null;
  creeLe: Date;
  leveLe: Date | null;
  levePar: string | null;
  motifLevee: string | null;
};
let table: Ligne[] = [];
const journal: Array<Record<string, unknown>> = [];
const deleteMock = vi.fn();
// Dossiers du réseau (empreintes) et rendez-vous Calendly de la base simulée.
// Un dossier : empreinte (écriture du dossier), adresse en clair (chiffrée à la lecture), statut.
let apporteurs: Array<{ hash: string; email: string; statut: string }> = [];
let evenements: Array<{
  id: string;
  eventUri: string;
  inviteeEmail: string | null;
  notes: string | null;
  status: string;
  startTime: Date;
}> = [];
let lectureDossiersEchoue = false;
const majEvenement = vi.fn(async (_: unknown) => ({}));
const annulerMock = vi.fn();
vi.mock("@/server/calendly/annulation", () => ({
  annulerRendezVous: (...a: unknown[]) => annulerMock(...a),
}));

function ou(l: Ligne, where: Record<string, unknown>): boolean {
  if (where.id !== undefined && l.id !== where.id) return false;
  if (where.emailHash !== undefined && l.emailHash !== where.emailHash) return false;
  if ("leveLe" in where) {
    const w = where.leveLe as null | { not: null };
    if (w === null && l.leveLe !== null) return false;
    if (w !== null && typeof w === "object" && l.leveLe === null) return false;
  }
  return true;
}

vi.mock("@/lib/prisma", () => ({
  prisma: {
    interdictionReservation: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        table.find((l) => ou(l, where)) ?? null,
      findUnique: async ({ where }: { where: { id: string } }) =>
        table.find((l) => l.id === where.id) ?? null,
      create: async ({ data }: { data: Partial<Ligne> }) => {
        const l: Ligne = {
          id: `00000000-0000-4000-8000-${String(table.length + 1).padStart(12, "0")}`,
          emailHash: data.emailHash!,
          emailChiffre: data.emailChiffre ?? null,
          motif: data.motif!,
          creePar: data.creePar ?? null,
          creeLe: new Date(),
          leveLe: null,
          levePar: null,
          motifLevee: null,
        };
        table.push(l);
        return { id: l.id };
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Partial<Ligne>;
      }) => {
        const cibles = table.filter((l) => ou(l, where));
        for (const l of cibles) Object.assign(l, data);
        return { count: cibles.length };
      },
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        table
          .filter((l) => ou(l, where))
          .map((l) => ({ ...l, creeParAdmin: { name: "Admin Test" }, leveParAdmin: null })),
      count: async ({ where }: { where: Record<string, unknown> }) =>
        table.filter((l) => ou(l, where)).length,
      delete: deleteMock,
      deleteMany: deleteMock,
    },
    apporteurReseau: {
      findFirst: async ({
        where,
      }: {
        where: { emailHash: { in: string[] }; statut: { in: string[] } };
      }) =>
        apporteurs.some(
          (a) => where.emailHash.in.includes(a.hash) && where.statut.in.includes(a.statut),
        )
          ? { id: "dossier" }
          : null,
      findMany: async ({ where }: { where: { statut: { in: string[] } } }) => {
        if (lectureDossiersEchoue) throw new Error("lecture impossible");
        return apporteurs
          .filter((a) => where.statut.in.includes(a.statut))
          .map((a) => ({ email: encryptPii(a.email), statut: a.statut }));
      },
    },
    calendlyEvent: {
      // Fidèle : applique les filtres reçus (status, startTime.gte, eventUri, adresse non nulle).
      findMany: async ({
        where,
        take,
      }: {
        where: {
          status?: string;
          startTime?: { gte: Date };
          inviteeEmail?: { not: null };
          eventUri?: { not: null } | { in: string[] };
        };
        take?: number;
      }) =>
        evenements
          .filter((e) => where.status === undefined || e.status === where.status)
          .filter((e) => !where.startTime || e.startTime >= where.startTime.gte)
          .filter((e) => !where.inviteeEmail || e.inviteeEmail !== null)
          .filter((e) => {
            const w = where.eventUri;
            if (!w) return true;
            return "in" in w ? w.in.includes(e.eventUri) : e.eventUri !== null;
          })
          .slice(0, take ?? Infinity),
      update: (arg: unknown) => majEvenement(arg),
    },
    activityLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        journal.push(data);
        return data;
      },
    },
  },
}));

const ADMIN = { user: { id: "11111111-1111-4111-8111-111111111111", role: "admin" } };
const ADRESSE = "personne.test@example.com";

// Adresse composée : aucune boîte personnelle écrite en dur dans les sources.
const adr = (local: string, fournisseur: string): string => `${local}@${fournisseur}.com`;

beforeEach(() => {
  table = [];
  apporteurs = [];
  evenements = [];
  lectureDossiersEchoue = false;
  journal.length = 0;
  vi.clearAllMocks();
  authMock.mockResolvedValue(ADMIN);
});

describe("interdireAdresseAction", () => {
  it("refuse un lecteur, un éditeur et l'absence de session", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    for (const role of ["reader", "editor", "secretaire"]) {
      authMock.mockResolvedValue({ user: { id: "u", role } });
      expect((await interdireAdresseAction(ADRESSE, "motif valable")).ok).toBe(false);
    }
    authMock.mockResolvedValue(null);
    expect((await interdireAdresseAction(ADRESSE, "motif valable")).ok).toBe(false);
    expect(table).toHaveLength(0);
  });

  it("accepte super_admin et admin", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    authMock.mockResolvedValue({ user: { id: "u", role: "super_admin" } });
    expect((await interdireAdresseAction("a.test@example.com", "motif valable")).ok).toBe(true);
    authMock.mockResolvedValue(ADMIN);
    expect((await interdireAdresseAction("b.test@example.com", "motif valable")).ok).toBe(true);
  });

  it("exige un motif d'au moins 3 caractères", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    const r = await interdireAdresseAction(ADRESSE, "  a ");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("motif");
    expect(table).toHaveLength(0);
  });

  it("refuse une adresse invalide", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    expect((await interdireAdresseAction("pas-une-adresse", "motif valable")).ok).toBe(false);
  });

  it("refuse un doublon actif, y compris sous une écriture équivalente", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    expect(
      (await interdireAdresseAction(adr("test.fictif.axion", "gmail"), "motif valable")).ok,
    ).toBe(true);
    const r = await interdireAdresseAction(adr("Testfictifaxion+x", "googlemail"), "autre motif");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("déjà interdite");
    expect(table).toHaveLength(1);
  });

  it("course : create lève P2002 → « déjà interdite », aucune entrée au journal", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { interdireAdresseAction } = await import("../interdictions-actions");
    const crea = vi
      .spyOn(prisma.interdictionReservation, "create")
      .mockRejectedValueOnce({ code: "P2002" });
    const r = await interdireAdresseAction(ADRESSE, "motif valable");
    expect(crea).toHaveBeenCalledTimes(1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("déjà interdite");
    expect(journal).toHaveLength(0);
  });

  it("journal : le motif n'est pas recopié, la base garde le motif saisi", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    const recopie = "voir " + "autre.test@example.com" + " svp";
    await interdireAdresseAction(ADRESSE, recopie);
    expect(table[0]!.motif).toBe(recopie);
    const brut = JSON.stringify(journal);
    expect(brut).not.toContain("example.com");
    expect(brut).not.toContain("voir");
    expect(journal[0]!.changes).toEqual({ motifSaisi: true });
  });

  it("journalise sans l'adresse ni le motif (identifiant seulement)", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    await interdireAdresseAction(ADRESSE, "motif valable");
    expect(journal).toHaveLength(1);
    expect(JSON.stringify(journal)).not.toContain("example.com");
    expect(JSON.stringify(journal)).not.toContain("personne.test");
    expect(journal[0]).toMatchObject({ action: "calendly.interdiction.creer" });
    expect(JSON.stringify(journal)).not.toContain("motif valable");
  });
});

describe("interdireAdresseAction : apporteur sous contrat", () => {
  const dossier = async (email: string, statut: string) => {
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    // Comme `donnees.ts` : l'empreinte ne fait que minuscules et espaces retirés.
    apporteurs = [{ hash: hashEmailForLookup(email)!, email, statut }];
  };

  it("refuse une adresse liée à un dossier du réseau, message clair, rien d'écrit", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    await dossier(ADRESSE, "signe");
    const r = await interdireAdresseAction(ADRESSE, "motif valable");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("sous contrat");
    expect(table).toHaveLength(0);
    expect(journal).toHaveLength(0);
  });

  it("refuse aussi sous une écriture équivalente (points et +étiquette gmail)", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    await dossier(adr("testfictifaxion", "gmail"), "signe");
    const r = await interdireAdresseAction(adr("Test.Fictif.Axion+x", "gmail"), "motif valable");
    expect(r.ok).toBe(false);
    expect(table).toHaveLength(0);
  });

  it("dossier enregistré avec des points, interdiction sans point ni +étiquette : refus", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    await dossier(adr("test.fictif.axion", "gmail"), "signe");
    const r = await interdireAdresseAction(adr("testfictifaxion+z", "gmail"), "motif valable");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("sous contrat");
    expect(table).toHaveLength(0);
    expect(journal).toHaveLength(0);
  });

  it("la relecture des dossiers échoue : refus, rien d'écrit", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    lectureDossiersEchoue = true;
    const r = await interdireAdresseAction(ADRESSE, "motif valable");
    expect(r.ok).toBe(false);
    expect(table).toHaveLength(0);
    expect(journal).toHaveLength(0);
  });

  it.each(["dossier_en_cours", "a_verifier", "a_completer", "signe"])(
    "statut %s : bloque",
    async (statut) => {
      const { interdireAdresseAction } = await import("../interdictions-actions");
      await dossier(adr("test.fictif.axion", "gmail"), statut);
      const r = await interdireAdresseAction(adr("testfictifaxion+z", "gmail"), "motif valable");
      expect(r.ok).toBe(false);
      expect(table).toHaveLength(0);
    },
  );

  it.each(["refuse", "resilie"])("statut %s : ne bloque pas", async (statut) => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    await dossier(adr("test.fictif.axion", "gmail"), statut);
    // Écriture identique (première vérification) et équivalente (seconde) : les deux passent.
    expect(
      (await interdireAdresseAction(adr("test.fictif.axion", "gmail"), "motif valable")).ok,
    ).toBe(true);
    expect(
      (await interdireAdresseAction(adr("autre.fictif.axion", "gmail"), "motif valable")).ok,
    ).toBe(true);
    apporteurs = [{ hash: "x", email: adr("troisieme.fictif.axion", "gmail"), statut }];
    expect(
      (await interdireAdresseAction(adr("troisiemefictifaxion+z", "gmail"), "motif valable")).ok,
    ).toBe(true);
  });
});

describe("interdireAdresseAction : annuler les rendez-vous à venir", () => {
  const FUTUR = new Date(Date.now() + 7 * 24 * 3600 * 1000);
  const PASSE = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const evt = (
    id: string,
    email: string | null,
    extra: Partial<(typeof evenements)[number]> = {},
  ) => ({
    id,
    eventUri: `https://api.calendly.example/scheduled_events/aaaaaaaa-0000-4000-8000-${id.padStart(12, "0")}`,
    inviteeEmail: email,
    notes: null,
    status: "scheduled",
    startTime: FUTUR,
    ...extra,
  });

  it("case cochée : annule ceux de cette adresse seulement, sans motif, et le dit", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    const { messageAnnulation } = await import("../interdictions-format");
    evenements = [evt("1", ADRESSE.toUpperCase()), evt("2", "autre.test@example.com")];
    annulerMock.mockResolvedValue({ ok: true, deja: false });
    const r = await interdireAdresseAction(ADRESSE, "motif valable", true);
    expect(r.ok).toBe(true);
    expect(annulerMock).toHaveBeenCalledTimes(1);
    // Un seul argument : aucun motif n'est transmis à Calendly.
    expect(annulerMock.mock.calls[0]).toHaveLength(1);
    expect(String(annulerMock.mock.calls[0]![0])).toContain("000000000001");
    expect(majEvenement).toHaveBeenCalledTimes(1);
    if (r.ok) {
      expect(r.annulation).toEqual({
        trouves: 1,
        annules: 1,
        echec: null,
        restants: 0,
        partages: 0,
      });
      expect(messageAnnulation(r.annulation)).toBe("1 rendez-vous annulé.");
    }
    expect(JSON.stringify(journal)).not.toContain("example.com");
    expect(journal.map((j) => j.action)).toContain("calendly.interdiction.annuler-rdv");
  });

  it("seul le rendez-vous à venir et actif est annulé (passé et déjà annulé laissés)", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    evenements = [
      evt("1", ADRESSE, { startTime: PASSE }),
      evt("2", ADRESSE, { status: "canceled" }),
      evt("3", ADRESSE),
    ];
    annulerMock.mockResolvedValue({ ok: true, deja: false });
    const r = await interdireAdresseAction(ADRESSE, "motif valable", true);
    expect(r.ok).toBe(true);
    expect(annulerMock).toHaveBeenCalledTimes(1);
    expect(String(annulerMock.mock.calls[0]![0])).toContain("000000000003");
    if (r.ok) expect(r.annulation?.trouves).toBe(1);
  });

  it("plafond : 11 rendez-vous → 10 annulations, 1 restant, et le dit", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    const { messageAnnulation } = await import("../interdictions-format");
    evenements = Array.from({ length: 11 }, (_, i) => evt(String(i + 1), ADRESSE));
    annulerMock.mockResolvedValue({ ok: true, deja: false });
    const r = await interdireAdresseAction(ADRESSE, "motif valable", true);
    expect(annulerMock).toHaveBeenCalledTimes(10);
    if (!r.ok) throw new Error("interdiction attendue");
    expect(r.annulation).toMatchObject({ trouves: 11, annules: 10, restants: 1 });
    expect(messageAnnulation(r.annulation)).toContain("1 rendez-vous restent à annuler");
  });

  it("rendez-vous à plusieurs : non annulé, compté à part", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    const { messageAnnulation } = await import("../interdictions-format");
    const commun = evt("1", ADRESSE);
    evenements = [
      commun,
      { ...commun, id: "2", inviteeEmail: "autre.test@example.com" },
      evt("3", ADRESSE),
    ];
    annulerMock.mockResolvedValue({ ok: true, deja: false });
    const r = await interdireAdresseAction(ADRESSE, "motif valable", true);
    expect(annulerMock).toHaveBeenCalledTimes(1);
    expect(String(annulerMock.mock.calls[0]![0])).toContain("000000000003");
    if (!r.ok) throw new Error("interdiction attendue");
    expect(r.annulation).toMatchObject({ trouves: 2, annules: 1, partages: 1 });
    expect(messageAnnulation(r.annulation)).toContain("à plusieurs");
  });

  it("case décochée : aucun rendez-vous touché", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    evenements = [evt("1", ADRESSE)];
    const r = await interdireAdresseAction(ADRESSE, "motif valable", false);
    expect(r.ok).toBe(true);
    expect(annulerMock).not.toHaveBeenCalled();
    expect(majEvenement).not.toHaveBeenCalled();
  });

  it("aucun rendez-vous à venir : « aucun »", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    const { messageAnnulation } = await import("../interdictions-format");
    const r = await interdireAdresseAction(ADRESSE, "motif valable", true);
    if (!r.ok) throw new Error("interdiction attendue");
    expect(messageAnnulation(r.annulation)).toBe("Aucun rendez-vous à venir à annuler.");
  });

  it("l'annulation échoue : l'interdiction RESTE enregistrée et l'échec est dit", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    const { messageAnnulation } = await import("../interdictions-format");
    evenements = [evt("1", ADRESSE)];
    annulerMock.mockResolvedValue({ ok: false, raison: "silence" });
    const r = await interdireAdresseAction(ADRESSE, "motif valable", true);
    expect(r.ok).toBe(true);
    expect(table).toHaveLength(1);
    expect(table[0]!.leveLe).toBeNull();
    expect(majEvenement).not.toHaveBeenCalled();
    if (r.ok) {
      expect(r.annulation?.annules).toBe(0);
      expect(messageAnnulation(r.annulation)).toContain("impossible");
    }
  });

  it("l'annulation lève une exception : l'interdiction reste enregistrée", async () => {
    const { interdireAdresseAction } = await import("../interdictions-actions");
    evenements = [evt("1", ADRESSE)];
    annulerMock.mockRejectedValue(new Error("réseau"));
    const r = await interdireAdresseAction(ADRESSE, "motif valable", true);
    expect(r.ok).toBe(true);
    expect(table).toHaveLength(1);
    if (r.ok) expect(r.annulation?.echec).toBeTruthy();
  });
});

describe("leverInterdictionAction", () => {
  it("lève par update (jamais de delete), avec qui, quand et pourquoi", async () => {
    const { interdireAdresseAction, leverInterdictionAction } =
      await import("../interdictions-actions");
    const cree = await interdireAdresseAction(ADRESSE, "motif valable");
    if (!cree.ok || !cree.id) throw new Error("création attendue");
    const r = await leverInterdictionAction(cree.id, "erreur de saisie");
    expect(r.ok).toBe(true);
    expect(table).toHaveLength(1);
    expect(table[0]!.leveLe).toBeInstanceOf(Date);
    expect(table[0]!.levePar).toBe(ADMIN.user.id);
    expect(table[0]!.motifLevee).toBe("erreur de saisie");
    expect(deleteMock).not.toHaveBeenCalled();
    expect(JSON.stringify(journal)).not.toContain("example.com");
    expect(journal.at(-1)).toMatchObject({
      action: "calendly.interdiction.lever",
      changes: { motifLeveeSaisi: true },
    });
    expect(JSON.stringify(journal)).not.toContain("erreur de saisie");
  });

  it("refuse sans motif, sans droit, ou une interdiction déjà levée", async () => {
    const { interdireAdresseAction, leverInterdictionAction } =
      await import("../interdictions-actions");
    const cree = await interdireAdresseAction(ADRESSE, "motif valable");
    if (!cree.ok || !cree.id) throw new Error("création attendue");
    expect((await leverInterdictionAction(cree.id, "")).ok).toBe(false);
    authMock.mockResolvedValue({ user: { id: "u", role: "reader" } });
    expect((await leverInterdictionAction(cree.id, "motif valable")).ok).toBe(false);
    authMock.mockResolvedValue(ADMIN);
    expect((await leverInterdictionAction(cree.id, "motif valable")).ok).toBe(true);
    expect((await leverInterdictionAction(cree.id, "motif valable")).ok).toBe(false);
  });

  it("une adresse levée peut être interdite de nouveau", async () => {
    const { interdireAdresseAction, leverInterdictionAction } =
      await import("../interdictions-actions");
    const c = await interdireAdresseAction(ADRESSE, "motif valable");
    if (!c.ok || !c.id) throw new Error("création attendue");
    await leverInterdictionAction(c.id, "levée test");
    expect((await interdireAdresseAction(ADRESSE, "nouveau motif")).ok).toBe(true);
    expect(table).toHaveLength(2);
  });
});

describe("listerInterdictionsAction", () => {
  it("masque l'adresse dans la liste, la montre à la demande, et refuse un lecteur", async () => {
    const { interdireAdresseAction, listerInterdictionsAction, afficherAdresseInterditeAction } =
      await import("../interdictions-actions");
    const c = await interdireAdresseAction(ADRESSE, "motif valable");
    if (!c.ok || !c.id) throw new Error("création attendue");

    const liste = await listerInterdictionsAction("actives");
    if (!liste.ok) throw new Error("liste attendue");
    expect(liste.actives).toBe(1);
    expect(liste.levees).toBe(0);
    expect(liste.lignes[0]!.adresseMasquee).toBe("p***@e***.com");
    expect(JSON.stringify(liste)).not.toContain("personne.test");

    const claire = await afficherAdresseInterditeAction(c.id);
    expect(claire).toEqual({ ok: true, adresse: ADRESSE });
    expect(JSON.stringify(journal)).not.toContain("personne.test");

    expect((await listerInterdictionsAction("levees")).ok).toBe(true);
    authMock.mockResolvedValue({ user: { id: "u", role: "reader" } });
    expect((await listerInterdictionsAction("actives")).ok).toBe(false);
    expect((await afficherAdresseInterditeAction(c.id)).ok).toBe(false);
  });

  it("masque une adresse recopiée dans le motif à l'affichage, la base garde le motif saisi", async () => {
    const { interdireAdresseAction, leverInterdictionAction, listerInterdictionsAction } =
      await import("../interdictions-actions");
    const c = await interdireAdresseAction(ADRESSE, `vu avec ${adr("autre.test", "example")} hier`);
    if (!c.ok) throw new Error("création attendue");
    const liste = await listerInterdictionsAction("actives");
    if (!liste.ok) throw new Error("liste attendue");
    expect(liste.lignes[0]!.motif).toBe("vu avec [adresse] hier");
    expect(JSON.stringify(liste)).not.toContain("autre.test");
    expect(table[0]!.motif).toContain("autre.test");

    const l = await leverInterdictionAction(c.id!, `levée, voir ${adr("tiers.test", "example")}`);
    if (!l.ok) throw new Error("levée attendue");
    const levees = await listerInterdictionsAction("levees");
    if (!levees.ok) throw new Error("liste attendue");
    expect(levees.lignes[0]!.motifLevee).toBe("levée, voir [adresse]");
    expect(JSON.stringify(levees)).not.toContain("tiers.test");
  });
});

// Lire et afficher : les rôles de la rubrique qui voient aussi les appels (administrateurs).
describe("droit de lire les adresses interdites", () => {
  it.each(["editor", "reader", "responsable_qualite", "secretaire"])(
    "rôle %s : ni liste, ni adresse en clair",
    async (role) => {
      const { interdireAdresseAction, listerInterdictionsAction, afficherAdresseInterditeAction } =
        await import("../interdictions-actions");
      const c = await interdireAdresseAction(ADRESSE, "motif valable");
      if (!c.ok || !c.id) throw new Error("création attendue");
      journal.length = 0;
      authMock.mockResolvedValue({ user: { id: "u", role } });
      expect((await listerInterdictionsAction("actives")).ok).toBe(false);
      expect((await afficherAdresseInterditeAction(c.id)).ok).toBe(false);
      expect(journal).toHaveLength(0);
    },
  );

  it.each(["admin", "super_admin"])("rôle %s : lit et affiche", async (role) => {
    const { interdireAdresseAction, listerInterdictionsAction, afficherAdresseInterditeAction } =
      await import("../interdictions-actions");
    const c = await interdireAdresseAction(ADRESSE, "motif valable");
    if (!c.ok || !c.id) throw new Error("création attendue");
    authMock.mockResolvedValue({ user: { id: "u", role } });
    expect((await listerInterdictionsAction("actives")).ok).toBe(true);
    expect(await afficherAdresseInterditeAction(c.id)).toEqual({ ok: true, adresse: ADRESSE });
  });
});
