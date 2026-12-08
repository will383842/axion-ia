// Modèles d'e-mails modifiables dans la console (chantier Kbis, PR 5).
// Stockage : table `Setting`, clé `apporteurs.modele-email.<gabarit>`. Absent = défaut du code.

import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { texteParDefautEnVariables } from "@/lib/email/templates/apporteur-demarrage";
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
  modeleApplicable,
  objetParDefaut,
  reinitialiserModele,
  validerModele,
} from "../modeles-emails";

const ADMIN = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  store.clear();
  vi.clearAllMocks();
});

describe("périmètre : 7 modèles + Kbis + pièces à renvoyer, jamais le RIB", () => {
  it("compte neuf gabarits, dont le Kbis et les pièces à renvoyer, aucun e-mail de compte bancaire", () => {
    expect(GABARITS_MODELES).toHaveLength(9);
    expect(GABARITS_MODELES).toContain("apporteur-kbis-a-deposer");
    expect(GABARITS_MODELES).toContain("apporteur-pieces-a-renvoyer");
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

describe("variables : entreprise, date, motif, personne, apporteur", () => {
  const refusee = (payload: Record<string, unknown>) => ({
    gabarit: "apporteur-presentation-refusee" as const,
    destinataire: "a@b.fr",
    payload,
    entityType: "ApporteurReseau" as const,
    entityId: "x",
  });

  it("le texte par défaut proposé à l'éditeur est écrit en variables, jamais en valeurs d'exemple", () => {
    for (const g of GABARITS_MODELES) {
      const t = texteParDefautEnVariables(g) ?? "";
      for (const k of ["entreprise", "contactName", "motif"]) {
        expect(t, g).not.toContain(String(PAYLOAD_EXEMPLE[k]));
      }
      // Et ce défaut est lui-même un modèle valide.
      expect(validerModele(g, { objet: "Objet", texte: t }).ok, g).toBe(true);
    }
    expect(texteParDefautEnVariables("apporteur-presentation-refusee")).toContain("{motif}");
    expect(texteParDefautEnVariables("apporteur-presentation-refusee")).toContain("{entreprise}");
  });

  it("refuse l'enregistrement d'un modèle qui contient une valeur de PAYLOAD_EXEMPLE", async () => {
    for (const texte of [
      "Merci pour Société Exemple.",
      "Motif d'exemple, saisi par l'administrateur.",
    ]) {
      const r = await enregistrerModele(
        "apporteur-presentation-refusee",
        { objet: "Objet", texte },
        ADMIN,
      );
      expect(r.ok, texte).toBe(false);
    }
    const o = await enregistrerModele(
      "apporteur-presentation-refusee",
      { objet: "Sur Société Exemple", texte: "Merci." },
      ADMIN,
    );
    expect(o.ok).toBe(false);
    expect(store.size).toBe(0);
  });

  it("refuse une variable que le gabarit ne sait pas remplir", () => {
    expect(
      validerModele("apporteur-dossier-lien", { objet: "Salut", texte: "Pour {entreprise}" }).ok,
    ).toBe(false);
    expect(
      validerModele("apporteur-presentation-recue", { objet: "Salut", texte: "{motif}" }).ok,
    ).toBe(false);
  });

  it("presentation-refusee : le motif RÉEL est envoyé, aucune valeur d'exemple", async () => {
    const defaut = texteParDefautEnVariables("apporteur-presentation-refusee") ?? "";
    await enregistrerModele(
      "apporteur-presentation-refusee",
      { objet: "À propos de {entreprise}", texte: defaut },
      ADMIN,
    );
    const p = await appliquerModele(
      refusee({
        contactName: "Léa Martin",
        entreprise: "Boulangerie Dubois",
        datePresentation: "lundi 5 octobre",
        motif: "hors-champ",
      }),
    );
    const texte = String(p.texteLibre);
    expect(p.objetLibre).toBe("À propos de Boulangerie Dubois");
    expect(texte).toContain("Boulangerie Dubois");
    expect(texte).toContain("lundi 5 octobre");
    expect(texte).toContain("un organisme avec lequel Axion-IA.com travaille déjà directement");
    expect(texte).not.toContain("Société Exemple");
    expect(texte).not.toContain("Motif d'exemple");
    expect(texte).not.toContain("déjà cliente d'Axion-IA.com");
    expect(texte).not.toMatch(/\{(entreprise|date|motif|prenom)\}/);
  });

  it("le mot personnel saisi à l'envoi est ajouté APRÈS le texte du modèle", async () => {
    await enregistrerModele(
      "apporteur-presentation-refusee",
      { objet: "Objet", texte: "Merci pour {entreprise}." },
      ADMIN,
    );
    const p = await appliquerModele(
      refusee({ entreprise: "ACME", motPersonnel: "Je vous appelle demain.", motif: "hors-champ" }),
    );
    expect(p.texteLibre).toBe("Merci pour ACME.\n\nJe vous appelle demain.");
  });

  it("les valeurs sont insérées en une passe, accolades retirées", async () => {
    await enregistrerModele(
      "apporteur-presentation-refusee",
      { objet: "Objet", texte: "Pour {entreprise}, {date}." },
      ADMIN,
    );
    const p = await appliquerModele(
      refusee({ entreprise: "{prenom}{lien}", datePresentation: "lundi", contactName: "Léa" }),
    );
    expect(p.texteLibre).toBe("Pour prenomlien, lundi.");
  });

  it("les variantes de relance gardent leur texte par défaut (le modèle ne s'applique pas)", async () => {
    await enregistrerModele("apporteur-dossier-lien", { objet: "Modèle", texte: "Modèle." }, ADMIN);
    await enregistrerModele(
      "apporteur-kbis-a-deposer",
      { objet: "Modèle", texte: "Modèle." },
      ADMIN,
    );
    const rappel = { contactName: "Léa", rappel: 1 };
    const relance = { contactName: "Léa", relance: 1 };
    expect(modeleApplicable("apporteur-dossier-lien", rappel)).toBe(false);
    expect(modeleApplicable("apporteur-dossier-lien", { rappel: 2 })).toBe(false);
    expect(modeleApplicable("apporteur-kbis-a-deposer", relance)).toBe(false);
    const e = (
      gabarit: "apporteur-dossier-lien" | "apporteur-kbis-a-deposer",
      payload: object,
    ) => ({
      gabarit,
      destinataire: "a@b.fr",
      payload: payload as Record<string, unknown>,
      entityType: "ApporteurReseau" as const,
      entityId: "x",
    });
    const k = await appliquerModele(e("apporteur-kbis-a-deposer", relance));
    expect(k.objetLibre).toBeUndefined();
    expect(k.texteLibre).toBeUndefined();
    const l = await appliquerModele(e("apporteur-dossier-lien", rappel));
    expect(l.objetLibre).toBeUndefined();
    expect(l.texteLibre).toBeUndefined();
  });

  it("Kbis sans {lien} : enregistré, avec un avertissement", async () => {
    const r = await enregistrerModele(
      "apporteur-kbis-a-deposer",
      { objet: "Kbis", texte: "Merci." },
      ADMIN,
    );
    expect(r.ok).toBe(true);
    expect(r.ok && r.avertissement).toContain("{lien}");
    const avec = await enregistrerModele(
      "apporteur-kbis-a-deposer",
      { objet: "Kbis", texte: "Merci.\n\n{lien}" },
      ADMIN,
    );
    expect(avec.ok && avec.avertissement).toBeUndefined();
  });
});

describe("relecture Opus (PR 5)", () => {
  const e = (payload: Record<string, unknown>) => ({
    gabarit: "apporteur-contrat-signe" as const,
    destinataire: "a@b.fr",
    payload,
    entityType: "ApporteurReseau" as const,
    entityId: "x",
  });
  it("contrat-signe : un modèle ne part qu'à la règle du rendez-vous", async () => {
    await enregistrerModele(
      "apporteur-contrat-signe",
      { objet: "Modèle", texte: "Modèle." },
      ADMIN,
    );
    const silence = await appliquerModele(e({ contactName: "Léa" }));
    expect(silence.objetLibre).toBeUndefined();
    expect(silence.texteLibre).toBeUndefined();
    const regle = await appliquerModele(e({ contactName: "Léa", regleRendezVous: true }));
    expect(regle.texteLibre).toBe("Modèle.");
  });
  it("refuse un domaine nu", () => {
    for (const texte of ["Écrivez sur axion-ia.com", "Voir exemple.fr", "mon-site.io"]) {
      expect(validerModele("apporteur-dossier-lien", { objet: "Salut", texte }).ok, texte).toBe(
        false,
      );
    }
  });
  it("le nom de marque Axion-IA.com passe, une adresse qui le contient est refusée", () => {
    for (const texte of [
      "contact@Axion-IA.com",
      "sub.Axion-IA.com",
      "monAxion-IA.com",
      "Axion-IA.com.fr",
      "Axion-IA.com?x=1",
      "Axion-IA.com/x",
      "www.Axion-IA.com",
      "https://Axion-IA.com",
    ]) {
      expect(validerModele("apporteur-dossier-lien", { objet: "Salut", texte }).ok, texte).toBe(
        false,
      );
    }
    expect(
      validerModele("apporteur-dossier-lien", {
        objet: "Salut",
        texte: "Bienvenue dans le réseau Axion-IA.com.",
      }).ok,
    ).toBe(true);
  });
  it("refuse un modèle identique au texte par défaut", async () => {
    const texte = texteParDefautEnVariables("apporteur-dossier-refuse") ?? "";
    const objet = await objetParDefaut("apporteur-dossier-refuse");
    const r = await enregistrerModele("apporteur-dossier-refuse", { objet, texte }, ADMIN);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe("Rien n'a changé : le texte par défaut reste en place.");
    expect(store.size).toBe(0);
  });
  it("chaque objet par défaut est un objet valide", async () => {
    for (const g of GABARITS_MODELES) {
      const objet = await objetParDefaut(g);
      expect(objet, g).not.toBe("");
      const texte = texteParDefautEnVariables(g) ?? "";
      expect(validerModele(g, { objet, texte }).ok, g).toBe(true);
    }
  });
  it("les accolades du mot personnel sont retirées", async () => {
    await enregistrerModele(
      "apporteur-presentation-refusee",
      { objet: "Objet", texte: "Merci." },
      ADMIN,
    );
    const p = await appliquerModele({
      gabarit: "apporteur-presentation-refusee",
      payload: { motPersonnel: "Voir {lien} et {prenom}", motif: "hors-champ" },
    });
    expect(p.texteLibre).toBe("Merci.\n\nVoir lien et prenom");
  });
});

describe("garde d'adresse : sources publiques citées par les textes", () => {
  it.each(["data.inpi.fr", "annuaire-entreprises.data.gouv.fr", "avis-situation-sirene.insee.fr"])(
    "%s est accepté, une autre adresse reste refusée",
    async (src) => {
      const { validerModele } = await import("../modeles-emails");
      expect(
        validerModele("apporteur-kbis-a-deposer", { objet: "Objet", texte: `Voir ${src} ({lien})` })
          .ok,
      ).toBe(true);
      expect(
        validerModele("apporteur-kbis-a-deposer", {
          objet: "Objet",
          texte: `Voir ${src} et www.exemple.fr`,
        }).ok,
      ).toBe(false);
    },
  );
});
