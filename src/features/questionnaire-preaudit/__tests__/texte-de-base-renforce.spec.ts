// L7-0 : le texte de base du questionnaire avant audit (longueur, mentions, {audit}, origine qui
// change, ligne ancienne, journal dans la transaction).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = { ligne: null as unknown, panne: false, journal: [] as unknown[] };
  const findUnique = async () => (etat.ligne === null ? null : { value: etat.ligne });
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
  const transaction = async (f: (tx: unknown) => Promise<unknown>) => {
    let ecrit: { value: unknown } | null = null;
    const lignes: unknown[] = [];
    let liberer = () => {};
    const tx = {
      $executeRaw: async (_sql: TemplateStringsArray, cle: string) => {
        liberer = await prendre(cle);
        return 0;
      },
      setting: {
        // Lecture avec un temps de réponse : sans verrou, deux transactions se croisent.
        findUnique: async () => {
          const vu = await findUnique();
          await new Promise((r) => setTimeout(r, 5));
          return vu;
        },
        upsert: async ({ update }: { update: { value: unknown } }) => {
          ecrit = { value: update.value };
        },
      },
      activityLog: {
        create: async (a: unknown) => {
          if (etat.panne) throw new Error("journal indisponible");
          lignes.push(a);
        },
      },
    };
    try {
      await f(tx);
      if (ecrit !== null) etat.ligne = (ecrit as { value: unknown }).value;
      etat.journal.push(...lignes);
    } finally {
      liberer();
    }
  };
  return { etat, findUnique, transaction, origine: { corps: "" } };
});

// L'écriture HORS transaction existe aussi : sans elle, un code qui n'en ouvre pas lèverait pour une
// mauvaise raison et les tests de refus ne prouveraient rien.
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: {
      findUnique: h.findUnique,
      upsert: async ({ update }: { update: { value: unknown } }) => {
        h.etat.ligne = update.value;
      },
    },
    $transaction: h.transaction,
  },
}));
vi.mock("@/features/dossier-client/acces", () => ({ AccesRefuse: class extends Error {} }));
vi.mock("@/lib/email/questionnaire-avant-audit-texte", async (orig) => {
  const reel = await orig<typeof import("@/lib/email/questionnaire-avant-audit-texte")>();
  h.origine.corps = reel.CORPS_PAR_DEFAUT;
  return {
    ...reel,
    get CORPS_PAR_DEFAUT() {
      return h.origine.corps;
    },
  };
});

import {
  enregistrerGabaritBase,
  lireGabaritBase,
  lireGabaritEnregistre,
} from "../gabarit-invitation";
import { erreurContenuAjoutee, erreurContenuDeBase } from "@/lib/email/regles-texte-console";
import { CORPS_PAR_DEFAUT, OBJET_PAR_DEFAUT } from "@/lib/email/questionnaire-avant-audit-texte";

const ORIGINE = CORPS_PAR_DEFAUT;
const enregistrer = (corps: string, objet = "") => enregistrerGabaritBase({ objet, corps }, "u1");

beforeEach(() => {
  h.etat.ligne = null;
  h.etat.panne = false;
  h.etat.journal.length = 0;
  h.origine.corps = ORIGINE;
});

describe("texte de base renforcé", () => {
  it("2 501 caractères : refusé avec le nombre, rien n'est coupé ni écrit", async () => {
    await expect(enregistrer("a".repeat(2501))).rejects.toThrow("2501");
    expect(h.etat.ligne).toBeNull();
    await enregistrer("a".repeat(2500));
    expect(h.etat.ligne).not.toBeNull();
  });

  it("sans {audit} : enregistré, avec un avertissement", async () => {
    expect((await enregistrer("Bonne préparation.")).avertissement).toContain("{audit}");
    expect((await enregistrer("Pour notre audit{audit} merci.")).avertissement).toBeUndefined();
  });

  it.each([
    "Passez votre Diagnostic IA.",
    "Prenez un abonnement.",
    "Réponse sous 48 h.",
    "Un point — puis un autre.",
    "Voir www.exemple.fr",
    "Pour 49 €.",
    "Une OÜ en Estonie.",
    "Texte généré par IA.",
    "Bonjour {prenom}.",
  ])("refuse « %s »", async (texte) => {
    await expect(enregistrer(texte)).rejects.toThrow();
    await expect(enregistrer("", texte)).rejects.toThrow();
    expect(h.etat.ligne).toBeNull();
  });

  it("le texte et l'objet d'origine passent", () => {
    for (const t of [ORIGINE, OBJET_PAR_DEFAUT]) {
      expect(erreurContenuDeBase(t) ?? erreurContenuAjoutee(t, ORIGINE)).toBeNull();
    }
  });

  it("origine modifiée après l'enregistrement : l'origine s'applique, l'écran le signale", async () => {
    await enregistrer("Ma version{audit}", "Mon objet");
    expect((await lireGabaritBase()).corps).toBe("Ma version{audit}");
    h.origine.corps = `${ORIGINE}\n\nUne phrase ajoutée par le code.`;
    expect(await lireGabaritBase()).toEqual({ objet: null, corps: null });
    const l = await lireGabaritEnregistre();
    expect(l.aRelire).toBe(true);
    expect(l.base).toEqual({ objet: "Mon objet", corps: "Ma version{audit}" });
  });

  it("ligne ancienne sans empreinte : appliquée comme avant, et signalée", async () => {
    h.etat.ligne = { objet: "Base objet", corps: "Base corps" };
    expect(await lireGabaritBase()).toEqual({ objet: "Base objet", corps: "Base corps" });
    expect((await lireGabaritEnregistre()).signalements.join(" ")).toContain("{audit}");
  });

  it("journal en échec : rien n'est enregistré", async () => {
    h.etat.panne = true;
    await expect(enregistrer("Ma version{audit}")).rejects.toThrow();
    expect(h.etat.ligne).toBeNull();
  });

  it("deux enregistrements simultanés : la seconde trace dit la vraie valeur remplacée", async () => {
    await Promise.all([enregistrer("Version A{audit}"), enregistrer("Version B{audit}")]);
    const [un, deux] = h.etat.journal as Array<{
      data: { changes: { empreinteAvant: string | null; empreinteApres: string } };
    }>;
    expect(un!.data.changes.empreinteAvant).toBeNull();
    expect(deux!.data.changes.empreinteAvant).toBe(un!.data.changes.empreinteApres);
  });

  it("la trace ne porte pas le texte", async () => {
    await enregistrer("Phrase confidentielle{audit}");
    expect(h.etat.journal).toHaveLength(1);
    expect(JSON.stringify(h.etat.journal)).not.toContain("confidentielle");
  });
});
