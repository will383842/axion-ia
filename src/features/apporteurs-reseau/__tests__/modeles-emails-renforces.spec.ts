// L7-0 : variable obligatoire, texte d'origine qui change, journal dans la transaction, aperçu
// exigé, mentions interdites.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const store = new Map<string, unknown>();
  const journal: unknown[] = [];
  const panne = { journal: false };
  const origine = { suffixe: "" };
  const lire = async ({ where }: { where: { key: string } }) =>
    store.has(where.key) ? { value: store.get(where.key) } : null;
  // Verrou consultatif simulé : tenu jusqu'à la fin de la transaction, par clé.
  const verrous = new Map<string, Promise<void>>();
  const prendre = async (cle: string): Promise<() => void> => {
    const avant = verrous.get(cle) ?? Promise.resolve();
    let liberer = () => {};
    verrous.set(
      cle,
      new Promise<void>((r) => {
        liberer = r;
      }),
    );
    await avant;
    return liberer;
  };
  // Transaction simulée : les écritures ne sont posées que si tout réussit.
  const transaction = async (f: (tx: unknown) => Promise<unknown>) => {
    const copie = new Map<string, unknown>();
    const supprimees: string[] = [];
    const lignes: unknown[] = [];
    let liberer = () => {};
    const tx = {
      $executeRaw: async (_sql: TemplateStringsArray, cle: string) => {
        liberer = await prendre(cle);
        return 0;
      },
      setting: {
        // Lecture avec un temps de réponse : sans verrou, deux transactions se croisent.
        findUnique: async (a: { where: { key: string } }) => {
          const vu = await lire(a);
          await new Promise((r) => setTimeout(r, 5));
          return vu;
        },
        upsert: async ({
          where,
          create,
        }: {
          where: { key: string };
          create: { value: unknown };
        }) => {
          copie.set(where.key, create.value);
        },
        deleteMany: async ({ where }: { where: { key: string } }) => {
          supprimees.push(where.key);
        },
      },
      activityLog: {
        create: async (a: unknown) => {
          if (panne.journal) throw new Error("journal indisponible");
          lignes.push(a);
        },
      },
    };
    try {
      await f(tx);
      for (const k of supprimees) store.delete(k);
      for (const [k, v] of copie) store.set(k, v);
      journal.push(...lignes);
    } finally {
      liberer();
    }
  };
  return { store, journal, panne, origine, lire, transaction };
});

// Les écritures HORS transaction existent aussi : sans elles, un code qui n'en ouvre pas échouerait
// pour une mauvaise raison et le test « journal en échec » ne prouverait rien.
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: {
      findUnique: h.lire,
      upsert: async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => {
        h.store.set(where.key, create.value);
      },
      deleteMany: async ({ where }: { where: { key: string } }) => {
        h.store.delete(where.key);
      },
    },
    activityLog: {
      create: async (a: unknown) => {
        if (h.panne.journal) throw new Error("journal indisponible");
        h.journal.push(a);
      },
    },
    $transaction: h.transaction,
  },
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../apercu-masque", () => ({
  apercuMasque: async () => ({ sujet: "Objet", apercu: { html: "", texte: "", objet: "Objet" } }),
}));
vi.mock("@/lib/email/templates/apporteur-demarrage", async (orig) => {
  const reel = await orig<typeof import("@/lib/email/templates/apporteur-demarrage")>();
  return {
    ...reel,
    texteParDefautEnVariables: (g: string) => {
      const t = reel.texteParDefautEnVariables(g);
      return t === null ? null : t + h.origine.suffixe;
    },
  };
});

import {
  apercuModeleAction,
  enregistrerModeleAction,
  reinitialiserModeleAction,
} from "../actions-modeles-emails";
import {
  GABARITS_MODELES,
  appliquerModele,
  cleModele,
  enregistrerModele,
  lireModele,
  lireModeleEnregistre,
  objetParDefaut,
  validerModele,
} from "../modeles-emails";
import { texteParDefautEnVariables } from "@/lib/email/templates/apporteur-demarrage";

const REFUSEE = "apporteur-presentation-refusee";
const LIEN = "apporteur-dossier-lien";

beforeEach(() => {
  h.store.clear();
  h.journal.length = 0;
  h.panne.journal = false;
  h.origine.suffixe = "";
});

describe("variable obligatoire", () => {
  it("un refus de présentation sans {motif} n'est pas enregistré", async () => {
    const r = await enregistrerModele(REFUSEE, { objet: "Objet", texte: "Merci." }, "u1");
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toContain("{motif}");
    expect(h.store.size).toBe(0);
  });
});

describe("texte d'origine et lignes anciennes", () => {
  it("origine modifiée après l'enregistrement : le texte d'origine part, l'écran le signale", async () => {
    await enregistrerModele(LIEN, { objet: "Objet", texte: "Version console." }, "u1");
    expect((await lireModele(LIEN))?.texte).toBe("Version console.");

    h.origine.suffixe = "\n\nUne phrase ajoutée par le code.";
    const payload = { contactName: "Léa" };
    expect(await appliquerModele({ gabarit: LIEN, payload })).toBe(payload);
    const l = await lireModeleEnregistre(LIEN);
    expect(l?.aRelire).toBe(true);
    expect(l?.modele.texte).toBe("Version console.");
  });

  it("ligne ancienne sans empreinte ni {motif} : appliquée comme avant, et signalée", async () => {
    h.store.set(cleModele(REFUSEE), { objet: "Objet", texte: "Merci pour {entreprise}." });
    h.origine.suffixe = "\n\nAutre origine.";
    const p = await appliquerModele({ gabarit: REFUSEE, payload: { entreprise: "ACME" } });
    expect(p).toEqual({
      entreprise: "ACME",
      objetLibre: "Objet",
      texteLibre: "Merci pour ACME.",
    });
    const l = await lireModeleEnregistre(REFUSEE);
    expect(l?.aRelire).toBe(false);
    expect(l?.signalements.join(" ")).toContain("{motif}");
    expect(l?.signalements.join(" ")).toContain("suivi du texte d'origine");
  });

  it("sans ligne en base, la charge est le même objet", async () => {
    const payload = { contactName: "Léa" };
    expect(await appliquerModele({ gabarit: LIEN, payload })).toBe(payload);
  });
});

describe("journal dans la même transaction", () => {
  it("journal en échec : rien n'est enregistré, ni supprimé", async () => {
    h.panne.journal = true;
    await expect(enregistrerModele(LIEN, { objet: "O", texte: "T." }, "u1")).rejects.toThrow();
    expect(h.store.size).toBe(0);
    h.store.set(cleModele(LIEN), { objet: "O", texte: "T." });
    const r = await reinitialiserModeleAction({ gabarit: LIEN });
    expect(r.ok).toBe(false);
    expect(h.store.size).toBe(1);
  });

  it("deux enregistrements simultanés : la seconde trace dit la vraie valeur remplacée", async () => {
    await Promise.all([
      enregistrerModele(LIEN, { objet: "O", texte: "Version A." }, "u1"),
      enregistrerModele(LIEN, { objet: "O", texte: "Version B." }, "u2"),
    ]);
    const [un, deux] = h.journal as Array<{
      data: { changes: { empreinteAvant: string | null; empreinteApres: string } };
    }>;
    expect(un!.data.changes.empreinteAvant).toBeNull();
    expect(deux!.data.changes.empreinteAvant).toBe(un!.data.changes.empreinteApres);
  });

  it("la trace porte clé, auteur et empreintes, jamais le texte", async () => {
    await enregistrerModele(LIEN, { objet: "O", texte: "Secret du modèle." }, "u1");
    const data = (h.journal[0] as { data: { changes: Record<string, unknown> } }).data;
    expect(data).toMatchObject({ adminUserId: "u1" });
    expect(data.changes).toMatchObject({ cle: cleModele(LIEN), empreinteAvant: null });
    expect(data.changes.empreinteApres).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(h.journal)).not.toContain("Secret du modèle");
  });
});

describe("aperçu exigé", () => {
  const saisie = { gabarit: LIEN, objet: "Salut", texte: "Merci." };
  it("sans aperçu, ou après retouche : refusé", async () => {
    expect((await enregistrerModeleAction(saisie)).ok).toBe(false);
    const a = await apercuModeleAction(saisie);
    if (!a.ok) throw new Error(a.message);
    const retouche = { ...saisie, texte: "Merci beaucoup.", empreinte: a.empreinte };
    expect((await enregistrerModeleAction(retouche)).ok).toBe(false);
    expect(h.store.size).toBe(0);
    expect((await enregistrerModeleAction({ ...saisie, empreinte: a.empreinte })).ok).toBe(true);
  });
});

describe("longueur", () => {
  it("le refus dit la longueur saisie et le maximum", () => {
    const texte = validerModele(LIEN, { objet: "Objet", texte: "a".repeat(4210) });
    expect(!texte.ok && texte.message).toContain("4210 caractères (4000 au plus)");
    const objet = validerModele(LIEN, { objet: "a".repeat(777), texte: "Merci." });
    expect(!objet.ok && objet.message).toContain("777 caractères");
  });
});

describe("mentions interdites", () => {
  it.each([
    "Passez votre Diagnostic IA.",
    "Prenez un abonnement.",
    "Réponse sous 48 h.",
    "Nous répondons dans les 3 jours.",
    "Une réponse sous un mois.",
    "Un point — puis un autre.",
  ])("refuse « %s »", (texte) => {
    expect(validerModele(LIEN, { objet: "Objet", texte }).ok).toBe(false);
  });

  it("les textes d'origine passent tous", async () => {
    for (const g of GABARITS_MODELES) {
      const r = validerModele(g, {
        objet: await objetParDefaut(g),
        texte: texteParDefautEnVariables(g) ?? "",
      });
      expect(r, g).toMatchObject({ ok: true });
    }
  });
});
