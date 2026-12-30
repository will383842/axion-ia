import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  session: null as unknown,
  proprietaires: {} as Record<string, unknown>,
  panne: false,
  redis: new Map<string, string>(),
  journal: vi.fn(),
  enfile: vi.fn(),
  ordre: [] as string[],
}));

vi.mock("@/auth", () => ({ auth: async () => d.session }));
vi.mock("@/lib/redis", () => ({
  redis: {
    set: async (cle: string, v: string) => {
      if (d.redis.has(cle)) return null;
      d.redis.set(cle, v);
      return "OK";
    },
    del: async (cle: string) => d.redis.delete(cle),
  },
}));
vi.mock("@/lib/prisma", () => {
  const modele = (nom: string) => ({
    findFirst: async () => {
      if (d.panne) throw new Error("base muette");
      return d.proprietaires[nom] ?? null;
    },
  });
  return {
    prisma: new Proxy({}, { get: (_c, nom: string) => modele(nom) }),
  };
});
vi.mock("@/server/journal/journaliser", () => ({
  journaliser: async (...a: unknown[]) => {
    d.ordre.push("journal");
    return d.journal(...a);
  },
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: async (...a: unknown[]) => {
    d.ordre.push("file");
    return d.enfile(...a);
  },
}));

import { adresseEssaiApporteur, ESSAIS_APPORTEUR } from "./essai-apporteur";
import { envoyerEssaisApporteurAction } from "./essai-apporteur-actions";

const ADRESSE = "essai@exemple.invalid";
const OK = { ok: true as const, message: "" };

function formulaire(confirme = true): FormData {
  const fd = new FormData();
  if (confirme) fd.set("confirme", "oui");
  // Une adresse glissée dans le formulaire ne doit servir à rien.
  fd.set("adresse", "autre@exemple.invalid");
  return fd;
}

const lancer = (fd = formulaire()) => envoyerEssaisApporteurAction(OK, fd);

beforeEach(() => {
  vi.stubEnv("APPORTEUR_EMAILS_ESSAI_ADRESSE", ADRESSE);
  d.session = { user: { id: "admin-1", role: "super_admin" } };
  d.proprietaires = {};
  d.panne = false;
  d.redis.clear();
  d.ordre = [];
  d.journal.mockReset().mockResolvedValue(true);
  d.enfile.mockReset().mockResolvedValue({ enqueued: true });
});

describe("adresse d'essai", () => {
  it.each([
    "",
    "  ",
    "pas-une-adresse",
    "a@exemple.invalid,b@exemple.invalid",
    "a@exemple.invalid; b@exemple.invalid",
    "a@exemple.invalid b@exemple.invalid",
    "Nom <a@exemple.invalid>",
  ])("refuse « %s »", (v) => {
    expect(adresseEssaiApporteur({ APPORTEUR_EMAILS_ESSAI_ADRESSE: v })).toBeNull();
  });

  it("accepte une seule adresse", () => {
    expect(adresseEssaiApporteur({ APPORTEUR_EMAILS_ESSAI_ADRESSE: ` ${ADRESSE} ` })).toBe(ADRESSE);
  });
});

describe("envoi des essais", () => {
  it("journalise puis enfile les cinq, à la seule adresse réglée, sans pièce jointe", async () => {
    const r = await lancer();
    expect(r.ok).toBe(true);
    expect(d.ordre).toEqual(["journal", "file", "file", "file", "file", "file"]);
    expect(d.enfile.mock.calls.map((c) => c[0])).toEqual(ESSAIS_APPORTEUR.map((e) => e.gabarit));
    for (const appel of d.enfile.mock.calls) {
      expect(appel[1]).toBe(ADRESSE);
      expect(appel[4]).not.toHaveProperty("attachments");
      expect(appel[4]).not.toHaveProperty("bypassValidation");
    }
    // Ni le journal ni le message à l'écran ne portent l'adresse.
    expect(JSON.stringify([d.journal.mock.calls[0]?.[1], r])).not.toContain("@");
  });

  it("un second clic dans les dix minutes ne part pas", async () => {
    await lancer();
    d.enfile.mockClear();
    const r = await lancer();
    expect(r.ok).toBe(false);
    expect(d.enfile).not.toHaveBeenCalled();
  });

  it.each(["admin", "editeur", "lecteur", undefined])("refuse le rôle %s", async (role) => {
    d.session = { user: { id: "u", role } };
    expect((await lancer()).ok).toBe(false);
    expect(d.enfile).not.toHaveBeenCalled();
  });

  it("refuse sans session, sans confirmation ou sans réglage", async () => {
    d.session = null;
    expect((await lancer()).ok).toBe(false);
    d.session = { user: { id: "admin-1", role: "super_admin" } };
    expect((await lancer(formulaire(false))).ok).toBe(false);
    vi.stubEnv("APPORTEUR_EMAILS_ESSAI_ADRESSE", "");
    expect((await lancer()).ok).toBe(false);
    expect(d.enfile).not.toHaveBeenCalled();
  });

  it.each([
    "apporteurReseau",
    "apporteurChangementEmail",
    "jobApplication",
    "trainer",
    "client",
    "trainee",
    "clientContactAdresse",
    "submission",
    "presentationEntreprise",
    "calendlyEvent",
  ])("refuse une adresse présente dans %s", async (modele) => {
    d.proprietaires = { [modele]: { id: "x" } };
    expect((await lancer()).ok).toBe(false);
    expect(d.enfile).not.toHaveBeenCalled();
    expect(d.journal).not.toHaveBeenCalled();
  });

  it("base muette ou journal impossible : rien ne part", async () => {
    d.panne = true;
    expect((await lancer()).ok).toBe(false);
    d.panne = false;
    d.journal.mockRejectedValueOnce(new Error("journal"));
    expect((await lancer()).ok).toBe(false);
    expect(d.enfile).not.toHaveBeenCalled();
    // Le verrou a été rendu : on peut réessayer.
    expect((await lancer()).ok).toBe(true);
  });

  it("aucun e-mail en file : refus, et un nouvel essai reste possible", async () => {
    d.enfile.mockResolvedValue({ enqueued: false });
    expect((await lancer()).ok).toBe(false);
    expect(d.redis.size).toBe(0);
  });
});
