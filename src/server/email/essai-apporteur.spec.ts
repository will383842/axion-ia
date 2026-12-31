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

import {
  ACCUEIL_ESSAI,
  adresseEssaiApporteur,
  ESSAIS_APPORTEUR,
  lienEssai,
  neutraliserEssai,
} from "./essai-apporteur";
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

describe("liens d'un essai : liste fermée, aucun jeton ne sort", () => {
  const SITE = new URL(ACCUEIL_ESSAI).origin;
  const JETON = "S3cretJeton-abcdefghijklmnopqrstuvwxyz012345678";
  const ID = "11111111-1111-4111-8111-111111111111";

  it.each([
    "/fr/appel",
    "/fr/appel/apporteur",
    "/fr/mentions-legales",
    "/fr/politique-confidentialite",
    "/fr/avis",
    "/fr/avis/deposer",
  ])("garde %s, sans paramètre ni ancre", (chemin) => {
    expect(lienEssai(`${SITE}${chemin}?j=${JETON}&amp;depuis=email#a`)).toBe(`${SITE}${chemin}`);
  });

  it("garde les réseaux sociaux de la maison, sans paramètre", () => {
    expect(lienEssai("https://www.linkedin.com/in/williamsjullin/?t=x")).toBe(
      "https://www.linkedin.com/in/williamsjullin/",
    );
    expect(lienEssai("https://x.com/AxionIAFrance?t=x")).toBe("https://x.com/AxionIAFrance");
  });

  it.each([
    `/apporteur/dossier/${ID}/${JETON}`,
    `/apporteur/dossier/${ID}/${JETON}/documents`,
    `/apporteur/dossier/compte/${ID}/${JETON}`,
    `/apporteur/dossier/demande-contrat/${ID}/${JETON}`,
    `/fr/avis/collaborateur/${ID}/${JETON}`,
    `/fr/equipe/retrait/${JETON}`,
    `/fr/appel/reporter?t=${JETON}`,
    `/fr/appel/apporteur/${JETON}`,
    `/fr/appel/apporteur/../../apporteur/dossier/${ID}/${JETON}`,
    `/api/unsubscribe?token=${JETON}`,
    `/fr/admin-xyz/apporteurs/${ID}`,
  ])("envoie %s à l'accueil", (chemin) => {
    expect(lienEssai(`${SITE}${chemin}`)).toBe(ACCUEIL_ESSAI);
  });

  it("refuse un autre hôte, un identifiant dans l'adresse et une adresse illisible", () => {
    expect(lienEssai(`https://exemple.invalid/fr/appel?t=${JETON}`)).toBe(ACCUEIL_ESSAI);
    expect(lienEssai(`https://${JETON}@${new URL(SITE).host}/fr/appel`)).toBe(ACCUEIL_ESSAI);
    expect(lienEssai("https://")).toBe(ACCUEIL_ESSAI);
  });

  it("HTML, adresse recopiée et version texte : le jeton disparaît partout", () => {
    const secret = `${SITE}/apporteur/dossier/${ID}/${JETON}`;
    const r = neutraliserEssai({
      subject: "Objet",
      html: `<body><a href="${secret}">Ouvrir</a><a href='${SITE}/api/unsubscribe?token=${JETON}'>Stop</a><p>${secret}.</p></body>`,
      text: `Ouvrir : ${secret}.\nRéserver [${SITE}/fr/appel/apporteur?j=${JETON}]`,
    });
    expect(`${r.html}${r.text}`).not.toContain(JETON);
    expect(`${r.html}${r.text}`).not.toContain(ID);
    expect(r.text).toContain(`[${SITE}/fr/appel/apporteur]`);
    expect(r.html).toContain("<body><p");
  });
});
