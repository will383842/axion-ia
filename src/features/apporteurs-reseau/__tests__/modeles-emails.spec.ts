// Modèles d'e-mails modifiables dans la console (chantier Kbis, PR 5).
// Stockage : table `Setting`, clé `apporteurs.modele-email.<gabarit>`. Absent = défaut du code.

import { beforeEach, describe, expect, it, vi } from "vitest";

const { store, setting, activityLog } = vi.hoisted(() => {
  const store = new Map<string, { value: unknown }>();
  const setting = {
    findUnique: vi.fn(
      async ({ where }: { where: { key: string } }) => store.get(where.key) ?? null,
    ),
    upsert: vi.fn(
      async ({
        where,
        create,
        update,
      }: {
        where: { key: string };
        create: { value: unknown };
        update: { value: unknown };
      }) => {
        store.set(where.key, { value: store.has(where.key) ? update.value : create.value });
      },
    ),
    deleteMany: vi.fn(async ({ where }: { where: { key: string } }) => {
      store.delete(where.key);
      return { count: 1 };
    }),
  };
  const activityLog = { create: vi.fn(async (_a: unknown) => ({})) };
  return { store, setting, activityLog };
});
vi.mock("@/lib/prisma", () => ({ prisma: { setting, activityLog } }));

import {
  GABARITS_MODELES,
  appliquerModele,
  enregistrerModele,
  lireModele,
  reinitialiserModele,
  validerModele,
} from "../modeles-emails";

const ADMIN = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  store.clear();
  vi.clearAllMocks();
});

describe("périmètre : 7 modèles + Kbis, jamais le RIB", () => {
  it("compte huit gabarits, dont le Kbis, aucun e-mail de compte bancaire", () => {
    expect(GABARITS_MODELES).toHaveLength(8);
    expect(GABARITS_MODELES).toContain("apporteur-kbis-a-deposer");
    expect(GABARITS_MODELES.some((g) => g.startsWith("apporteur-compte-"))).toBe(false);
  });
  it("refuse d'enregistrer un modèle pour un gabarit hors périmètre", async () => {
    const r = await enregistrerModele(
      "apporteur-compte-change",
      { objet: "Salut", texte: "Coucou" },
      ADMIN,
    );
    expect(r.ok).toBe(false);
    expect(store.size).toBe(0);
  });
});

describe("validation", () => {
  it("refuse une variable inconnue, avec un message clair", () => {
    const r = validerModele("apporteur-dossier-refuse", {
      objet: "Bonjour {prénom}",
      texte: "Merci.",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("{prénom}");
  });
  it("refuse toute URL dans le texte et dans l'objet", () => {
    expect(
      validerModele("apporteur-kbis-a-deposer", {
        objet: "Salut",
        texte: "Voir https://exemple.fr/x",
      }).ok,
    ).toBe(false);
    expect(
      validerModele("apporteur-kbis-a-deposer", { objet: "www.exemple.fr", texte: "Merci" }).ok,
    ).toBe(false);
  });
  it("{lien} n'est admis que dans le modèle Kbis, et jamais dans l'objet", () => {
    expect(
      validerModele("apporteur-kbis-a-deposer", {
        objet: "Salut",
        texte: "Merci\n\n{lien}\n\nÀ vite",
      }).ok,
    ).toBe(true);
    expect(
      validerModele("apporteur-kbis-a-deposer", { objet: "Votre {lien}", texte: "Merci" }).ok,
    ).toBe(false);
    expect(
      validerModele("apporteur-dossier-refuse", { objet: "Salut", texte: "Merci {lien}" }).ok,
    ).toBe(false);
  });
  it("refuse les mots interdits et les montants", () => {
    for (const texte of [
      "Notre siège à Grenoble",
      "Une OÜ en Estonie",
      "Texte généré par IA",
      "Pour 49 €",
    ]) {
      expect(validerModele("apporteur-dossier-lien", { objet: "Salut", texte }).ok, texte).toBe(
        false,
      );
    }
  });
});

describe("enregistrer, lire, réinitialiser", () => {
  it("absent = défaut du code (null)", async () => {
    expect(await lireModele("apporteur-dossier-lien")).toBeNull();
  });
  it("enregistre dans Setting, trace dans activityLog sans le texte du jeton", async () => {
    const r = await enregistrerModele(
      "apporteur-dossier-lien",
      { objet: "Hello {prenom}", texte: "Super nouvelle." },
      ADMIN,
    );
    expect(r.ok).toBe(true);
    expect([...store.keys()]).toEqual(["apporteurs.modele-email.apporteur-dossier-lien"]);
    expect(await lireModele("apporteur-dossier-lien")).toMatchObject({
      objet: "Hello {prenom}",
      texte: "Super nouvelle.",
    });
    expect(activityLog.create).toHaveBeenCalledTimes(1);
    const data = (
      activityLog.create.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
    )[0].data;
    expect(data.adminUserId).toBe(ADMIN);
    expect(data.action).toBe("apporteur_reseau.modele_email_modifie");
  });
  it("réinitialiser supprime la ligne et trace", async () => {
    await enregistrerModele("apporteur-dossier-lien", { objet: "Hello", texte: "Texte." }, ADMIN);
    activityLog.create.mockClear();
    const r = await reinitialiserModele("apporteur-dossier-lien", ADMIN);
    expect(r.ok).toBe(true);
    expect(store.size).toBe(0);
    expect(activityLog.create).toHaveBeenCalledTimes(1);
  });
});

describe("appliquerModele (envois automatiques)", () => {
  const envoi = (payload: Record<string, unknown>) => ({
    gabarit: "apporteur-dossier-lien" as const,
    destinataire: "a@b.fr",
    payload,
    entityType: "ApporteurReseau" as const,
    entityId: "x",
  });
  it("sans modèle, la charge est rendue telle quelle", async () => {
    const p = { contactName: "Léa" };
    expect(await appliquerModele(envoi(p))).toBe(p);
  });
  it("avec un modèle : objetLibre et texteLibre posés, {prenom} rempli", async () => {
    await enregistrerModele(
      "apporteur-dossier-lien",
      { objet: "Coucou {prenom}", texte: "Bonjour {prenom}, bienvenue." },
      ADMIN,
    );
    const p = await appliquerModele(envoi({ contactName: "Léa" }));
    expect(p.objetLibre).toBe("Coucou Léa");
    expect(p.texteLibre).toBe("Bonjour Léa, bienvenue.");
  });
  it("un texteLibre posé à la main l'emporte ; l'objet vient quand même du modèle", async () => {
    await enregistrerModele("apporteur-dossier-lien", { objet: "Coucou", texte: "Modèle." }, ADMIN);
    const p = await appliquerModele(envoi({ contactName: "Léa", texteLibre: "À la main." }));
    expect(p.texteLibre).toBe("À la main.");
    expect(p.objetLibre).toBe("Coucou");
  });
  it("un gabarit hors périmètre n'est jamais touché", async () => {
    const e = { ...envoi({ contactName: "Léa" }), gabarit: "apporteur-compte-change" as const };
    const p = e.payload;
    expect(await appliquerModele(e)).toBe(p);
    expect(setting.findUnique).not.toHaveBeenCalled();
  });
  it("jamais d'URL ni de jeton dans le modèle stocké, et {lien} ne devient pas une URL", async () => {
    await enregistrerModele(
      "apporteur-kbis-a-deposer",
      { objet: "Kbis", texte: "Merci.\n\n{lien}\n\nÀ vite." },
      ADMIN,
    );
    const stocke = JSON.stringify([...store.values()]);
    expect(stocke).not.toMatch(/https?:|\/apporteur\/|jeton/i);
    const p = await appliquerModele({
      ...envoi({ contactName: "Léa", dossierUrl: "https://x.fr/apporteur/dossier/1/SECRET" }),
      gabarit: "apporteur-kbis-a-deposer",
    });
    expect(String(p.texteLibre)).toContain("{lien}");
    expect(String(p.texteLibre)).not.toContain("SECRET");
  });
});
