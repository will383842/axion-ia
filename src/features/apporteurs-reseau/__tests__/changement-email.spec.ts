/**
 * Lot 2 du plan `PLAN-CHANGEMENT-EMAIL-APPORTEUR-2026-12-12` : le cœur serveur du changement d'adresse e-mail.
 *
 * Tout l'extérieur est simulé (base en mémoire avec annulation de transaction, file d'e-mails, journal, limite de
 * débit, signalement Sentry) ; les liens signés, les règles de délai et le masquage sont les VRAIS.
 * Adresses de test : `@exemple.invalid`, jamais réelles.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const APPORTEUR = "33333333-3333-4333-8333-333333333333";
const AUTRE_APPORTEUR = "44444444-4444-4444-8444-444444444444";
const ADRESSE_ANCIENNE = "ancienne@exemple.invalid";
const ADRESSE_NOUVELLE = "nouvelle@exemple.invalid";
const UA = "Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537.36";
const JOUR = 86_400_000;

vi.hoisted(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-auth";
  process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "true";
});

// ── La base en mémoire ─────────────────────────────────────────────────────────────────────────────────────────

type Ligne = Record<string, unknown>;
type Mock = ReturnType<typeof vi.fn>;

/** Un envoi simulé : seules les clés lues par les tests sont typées. */
type Envoi = {
  gabarit: string;
  destinataire: string;
  jobId: string;
  payload: Record<string, string>;
  [k: string]: unknown;
};
type OptionsJournal = { exiger?: boolean; contexte?: () => unknown };

const s = vi.hoisted(() => {
  const bd = {
    apporteurs: [] as Ligne[],
    changements: [] as Ligne[],
    iban: [] as Ligne[],
    equipe: [] as Ligne[],
    invitations: [] as Ligne[],
  };
  return {
    bd,
    /** Chaque écriture, dans l'ordre : `dansTx` dit si elle a eu lieu dans une transaction. */
    ecritures: [] as Array<{ nom: string; dansTx: boolean; args: Ligne }>,
    lectures: [] as string[],
    dansTx: false,
    envois: [] as Array<Envoi>,
    enfilages: [] as Array<{ nom: string; args: unknown[] }>,
    journal: [] as Array<{ client: unknown; entree: Ligne; options: OptionsJournal | undefined }>,
    signalements: [] as Array<{ contexte: string; err: unknown }>,
    limites: [] as Array<{ cle: string; cfg: Ligne }>,
    panneLimiteur: false,
    limiteAtteinte: [] as string[],
    retire: null as Date | null,
    envoiEchoue: false,
    /** Adresse mise à l'écart : tous ses messages sont retenus. */
    ecartee: null as Date | null,
  };
});

function egal(valeur: unknown, attendu: unknown): boolean {
  if (attendu !== null && typeof attendu === "object" && !(attendu instanceof Date)) {
    const op = attendu as Ligne;
    if ("in" in op) return (op["in"] as unknown[]).includes(valeur);
    if ("lt" in op) return valeur instanceof Date && valeur < (op["lt"] as Date);
    if ("gt" in op) return valeur instanceof Date && valeur > (op["gt"] as Date);
    return false;
  }
  if (attendu instanceof Date)
    return valeur instanceof Date && valeur.getTime() === attendu.getTime();
  return (valeur ?? null) === attendu;
}

function correspond(ligne: Ligne, where: Ligne): boolean {
  return Object.entries(where).every(([k, v]) =>
    k === "OR" ? (v as Ligne[]).some((w) => correspond(ligne, w)) : egal(ligne[k], v),
  );
}

/** Tri minimal `orderBy: { champ: "desc" | "asc" }` des doubles (une seule clé suffit aux tests). */
function trier(lignes: Ligne[], orderBy?: Record<string, "asc" | "desc">): Ligne[] {
  if (!orderBy) return lignes;
  const [[champ, sens]] = Object.entries(orderBy) as [[string, "asc" | "desc"]];
  const val = (l: Ligne): number => {
    const v = l[champ];
    return v instanceof Date ? v.getTime() : ((v as number | undefined) ?? 0);
  };
  return [...lignes].sort((a, b) => (sens === "desc" ? val(b) - val(a) : val(a) - val(b)));
}

function appliquer(ligne: Ligne, data: Ligne) {
  for (const [k, v] of Object.entries(data)) {
    if (v !== null && typeof v === "object" && !(v instanceof Date) && "increment" in v) {
      ligne[k] = ((ligne[k] as number | undefined) ?? 0) + (v as { increment: number }).increment;
    } else ligne[k] = v;
  }
}

const unicite = () => Object.assign(new Error("unique"), { code: "P2002" });

function enregistrer(nom: string, args: Ligne) {
  s.ecritures.push({ nom, dansTx: s.dansTx, args });
}

function table(nom: keyof typeof s.bd, etiquette: string, extra: Record<string, unknown> = {}) {
  return {
    findUnique: vi.fn(async (a: { where: Ligne }) => {
      s.lectures.push(`${etiquette}.findUnique`);
      const l = s.bd[nom].find((x) => correspond(x, a.where));
      return l ? { ...l } : null;
    }),
    findFirst: vi.fn(async (a: { where: Ligne; orderBy?: Record<string, "asc" | "desc"> }) => {
      s.lectures.push(`${etiquette}.findFirst`);
      const l = trier(
        s.bd[nom].filter((x) => correspond(x, a.where)),
        a.orderBy,
      )[0];
      return l ? { ...l } : null;
    }),
    findMany: vi.fn(async (a: { where: Ligne }) => {
      s.lectures.push(`${etiquette}.findMany`);
      return s.bd[nom].filter((x) => correspond(x, a.where)).map((x) => ({ ...x }));
    }),
    updateMany: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
      enregistrer(`${etiquette}.updateMany`, a);
      const cibles = s.bd[nom].filter((x) => correspond(x, a.where));
      for (const c of cibles) appliquer(c, a.data);
      return { count: cibles.length };
    }),
    ...extra,
  };
}

type Table = Record<
  "findUnique" | "findFirst" | "findMany" | "updateMany" | "update" | "create",
  Mock
>;
type PrismaFaux = Record<
  | "apporteurReseau"
  | "apporteurChangementEmail"
  | "apporteurChangementIban"
  | "teamMember"
  | "reviewInvitation",
  Table
> & { $transaction: Mock };
const prismaFaux = vi.hoisted(() => ({}) as PrismaFaux);

vi.mock("@/lib/prisma", () => {
  const p = prismaFaux;
  return { prisma: p };
});

// Construit après les mocks (accès à `s` et aux fonctions ci-dessus).
function monterPrisma() {
  prismaFaux["apporteurReseau"] = {
    ...table("apporteurs", "apporteurReseau", {
      updateMany: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
        enregistrer("apporteurReseau.updateMany", a);
        const cibles = s.bd.apporteurs.filter((x) => correspond(x, a.where));
        // Unicité de `emailHash` : l'adresse est déjà portée par une AUTRE fiche.
        const neuf = a.data["emailHash"] as string | undefined;
        if (
          neuf &&
          cibles.length === 1 &&
          s.bd.apporteurs.some((x) => x["id"] !== cibles[0]!["id"] && x["emailHash"] === neuf)
        ) {
          throw unicite();
        }
        for (const c of cibles) appliquer(c, a.data);
        return { count: cibles.length };
      }),
    }),
    update: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
      enregistrer("apporteurReseau.update", a);
      const c = s.bd.apporteurs.find((x) => correspond(x, a.where));
      if (!c) throw new Error("introuvable");
      appliquer(c, a.data);
      return { ...c };
    }),
  } as unknown as Table;
  prismaFaux["apporteurChangementEmail"] = {
    ...table("changements", "changementEmail"),
    create: vi.fn(async (a: { data: Ligne }) => {
      enregistrer("changementEmail.create", a);
      // Index unique partiel : une seule demande « à confirmer » par apporteur.
      const statut = a.data["statut"] ?? "a_confirmer";
      if (
        statut === "a_confirmer" &&
        s.bd.changements.some(
          (x) => x["apporteurId"] === a.data["apporteurId"] && x["statut"] === "a_confirmer",
        )
      ) {
        throw unicite();
      }
      s.bd.changements.push({
        confirmeeAt: null,
        opposeeAt: null,
        annuleeAt: null,
        remplaceeAt: null,
        expireeAt: null,
        abandonneeAt: null,
        motifAbandon: null,
        effaceAt: null,
        adresseDejaPrise: false,
        ...a.data,
      });
      return { ...a.data };
    }),
  } as unknown as Table;
  prismaFaux["apporteurChangementIban"] = table("iban", "iban") as unknown as Table;
  prismaFaux["teamMember"] = table("equipe", "teamMember") as unknown as Table;
  prismaFaux["reviewInvitation"] = table("invitations", "reviewInvitation") as unknown as Table;
  // Les transactions sont SÉRIALISÉES (comme le verrou de ligne de la vraie base) : la seconde voit le résultat de la 1re.
  let file: Promise<unknown> = Promise.resolve();
  const executer = async (fn: (tx: unknown) => Promise<unknown>) => {
    const copie = structuredClone(s.bd);
    s.dansTx = true;
    try {
      return await fn(prismaFaux);
    } catch (err) {
      // Annulation : la base retrouve exactement l'état d'avant la transaction.
      for (const k of Object.keys(copie) as Array<keyof typeof s.bd>) s.bd[k] = copie[k];
      throw err;
    } finally {
      s.dansTx = false;
    }
  };
  prismaFaux["$transaction"] = vi.fn((fn: (tx: unknown) => Promise<unknown>) => {
    const suite = file.then(() => executer(fn));
    file = suite.catch(() => undefined);
    return suite;
  });
}

// ── Les autres simulacres ──────────────────────────────────────────────────────────────────────────────────────

vi.mock("@/lib/pii-crypto", () => ({
  // v1 : sans donnée liée (la fiche) ; v2 : avec (l'historique). Une donnée liée fausse LÈVE, comme le vrai.
  encryptPii: (v: string, o?: { aad?: string }) =>
    o?.aad !== undefined ? `enc:v2:[${o.aad}]${v}` : `enc:v1:${v}`,
  decryptPii: (v: string | null, o?: { aad?: string }) => {
    if (!v) return v;
    if (v.startsWith("enc:v1:")) return v.slice(7);
    const m = /^enc:v2:\[(.*?)\](.*)$/.exec(v);
    if (!m) return v;
    if (m[1] !== (o?.aad ?? "")) throw new Error("donnée liée fausse");
    return m[2];
  },
}));
vi.mock("@/lib/security/email-hash", () => ({
  normalizeEmail: (v: string) => v.trim().toLowerCase(),
  hashEmailForLookup: (v: string) => (v.trim() ? `H(${v.trim().toLowerCase()})` : null),
}));
vi.mock("@/lib/email/templates/apporteur-coordonnees", () => ({
  masquerAdresse: (v: string) => {
    const [local, domaine] = v.trim().split("@");
    return !local || !domaine ? "***" : `${local.slice(0, 1)}***@${domaine}`;
  },
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async (cle: string, cfg: Ligne) => {
    s.limites.push({ cle, cfg });
    // Fermée en cas de panne : le compteur est muet, l'action est refusée (`surPanne: "refuser"`).
    if (s.panneLimiteur) return { allowed: cfg["surPanne"] === "laisser-passer", panne: true };
    return { allowed: !s.limiteAtteinte.some((p) => cle.startsWith(p)), panne: false };
  }),
}));
vi.mock("@/server/journal/journaliser", () => ({
  journaliser: vi.fn(async (client: unknown, entree: Ligne, options?: OptionsJournal) => {
    s.journal.push({ client, entree, options });
    return true;
  }),
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: vi.fn(async (...args: unknown[]) => {
    s.enfilages.push({ nom: String(args[0]), args });
    return { enqueued: true };
  }),
}));
vi.mock("@/lib/destinataires-internes", () => ({
  destinataireAlertesInternes: () => "alertes@exemple.invalid",
}));
vi.mock("../envois", () => ({
  envoyer: vi.fn(async (e: Envoi) => {
    if (s.envoiEchoue) throw new Error(`file en panne pour ${e["destinataire"]}`);
    s.envois.push(e);
    return "envoye";
  }),
}));
vi.mock("@/server/email/verdict-envoi", () => ({
  dateDeMiseAEcart: vi.fn(async (adresse: string) =>
    adresse === ADRESSE_ANCIENNE ? s.ecartee : null,
  ),
}));
vi.mock("../retrait", () => ({ retraitDe: vi.fn(async () => s.retire) }));
vi.mock("../jeton", () => ({
  urlDossier: (id: string, v: number) => `https://exemple.test/apporteur/dossier/${id}/v${v}`,
}));
vi.mock("../signaler", () => ({
  signalerErreurReseau: vi.fn((contexte: string, err: unknown) => {
    s.signalements.push({ contexte, err });
  }),
}));

import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import {
  annulerChangementEmail,
  appliquerNouvelleAdresse,
  confirmerChangementEmail,
  demanderChangementEmail,
  lireLienEmail,
  opposerChangementEmail,
} from "../changement-email";
import { neutraliserChangementsEmail } from "../changement-email-effacement";
import { lienConfirmerChangementEmail } from "../jeton-changement-email";

// ── Aides ──────────────────────────────────────────────────────────────────────────────────────────────────────

const hash = (a: string) => `H(${a})`;
const OK_VERIFICATION = {
  ok: true,
  message:
    "C'est noté. Par sécurité, l'accès à votre espace est coupé. Nous allons vous appeler pour vérifier.",
};

function semer(over: Record<string, unknown> = {}) {
  s.bd.apporteurs.push({
    id: APPORTEUR,
    statut: "signe",
    prenom: encryptPii("Jeanne"),
    email: encryptPii(ADRESSE_ANCIENNE),
    emailHash: hash(ADRESSE_ANCIENNE),
    versionLien: 1,
    resilieAt: null,
    refuseAt: null,
    ...over,
  });
  s.bd.equipe.push({
    id: "t1",
    apporteurReseauId: APPORTEUR,
    contactEmailEnc: encryptPii(ADRESSE_ANCIENNE),
    contactEmailHash: hash(ADRESSE_ANCIENNE),
  });
  s.bd.invitations.push(
    {
      id: "i1",
      entiteType: "apporteur_reseau",
      entiteId: APPORTEUR,
      utiliseeAt: null,
      emailEnc: encryptPii(ADRESSE_ANCIENNE),
      emailHash: hash(ADRESSE_ANCIENNE),
    },
    {
      id: "i2-utilisee",
      entiteType: "apporteur_reseau",
      entiteId: APPORTEUR,
      utiliseeAt: new Date(),
      emailEnc: encryptPii(ADRESSE_ANCIENNE),
      emailHash: hash(ADRESSE_ANCIENNE),
    },
  );
}

const demander = (adresse = ADRESSE_NOUVELLE, over: Record<string, unknown> = {}) =>
  demanderChangementEmail({
    apporteurId: APPORTEUR,
    nouvelleAdresse: adresse,
    ip: "203.0.113.9",
    userAgent: UA,
    origine: "espace",
    ...over,
  } as Parameters<typeof demanderChangementEmail>[0]);

const confirmer = (demandeId: string, signature: string) =>
  confirmerChangementEmail({ demandeId, signature, ip: "203.0.113.10", userAgent: UA });
const opposer = (demandeId: string, signature: string) =>
  opposerChangementEmail({ demandeId, signature, ip: "203.0.113.11", userAgent: UA });

/** Découpe un lien `…/apporteur/dossier/email/<id>/<signature>`. */
function parLien(lien: unknown): { id: string; signature: string } {
  const m = /\/apporteur\/dossier\/email\/([0-9a-f-]{36})\/([A-Za-z0-9_.-]+)$/.exec(String(lien));
  if (!m) throw new Error(`lien inattendu : ${String(lien)}`);
  return { id: m[1]!, signature: m[2]! };
}

const envoisDe = (gabarit: string) => s.envois.filter((e) => e["gabarit"] === gabarit);
const ligne = () => s.bd.changements[s.bd.changements.length - 1]!;
const fiche = () => s.bd.apporteurs.find((a) => a["id"] === APPORTEUR)!;

/** Une demande confirmée par le chemin normal ; rend les liens utiles. */
async function demanderEtConfirmer(entreLesDeux?: () => void) {
  expect((await demander()).ok).toBe(true);
  entreLesDeux?.();
  const confirmerLien = parLien(
    envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
  );
  const opposerLien = parLien(
    envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
  );
  expect((await confirmer(confirmerLien.id, confirmerLien.signature)).ok).toBe(true);
  return { id: confirmerLien.id, confirmerLien, opposerLien };
}

beforeEach(() => {
  monterPrisma();
  vi.clearAllMocks();
  process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "true";
  for (const k of Object.keys(s.bd) as Array<keyof typeof s.bd>) s.bd[k] = [];
  s.ecritures.length = 0;
  s.lectures.length = 0;
  s.envois.length = 0;
  s.enfilages.length = 0;
  s.journal.length = 0;
  s.signalements.length = 0;
  s.limites.length = 0;
  s.panneLimiteur = false;
  s.limiteAtteinte = [];
  s.retire = null;
  s.envoiEchoue = false;
  s.ecartee = null;
  s.dansTx = false;
  semer();
});

afterEach(() => {
  vi.useRealTimers();
});

// ── Service fermé ──────────────────────────────────────────────────────────────────────────────────────────────

describe("interrupteur éteint : rien n'est lu, écrit ni émis", () => {
  it.each([
    ["absent", undefined],
    ["autre que « true »", "1"],
  ])("variable %s : chaque fonction refuse sans toucher à rien", async (_nom, valeur) => {
    if (valeur === undefined) delete process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"];
    else process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = valeur;
    const id = "55555555-5555-4555-8555-555555555555";
    const r = [
      await demander(),
      await confirmer(id, "x"),
      await annulerChangementEmail({ apporteurId: APPORTEUR, demandeId: id, ip: null }),
    ];
    expect(r.every((x) => x.ok === false)).toBe(true);
    expect(s.lectures).toEqual([]);
    expect(s.ecritures).toEqual([]);
    expect(s.envois).toEqual([]);
    expect(s.enfilages).toEqual([]);
    expect(s.journal).toEqual([]);
    expect(s.limites).toEqual([]);
  });

  it("M3 : interrupteur éteint, l'opposition (« Ce n'est pas moi ») reste OUVERTE, la confirmation reste fermée", async () => {
    process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "true";
    expect((await demander()).ok).toBe(true);
    const conf = parLien(envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail);
    const opp = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "false";
    // Confirmation : fermée, rien ne bouge.
    expect(await confirmer(conf.id, conf.signature)).toMatchObject({ ok: false, code: "ferme" });
    expect(ligne()["statut"]).toBe("a_confirmer");
    // Lecture : « opposer » seulement ; le lien de confirmation ne se lit plus.
    expect(await lireLienEmail(conf.id, conf.signature)).toBeNull();
    expect(await lireLienEmail(opp.id, opp.signature)).toEqual({ action: "opposer" });
    // Opposition : passe, accès coupé.
    const versionAvant = fiche()["versionLien"] as number;
    expect((await opposer(opp.id, opp.signature)).ok).toBe(true);
    expect(ligne()["statut"]).toBe("opposee");
    expect(fiche()["versionLien"]).toBe(versionAvant + 1);
  });

  it("table absente (P2021) : demande refusée comme service fermé, sans erreur", async () => {
    prismaFaux["apporteurChangementEmail"].findMany.mockRejectedValue(
      Object.assign(new Error("table"), { code: "P2021" }),
    );
    expect(await demander()).toMatchObject({ ok: false, code: "ferme" });
    expect(s.envois).toEqual([]);
  });

  it("table absente (P2021) à la lecture d'un lien : lien neutre", async () => {
    prismaFaux["apporteurChangementEmail"].findUnique.mockRejectedValue(
      Object.assign(new Error("table"), { code: "P2021" }),
    );
    const id = "55555555-5555-4555-8555-555555555555";
    expect((await confirmer(id, "x")).ok).toBe(false);
    expect(await lireLienEmail(id, "x")).toBeNull();
  });
});

// ── Demande + confirmation ─────────────────────────────────────────────────────────────────────────────────────

describe("demande puis confirmation", () => {
  it("la demande n'écrit RIEN sur la fiche, la copie équipe ni les invitations ; 2 messages partent", async () => {
    const r = await demander();
    expect(r).toEqual({
      ok: true,
      message: "C'est envoyé. Ouvrez le message reçu sur la nouvelle adresse (valable 24 h).",
    });
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect(fiche()["versionLien"]).toBe(1);
    expect(s.ecritures.map((e) => e.nom)).not.toContain("apporteurReseau.updateMany");
    expect(s.ecritures.map((e) => e.nom)).not.toContain("teamMember.updateMany");
    expect(s.ecritures.map((e) => e.nom)).not.toContain("reviewInvitation.updateMany");
    expect(ligne()).toMatchObject({
      statut: "a_confirmer",
      origine: "espace",
      adresseDejaPrise: false,
    });
    // Vers l'ANCIENNE adresse (lue sur la fiche) : l'alerte ; vers la NOUVELLE : la confirmation.
    expect(envoisDe("apporteur-email-alerte-ancienne")[0]).toMatchObject({
      destinataire: ADRESSE_ANCIENNE,
      payload: { prenom: "Jeanne", nouveauMasque: "n***@exemple.invalid" },
    });
    expect(envoisDe("apporteur-email-a-confirmer")[0]).toMatchObject({
      destinataire: ADRESSE_NOUVELLE,
      payload: { prenom: "Jeanne" },
    });
    expect(s.envois).toHaveLength(2);
  });

  it("chiffrement : la ligne d'historique est en enc:v2 avec donnée liée ; les masques et empreintes sont posés", async () => {
    await demander();
    const l = ligne();
    expect(l["ancienEmail"]).toBe(`enc:v2:[changement-email:${l["id"]}:ancien]${ADRESSE_ANCIENNE}`);
    expect(l["nouvelEmail"]).toBe(`enc:v2:[changement-email:${l["id"]}:nouvel]${ADRESSE_NOUVELLE}`);
    expect(
      decryptPii(l["nouvelEmail"] as string, { aad: `changement-email:${l["id"]}:nouvel` }),
    ).toBe(ADRESSE_NOUVELLE);
    expect(() => decryptPii(l["nouvelEmail"] as string, { aad: "autre" })).toThrow();
    expect(l["ancienEmailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect(l["nouvelEmailHash"]).toBe(hash(ADRESSE_NOUVELLE));
    expect(l["ancienMasque"]).toBe("a***@exemple.invalid");
    expect(l["nouveauMasque"]).toBe("n***@exemple.invalid");
    expect(l["demandeIpHash"]).toMatch(/^[0-9a-f]{16}$/);
    expect(l["demandeNavigateur"]).not.toContain("Mozilla/5.0 (Windows");
  });

  it("la confirmation change email/emailHash (fiche en enc:v1, sans donnée liée), la copie équipe, les invitations non utilisées, et ferme l'IBAN", async () => {
    // Les demandes d'IBAN s'ouvrent APRÈS la demande d'adresse (l'inverse est refusé), avant sa confirmation.
    const { id } = await demanderEtConfirmer(() =>
      s.bd.iban.push(
        { id: "d1", apporteurId: APPORTEUR, statut: "a_confirmer", annuleeAt: null },
        { id: "d2", apporteurId: APPORTEUR, statut: "confirmee", annuleeAt: null },
        { id: "d3", apporteurId: APPORTEUR, statut: "validee", annuleeAt: null },
        { id: "d4", apporteurId: AUTRE_APPORTEUR, statut: "confirmee", annuleeAt: null },
      ),
    );
    // La fiche : v1 SANS donnée liée (le worker la relit tel quel).
    expect(fiche()["email"]).toBe(`enc:v1:${ADRESSE_NOUVELLE}`);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_NOUVELLE));
    // `versionLien` n'a PAS bougé : l'ancien lien d'accès reste valable.
    expect(fiche()["versionLien"]).toBe(1);
    // La copie de la fiche Équipe et les invitations d'avis non utilisées suivent.
    expect(s.bd.equipe[0]).toMatchObject({
      contactEmailEnc: `enc:v1:${ADRESSE_NOUVELLE}`,
      contactEmailHash: hash(ADRESSE_NOUVELLE),
    });
    expect(s.bd.invitations[0]).toMatchObject({
      emailEnc: `enc:v1:${ADRESSE_NOUVELLE}`,
      emailHash: hash(ADRESSE_NOUVELLE),
    });
    expect(s.bd.invitations[1]!["emailHash"]).toBe(hash(ADRESSE_ANCIENNE)); // utilisée : gardée telle quelle
    // Les demandes d'IBAN ouvertes de CET apporteur sont fermées ; les autres ne bougent pas.
    expect(s.bd.iban.map((d) => d["statut"])).toEqual([
      "annulee",
      "annulee",
      "validee",
      "confirmee",
    ]);
    expect(s.bd.iban[0]!["annuleeAt"]).toBeInstanceOf(Date);
    expect(s.bd.changements.find((c) => c["id"] === id)).toMatchObject({
      statut: "confirmee",
      confirmeeAt: expect.any(Date),
    });
    expect(s.bd.changements[0]!["confirmationIpHash"]).toMatch(/^[0-9a-f]{16}$/);
  });

  it("la fermeture de l'IBAN et l'écriture de la fiche sont dans la MÊME transaction que la confirmation, et le journal est exigé", async () => {
    await demanderEtConfirmer();
    const dans = s.ecritures.filter((e) => e.dansTx).map((e) => e.nom);
    expect(dans).toEqual([
      // Demande : expirer, remplacer, créer.
      "changementEmail.updateMany",
      "changementEmail.updateMany",
      "changementEmail.create",
      // Confirmation : usage unique, fiche, IBAN, équipe, invitations.
      "changementEmail.updateMany",
      "apporteurReseau.updateMany",
      "iban.updateMany",
      "teamMember.updateMany",
      "reviewInvitation.updateMany",
    ]);
    const applique = s.journal.find(
      (j) => j.entree["action"] === "apporteur.changement_email.applique",
    )!;
    expect(applique.client).toBe(prismaFaux); // le `tx`, pas un autre client
    expect(applique.options?.exiger).toBe(true);
    expect(applique.entree["changes"]).toEqual({
      demandeId: ligne()["id"] as string,
      origine: "espace",
    });
  });

  it("à la confirmation, deux messages : l'ancienne adresse (avec « Ce n'est pas moi »), la nouvelle", async () => {
    await demanderEtConfirmer();
    const [versAncienne, versNouvelle] = envoisDe("apporteur-email-change");
    expect(versAncienne).toMatchObject({
      destinataire: ADRESSE_ANCIENNE,
      payload: { pourAdresse: "ancienne", nouveauMasque: "n***@exemple.invalid" },
    });
    expect(versAncienne!["payload"].lienOpposerEmail).toMatch(/\/apporteur\/dossier\/email\//);
    expect(versNouvelle).toMatchObject({
      destinataire: ADRESSE_NOUVELLE,
      payload: { pourAdresse: "nouvelle", ancienMasque: "a***@exemple.invalid" },
    });
    expect(versNouvelle!["payload"].lienOpposerEmail).toBeUndefined();
  });

  it("les liens ne contiennent jamais le lien personnel de l'espace", async () => {
    await demanderEtConfirmer();
    for (const e of s.envois) {
      expect(JSON.stringify(e["payload"])).not.toContain("exemple.test/apporteur/dossier/");
    }
  });
});

// ── Gardes de la demande ───────────────────────────────────────────────────────────────────────────────────────

describe("adresse actuelle mise à l'écart : l'alerte n'arriverait pas, rien ne change", () => {
  it("la demande est refusée, sans ligne ni message", async () => {
    s.ecartee = new Date();
    expect(await demander()).toMatchObject({ ok: false, code: "impossible" });
    expect(s.bd.changements).toEqual([]);
    expect(s.envois).toEqual([]);
  });

  it("mise à l'écart entre la demande et le clic : la confirmation ne change rien", async () => {
    expect((await demander()).ok).toBe(true);
    const l = parLien(envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail);
    s.ecartee = new Date();
    expect((await confirmer(l.id, l.signature)).ok).toBe(false);
    expect(ligne()["statut"]).toBe("a_confirmer");
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
  });
});

describe("demande : refus", () => {
  const rien = () => {
    expect(s.bd.changements).toHaveLength(0);
    expect(s.envois).toEqual([]);
  };

  it("adresse invalide ou trop longue", async () => {
    expect(await demander("pas-une-adresse")).toMatchObject({ ok: false, code: "invalide" });
    expect(await demander("a@b")).toMatchObject({ ok: false, code: "invalide" });
    expect(await demander(`${"x".repeat(250)}@exemple.invalid`)).toMatchObject({
      ok: false,
      code: "invalide",
    });
    expect(await demander("   ")).toMatchObject({ ok: false, code: "invalide" });
    rien();
  });

  it("c'est déjà l'adresse de la fiche (casse et espaces ignorés)", async () => {
    expect(await demander(`  ${ADRESSE_ANCIENNE.toUpperCase()} `)).toMatchObject({
      ok: false,
      message: "C'est déjà votre adresse.",
    });
    rien();
  });

  it.each([
    ["refusée", { statut: "refuse" }],
    ["refusée (date)", { refuseAt: new Date() }],
    ["résiliée", { statut: "resilie" }],
    ["résiliée (date)", { resilieAt: new Date() }],
  ])("fiche %s : refus", async (_nom, over) => {
    Object.assign(fiche(), over);
    expect(await demander()).toMatchObject({ ok: false, code: "impossible" });
    rien();
  });

  it("fiche retirée du réseau : refus", async () => {
    s.retire = new Date();
    expect(await demander()).toMatchObject({ ok: false, code: "impossible" });
    rien();
  });

  it.each(["a_confirmer", "confirmee"])(
    "demande de changement d'IBAN ouverte (%s) : refus avec le message du plan",
    async (statut) => {
      s.bd.iban.push({ id: "d1", apporteurId: APPORTEUR, statut });
      expect(await demander()).toEqual({
        ok: false,
        message:
          "Une demande de changement de compte bancaire est en cours. Réessayez après sa décision.",
        code: "iban-en-cours",
      });
      rien();
    },
  );

  it("une demande d'IBAN déjà décidée ne bloque pas", async () => {
    s.bd.iban.push({ id: "d1", apporteurId: APPORTEUR, statut: "validee" });
    expect((await demander()).ok).toBe(true);
  });

  it("trois demandes sur 30 jours glissants au plus, toutes issues confondues", async () => {
    const il = (j: number, statut: string) => ({
      id: `x${j}`,
      apporteurId: APPORTEUR,
      statut,
      demandeeAt: new Date(Date.now() - j * JOUR),
    });
    s.bd.changements.push(il(1, "opposee"), il(5, "expiree"), il(29, "annulee"));
    expect(await demander()).toMatchObject({ ok: false, code: "plafond" });
    s.bd.changements.length = 0;
    s.bd.changements.push(il(1, "opposee"), il(5, "expiree"), il(31, "annulee"));
    expect((await demander()).ok).toBe(true);
  });

  it("limites de débit aux chiffres du plan, TOUTES fermées en cas de panne", async () => {
    await demander();
    const par = (prefixe: string) => s.limites.find((l) => l.cle.startsWith(prefixe))!;
    expect(par("apporteur:email:demande:ip:").cfg).toMatchObject({
      limit: 5,
      windowSec: 3600,
      surPanne: "refuser",
    });
    expect(par(`apporteur:email:demande:apporteur:${APPORTEUR}`).cfg).toMatchObject({
      limit: 3,
      windowSec: 86_400,
      surPanne: "refuser",
    });
    expect(par(`apporteur:email:demande:cible:${hash(ADRESSE_NOUVELLE)}`).cfg).toMatchObject({
      limit: 3,
      windowSec: 86_400,
      surPanne: "refuser",
    });
    // La clé d'IP porte l'IP HACHÉE, jamais l'IP.
    expect(par("apporteur:email:demande:ip:").cle).not.toContain("203.0.113.9");
    // Seule la clé anti double clic laisse passer en cas de panne (confort, pas sécurité).
    const doublon = par(`apporteur:email:demande:doublon:${APPORTEUR}:${hash(ADRESSE_NOUVELLE)}`);
    expect(doublon.cfg).toMatchObject({ limit: 1, windowSec: 120, surPanne: "laisser-passer" });
    expect(
      s.limites.filter((l) => l !== doublon).every((l) => l.cfg["surPanne"] === "refuser"),
    ).toBe(true);
  });

  it.each([
    ["l'IP", "apporteur:email:demande:ip:"],
    ["l'apporteur", "apporteur:email:demande:apporteur:"],
    ["l'adresse visée", "apporteur:email:demande:cible:"],
  ])("limite atteinte pour %s : refus, rien d'écrit ni d'envoyé", async (_nom, prefixe) => {
    s.limiteAtteinte = [prefixe];
    expect(await demander()).toMatchObject({ ok: false, code: "trop" });
    rien();
  });

  it("panne du compteur de débit : refus (jamais « laisser passer »)", async () => {
    s.panneLimiteur = true;
    expect(await demander()).toMatchObject({ ok: false, code: "trop" });
    rien();
  });
});

// ── Adresse déjà prise ─────────────────────────────────────────────────────────────────────────────────────────

describe("adresse déjà reliée à un autre espace", () => {
  beforeEach(() => {
    s.bd.apporteurs.push({
      id: AUTRE_APPORTEUR,
      statut: "signe",
      prenom: encryptPii("Paul"),
      email: encryptPii(ADRESSE_NOUVELLE),
      emailHash: hash(ADRESSE_NOUVELLE),
      versionLien: 1,
    });
  });

  it("réponse IDENTIQUE à celle d'une adresse libre, mais le message « déjà utilisée » part à cette boîte, sans prénom ni lien", async () => {
    const prise = await demander();
    const nouvelle = "libre@exemple.invalid";
    const libre = await demander(nouvelle);
    expect(prise).toEqual(libre);
    expect(ligne()).toBeDefined();
    const dejaUtilisee = envoisDe("apporteur-email-deja-utilisee");
    expect(dejaUtilisee).toHaveLength(1);
    expect(dejaUtilisee[0]!["destinataire"]).toBe(ADRESSE_NOUVELLE);
    expect(dejaUtilisee[0]!["payload"]).toEqual({}); // ni prénom, ni lien
    expect(envoisDe("apporteur-email-a-confirmer").map((e) => e["destinataire"])).toEqual([
      nouvelle,
    ]);
    // L'ancienne adresse reçoit l'alerte dans les deux cas : rien ne distingue les deux réponses.
    expect(envoisDe("apporteur-email-alerte-ancienne")).toHaveLength(2);
  });

  it("la ligne est marquée adresseDejaPrise ; aucune confirmation n'est possible, même avec un lien forgé et valide", async () => {
    await demander();
    const l = ligne();
    expect(l["adresseDejaPrise"]).toBe(true);
    // Un lien de confirmation correctement signé (forgé par un test, jamais envoyé) ne passe pas.
    const forge = lienConfirmerChangementEmail(
      {
        demandeId: l["id"] as string,
        apporteurId: APPORTEUR,
        ancienEmailHash: l["ancienEmailHash"] as string,
        nouvelEmailHash: l["nouvelEmailHash"] as string,
      },
      l["demandeeAt"] as Date,
    );
    const { id, signature } = parLien(forge);
    expect(await confirmer(id, signature)).toMatchObject({
      ok: false,
      message: "Ce lien n'est plus valable.",
    });
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect(await lireLienEmail(id, signature)).toBeNull();
  });

  it("l'adresse de l'AUTRE fiche n'est jamais touchée", async () => {
    await demander();
    expect(s.bd.apporteurs.find((a) => a["id"] === AUTRE_APPORTEUR)!["emailHash"]).toBe(
      hash(ADRESSE_NOUVELLE),
    );
  });
});

// ── Remplacement, expiration, rejeu, signature ─────────────────────────────────────────────────────────────────

describe("liens : remplacement, expiration, rejeu, signature altérée = réponse NEUTRE", () => {
  const NEUTRE = { ok: false, message: "Ce lien n'est plus valable." };

  it("une 2e demande REMPLACE la 1re : son lien est mort ; une seule demande reste à confirmer", async () => {
    await demander();
    const premier = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    await demander("autre@exemple.invalid");
    const deuxieme = parLien(
      envoisDe("apporteur-email-a-confirmer")[1]!["payload"].lienConfirmerEmail,
    );
    expect(s.bd.changements.map((c) => c["statut"])).toEqual(["remplacee", "a_confirmer"]);
    expect(s.bd.changements[0]!["remplaceeAt"]).toBeInstanceOf(Date);
    expect(await confirmer(premier.id, premier.signature)).toEqual(NEUTRE);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect((await confirmer(deuxieme.id, deuxieme.signature)).ok).toBe(true);
    expect(fiche()["emailHash"]).toBe(hash("autre@exemple.invalid"));
  });

  it("I2 : le lien « Ce n'est pas moi » d'une demande REMPLACÉE reste recevable 30 jours : accès coupé, lien neuf, pas de marque", async () => {
    await demander();
    await demander("autre@exemple.invalid");
    const opposerPremier = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    const deuxieme = parLien(
      envoisDe("apporteur-email-a-confirmer")[1]!["payload"].lienConfirmerEmail,
    );
    s.envois.length = 0;
    expect((await opposer(opposerPremier.id, opposerPremier.signature)).ok).toBe(true);
    expect(fiche()["versionLien"]).toBe(2);
    // La fiche portait encore l'ancienne adresse : on lui écrit (annulation puis lien neuf), aucune marque.
    expect(s.envois.map((x) => x["gabarit"])).toEqual([
      "apporteur-email-demande-bloquee",
      "apporteur-lien-espace",
    ]);
    expect(s.bd.changements[0]!["motifAbandon"]).toBeNull();
    expect(s.bd.changements[0]!["opposeeAt"]).toBeInstanceOf(Date);
    // L'autre demande ouverte est fermée : son lien de confirmation ne vaut plus.
    expect(s.bd.changements[1]!["statut"]).toBe("annulee");
    expect(await confirmer(deuxieme.id, deuxieme.signature)).toEqual(NEUTRE);
    // Rejeu : aucune seconde coupure.
    s.envois.length = 0;
    expect((await opposer(opposerPremier.id, opposerPremier.signature)).ok).toBe(true);
    expect(fiche()["versionLien"]).toBe(2);
    expect(s.envois).toEqual([]);
  });

  it("une demande remplacée depuis plus de 30 jours : lien mort (NEUTRE)", async () => {
    await demander();
    const opp = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    ligne()["statut"] = "remplacee";
    ligne()["demandeeAt"] = new Date(Date.now() - 31 * JOUR);
    expect(await opposer(opp.id, opp.signature)).toEqual(NEUTRE);
    expect(fiche()["versionLien"]).toBe(1);
  });

  it("une demande à confirmer de plus de 24 h est EXPIRÉE par la demande suivante (avant l'insertion)", async () => {
    s.bd.changements.push({
      id: "66666666-6666-4666-8666-666666666666",
      apporteurId: APPORTEUR,
      statut: "a_confirmer",
      demandeeAt: new Date(Date.now() - 25 * 3600_000),
    });
    expect((await demander()).ok).toBe(true);
    expect(s.bd.changements[0]).toMatchObject({ statut: "expiree", expireeAt: expect.any(Date) });
    expect(s.bd.changements[0]!["remplaceeAt"]).toBeUndefined();
    expect(s.bd.changements[1]!["statut"]).toBe("a_confirmer");
  });

  it("lien de confirmation de plus de 24 h : NEUTRE ; juste avant : valable", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-12T10:00:00Z"));
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    vi.setSystemTime(new Date("2026-12-13T10:00:30Z"));
    expect(await lireLienEmail(id, signature)).toBeNull();
    expect(await confirmer(id, signature)).toEqual(NEUTRE);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    vi.setSystemTime(new Date("2026-12-13T09:59:00Z"));
    expect(await lireLienEmail(id, signature)).toEqual({
      action: "confirmer",
      nouveauMasque: "n***@exemple.invalid",
    });
    expect((await confirmer(id, signature)).ok).toBe(true);
  });

  it("lien rejoué : la 2e fois, NEUTRE, rien de plus n'est écrit ni envoyé", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    expect((await confirmer(id, signature)).ok).toBe(true);
    const ecrituresAvant = s.ecritures.length;
    const envoisAvant = s.envois.length;
    expect(await confirmer(id, signature)).toEqual(NEUTRE);
    expect(s.ecritures.length).toBe(ecrituresAvant);
    expect(s.envois.length).toBe(envoisAvant);
  });

  it("usage unique : deux confirmations simultanées, une seule passe (count === 1)", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    const [a, b] = await Promise.all([confirmer(id, signature), confirmer(id, signature)]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect(envoisDe("apporteur-email-change")).toHaveLength(2);
  });

  it("signature altérée, tronquée, vide, ou d'une autre action : NEUTRE", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    const opp = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    const alteree = `${signature.slice(0, -1)}${signature.endsWith("A") ? "B" : "A"}`;
    for (const mauvaise of [alteree, signature.slice(0, 10), "", "n-importe-quoi", opp.signature]) {
      expect(await confirmer(id, mauvaise)).toEqual(NEUTRE);
    }
    // Un lien de confirmation ne sert pas à s'opposer.
    expect(await opposer(id, signature)).toEqual(NEUTRE);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect(fiche()["versionLien"]).toBe(1);
    expect(ligne()["statut"]).toBe("a_confirmer");
  });

  it("empreinte de la ligne modifiée (nouvelle adresse substituée en base) : la signature ne vaut plus", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    ligne()["nouvelEmailHash"] = hash("pirate@exemple.invalid");
    expect(await confirmer(id, signature)).toEqual(NEUTRE);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
  });

  it("identifiant inconnu, mal formé, ou ligne neutralisée (empreintes vides) : NEUTRE", async () => {
    expect(await confirmer("pas-un-uuid", "x")).toEqual(NEUTRE);
    expect(await confirmer("77777777-7777-4777-8777-777777777777", "x")).toEqual(NEUTRE);
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    await neutraliserChangementsEmail(prismaFaux as never, APPORTEUR, new Date());
    expect(await confirmer(id, signature)).toEqual(NEUTRE);
    expect(await lireLienEmail(id, signature)).toBeNull();
  });

  it("limites de la confirmation : 10 par quart d'heure et par IP, fermée en cas de panne", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    await confirmer(id, signature);
    const l = s.limites.find((x) => x.cle.startsWith("apporteur:email:confirmer:ip:"))!;
    expect(l.cfg).toMatchObject({ limit: 10, windowSec: 900, surPanne: "refuser" });
    s.panneLimiteur = true;
    expect(await confirmer(id, signature)).toEqual(NEUTRE);
  });

  it("fiche refusée, résiliée ou retirée entre-temps : la confirmation est NEUTRE, rien ne change", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    fiche()["statut"] = "resilie";
    expect(await confirmer(id, signature)).toEqual(NEUTRE);
    fiche()["statut"] = "signe";
    s.retire = new Date();
    expect(await confirmer(id, signature)).toEqual(NEUTRE);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect(ligne()["statut"]).toBe("a_confirmer");
  });
});

// ── Fiche changée / adresse prise entre-temps : abandon HORS transaction ───────────────────────────────────────

describe("transaction annulée : la demande passe à « abandonnée » HORS transaction", () => {
  it("fiche changée entre la demande et la confirmation : abandonnee/fiche_changee, rien d'appliqué", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    // La console a corrigé l'adresse entre-temps : la fiche ne porte plus l'empreinte attendue.
    fiche()["emailHash"] = hash("corrigee@exemple.invalid");
    s.bd.iban.push({ id: "d1", apporteurId: APPORTEUR, statut: "confirmee", annuleeAt: null });
    s.ecritures.length = 0;
    expect(await confirmer(id, signature)).toEqual({
      ok: false,
      message: "Ce lien n'est plus valable.",
    });
    expect(fiche()["emailHash"]).toBe(hash("corrigee@exemple.invalid"));
    expect(s.bd.iban[0]!["statut"]).toBe("confirmee"); // la transaction annulée n'a pas fermé l'IBAN
    expect(s.bd.equipe[0]!["contactEmailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect(ligne()).toMatchObject({
      statut: "abandonnee",
      motifAbandon: "fiche_changee",
      abandonneeAt: expect.any(Date),
    });
    expect(ligne()["confirmeeAt"]).toBeNull();
    // L'écriture « abandonnee » est la DERNIÈRE et elle est HORS transaction.
    const derniere = s.ecritures[s.ecritures.length - 1]!;
    expect(derniere).toMatchObject({ nom: "changementEmail.updateMany", dansTx: false });
    expect(derniere.args["data"]).toMatchObject({
      statut: "abandonnee",
      motifAbandon: "fiche_changee",
    });
    expect(s.envois.filter((e) => e["gabarit"] === "apporteur-email-change")).toEqual([]);
  });

  it("adresse prise par un autre entre la demande et la confirmation (P2002) : abandonnee/adresse_prise", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    s.bd.apporteurs.push({
      id: AUTRE_APPORTEUR,
      statut: "signe",
      prenom: encryptPii("Paul"),
      email: encryptPii(ADRESSE_NOUVELLE),
      emailHash: hash(ADRESSE_NOUVELLE),
      versionLien: 1,
    });
    s.ecritures.length = 0;
    expect((await confirmer(id, signature)).ok).toBe(false);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect(ligne()).toMatchObject({ statut: "abandonnee", motifAbandon: "adresse_prise" });
    expect(s.ecritures[s.ecritures.length - 1]).toMatchObject({
      nom: "changementEmail.updateMany",
      dansTx: false,
    });
    expect(s.envois.filter((e) => e["gabarit"] === "apporteur-email-change")).toEqual([]);
    // Le lien est désormais mort.
    expect(await lireLienEmail(id, signature)).toBeNull();
  });

  it("un journal qui échoue dans la transaction annule tout (journal exigé)", async () => {
    const { journaliser } = await import("@/server/journal/journaliser");
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail,
    );
    vi.mocked(journaliser).mockRejectedValueOnce(new Error("journal en panne"));
    expect((await confirmer(id, signature)).ok).toBe(false);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect(fiche()["email"]).toBe(`enc:v1:${ADRESSE_ANCIENNE}`);
    expect(ligne()["statut"]).toBe("a_confirmer");
  });
});

// ── Opposition ─────────────────────────────────────────────────────────────────────────────────────────────────

describe("« Ce n'est pas moi » avant la confirmation", () => {
  it("la demande tombe, le lien d'accès est coupé (versionLien +1), 2 messages et 1 alerte partent", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    s.envois.length = 0;
    s.enfilages.length = 0;
    expect((await opposer(id, signature)).ok).toBe(true);
    expect(ligne()).toMatchObject({ statut: "opposee", opposeeAt: expect.any(Date) });
    expect(ligne()["oppositionIpHash"]).toMatch(/^[0-9a-f]{16}$/);
    expect(fiche()["versionLien"]).toBe(2);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE)); // rien n'a changé
    // Vers l'adresse de la FICHE : l'annulation, puis le lien neuf dans un message SÉPARÉ.
    expect(s.envois.map((e) => e["gabarit"])).toEqual([
      "apporteur-email-demande-bloquee",
      "apporteur-lien-espace",
    ]);
    expect(s.envois.every((e) => e["destinataire"] === ADRESSE_ANCIENNE)).toBe(true);
    expect(s.envois[1]!["payload"].lien).toContain("/v2"); // la NOUVELLE version du lien
    expect(s.envois[0]!["payload"].lien).toBeUndefined();
    // 1 alerte interne critique, sans adresse ni nom.
    expect(s.enfilages).toHaveLength(1);
    const [nom, , , charge, options] = s.enfilages[0]!.args as [
      string,
      string,
      string,
      Ligne,
      Ligne,
    ];
    expect(nom).toBe("qualiopi-alerte-interne");
    expect(charge).toMatchObject({ niveau: "critique", code: "apporteur_changement_email_oppose" });
    expect(JSON.stringify(charge)).not.toMatch(/@|Jeanne|exemple/);
    expect(options["jobId"]).toBe(`apporteur-email-opposition-alerte-${id}`);
  });

  it("opposition rejouée : {ok:true}, rien n'est recoupé, aucun message de plus", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    await opposer(id, signature);
    const envois = s.envois.length;
    const enfilages = s.enfilages.length;
    expect(await opposer(id, signature)).toEqual({ ok: true });
    expect(fiche()["versionLien"]).toBe(2);
    expect(s.envois.length).toBe(envois);
    expect(s.enfilages.length).toBe(enfilages);
  });

  it("opposition sur une demande annulée, remplacée, expirée ou abandonnée depuis plus de 30 jours : lien mort (NEUTRE)", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    for (const statut of ["annulee", "remplacee", "expiree", "abandonnee"]) {
      ligne()["statut"] = statut;
      ligne()["demandeeAt"] = new Date(Date.now() - 31 * JOUR);
      expect(await opposer(id, signature)).toEqual({
        ok: false,
        message: "Ce lien n'est plus valable.",
      });
    }
    expect(fiche()["versionLien"]).toBe(1);
  });

  it.each(["annulee", "expiree", "abandonnee"])(
    "I2 : demande %s depuis peu, fiche encore sur l'ancienne adresse : accès coupé + lien neuf, pas de marque",
    async (statut) => {
      await demander();
      const { id, signature } = parLien(
        envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
      );
      ligne()["statut"] = statut;
      s.envois.length = 0;
      expect((await opposer(id, signature)).ok).toBe(true);
      expect(fiche()["versionLien"]).toBe(2);
      expect(s.envois.map((e) => e["gabarit"])).toEqual([
        "apporteur-email-demande-bloquee",
        "apporteur-lien-espace",
      ]);
      expect(ligne()["motifAbandon"]).toBeNull();
    },
  );

  it("limites : 10 par quart d'heure par IP ; 5 par heure par demande, décomptées APRÈS une signature valide ; fermées en cas de panne", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    s.limites.length = 0;
    await opposer(id, "signature-fausse-sans-valeur");
    expect(s.limites.map((l) => l.cle.split(":").slice(0, 4).join(":"))).toEqual([
      "apporteur:email:opposer:ip",
    ]);
    s.limites.length = 0;
    await opposer(id, signature);
    const ip = s.limites.find((l) => l.cle.startsWith("apporteur:email:opposer:ip:"))!;
    const dem = s.limites.find((l) => l.cle === `apporteur:email:opposer:demande:${id}`)!;
    expect(ip.cfg).toMatchObject({ limit: 10, windowSec: 900, surPanne: "refuser" });
    // F2 : la limite PAR DEMANDE (décomptée après une signature valide) laisse passer en cas de panne.
    expect(dem.cfg).toMatchObject({ limit: 5, windowSec: 3600, surPanne: "laisser-passer" });
  });

  it("F2 : compteur en panne : la limite par IP refuse avec « Réessayez dans quelques minutes » (pas « lien périmé ») et prévient l'équipe", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    s.enfilages.length = 0;
    s.panneLimiteur = true;
    const r = await opposer(id, signature);
    expect(r).toMatchObject({ ok: false, code: "technique" });
    expect(r.message).toBe("Réessayez dans quelques minutes.");
    expect(r.message).not.toContain("plus valable");
    const alerte = s.enfilages.find((x) => x.nom === "qualiopi-alerte-interne");
    expect(alerte?.args[3]).toMatchObject({
      code: "apporteur_changement_email_limiteur_en_panne",
      niveau: "important",
    });
    // Rien n'a été coupé ni écrit : le lien reste valable une fois le compteur rétabli.
    s.panneLimiteur = false;
    expect((await opposer(id, signature)).ok).toBe(true);
  });

  it("F2 : limite par IP réellement atteinte (pas une panne) : réponse NEUTRE, aucune alerte de panne", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    s.enfilages.length = 0;
    s.limiteAtteinte = ["apporteur:email:opposer:ip:"];
    expect(await opposer(id, signature)).toMatchObject({
      ok: false,
      message: "Ce lien n'est plus valable.",
    });
    expect(s.enfilages.find((x) => x.nom === "qualiopi-alerte-interne")).toBeUndefined();
  });

  it("F2 : panne du compteur PAR DEMANDE : l'opposition passe (laisser-passer)", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    // Seule la clé par demande est en panne : on simule un compteur muet pour elle seule.
    const { checkRateLimit } = await import("@/lib/rate-limit");
    const base = vi.mocked(checkRateLimit).getMockImplementation()!;
    vi.mocked(checkRateLimit).mockImplementation(async (cle, cfg) =>
      cle.startsWith("apporteur:email:opposer:demande:")
        ? {
            allowed: cfg.surPanne === "laisser-passer",
            count: 0,
            remaining: 0,
            resetAt: 0,
            panne: true,
          }
        : base(cle, cfg),
    );
    const ok = (await opposer(id, signature)).ok;
    vi.mocked(checkRateLimit).mockImplementation(base);
    expect(ok).toBe(true);
  });

  it("5 appels à signature fausse n'épuisent pas le budget de la demande", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    for (let i = 0; i < 6; i++) await opposer(id, `faux-${i}`);
    expect(s.limites.filter((l) => l.cle.startsWith("apporteur:email:opposer:demande:"))).toEqual(
      [],
    );
    s.limiteAtteinte = ["apporteur:email:opposer:demande:"];
    expect((await opposer(id, signature)).ok).toBe(false); // le budget par demande, une fois épuisé, refuse
  });
});

describe("retour en arrière après la confirmation (7 jours)", () => {
  async function confirmeeIlYA(jours: number) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-12T10:00:00Z"));
    const r = await demanderEtConfirmer();
    s.envois.length = 0;
    s.enfilages.length = 0;
    vi.setSystemTime(new Date(Date.now() + jours * JOUR));
    return r;
  }

  it("à J+6 : l'ancienne adresse est REMISE partout, le lien d'accès coupé, AUCUN message vers elle, la nouvelle prévenue, marque posée, 1 alerte critique", async () => {
    const { opposerLien, id } = await confirmeeIlYA(6);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_NOUVELLE));
    const r = await opposer(opposerLien.id, opposerLien.signature);
    expect(r).toEqual(OK_VERIFICATION);
    expect(s.bd.changements.find((c) => c["id"] === id)).toMatchObject({
      statut: "annulee_retour",
    });
    // Rechiffrée en v1 SANS donnée liée ; empreinte d'origine ; copies équipe et invitations aussi.
    expect(fiche()["email"]).toBe(`enc:v1:${ADRESSE_ANCIENNE}`);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect(s.bd.equipe[0]!["contactEmailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect(s.bd.invitations[0]!["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
    expect(fiche()["versionLien"]).toBe(2);
    // Retour en arrière : AUCUN message ni lien d'espace vers l'ancienne adresse ; la nouvelle est prévenue, sans lien.
    expect(s.envois.map((e) => [e["gabarit"], e["destinataire"]])).toEqual([
      ["apporteur-email-demande-bloquee", ADRESSE_NOUVELLE],
    ]);
    expect(s.envois[0]!["payload"]).toEqual({ cas: "nouvelle-adresse" });
    expect(JSON.stringify(s.envois)).not.toContain("/apporteur/dossier");
    expect(s.bd.changements.find((c) => c["id"] === id)).toMatchObject({
      motifAbandon: "opposition_sans_retour",
    });
    expect(s.enfilages).toHaveLength(1);
    expect((s.enfilages[0]!.args[3] as Record<string, unknown>)["code"]).toBe(
      "apporteur_changement_email_oppose",
    );
    expect(JSON.stringify(s.enfilages[0]!.args[3])).not.toMatch(/exemple\.invalid/);
    expect(
      s.journal.some(
        (j) =>
          j.entree["action"] === "apporteur.changement_email.applique" &&
          (j.entree["changes"] as { origine?: string }).origine === "retour",
      ),
    ).toBe(true);
  });

  it("le retour en arrière rejoué : même réponse de vérification, rien de plus", async () => {
    const { opposerLien } = await confirmeeIlYA(2);
    await opposer(opposerLien.id, opposerLien.signature);
    const envois = s.envois.length;
    expect(await opposer(opposerLien.id, opposerLien.signature)).toEqual(OK_VERIFICATION);
    expect(s.envois.length).toBe(envois);
    expect(fiche()["versionLien"]).toBe(2);
  });

  it("à J+8 (opposition tardive) : l'adresse de la fiche (la nouvelle) ne bouge pas, accès coupé, AUCUN e-mail, marque posée, alerte critique", async () => {
    const { opposerLien, id } = await confirmeeIlYA(8);
    expect(await lireLienEmail(opposerLien.id, opposerLien.signature)).toEqual({
      action: "opposer",
    });
    expect(await opposer(opposerLien.id, opposerLien.signature)).toEqual(OK_VERIFICATION);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_NOUVELLE));
    expect(fiche()["versionLien"]).toBe(2);
    expect(s.bd.changements.find((c) => c["id"] === id)).toMatchObject({
      statut: "confirmee",
      motifAbandon: "opposition_sans_retour",
      opposeeAt: expect.any(Date),
    });
    expect(s.envois).toEqual([]);
    expect(s.enfilages).toHaveLength(1);
    expect((s.enfilages[0]!.args[3] as Record<string, unknown>)["code"]).toBe(
      "apporteur_changement_email_opposition_sans_retour",
    );
    expect(JSON.stringify(s.enfilages[0]!.args[3])).not.toMatch(/exemple\.invalid/);
    // Rejeu : même message, aucune écriture, aucun envoi.
    s.ecritures.length = 0;
    expect(await opposer(opposerLien.id, opposerLien.signature)).toEqual(OK_VERIFICATION);
    expect(s.ecritures).toEqual([]);
    expect(fiche()["versionLien"]).toBe(2);
    expect(s.envois).toEqual([]);
  });

  it("M-a : si l'écriture de la marque échoue, l'alerte critique le dit (blocage non actif)", async () => {
    const { opposerLien } = await confirmeeIlYA(8);
    const table = prismaFaux["apporteurChangementEmail"] as unknown as {
      updateMany: ReturnType<typeof vi.fn>;
    };
    const normale = table.updateMany.getMockImplementation()!;
    let ecrituresDeMarque = 0;
    table.updateMany.mockImplementation(async (a: { data: Ligne }) => {
      // Deux écritures de la marque : celle de la transaction passe, la seconde (hors transaction) échoue.
      if (a.data["motifAbandon"] === "opposition_sans_retour" && ++ecrituresDeMarque > 1)
        throw new Error("base muette");
      return normale(a);
    });
    try {
      expect(await opposer(opposerLien.id, opposerLien.signature)).toEqual(OK_VERIFICATION);
    } finally {
      table.updateMany.mockImplementation(normale);
    }
    const alerte = s.enfilages.find((x) => x.nom === "qualiopi-alerte-interne");
    const msg = String((alerte?.args[3] as Record<string, unknown>)["message"]);
    expect(msg).toContain("La marque de blocage n'a PAS pu être écrite");
    expect(msg).toContain("Adresse vérifiée par appel");
  });

  it("à J+31 : lien NEUTRE, la fiche ne bouge pas", async () => {
    const { opposerLien, id } = await confirmeeIlYA(31);
    expect(await lireLienEmail(opposerLien.id, opposerLien.signature)).toBeNull();
    expect(await opposer(opposerLien.id, opposerLien.signature)).toEqual({
      ok: false,
      message: "Ce lien n'est plus valable.",
    });
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_NOUVELLE));
    expect(fiche()["versionLien"]).toBe(1);
    expect(s.bd.changements.find((c) => c["id"] === id)!["statut"]).toBe("confirmee");
    expect(s.envois).toEqual([]);
    expect(s.enfilages).toEqual([]);
  });

  it("l'ancienne adresse reprise entre-temps (P2002) : adresse inchangée, accès COUPÉ, aucun e-mail, marque, alerte critique", async () => {
    const { opposerLien, id } = await confirmeeIlYA(3);
    s.bd.apporteurs.push({
      id: AUTRE_APPORTEUR,
      statut: "signe",
      prenom: encryptPii("Paul"),
      email: encryptPii(ADRESSE_ANCIENNE),
      emailHash: hash(ADRESSE_ANCIENNE),
      versionLien: 1,
    });
    expect(await opposer(opposerLien.id, opposerLien.signature)).toEqual(OK_VERIFICATION);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_NOUVELLE));
    expect(fiche()["versionLien"]).toBe(2);
    expect(s.bd.changements.find((c) => c["id"] === id)).toMatchObject({
      statut: "confirmee",
      motifAbandon: "opposition_sans_retour",
    });
    expect(s.envois).toEqual([]);
    expect(s.enfilages).toHaveLength(1);
    expect((s.enfilages[0]!.args[3] as Record<string, unknown>)["code"]).toBe(
      "apporteur_changement_email_opposition_sans_retour",
    );
    expect(JSON.stringify(s.enfilages[0]!.args[3])).not.toMatch(/@/);
  });

  it("B1 : changement par l'espace A→X puis correction console X→Y : l'opposition du 1er lien coupe l'accès SANS écrire à Y", async () => {
    const { opposerLien, id } = await confirmeeIlYA(1);
    // La console corrige l'adresse (ligne 2, origine console) : la fiche est sur Y.
    fiche()["emailHash"] = hash("console@exemple.invalid");
    fiche()["email"] = encryptPii("console@exemple.invalid");
    s.bd.changements.push({
      id: "77777777-7777-4777-8777-777777777777",
      apporteurId: APPORTEUR,
      statut: "confirmee",
      origine: "console",
      demandeeAt: new Date(),
      confirmeeAt: new Date(),
      opposeeAt: null,
      motifAbandon: null,
    });
    const r = await opposer(opposerLien.id, opposerLien.signature);
    expect(r).toEqual(OK_VERIFICATION);
    expect(fiche()["emailHash"]).toBe(hash("console@exemple.invalid"));
    expect(fiche()["versionLien"]).toBe(2);
    const l1 = s.bd.changements.find((c) => c["id"] === id)!;
    expect(l1["opposeeAt"]).toBeInstanceOf(Date);
    expect(l1["motifAbandon"]).toBe("opposition_sans_retour");
    expect(s.envois).toEqual([]);
    expect(s.enfilages).toHaveLength(1);
    expect((s.enfilages[0]!.args[3] as Record<string, unknown>)["niveau"]).toBe("critique");
    // Rejeu : même message, aucune écriture.
    s.ecritures.length = 0;
    expect(await opposer(opposerLien.id, opposerLien.signature)).toEqual(OK_VERIFICATION);
    expect(s.ecritures).toEqual([]);
    expect(s.envois).toEqual([]);
  });

  it("I4 : la 1re écriture ne passe pas (ligne changée entre-temps) : relecture puis chemin « retour en arrière »", async () => {
    const { opposerLien, id } = await confirmeeIlYA(2);
    // La ligne est lue « a_confirmer » (périmée) alors qu'elle est déjà « confirmee » en base.
    const reel = prismaFaux["apporteurChangementEmail"].findUnique.getMockImplementation()!;
    let appels = 0;
    prismaFaux["apporteurChangementEmail"].findUnique.mockImplementation(async (a: Ligne) => {
      const l = await reel(a);
      appels += 1;
      return appels === 1 && l ? { ...l, statut: "a_confirmer", confirmeeAt: null } : l;
    });
    expect(await opposer(opposerLien.id, opposerLien.signature)).toEqual(OK_VERIFICATION);
    expect(appels).toBe(2);
    expect(s.bd.changements.find((c) => c["id"] === id)!["statut"]).toBe("annulee_retour");
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
  });

  it("M5 : erreur inattendue pendant l'opposition : réponse NEUTRE, Sentry sans adresse, alerte d'échec", async () => {
    const { opposerLien } = await confirmeeIlYA(2);
    s.enfilages.length = 0;
    prismaFaux["$transaction"].mockRejectedValueOnce(new Error("base indisponible"));
    expect(await opposer(opposerLien.id, opposerLien.signature)).toEqual({
      ok: false,
      message: "Ce lien n'est plus valable.",
    });
    expect(s.signalements).toHaveLength(1);
    expect(s.enfilages).toHaveLength(1);
    expect((s.enfilages[0]!.args[3] as Record<string, unknown>)["code"]).toBe(
      "apporteur_changement_email_opposition_echec",
    );
  });

  it("le lien « Ce n'est pas moi » de l'e-mail de confirmation est celui de l'alerte initiale, et sert pendant 7 jours", async () => {
    const { opposerLien } = await demanderEtConfirmer();
    const dansLeMessage = parLien(
      envoisDe("apporteur-email-change")[0]!["payload"].lienOpposerEmail,
    );
    expect(dansLeMessage).toEqual(opposerLien);
    expect(await lireLienEmail(opposerLien.id, opposerLien.signature)).toEqual({
      action: "opposer",
    });
  });
});

// ── Annulation par l'apporteur ─────────────────────────────────────────────────────────────────────────────────

describe("annulation par l'apporteur", () => {
  it("annule SA demande à confirmer ; rejeu, autre apporteur, demande confirmée : NEUTRE", async () => {
    await demander();
    const id = ligne()["id"] as string;
    const NEUTRE = { ok: false, message: "Ce lien n'est plus valable." };
    // Demande d'un autre apporteur : « impossible », sans rien révéler.
    expect(
      await annulerChangementEmail({ apporteurId: AUTRE_APPORTEUR, demandeId: id, ip: "1.2.3.4" }),
    ).toMatchObject({ ok: false, code: "impossible" });
    expect(
      await annulerChangementEmail({ apporteurId: APPORTEUR, demandeId: "pas-un-uuid", ip: null }),
    ).toEqual(NEUTRE);
    expect(
      await annulerChangementEmail({ apporteurId: APPORTEUR, demandeId: id, ip: "1.2.3.4" }),
    ).toEqual({ ok: true });
    expect(ligne()).toMatchObject({ statut: "annulee", annuleeAt: expect.any(Date) });
    // Déjà annulée : rien à défaire, réponse inoffensive.
    expect(
      await annulerChangementEmail({ apporteurId: APPORTEUR, demandeId: id, ip: "1.2.3.4" }),
    ).toEqual({ ok: true });
    // Le lien de confirmation est mort.
    const l = parLien(envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail);
    expect(await confirmer(l.id, l.signature)).toEqual(NEUTRE);
    // Une demande confirmée ne s'annule plus (c'est « Ce n'est pas moi »).
    ligne()["statut"] = "confirmee";
    expect(
      await annulerChangementEmail({ apporteurId: APPORTEUR, demandeId: id, ip: "1.2.3.4" }),
    ).toMatchObject({ ok: false, code: "confirmee" });
  });

  it("limite de débit fermée en cas de panne", async () => {
    await demander();
    s.panneLimiteur = true;
    const r = await annulerChangementEmail({
      apporteurId: APPORTEUR,
      demandeId: ligne()["id"] as string,
      ip: null,
    });
    expect(r.ok).toBe(false);
    expect(ligne()["statut"]).toBe("a_confirmer");
    expect(s.limites.at(-1)!.cle.startsWith("apporteur:email:annuler:ip:")).toBe(true);
  });
});

// ── Lecture d'un lien : aucun effet ────────────────────────────────────────────────────────────────────────────

describe("lecture d'un lien (la page des liens) : n'écrit RIEN", () => {
  it("rend l'action et le masque seulement ; aucune écriture, aucun envoi, aucun journal", async () => {
    await demander();
    const c = parLien(envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail);
    const o = parLien(envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail);
    s.ecritures.length = 0;
    s.envois.length = 0;
    s.journal.length = 0;
    s.limites.length = 0;
    expect(await lireLienEmail(c.id, c.signature)).toEqual({
      action: "confirmer",
      nouveauMasque: "n***@exemple.invalid",
    });
    expect(await lireLienEmail(o.id, o.signature)).toEqual({ action: "opposer" });
    expect(await lireLienEmail(c.id, "fausse")).toBeNull();
    expect(await lireLienEmail("pas-un-uuid", "x")).toBeNull();
    expect(s.ecritures).toEqual([]);
    expect(s.envois).toEqual([]);
    expect(s.journal).toEqual([]);
    expect(ligne()["statut"]).toBe("a_confirmer");
  });
});

// ── Aucune fuite ───────────────────────────────────────────────────────────────────────────────────────────────

describe("aucune adresse, signature ni lien dans un identifiant de tâche, le journal ou Sentry", () => {
  const INTERDIT = /@|\/apporteur\/dossier\/email\//;

  it("parcours complet (demande, confirmation, retour, adresse prise, annulation, opposition) : tout est propre", async () => {
    s.bd.apporteurs.push({
      id: AUTRE_APPORTEUR,
      statut: "signe",
      prenom: encryptPii("Paul"),
      email: encryptPii("prise@exemple.invalid"),
      emailHash: hash("prise@exemple.invalid"),
      versionLien: 1,
    });
    // 1. demande, confirmation, puis « Ce n'est pas moi » (retour en arrière).
    const { opposerLien } = await demanderEtConfirmer();
    await opposer(opposerLien.id, opposerLien.signature);
    // Le retour date de plus de 7 jours : une nouvelle demande est de nouveau permise.
    ligne()["confirmeeAt"] = new Date(Date.now() - 9 * JOUR);
    ligne()["opposeeAt"] = new Date(Date.now() - 8 * JOUR);
    ligne()["motifAbandon"] = null; // marque levée par une correction console
    // 2. adresse déjà prise, puis annulation par l'apporteur.
    await demander("prise@exemple.invalid");
    await annulerChangementEmail({
      apporteurId: APPORTEUR,
      demandeId: ligne()["id"] as string,
      ip: "203.0.113.9",
    });
    // 3. opposition avant la confirmation (alerte et messages de coupure).
    await demander("derniere@exemple.invalid");
    const o2 = parLien(
      envoisDe("apporteur-email-alerte-ancienne").at(-1)!["payload"].lienOpposerEmail,
    );
    await opposer(o2.id, o2.signature);
    expect(s.bd.changements.map((c) => c["statut"])).toEqual([
      "annulee_retour",
      "annulee",
      "opposee",
    ]);

    // Identifiants de tâche : envoyer() et enqueueEmail().
    const jobIds = [
      ...s.envois.map((e) => e["jobId"]),
      ...s.enfilages.map((e) => (e.args[4] as { jobId?: string })?.jobId),
    ];
    expect(jobIds.length).toBeGreaterThan(8);
    for (const j of jobIds) expect(String(j), String(j)).not.toMatch(INTERDIT);
    // Journal : action, cible, changes (les ids seuls) et contexte (IP hachée, navigateur résumé).
    expect(s.journal.length).toBeGreaterThan(4);
    for (const j of s.journal) {
      const contexte = await j.options?.contexte?.();
      const vu = JSON.stringify({
        a: j.entree["action"],
        t: j.entree["targetId"],
        c: j.entree["changes"],
        x: contexte,
      });
      expect(vu, vu).not.toMatch(INTERDIT);
      expect(vu).not.toContain("203.0.113");
      expect(vu).not.toContain("Mozilla/5.0 (Windows");
      const cles = Object.keys(j.entree["changes"] ?? {});
      expect(cles.every((k) => k === "demandeId" || k === "origine")).toBe(true);
    }
    // Alertes internes : aucun lien ni adresse dans la charge.
    for (const e of s.enfilages) expect(JSON.stringify(e.args[3])).not.toMatch(INTERDIT);
  });

  it("une panne d'envoi n'avale rien et ne fuit pas : seul le contexte (sans adresse) part vers Sentry", async () => {
    s.envoiEchoue = true;
    expect((await demander()).ok).toBe(true);
    expect(s.signalements.length).toBeGreaterThan(0);
    for (const sig of s.signalements) expect(sig.contexte).not.toMatch(INTERDIT);
    // La demande est quand même enregistrée (un envoi raté ne défait pas l'acte).
    expect(ligne()["statut"]).toBe("a_confirmer");
  });

  it("les messages de refus et de succès ne contiennent ni adresse ni lien", async () => {
    const reponses = [
      await demander(),
      await demander("pas-une-adresse"),
      await demander(ADRESSE_ANCIENNE),
    ];
    for (const r of reponses) expect(JSON.stringify(r)).not.toMatch(INTERDIT);
  });
});

// ── Écrivain unique ────────────────────────────────────────────────────────────────────────────────────────────

describe("appliquerNouvelleAdresse : le SEUL écrivain, garde de la fiche", () => {
  it("fiche qui ne porte plus l'empreinte attendue : lève, n'écrit rien d'autre (ni IBAN, ni équipe, ni journal)", async () => {
    s.bd.iban.push({ id: "d1", apporteurId: APPORTEUR, statut: "confirmee" });
    await expect(
      appliquerNouvelleAdresse(prismaFaux as never, {
        apporteurId: APPORTEUR,
        ancienHash: hash("autre@exemple.invalid"),
        nouvelle: ADRESSE_NOUVELLE,
        nouvelHash: hash(ADRESSE_NOUVELLE),
        demandeId: "88888888-8888-4888-8888-888888888888",
        acteurId: null,
        origine: "console",
        contexte: () => ({ ipAddress: null, userAgent: null }),
      }),
    ).rejects.toThrow("fiche_changee");
    expect(s.ecritures.map((e) => e.nom)).toEqual(["apporteurReseau.updateMany"]);
    expect(s.journal).toEqual([]);
    expect(s.bd.iban[0]!["statut"]).toBe("confirmee");
  });

  it("rend le nombre de demandes d'IBAN fermées ; acteur console : la session du journal le porte", async () => {
    s.bd.iban.push(
      { id: "d1", apporteurId: APPORTEUR, statut: "confirmee" },
      { id: "d2", apporteurId: APPORTEUR, statut: "a_confirmer" },
    );
    const n = await appliquerNouvelleAdresse(prismaFaux as never, {
      apporteurId: APPORTEUR,
      ancienHash: hash(ADRESSE_ANCIENNE),
      nouvelle: ADRESSE_NOUVELLE,
      nouvelHash: hash(ADRESSE_NOUVELLE),
      demandeId: "88888888-8888-4888-8888-888888888888",
      acteurId: "99999999-9999-4999-8999-999999999999",
      origine: "console",
      contexte: () => ({ ipAddress: null, userAgent: null }),
    });
    expect(n).toBe(2);
    expect(s.journal[0]!.entree["session"]).toEqual({
      userId: "99999999-9999-4999-8999-999999999999",
    });
  });
});

// ── Neutralisation RGPD ────────────────────────────────────────────────────────────────────────────────────────

describe("neutralisation RGPD des lignes", () => {
  it("vide adresses, empreintes et masques, pose efface_at, GARDE la ligne ; idempotent", async () => {
    await demanderEtConfirmer();
    const quand = new Date("2026-12-20T08:00:00Z");
    expect(await neutraliserChangementsEmail(prismaFaux as never, APPORTEUR, quand)).toBe(1);
    expect(s.bd.changements).toHaveLength(1);
    expect(ligne()).toMatchObject({
      statut: "confirmee",
      ancienEmail: null,
      nouvelEmail: null,
      ancienEmailHash: null,
      nouvelEmailHash: null,
      ancienMasque: "[effacé]",
      nouveauMasque: "[effacé]",
      effaceAt: quand,
    });
    expect(await neutraliserChangementsEmail(prismaFaux as never, APPORTEUR, new Date())).toBe(0);
    expect(ligne()["effaceAt"]).toBe(quand);
  });

  it("ne touche pas les lignes d'un autre apporteur", async () => {
    await demander();
    s.bd.changements.push({
      id: "z",
      apporteurId: AUTRE_APPORTEUR,
      statut: "confirmee",
      effaceAt: null,
      ancienMasque: "x***@y",
    });
    await neutraliserChangementsEmail(prismaFaux as never, APPORTEUR, new Date());
    expect(s.bd.changements[1]!["ancienMasque"]).toBe("x***@y");
  });
});

// ── Garde de source ────────────────────────────────────────────────────────────────────────────────────────────

describe("garde de source : aucun .delete(, aucun SQL brut, aucune adresse dans un identifiant", () => {
  const dossier = path.resolve(__dirname, "..");
  const fichiers = [
    "changement-email.ts",
    "changement-email-regles.ts",
    "changement-email-effacement.ts",
    "jeton-changement-email.ts",
    "interrupteur-changement-email.ts",
  ];
  it.each(fichiers)("%s : pas de suppression ni de SQL brut", (f) => {
    const src = readFileSync(path.join(dossier, f), "utf8");
    expect(src).not.toMatch(/\.delete(Many)?\s*\(/);
    expect(src).not.toMatch(/\$(execute|query)Raw/);
    expect(src).not.toMatch(/import\s+["']server-only["']/);
  });

  it("l'écrivain de l'adresse écrit un `data` littéral { email, emailHash } et ferme l'IBAN dans le même fichier", () => {
    const src = readFileSync(path.join(dossier, "changement-email.ts"), "utf8");
    expect(src).toMatch(
      /data:\s*\{\s*email:\s*encryptPii\(e\.nouvelle\),\s*emailHash:\s*e\.nouvelHash\s*\}/,
    );
    expect(src).toMatch(/apporteurChangementIban\.updateMany/);
    // Un seul écrivain de la fiche pour `email`.
    expect(src.match(/apporteurReseau\.updateMany/g)).toHaveLength(1);
  });

  it("les identifiants de tâche du module ne se construisent qu'avec des identifiants de demande", () => {
    const src = readFileSync(path.join(dossier, "changement-email.ts"), "utf8");
    for (const m of src.matchAll(/jobId:\s*`([^`]*)`/g)) {
      expect(m[1], m[1]).toMatch(/^[a-z-]+\$\{(id|d\.id)\}$/);
    }
  });
});

// ── Correction de la PR 3592 : paquet A ────────────────────────────────────────────────────────────────────────

describe("B1 : pas de nouveau changement d'adresse dans les 7 jours qui suivent un changement", () => {
  it("A→X confirmé (espace) puis X→Y : refus « recent », aucune ligne, aucun envoi", async () => {
    await demanderEtConfirmer();
    const lignes = s.bd.changements.length;
    s.envois.length = 0;
    const r = await demander("troisieme@exemple.invalid");
    expect(r).toMatchObject({ ok: false, code: "recent" });
    expect((r as { message: string }).message).toMatch(/à partir du \d{1,2}(er)? \S+ 20\d\d/);
    expect(s.bd.changements).toHaveLength(lignes);
    expect(s.envois).toEqual([]);
  });

  it("idem après une ligne CONSOLE confirmée il y a 3 jours ; permis après 8 jours", async () => {
    s.bd.changements.push({
      id: "88888888-8888-4888-8888-888888888888",
      apporteurId: APPORTEUR,
      statut: "confirmee",
      origine: "console",
      demandeeAt: new Date(Date.now() - 3 * JOUR),
      confirmeeAt: new Date(Date.now() - 3 * JOUR),
    });
    expect(await demander()).toMatchObject({ ok: false, code: "recent" });
    s.bd.changements[0]!["confirmeeAt"] = new Date(Date.now() - 8 * JOUR);
    s.bd.changements[0]!["demandeeAt"] = new Date(Date.now() - 8 * JOUR);
    expect((await demander()).ok).toBe(true);
  });

  it("opposition « sans retour » active : demande refusée « impossible » ; levée par une correction console postérieure", async () => {
    s.bd.changements.push({
      id: "99999999-9999-4999-8999-999999999999",
      apporteurId: APPORTEUR,
      statut: "confirmee",
      origine: "espace",
      demandeeAt: new Date(Date.now() - 20 * JOUR),
      confirmeeAt: new Date(Date.now() - 20 * JOUR),
      opposeeAt: new Date(Date.now() - 2 * JOUR),
      motifAbandon: "opposition_sans_retour",
    });
    expect(await demander()).toMatchObject({ ok: false, code: "impossible" });
    expect(s.envois).toEqual([]);
    s.bd.changements.push({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      apporteurId: APPORTEUR,
      statut: "confirmee",
      origine: "console",
      demandeeAt: new Date(Date.now() - 1 * JOUR),
      confirmeeAt: new Date(Date.now() - 1 * JOUR),
    });
    // Console il y a 1 jour : « recent » (7 jours), mais plus « impossible » : la marque est levée.
    expect(await demander()).toMatchObject({ ok: false, code: "recent" });
  });
});

describe("double clic, plafond, erreurs techniques", () => {
  it("deux demandes identiques : une seule ligne, 2 envois, la seconde répond « envoyé » sans rien faire", async () => {
    expect((await demander()).ok).toBe(true);
    s.limiteAtteinte = ["apporteur:email:demande:doublon:"];
    const r = await demander();
    expect(r).toMatchObject({ ok: true, message: expect.stringContaining("C'est envoyé") });
    expect(s.bd.changements).toHaveLength(1);
    expect(s.envois).toHaveLength(2);
  });

  it("M-c : la limite par apporteur passe AVANT la clé anti double clic", async () => {
    await demander();
    const noms = s.limites.map((l) => l.cle.split(":").slice(0, 4).join(":"));
    expect(noms.indexOf("apporteur:email:demande:apporteur")).toBeGreaterThan(-1);
    expect(noms.indexOf("apporteur:email:demande:apporteur")).toBeLessThan(
      noms.indexOf("apporteur:email:demande:doublon"),
    );
  });

  it("M-c : 1er clic refusé (« trop ») puis 2e clic : jamais de faux « envoyé », la clé de doublon n'est pas posée", async () => {
    s.limiteAtteinte = ["apporteur:email:demande:apporteur:"];
    expect(await demander()).toMatchObject({ ok: false, code: "trop" });
    expect(s.limites.some((l) => l.cle.startsWith("apporteur:email:demande:doublon:"))).toBe(false);
    const r = await demander();
    expect(r).toMatchObject({ ok: false, code: "trop" });
    expect(s.bd.changements).toHaveLength(0);
    expect(s.envois).toEqual([]);
  });

  it("M-c : compteur Redis en panne : la demande est refusée (limite par apporteur fermée), jamais acceptée à l'aveugle", async () => {
    s.panneLimiteur = true;
    expect(await demander()).toMatchObject({ ok: false, code: "trop" });
    expect(s.bd.changements).toHaveLength(0);
  });

  it("M5 : la lecture de la fiche qui lève : refus « technique », sans exception, Sentry sans adresse", async () => {
    prismaFaux["apporteurReseau"].findUnique.mockRejectedValueOnce(new Error("base en panne"));
    expect(await demander()).toMatchObject({ ok: false, code: "technique" });
    expect(s.signalements).toHaveLength(1);
    expect(s.envois).toEqual([]);
  });

  it("M5 : la confirmation qui rencontre une erreur inattendue : NEUTRE sans exception", async () => {
    await demander();
    const c = parLien(envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail);
    prismaFaux["apporteurReseau"].findUnique.mockRejectedValueOnce(new Error("base en panne"));
    expect(await confirmer(c.id, c.signature)).toEqual({
      ok: false,
      message: "Ce lien n'est plus valable.",
    });
    expect(s.signalements.length).toBeGreaterThan(0);
  });

  it("opposition « sans retour » active : la confirmation d'une demande ouverte est NEUTRE, sans écriture", async () => {
    await demander();
    const c = parLien(envoisDe("apporteur-email-a-confirmer")[0]!["payload"].lienConfirmerEmail);
    s.bd.changements.push({
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      apporteurId: APPORTEUR,
      statut: "confirmee",
      origine: "espace",
      demandeeAt: new Date(Date.now() - 20 * JOUR),
      confirmeeAt: new Date(Date.now() - 20 * JOUR),
      opposeeAt: new Date(Date.now() - 1 * JOUR),
      motifAbandon: "opposition_sans_retour",
    });
    s.ecritures.length = 0;
    expect(await confirmer(c.id, c.signature)).toEqual({
      ok: false,
      message: "Ce lien n'est plus valable.",
    });
    expect(s.ecritures).toEqual([]);
    expect(fiche()["emailHash"]).toBe(hash(ADRESSE_ANCIENNE));
  });

  it("annulation : une erreur de base inattendue donne « technique »", async () => {
    await demander();
    prismaFaux["apporteurChangementEmail"].updateMany.mockRejectedValueOnce(new Error("panne"));
    expect(
      await annulerChangementEmail({
        apporteurId: APPORTEUR,
        demandeId: ligne()["id"] as string,
        ip: null,
      }),
    ).toMatchObject({ ok: false, code: "technique" });
  });
});

describe("réaudit de la PR 3592 : N2, M-a, M-b", () => {
  it("N2 : A→B confirmé, retour en arrière à J+2 (annulee_retour), puis demande A→Z : « impossible » (marque), levée par la console", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-12T10:00:00Z"));
    const { opposerLien } = await demanderEtConfirmer();
    vi.setSystemTime(new Date(Date.now() + 2 * JOUR));
    expect((await opposer(opposerLien.id, opposerLien.signature)).ok).toBe(true);
    expect(ligne()["statut"]).toBe("annulee_retour");
    s.envois.length = 0;
    const lignes = s.bd.changements.length;
    vi.setSystemTime(new Date(Date.now() + 1 * JOUR));
    const r = await demander("zed@exemple.invalid");
    // Le retour pose la marque « sans retour » : bloqué jusqu'à une correction console (vérification par appel).
    expect(r).toMatchObject({ ok: false, code: "impossible" });
    expect(s.bd.changements).toHaveLength(lignes);
    expect(s.envois).toEqual([]);
    // Même 7 jours après : toujours bloqué ; la marque levée (correction console), le délai de 7 jours s'applique.
    vi.setSystemTime(new Date("2026-12-21T10:00:01Z"));
    expect(await demander("zed@exemple.invalid")).toMatchObject({ ok: false, code: "impossible" });
    ligne()["motifAbandon"] = null;
    expect((await demander("zed@exemple.invalid")).ok).toBe(true);
  });

  it("M-a : la fiche change entre la coupure et l'écriture : aucun e-mail n'est envoyé à la nouvelle adresse, marque posée", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    ligne()["statut"] = "remplacee";
    s.envois.length = 0;
    // 1re lecture (dans la transaction de coupure) : la fiche est encore sur l'ancienne adresse ; 2e lecture
    // (juste avant d'écrire) : la console vient de l'écraser.
    const reel = prismaFaux["apporteurReseau"].findUnique.getMockImplementation()!;
    let n = 0;
    prismaFaux["apporteurReseau"].findUnique.mockImplementation(async (a: Ligne) => {
      const l = await reel(a);
      n += 1;
      return n >= 2 && l ? { ...l, emailHash: hash("console@exemple.invalid") } : l;
    });
    expect(await opposer(id, signature)).toEqual(OK_VERIFICATION);
    expect(s.envois).toEqual([]);
    expect(ligne()["motifAbandon"]).toBe("opposition_sans_retour");
    expect(fiche()["versionLien"]).toBe(2);
    expect((s.enfilages.at(-1)!.args[3] as Ligne)["code"]).toBe(
      "apporteur_changement_email_opposition_sans_retour",
    );
  });

  it("M-b : opposition d'une demande « à confirmer » alors que la fiche a changé (console) : marque, aucun e-mail, rejeu = message de vérification", async () => {
    await demander();
    const { id, signature } = parLien(
      envoisDe("apporteur-email-alerte-ancienne")[0]!["payload"].lienOpposerEmail,
    );
    fiche()["emailHash"] = hash("console@exemple.invalid");
    s.envois.length = 0;
    expect(await opposer(id, signature)).toEqual(OK_VERIFICATION);
    expect(ligne()).toMatchObject({ statut: "opposee", motifAbandon: "opposition_sans_retour" });
    expect(s.envois).toEqual([]);
    expect(fiche()["versionLien"]).toBe(2);
    s.ecritures.length = 0;
    expect(await opposer(id, signature)).toEqual(OK_VERIFICATION);
    expect(s.ecritures).toEqual([]);
  });
});
