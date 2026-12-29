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
  marque: false,
  marqueDansTx: true,
  ficheChangee: false,
  appliquer: [] as Array<Record<string, unknown>>,
  ip: "203.0.113.9" as string | null,
}));

// `appliquerNouvelleAdresse` est SIMULÉ ici (il a ses propres tests : `changement-email.spec.ts`) : ce fichier
// vérifie que la console L'APPELLE, dans la transaction, avec les bons arguments, puis écrit la trace.
const { FicheChangeeSimulee } = vi.hoisted(() => ({
  FicheChangeeSimulee: class FicheChangee extends Error {},
}));
vi.mock("../changement-email-blocages", () => ({
  oppositionSansRetourActive: vi.fn(async (_id: string, client?: unknown) =>
    client ? etat.marque && etat.marqueDansTx : etat.marque,
  ),
}));
vi.mock("../changement-email", () => ({
  FicheChangee: FicheChangeeSimulee,
  appliquerNouvelleAdresse: vi.fn(
    async (_tx: unknown, e: Record<string, unknown>): Promise<number> => {
      etat.appliquer.push({ ...e, dansTransaction: etat.dansTransaction });
      if (etat.echecUnicite) throw Object.assign(new Error("unique"), { code: "P2002" });
      if (etat.ficheChangee) throw new FicheChangeeSimulee();
      return etat.demandesOuvertes;
    },
  ),
}));
vi.mock("@/lib/security/ip-hash", () => ({
  hashIp: (ip: string | null | undefined) => (ip ? `IPH(${ip})` : null),
}));
vi.mock("@/lib/navigateur", () => ({
  resumerNavigateur: (ua: string | null | undefined) => (ua ? "Chrome · Windows" : null),
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: vi.fn(async () => etat.ip),
  getClientUserAgent: vi.fn(async () => "Mozilla/5.0 Chrome"),
}));

vi.mock("@/auth", () => ({ auth: vi.fn(async () => etat.session) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string, o?: { aad?: string }) => (o?.aad ? `ENC2[${o.aad}](${v})` : `ENC(${v})`),
  decryptPii: (v: string | null) => (v ? v.replace(/^ENC\((.*)\)$/, "$1") : v),
}));
vi.mock("@/lib/security/email-hash", () => ({
  normalizeEmail: (v: string) => v.trim().toLowerCase(),
  hashEmailForLookup: (v: string) => `H(${v.trim().toLowerCase()})`,
}));
vi.mock("../retrait", () => ({ retraitDe: vi.fn(async () => etat.retire) }));
vi.mock("../jeton", () => ({
  urlDossier: (id: string, v: number) => `https://exemple.test/apporteur/dossier/${id}/v${v}`,
}));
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
        return { versionLien: 5 };
      }),
    },
    apporteurChangementIban: {
      updateMany: vi.fn(async (a: Record<string, unknown>) => {
        enregistrer("iban.updateMany", a);
        return { count: etat.demandesOuvertes };
      }),
    },
    apporteurChangementEmail: {
      updateMany: vi.fn(async (a: Record<string, unknown>) => {
        enregistrer("trace.updateMany", a);
        return { count: 0 };
      }),
      create: vi.fn(async (a: Record<string, unknown>) => {
        enregistrer("trace.create", a);
        return {};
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
  etat.session = { user: { id: "admin-1", role: "super_admin" } };
  etat.fiche = {
    prenom: "ENC(Delphine)",
    email: "ENC(ancienne@exemple.fr)",
    emailHash: "H(ancienne@exemple.fr)",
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
  etat.marque = false;
  etat.marqueDansTx = true;
  etat.ficheChangee = false;
  etat.appliquer = [];
  etat.ip = "203.0.113.9";
});

describe("(a) rôle : RÉSERVÉ au super_admin (la validation d'IBAN s'appuie sur ces coordonnées)", () => {
  it("sans session : refus, rien n'est écrit ni envoyé", async () => {
    etat.session = null;
    expect(
      await corrigerCoordonneesAction({ apporteurId: ID, email: "n@exemple.fr" }),
    ).toMatchObject({ ok: false });
    expect(etat.ecritures).toEqual([]);
    expect(etat.envois).toEqual([]);
  });

  it.each(["admin", "editor", "viewer", "support", ""])(
    "rôle « %s » : refus, rien n'est écrit",
    async (role) => {
      etat.session = { user: { id: "u", role } };
      const r = await corrigerCoordonneesAction({ apporteurId: ID, email: "n@exemple.fr" });
      expect(r).toMatchObject({ ok: false, message: "Réservé au super administrateur." });
      expect(etat.ecritures).toEqual([]);
      expect(etat.envois).toEqual([]);
    },
  );

  it("super administrateur : accepté", async () => {
    expect(
      await corrigerCoordonneesAction({ apporteurId: ID, email: "nouvelle@exemple.fr" }),
    ).toMatchObject({ ok: true });
  });
});

describe("(a bis) l'écran ne propose le bouton qu'au super_admin", () => {
  it("la page fiche conditionne CorrigerCoordonnees à `valider_changement_iban`", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(
      "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/_onglets/dossier.tsx",
      "utf8",
    );
    expect(src).toMatch(
      /peutEngager\((?:acces\.)?role, "valider_changement_iban"\)\s*\?\s*\(\s*<CorrigerCoordonnees/,
    );
  });
});

describe("(b) changement d'e-mail : demandes d'IBAN ouvertes FERMÉES dans la même transaction", () => {
  it("la fermeture des demandes `a_confirmer` et `confirmee` est confiée à `appliquerNouvelleAdresse`, appelé DANS la transaction", async () => {
    const r = await corriger({ email: "Nouvelle@Exemple.fr" });
    expect(r).toMatchObject({ ok: true });
    expect(etat.appliquer).toHaveLength(1);
    expect(etat.appliquer[0]).toMatchObject({
      apporteurId: ID,
      ancienHash: "H(ancienne@exemple.fr)",
      nouvelle: "nouvelle@exemple.fr",
      nouvelHash: "H(nouvelle@exemple.fr)",
      acteurId: "admin-1",
      origine: "console",
      dansTransaction: true,
    });
    // La console n'écrit plus elle-même la fermeture des demandes d'IBAN quand l'adresse change.
    expect(ecriture("iban.updateMany")).toBeUndefined();
    expect(etat.ecrituresHorsTransaction).toEqual([]);
    expect(r.ok && r.message).toMatch(/demande de changement de compte bancaire/);
  });

  it("téléphone SEUL : les demandes `a_confirmer` et `confirmee` sont aussi fermées, dans la transaction", async () => {
    const r = await corriger({ telephone: "04 78 00 00 00" });
    expect(r).toMatchObject({ ok: true });
    expect(ecriture("iban.updateMany")?.args).toMatchObject({
      where: { apporteurId: ID, statut: { in: ["a_confirmer", "confirmee"] } },
      data: { statut: "annulee" },
    });
    expect(etat.ecrituresHorsTransaction).toEqual([]);
  });

  it("adresse postale seule : les demandes d'IBAN ne sont pas touchées", async () => {
    await corriger({ adresse: "2 place Bellecour 69002 Lyon" });
    expect(ecriture("iban.updateMany")).toBeUndefined();
  });
});

describe("(c) l'apporteur est prévenu sur l'ancienne ET la nouvelle adresse", () => {
  it("deux e-mails, un par adresse, gabarit existant de la file, adresse de l'autre boîte masquée", async () => {
    await corriger({ email: "nouvelle@exemple.fr" });
    const coordonnees = etat.envois.filter(
      (e) => e["gabarit"] === "apporteur-coordonnees-corrigees",
    );
    expect(coordonnees).toHaveLength(2);
    expect(coordonnees.map((e) => e["destinataire"]).sort()).toEqual([
      "ancienne@exemple.fr",
      "nouvelle@exemple.fr",
    ]);
    const payloads = coordonnees.map((e) => e["payload"] as Record<string, unknown>);
    expect(payloads.map((p) => p["pourAdresse"]).sort()).toEqual(["ancienne", "nouvelle"]);
    expect(JSON.stringify(payloads)).not.toMatch(/ancienne@exemple|nouvelle@exemple/);
    expect(new Set(coordonnees.map((e) => e["jobId"])).size).toBe(2);
  });

  it("téléphone seul : UN e-mail de prévenance à l'adresse de la fiche, sans lien d'espace", async () => {
    await corriger({ telephone: "04 78 00 00 00" });
    expect(etat.envois).toHaveLength(1);
    expect(etat.envois[0]).toMatchObject({
      gabarit: "apporteur-coordonnees-corrigees",
      destinataire: "ancienne@exemple.fr",
      payload: { pourAdresse: "telephone", demandeCompteAnnulee: true },
    });
  });

  it("adresse postale seule : aucun e-mail", async () => {
    await corriger({ adresse: "2 place Bellecour 69002 Lyon" });
    expect(etat.envois).toEqual([]);
  });
});

describe("(b bis) changement d'e-mail : les anciens liens d'accès meurent", () => {
  it("`versionLien` avance dans la même transaction que l'écriture de l'e-mail", async () => {
    await corriger({ email: "nouvelle@exemple.fr" });
    expect(ecriture("fiche.update")?.args).toMatchObject({
      data: { versionLien: { increment: 1 } },
    });
    expect(etat.ecrituresHorsTransaction).toEqual([]);
  });

  it("le lien neuf part à la NOUVELLE adresse seulement", async () => {
    await corriger({ email: "nouvelle@exemple.fr" });
    const liens = etat.envois.filter((e) => e["gabarit"] === "apporteur-lien-espace");
    expect(liens).toHaveLength(1);
    expect(liens[0]?.["destinataire"]).toBe("nouvelle@exemple.fr");
    expect(
      JSON.stringify(etat.envois.filter((e) => e["gabarit"] !== "apporteur-lien-espace")),
    ).not.toMatch(/apporteur\/dossier/);
  });

  it("téléphone ou adresse seuls : `versionLien` n'avance pas, aucun lien n'est envoyé", async () => {
    await corriger({ telephone: "04 78 00 00 00" });
    expect(JSON.stringify(ecriture("fiche.update")?.args["data"])).not.toMatch(/versionLien/);
    expect(etat.envois.some((e) => e["gabarit"] === "apporteur-lien-espace")).toBe(false);
  });
});

describe('champ vide ("") = inchangé', () => {
  it("corriger l'e-mail seul sur une fiche sans téléphone ni adresse", async () => {
    etat.fiche = { ...etat.fiche, telephone: null, adresse: null };
    const r = await corrigerCoordonneesAction({
      apporteurId: ID,
      email: "nouvelle@exemple.fr",
      telephone: "",
      adresse: "",
    });
    expect(r).toMatchObject({ ok: true });
    expect(JSON.stringify(ecriture("fiche.update")?.args)).not.toMatch(/telephone|adresse/);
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

  it("l'adresse et son empreinte de recherche partent à `appliquerNouvelleAdresse` (le seul écrivain), pas dans le `update` de la fiche", async () => {
    await corriger({ email: "Nouvelle@Exemple.fr" });
    expect(etat.appliquer[0]).toMatchObject({
      nouvelle: "nouvelle@exemple.fr",
      nouvelHash: "H(nouvelle@exemple.fr)",
    });
    expect(JSON.stringify(ecriture("fiche.update")?.args)).not.toMatch(/email/i);
  });
});

describe("(b ter) changement d'e-mail : une ligne de trace « console » dans la même transaction", () => {
  it("créée « confirmee », origine console, auteur, masques et empreintes ; adresses chiffrées avec donnée liée", async () => {
    await corrigerCoordonnees({
      apporteurId: ID,
      acteurId: "admin-1",
      email: "Nouvelle@Exemple.fr",
      ip: "203.0.113.9",
      userAgent: "Mozilla/5.0 Chrome",
    });
    const t = ecriture("trace.create");
    const data = t?.args["data"] as Record<string, unknown>;
    expect(data).toMatchObject({
      apporteurId: ID,
      statut: "confirmee",
      origine: "console",
      acteurId: "admin-1",
      ancienEmailHash: "H(ancienne@exemple.fr)",
      nouvelEmailHash: "H(nouvelle@exemple.fr)",
      demandeIpHash: "IPH(203.0.113.9)",
      demandeNavigateur: "Chrome · Windows",
      confirmationIpHash: "IPH(203.0.113.9)",
      confirmationNavigateur: "Chrome · Windows",
    });
    expect(data["confirmeeAt"]).toBeInstanceOf(Date);
    const id = data["id"] as string;
    expect(data["ancienEmail"]).toBe(`ENC2[changement-email:${id}:ancien](ancienne@exemple.fr)`);
    expect(data["nouvelEmail"]).toBe(`ENC2[changement-email:${id}:nouvel](nouvelle@exemple.fr)`);
    // Les masques ne montrent jamais l'adresse entière.
    expect(String(data["ancienMasque"])).toMatch(/\*\*\*/);
    expect(String(data["nouveauMasque"])).not.toContain("nouvelle@exemple.fr");
    expect(etat.appliquer[0]?.["demandeId"]).toBe(id);
    expect(etat.ecrituresHorsTransaction).toEqual([]);
  });

  it("une demande de l'apporteur encore à confirmer devient « remplacee » (son lien ne vaut plus)", async () => {
    await corriger({ email: "nouvelle@exemple.fr" });
    expect(ecriture("trace.updateMany")?.args).toMatchObject({
      where: { apporteurId: ID, statut: "a_confirmer" },
      data: { statut: "remplacee" },
    });
  });

  it("téléphone ou adresse postale seuls : aucune ligne de trace d'adresse e-mail", async () => {
    await corriger({ telephone: "04 78 00 00 00", adresse: "2 place Bellecour 69002 Lyon" });
    expect(ecriture("trace.create")).toBeUndefined();
    expect(etat.appliquer).toEqual([]);
  });

  it("fiche modifiée entre-temps : refus clair, aucun e-mail", async () => {
    etat.ficheChangee = true;
    expect(await corriger({ email: "nouvelle@exemple.fr" })).toEqual({
      ok: false,
      message: REFUS.ficheChangee,
    });
    expect(etat.envois).toEqual([]);
  });

  it("adresse actuelle illisible (déchiffrement vide) : refus explicite, aucune transaction, rien d'écrit ni d'envoyé, même avec un téléphone", async () => {
    etat.fiche = { ...etat.fiche, email: "" };
    expect(await corriger({ email: "nouvelle@exemple.fr", telephone: "06 99 99 99 99" })).toEqual({
      ok: false,
      message: REFUS.adresseIllisible,
    });
    expect(REFUS.adresseIllisible).toBe(
      "L'adresse actuelle est illisible : passez par l'équipe technique.",
    );
    expect(etat.ecritures).toEqual([]);
    expect(etat.appliquer).toEqual([]);
    expect(etat.envois).toEqual([]);
  });

  it("adresse actuelle illisible mais SEUL le téléphone change : la correction du téléphone reste permise", async () => {
    etat.fiche = { ...etat.fiche, email: "" };
    const r = await corriger({ telephone: "06 99 99 99 99" });
    expect(r.ok).toBe(true);
  });

  it("M2 : « Adresse vérifiée par appel » (drapeau explicite) avec marque active : ligne console confirmée (ancien = nouveau), adresse et versionLien intacts, journal « adresse vérifiée »", async () => {
    etat.marque = true;
    const r = await corrigerCoordonnees({
      apporteurId: ID,
      acteurId: "admin-1",
      email: "ancienne@exemple.fr",
      adresseVerifiee: true,
    });
    expect(r).toEqual({ ok: true, message: REFUS.adresseVerifiee, champs: [] });
    expect(REFUS.adresseVerifiee).toContain("Renvoyez-lui un lien d'accès (révocation et renvoi)");
    const trace = ecriture("trace.create")?.args["data"] as Record<string, unknown>;
    expect(trace).toMatchObject({
      statut: "confirmee",
      origine: "console",
      acteurId: "admin-1",
      ancienEmailHash: "H(ancienne@exemple.fr)",
      nouvelEmailHash: "H(ancienne@exemple.fr)",
      confirmeeAt: expect.any(Date),
    });
    expect(String(trace["ancienEmail"])).toContain("changement-email:");
    expect(String(trace["nouvelEmail"])).toContain(":nouvel");
    expect(etat.ecritures.map((x) => x.nom)).toEqual(["trace.create", "journal.create"]);
    expect(ecriture("journal.create")?.args["data"]).toMatchObject({
      action: "apporteur_reseau.adresse_verifiee",
    });
    expect(ecriture("fiche.update")).toBeUndefined();
    expect(etat.appliquer).toEqual([]);
    expect(etat.envois).toEqual([]);
  });

  it("M2 : un « Enregistrer » ordinaire avec l'adresse actuelle reste REFUSÉ même marque active (aucun drapeau)", async () => {
    etat.marque = true;
    expect(await corriger({ email: "ancienne@exemple.fr" })).toEqual({
      ok: false,
      message: REFUS.rien,
    });
    expect(etat.ecritures).toEqual([]);
  });

  it("M2 : drapeau sans marque active : refusé ; drapeau avec une autre adresse ou un téléphone : refusé", async () => {
    etat.marque = false;
    expect(
      await corrigerCoordonnees({
        apporteurId: ID,
        acteurId: "admin-1",
        email: "ancienne@exemple.fr",
        adresseVerifiee: true,
      }),
    ).toEqual({ ok: false, message: REFUS.aucuneMarque });
    etat.marque = true;
    for (const autre of [
      { email: "autre@exemple.fr" },
      { email: "ancienne@exemple.fr", telephone: "06 99 99 99 99" },
    ]) {
      expect(
        await corrigerCoordonnees({
          apporteurId: ID,
          acteurId: "admin-1",
          adresseVerifiee: true,
          ...autre,
        }),
      ).toEqual({ ok: false, message: REFUS.verifierSansChanger });
    }
    expect(etat.ecritures).toEqual([]);
  });

  it("M2 : la marque est relue DANS la transaction : levée entre-temps, aucune ligne créée", async () => {
    etat.marque = true;
    etat.marqueDansTx = false;
    const r = await corrigerCoordonnees({
      apporteurId: ID,
      acteurId: "admin-1",
      email: "ancienne@exemple.fr",
      adresseVerifiee: true,
    });
    expect(r).toEqual({ ok: false, message: REFUS.aucuneMarque });
    expect(etat.ecritures).toEqual([]);
  });

  it("l'action serveur transmet l'IP et le navigateur de l'administrateur", async () => {
    await corrigerCoordonneesAction({ apporteurId: ID, email: "nouvelle@exemple.fr" });
    const data = ecriture("trace.create")?.args["data"] as Record<string, unknown>;
    expect(data["demandeIpHash"]).toBe("IPH(203.0.113.9)");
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
