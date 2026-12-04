import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot L8 : « Corriger les coordonnées » depuis la console. Chaque test ci-dessous rougit si l'on retire
// la garde qu'il nomme : rôle, fermeture des demandes d'IBAN, double prévenance, trace, doublon d'e-mail.

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
const AUTRE = "7a2a7a2a-7a2a-4a2a-8a2a-7a2a7a2a7a2a";

const etat = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string } },
  fiche: null as null | Record<string, unknown>,
  autreFiche: null as null | { id: string },
  retire: null as Date | null,
  demandesOuvertes: 0,
  dansTransaction: false,
  ecrituresHorsTransaction: [] as string[],
  ecritures: [] as Array<{ nom: string; args: Record<string, unknown> }>,
  envois: [] as Array<Record<string, unknown>>,
  echecUnicite: false,
}));

vi.mock("@/auth", () => ({ auth: vi.fn(async () => etat.session) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string) => `ENC(${v})`,
  decryptPii: (v: string | null) => (v ? v.replace(/^ENC\((.*)\)$/, "$1") : v),
}));
vi.mock("@/lib/security/email-hash", () => ({
  normalizeEmail: (v: string) => v.trim().toLowerCase(),
  hashEmailForLookup: (v: string) => `H(${v.trim().toLowerCase()})`,
}));
vi.mock("../retrait", () => ({ retraitDe: vi.fn(async () => etat.retire) }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../envois", () => ({
  envoyer: vi.fn(async (e: Record<string, unknown>) => {
    etat.envois.push(e);
    return "envoye";
  }),
}));

const { client } = vi.hoisted(() => {
  const enregistrer = (nom: string, args: Record<string, unknown>) => {
    if (!etat.dansTransaction) etat.ecrituresHorsTransaction.push(nom);
    etat.ecritures.push({ nom, args });
  };

  const client = {
    apporteurReseau: {
      findUnique: vi.fn(async (a: { where: { id?: string; emailHash?: string } }) =>
        a.where.emailHash ? etat.autreFiche : etat.fiche ? { ...etat.fiche } : null,
      ),
      update: vi.fn(async (a: Record<string, unknown>) => {
        enregistrer("fiche.update", a);
        if (etat.echecUnicite) throw Object.assign(new Error("unique"), { code: "P2002" });
        return {};
      }),
    },
    apporteurChangementIban: {
      updateMany: vi.fn(async (a: Record<string, unknown>) => {
        enregistrer("iban.updateMany", a);
        return { count: etat.demandesOuvertes };
      }),
    },
    activityLog: {
      create: vi.fn(async (a: Record<string, unknown>) => {
        enregistrer("journal.create", a);
        return {};
      }),
    },
  };
  return { client };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ...client,
    $transaction: vi.fn(async (fn: (tx: typeof client) => Promise<unknown>) => {
      etat.dansTransaction = true;
      try {
        return await fn(client);
      } finally {
        etat.dansTransaction = false;
      }
    }),
  },
}));

import { corrigerCoordonneesAction } from "../actions-identite";
import { corrigerCoordonnees, REFUS } from "../correction-coordonnees";

const corriger = (c: { email?: string; telephone?: string; adresse?: string }) =>
  corrigerCoordonnees({ apporteurId: ID, acteurId: "admin-1", ...c });
const ecriture = (nom: string) => etat.ecritures.find((e) => e.nom === nom);

beforeEach(() => {
  vi.clearAllMocks();
  etat.session = { user: { id: "admin-1", role: "admin" } };
  etat.fiche = {
    prenom: "ENC(Delphine)",
    email: "ENC(ancienne@exemple.fr)",
    telephone: "ENC(06 11 22 33 44)",
    adresse: "1 rue des Lilas 69001 Lyon",
    refuseAt: null,
  };
  etat.autreFiche = null;
  etat.retire = null;
  etat.demandesOuvertes = 1;
  etat.dansTransaction = false;
  etat.ecrituresHorsTransaction = [];
  etat.ecritures = [];
  etat.envois = [];
  etat.echecUnicite = false;
});

describe("(a) rôle : même garde que les autres écritures de la fiche", () => {
  it("sans session : refus, rien n'est écrit ni envoyé", async () => {
    etat.session = null;
    expect(
      await corrigerCoordonneesAction({ apporteurId: ID, email: "n@exemple.fr" }),
    ).toMatchObject({ ok: false });
    expect(etat.ecritures).toEqual([]);
    expect(etat.envois).toEqual([]);
  });

  it.each(["editor", "viewer", "support", ""])(
    "rôle « %s » : refus, rien n'est écrit",
    async (role) => {
      etat.session = { user: { id: "u", role } };
      const r = await corrigerCoordonneesAction({ apporteurId: ID, email: "n@exemple.fr" });
      expect(r).toMatchObject({ ok: false, message: "Réservé aux administrateurs." });
      expect(etat.ecritures).toEqual([]);
      expect(etat.envois).toEqual([]);
    },
  );

  it("administrateur : accepté", async () => {
    expect(
      await corrigerCoordonneesAction({ apporteurId: ID, email: "nouvelle@exemple.fr" }),
    ).toMatchObject({ ok: true });
  });
});

describe("(b) changement d'e-mail : demandes d'IBAN ouvertes FERMÉES dans la même transaction", () => {
  it("les demandes `a_confirmer` et `confirmee` passent à `annulee`, dans la transaction de l'écriture", async () => {
    const r = await corriger({ email: "Nouvelle@Exemple.fr" });
    expect(r).toMatchObject({ ok: true });
    const iban = ecriture("iban.updateMany");
    expect(iban?.args).toMatchObject({
      where: { apporteurId: ID, statut: { in: ["a_confirmer", "confirmee"] } },
      data: { statut: "annulee" },
    });
    expect((iban?.args.data as { annuleeAt: unknown }).annuleeAt).toBeInstanceOf(Date);
    expect(etat.ecrituresHorsTransaction).toEqual([]);
    expect(r.ok && r.message).toMatch(/demande de changement de compte bancaire/);
  });

  it("téléphone ou adresse seuls : les demandes d'IBAN ne sont pas touchées", async () => {
    await corriger({ telephone: "04 78 00 00 00" });
    await corriger({ adresse: "2 place Bellecour 69002 Lyon" });
    expect(ecriture("iban.updateMany")).toBeUndefined();
  });
});

describe("(c) l'apporteur est prévenu sur l'ancienne ET la nouvelle adresse", () => {
  it("deux e-mails, un par adresse, gabarit existant de la file, adresse de l'autre boîte masquée", async () => {
    await corriger({ email: "nouvelle@exemple.fr" });
    expect(etat.envois).toHaveLength(2);
    expect(etat.envois.map((e) => e["destinataire"]).sort()).toEqual([
      "ancienne@exemple.fr",
      "nouvelle@exemple.fr",
    ]);
    for (const e of etat.envois) expect(e["gabarit"]).toBe("apporteur-coordonnees-corrigees");
    const payloads = etat.envois.map((e) => e["payload"] as Record<string, unknown>);
    expect(payloads.map((p) => p["pourAdresse"]).sort()).toEqual(["ancienne", "nouvelle"]);
    expect(JSON.stringify(payloads)).not.toMatch(/ancienne@exemple|nouvelle@exemple/);
    expect(new Set(etat.envois.map((e) => e["jobId"])).size).toBe(2);
  });

  it("téléphone ou adresse seuls : aucun e-mail", async () => {
    await corriger({ telephone: "04 78 00 00 00" });
    expect(etat.envois).toEqual([]);
  });
});

describe("(d) chaque correction est tracée : qui, quand, ancienne → nouvelle valeur", () => {
  it("une entrée de journal DANS la transaction, avec l'auteur et l'avant/après (e-mail et téléphone chiffrés)", async () => {
    await corriger({
      email: "nouvelle@exemple.fr",
      telephone: "04 78 00 00 00",
      adresse: "2 place Bellecour 69002 Lyon",
    });
    const j = ecriture("journal.create");
    expect(j?.args).toMatchObject({
      data: {
        adminUserId: "admin-1",
        action: "apporteur_reseau.coordonnees_corrigees",
        targetId: ID,
        changes: {
          champs: ["email", "telephone", "adresse"],
          avant: {
            email: "ENC(ancienne@exemple.fr)",
            telephone: "ENC(06 11 22 33 44)",
            adresse: "1 rue des Lilas 69001 Lyon",
          },
          apres: {
            email: "ENC(nouvelle@exemple.fr)",
            telephone: "ENC(04 78 00 00 00)",
            adresse: "2 place Bellecour 69002 Lyon",
          },
          demandesIbanFermees: 1,
        },
      },
    });
    expect(JSON.stringify(j)).not.toMatch(/"ancienne@exemple|"nouvelle@exemple|"06 11|"04 78/);
    expect(etat.ecrituresHorsTransaction).toEqual([]);
  });

  it("la fiche reçoit l'empreinte de recherche de la nouvelle adresse", async () => {
    await corriger({ email: "Nouvelle@Exemple.fr" });
    expect(ecriture("fiche.update")?.args).toMatchObject({
      data: { email: "ENC(nouvelle@exemple.fr)", emailHash: "H(nouvelle@exemple.fr)" },
    });
  });
});

describe("(e) validation serveur et e-mail déjà pris", () => {
  it("e-mail déjà utilisé par un AUTRE apporteur : refusé, rien n'est écrit ni envoyé", async () => {
    etat.autreFiche = { id: AUTRE };
    const r = await corriger({ email: "pris@exemple.fr" });
    expect(r).toEqual({ ok: false, message: REFUS.emailPrise });
    expect(etat.ecritures).toEqual([]);
    expect(etat.envois).toEqual([]);
  });

  it("course : la contrainte d'unicité de la base refuse aussi, sans e-mail envoyé", async () => {
    etat.echecUnicite = true;
    expect(await corriger({ email: "pris@exemple.fr" })).toEqual({
      ok: false,
      message: REFUS.emailPrise,
    });
    expect(etat.envois).toEqual([]);
  });

  it.each([
    [{ email: "pas-un-email" }, REFUS.email],
    [{ email: "a@b" }, REFUS.email],
    [{ email: "a b@exemple.fr" }, REFUS.email],
    [{ telephone: "abc" }, REFUS.telephone],
    [{ telephone: "12" }, REFUS.telephone],
    [{ adresse: "x" }, REFUS.adresse],
    [{ adresse: "<script>alert(1)</script>" }, REFUS.adresse],
  ])("format invalide %j : refusé, rien n'est écrit", async (saisie, message) => {
    expect(await corriger(saisie)).toEqual({ ok: false, message });
    expect(etat.ecritures).toEqual([]);
    expect(etat.envois).toEqual([]);
  });

  it("rien ne change : refus « aucun changement », ni écriture ni e-mail", async () => {
    expect(await corriger({ email: "ANCIENNE@exemple.fr", telephone: "06 11 22 33 44" })).toEqual({
      ok: false,
      message: REFUS.rien,
    });
    expect(etat.ecritures).toEqual([]);
    expect(etat.envois).toEqual([]);
  });

  it("fiche retirée du réseau : refus", async () => {
    etat.retire = new Date();
    expect(await corriger({ email: "nouvelle@exemple.fr" })).toEqual({
      ok: false,
      message: REFUS.retiree,
    });
    expect(etat.ecritures).toEqual([]);
  });
});
