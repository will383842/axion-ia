// @vitest-environment node
//
// E-mail écrit à la main (lot 3), à travers le VRAI processeur du worker : circuit « un seul
// envoi », contrôles au départ sous verrou, rebonds. Doublures : base en mémoire, Redis en
// mémoire, relais, R2. Le verdict d'envoi et les pièces jointes sont les vrais modules.
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type L = Record<string, unknown>;

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  getObjet: vi.fn(),
  tables: {} as Record<string, Record<string, unknown>[]>,
  pannes: new Set<string>(),
  redisEnPanne: false,
  echecsEcritureEnvoye: { n: 0 },
  selects: [] as unknown[],
  redis: new Map<string, { v: string; expireAt: number }>(),
  handlers: {} as Record<string, (...a: unknown[]) => unknown>,
}));

vi.mock("bullmq", () => ({
  Worker: class {
    constructor(...args: unknown[]) {
      d.ctor(...args);
    }
    on(evt: string, fn: (...a: unknown[]) => unknown): this {
      d.handlers[evt] = fn;
      return this;
    }
  },
  DelayedError: class DelayedError extends Error {
    constructor() {
      super("DelayedError");
      this.name = "DelayedError";
    }
  },
}));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({ host: "doublure" }) }));
vi.mock("../../lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/email/client", () => ({
  sendEmail: (...a: unknown[]) => d.sendEmail(...a),
  verifyTransport: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v === null ? null : String(v).replace(/^chiffre\(|\)$/g, "")),
  isDecryptedEmailUsable: (v: string) => /@/.test(v),
  PII_DECRYPT_PLACEHOLDER: "illisible",
}));
vi.mock("@/server/email/opposition-jeton", () => ({
  jetonOpposition: () => "op1.jeton",
  estJetonOpposition: () => false,
  lireJetonOpposition: () => null,
  normaliserAdresse: (a: string) => a,
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  getObjectBufferR2: (k: string) => d.getObjet(k),
}));
vi.mock("@/lib/redis", () => {
  const vivant = (k: string) => {
    const e = d.redis.get(k);
    if (e && e.expireAt <= Date.now()) d.redis.delete(k);
    return d.redis.get(k);
  };
  return {
    redis: {
      set: async (k: string, v: string, _ex: string, ttl: number, nx?: string) => {
        if (nx === "NX" && vivant(k)) return null;
        d.redis.set(k, { v, expireAt: Date.now() + ttl * 1000 });
        return "OK";
      },
      get: async (k: string) => {
        if (d.redisEnPanne) throw new Error("redis injoignable");
        return vivant(k)?.v ?? null;
      },
      pttl: async (k: string) => {
        const e = vivant(k);
        return e ? e.expireAt - Date.now() : -2;
      },
      eval: async (_s: string, _n: number, k: string, v: string) =>
        vivant(k)?.v === v ? (d.redis.delete(k), 1) : 0,
    },
  };
});
vi.mock("@/lib/prisma", () => {
  const egal = (a: unknown, b: unknown) =>
    a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;
  const vaut = (ligne: L, where: L): boolean =>
    Object.entries(where ?? {}).every(([k, c]) => {
      if (k === "OR") return (c as L[]).some((w) => vaut(ligne, w));
      if (k === "AND") return (c as L[]).every((w) => vaut(ligne, w));
      if (k === "NOT") {
        const [champ, cond] = Object.entries(c as L)[0]!;
        // Comme PostgreSQL : NULL ne satisfait ni la condition ni sa négation.
        return ligne[champ] != null && !vaut(ligne, { [champ]: cond });
      }
      const v = ligne[k] ?? null;
      if (c === null || typeof c !== "object" || c instanceof Date) return egal(v, c);
      const o = c as L;
      if ("in" in o) return (o["in"] as unknown[]).includes(v);
      if ("not" in o) return v !== o["not"];
      if ("startsWith" in o) return String(v ?? "").startsWith(o["startsWith"] as string);
      if ("some" in o) return (v as L[]).some((x) => vaut(x, o["some"] as L));
      if ("gte" in o || "lte" in o) {
        const t = (v as Date | null)?.getTime();
        if (t === undefined) return false;
        return (
          t >= ((o["gte"] as Date)?.getTime() ?? -Infinity) &&
          t <= ((o["lte"] as Date)?.getTime() ?? Infinity)
        );
      }
      throw new Error(`condition non évaluée : ${k}`);
    });
  const table = (nom: string) => {
    const lignes = () => {
      if (d.pannes.has(nom)) throw new Error(`lecture impossible : ${nom}`);
      return (d.tables[nom] ??= []);
    };
    const trouver = async ({ where, select }: { where?: L; select?: unknown } = {}) => {
      if (nom === "emailManuel") d.selects.push(select);
      return lignes().filter((l) => vaut(l, where ?? {}));
    };
    return {
      findMany: async (q?: { where?: L }) => (await trouver(q)).map((l) => ({ ...l })),
      findUnique: async (q: { where: L }) => {
        const l = (await trouver(q))[0];
        return l ? { ...l } : null;
      },
      findFirst: async (q: { where?: L }) => {
        const l = (await trouver(q)).at(-1);
        return l ? { ...l } : null;
      },
      updateMany: async ({ where, data }: { where: L; data: L }) => {
        const cibles = (await trouver({ where })) as L[];
        if (data["statut"] === "envoye" && d.echecsEcritureEnvoye.n > 0) {
          d.echecsEcritureEnvoye.n--;
          throw new Error("base indisponible");
        }
        cibles.forEach((l) => Object.assign(l, data));
        return { count: cibles.length };
      },
      update: async ({ where, data }: { where: L; data: L }) => {
        const l = (await trouver({ where }))[0]!;
        Object.assign(l, data);
        return l;
      },
      create: async ({ data }: { data: L }) => (lignes().push(data), data),
    };
  };
  return { prisma: new Proxy({}, { get: (_t, nom: string) => table(nom) }) };
});
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: vi.fn(),
  noterTentativeEchouee: vi.fn(),
  marquerAnnule: vi.fn(),
  noterIssueInconnue: vi.fn(),
}));

import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  MOTIF_ECHEC_SANS_ENVOI,
  MOTIF_MANUEL_TROP_ANCIEN,
  PREFIXE_ISSUE_INCONNUE,
} from "@/lib/email/reponse-manuelle-etat";
import { verdictAvantEnvoi } from "@/server/email/verdict-envoi";
import { startEmailWorker } from "../email-worker";

const ID = "00000000-0000-4000-8000-000000000001";
const P1 = "00000000-0000-4000-8000-0000000001a1";
const CONTACT = "00000000-0000-4000-8000-0000000000c1";
const APPORTEUR = "00000000-0000-4000-8000-0000000000a1";
const MAIL = "nadia@exemple-fictif.fr";
const AUTRE = "nadia.perso@exemple-fictif.fr";
const h = (a: string) => hashEmailForLookup(a)!;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type Processeur = (job: L, token?: string) => Promise<unknown>;
const processeur = (): Processeur => {
  startEmailWorker();
  return d.ctor.mock.calls.at(-1)?.[1] as Processeur;
};
const ligne = () => d.tables["emailManuel"]![0]!;

function job(payload: L = {}, over: L = {}) {
  return {
    id: "email-manuel-1",
    name: "email-manuel",
    data: {
      template: "email-manuel",
      to: "",
      locale: "fr",
      payload: { emailManuelId: ID, piecesIds: [], n: 1, ...payload },
    },
    attemptsMade: 0,
    attemptsStarted: 1,
    opts: { attempts: 5 },
    moveToDelayed: vi.fn().mockResolvedValue(undefined),
    ...over,
  };
}

function contact(id: string, ...adresses: string[]) {
  return {
    id,
    clientId: "client-1",
    nom: "Personne fictive",
    statut: "actif",
    partiLe: null,
    origine: "saisie",
    adresses: adresses.map((a) => ({
      id: `adr-${a}`,
      email: `chiffre(${a})`,
      emailHash: h(a),
      effaceLe: null,
    })),
  };
}

function apporteur(over: L = {}) {
  Object.assign(ligne(), { entiteType: "ApporteurReseau", entiteId: APPORTEUR, contactId: null });
  d.tables["apporteurReseau"] = [
    {
      id: APPORTEUR,
      prenom: "Nadia",
      nom: "Fictive",
      email: `chiffre(${MAIL})`,
      emailHash: h(MAIL),
      effaceLe: null,
      submissionId: null,
      ...over,
    },
  ];
}

function piece(over: L = {}) {
  return {
    id: P1,
    emailManuelId: ID,
    nomFichier: "offre.docx",
    format: "docx",
    tailleOctets: 1000,
    cleStockage: `emails-manuels/${ID}/${P1}.docx`,
    statut: "acceptee",
    antivirus: "sain",
    creeLe: new Date(),
    ...over,
  };
}

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  d.pannes.clear();
  d.redisEnPanne = false;
  d.redis.clear();
  d.selects.length = 0;
  d.echecsEcritureEnvoye.n = 0;
  d.sendEmail.mockReset().mockResolvedValue({ messageId: "<relais-1@x>" });
  vi.stubEnv("EMAIL_MANUEL_ACTIF", "true");
  d.getObjet.mockReset().mockResolvedValue(Buffer.from("contenu"));
  d.tables = {
    emailManuel: [
      {
        id: ID,
        entiteType: "ClientContact",
        entiteId: CONTACT,
        contactId: CONTACT,
        destinataireChiffre: `chiffre(${MAIL})`,
        destinataireHash: h(MAIL),
        expediteurNom: "Axion-IA.com",
        objet: "Suite à notre échange",
        corpsHtml: "<p>rendu figé</p>",
        corpsTexte: "rendu figé",
        messageId: `<email-manuel-${ID}@axion-ia.com>`,
        statut: "en_file",
        motif: null,
        tentatives: 1,
        envoyeLe: null,
        idRelais: null,
        misEnFileLe: new Date(),
        modifieLe: new Date(),
        echecLe: null,
        rebondiLe: null,
        rebondType: null,
      },
    ],
    clientContact: [contact(CONTACT, MAIL, AUTRE)],
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const rienParti = (statut: string) => {
  expect(d.sendEmail).not.toHaveBeenCalled();
  expect(ligne()["statut"]).toBe(statut);
};

describe("départ", () => {
  it("envoie le rendu figé, jamais en marketing, puis écrit « envoye »", async () => {
    await processeur()(job());
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.sendEmail.mock.calls[0]![0]).toMatchObject({
      to: MAIL,
      subject: "Suite à notre échange",
      html: "<p>rendu figé</p>",
      text: "rendu figé",
      marketing: false,
      messageId: `<email-manuel-${ID}@axion-ia.com>`,
      fromName: "Axion-IA.com",
      unsubscribeToken: "op1.jeton",
    });
    expect(ligne()).toMatchObject({ statut: "envoye", idRelais: "<relais-1@x>", motif: null });
    expect(ligne()["envoyeLe"]).toBeInstanceOf(Date);
    expect(ligne()["tentatives"]).toBe(1);
  });
  it.each([undefined, "false"])(
    "interrupteur %s après la mise en file : rien ne part, « echec », sans nouvel essai",
    async (valeur) => {
      vi.stubEnv("EMAIL_MANUEL_ACTIF", valeur);
      // Le processeur se termine sans lever : BullMQ ne réessaie pas.
      await processeur()(job());
      rienParti("echec");
      expect(ligne()["motif"]).toBe("envoi des e-mails écrits à la main éteint : rien n'est parti");
    },
  );
  it("la ligne est lue avec un `select` explicite, `projetId` compris", async () => {
    await processeur()(job());
    expect(d.selects.length).toBeGreaterThan(0);
    expect(d.selects[0]).toHaveProperty("corpsHtml", true);
    expect(d.selects[0]).toHaveProperty("projetId", true);
    expect(d.selects[0]).not.toHaveProperty("origineAdresse");
  });
  it.each(["brouillon", "envoye", "echec", "retenu", "rebondi"])(
    "ligne « %s » : rien ne part, rien ne change",
    async (statut) => {
      ligne()["statut"] = statut;
      await processeur()(job());
      rienParti(statut);
    },
  );
  it.each([{ n: 0 }, { n: 2 }, { n: undefined }])("numéro périmé %o : rien", async (p) => {
    await processeur()(job(p));
    rienParti("en_file");
    expect(ligne()["motif"]).toBeNull();
  });
  it("adresse effacée : échec sans envoi", async () => {
    ligne()["destinataireChiffre"] = `chiffre(erased:${h(MAIL)}@erased.local)`;
    await processeur()(job());
    rienParti("echec");
  });
  it("empreinte différente de l'adresse : échec sans envoi", async () => {
    ligne()["destinataireHash"] = h(AUTRE);
    await processeur()(job());
    rienParti("echec");
  });
  it("contenu vidé : échec sans envoi", async () => {
    ligne()["corpsHtml"] = "";
    await processeur()(job());
    rienParti("echec");
  });
});

describe("opposition relue au départ", () => {
  const opposer = (a: string, over: L = {}) => {
    d.tables["emailOpposition"] = [{ id: "o-1", emailHash: h(a), ...over }];
  };
  it("posée après la mise en file, même avec un échange en cours : retenu, rien ne part", async () => {
    d.tables["calendlyEvent"] = [{ id: "r" }]; // un échange en cours ne change rien
    opposer(MAIL);
    await processeur()(job());
    rienParti("retenu");
    expect(ligne()["motif"]).toContain("oppose");
  });
  it("sur une AUTRE adresse du même contact : retenu", async () => {
    opposer(AUTRE);
    await processeur()(job());
    rienParti("retenu");
  });
  it("sur l'adresse d'une autre fiche contact qui partage une adresse : retenu", async () => {
    const tierce = "n.tierce@exemple-fictif.fr";
    d.tables["clientContact"]!.push(contact("autre-fiche", AUTRE, tierce));
    opposer(tierce);
    await processeur()(job());
    rienParti("retenu");
  });
  it("demande d'effacement sur l'adresse : retenu", async () => {
    opposer(MAIL, { effacementDemandeLe: new Date() });
    await processeur()(job());
    rienParti("retenu");
  });
  it("apporteur : ancienne adresse opposée, puis opposition « réseau »", async () => {
    apporteur();
    d.tables["apporteurChangementEmail"] = [
      { apporteurId: APPORTEUR, statut: "confirmee", ancienEmailHash: h(AUTRE) },
    ];
    opposer(AUTRE);
    await processeur()(job());
    rienParti("retenu");
    Object.assign(ligne(), { statut: "en_file", motif: null });
    d.tables["emailOpposition"] = [];
    d.tables["apporteurReseauOpposition"] = [{ apporteurId: APPORTEUR, opposeeLe: new Date() }];
    await processeur()(job());
    rienParti("retenu");
  });
  it("adresse retirée de la fiche depuis l'aperçu : échec, rien ne part", async () => {
    d.tables["clientContact"] = [contact(CONTACT, AUTRE)];
    await processeur()(job());
    rienParti("echec");
  });
  it("apporteur effacé depuis la mise en file : échec, rien ne part", async () => {
    apporteur({ effaceLe: new Date() });
    await processeur()(job());
    rienParti("echec");
  });
  it.each([
    "emailOpposition",
    "emailLog",
    "clientContact",
    "apporteurReseau",
    "apporteurChangementEmail",
  ])("lecture impossible (%s) : erreur relevée, rien ne part", async (table) => {
    d.pannes.add(table);
    await expect(processeur()(job())).rejects.toThrow("lecture impossible");
    rienParti("en_file");
    expect([...d.redis.keys()]).toEqual([]);
  });
});

describe("un seul envoi", () => {
  it("worker tué entre l'accord du relais et le marqueur, puis deux jobs : un seul envoi, à vérifier", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const run = processeur();
    d.sendEmail.mockReturnValue(new Promise(() => {})); // le processus meurt ici
    void run(job(), "t1");
    await vi.waitFor(() => expect(d.sendEmail).toHaveBeenCalledTimes(1));
    // Détenteur peut-être vivant : report, aucun envoi.
    const tot = job({}, { attemptsStarted: 2 });
    await expect(run(tot, "t2")).rejects.toThrow("DelayedError");
    vi.setSystemTime(Date.now() + 31 * 60_000);
    await Promise.all([
      run(job({}, { attemptsStarted: 3 }), "t3").catch(() => {}),
      run(job({}, { attemptsStarted: 4 }), "t4").catch(() => {}),
    ]);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(ligne()["statut"]).toBe("echec");
    expect(String(ligne()["motif"]).startsWith(PREFIXE_ISSUE_INCONNUE)).toBe(true);
  });
  it("les trois écritures « envoye » échouent : report, puis réparé sans second envoi", async () => {
    d.echecsEcritureEnvoye.n = 3;
    const run = processeur();
    await expect(run(job(), "t1")).rejects.toThrow("DelayedError");
    expect(ligne()["statut"]).toBe("en_file");
    await run(job({}, { attemptsStarted: 2 }), "t2");
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(ligne()).toMatchObject({ statut: "envoye", idRelais: "<relais-1@x>" });
  });
  it("issue ambiguë : préfixe, aucune erreur relevée, aucun nouvel essai", async () => {
    d.sendEmail.mockRejectedValue(new Error("Unexpected socket close"));
    await processeur()(job());
    expect(ligne()["statut"]).toBe("echec");
    expect(String(ligne()["motif"]).startsWith(PREFIXE_ISSUE_INCONNUE)).toBe(true);
    await processeur()(job({}, { attemptsStarted: 2 }));
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
  it("refus net : essai non final = « en_file » et relevé ; dernier = « echec » sans préfixe", async () => {
    d.sendEmail.mockRejectedValue(Object.assign(new Error("550 refusé"), { responseCode: 550 }));
    await expect(processeur()(job())).rejects.toThrow();
    expect(ligne()["statut"]).toBe("en_file");
    await expect(processeur()(job({}, { attemptsMade: 4 }))).rejects.toThrow();
    expect(ligne()["statut"]).toBe("echec");
    expect(String(ligne()["motif"]).startsWith("[")).toBe(false);
    expect(ligne()["tentatives"]).toBe(1);
  });
  it("échec final du job sans envoi : la ligne est close, sauf si le numéro est périmé", async () => {
    processeur();
    const echouer = async (n: number) => {
      d.handlers["failed"]!(job({ n }, { finishedOn: Date.now() }), new Error("x"));
      await new Promise((r) => setTimeout(r, 10));
    };
    await echouer(2);
    expect(ligne()["statut"]).toBe("en_file");
    await echouer(1);
    expect(ligne()).toMatchObject({ statut: "echec", motif: MOTIF_ECHEC_SANS_ENVOI });
  });
});

describe("pièces jointes", () => {
  it("un docx part avec son type, pas en PDF", async () => {
    d.tables["emailManuelPieceJointe"] = [piece()];
    await processeur()(job({ piecesIds: [P1] }));
    expect(d.sendEmail.mock.calls[0]![0].attachments).toEqual([
      expect.objectContaining({ filename: "offre.docx", contentType: DOCX }),
    ]);
  });
  it.each([
    ["absente", null],
    ["refusée", { statut: "refusee" }],
    ["non saine", { antivirus: null }],
    ["d'un autre e-mail", { emailManuelId: "autre" }],
    ["hors du dossier", { cleStockage: `emails-manuels/temporaire/${ID}/x` }],
    ["trop lourde", { tailleOctets: 11 * 1024 * 1024 }],
    ["de format refusé", { format: "zip" }],
  ])("pièce %s : rien ne part", async (_nom, over) => {
    d.tables["emailManuelPieceJointe"] = over === null ? [] : [piece(over)];
    await processeur()(job({ piecesIds: [P1] }));
    rienParti("echec");
  });
  it.each([[undefined], [["pas-un-uuid"]], [[P1, P1]]])(
    "liste invalide %o : rien",
    async (liste) => {
      d.tables["emailManuelPieceJointe"] = [piece()];
      await processeur()(job({ piecesIds: liste }));
      rienParti("echec");
    },
  );
  it("fichier introuvable sur R2 : erreur relevée, rien ne part", async () => {
    d.tables["emailManuelPieceJointe"] = [piece()];
    d.getObjet.mockRejectedValue(new Error("absent"));
    await expect(processeur()(job({ piecesIds: [P1] }))).rejects.toThrow("introuvable");
    rienParti("en_file");
  });
});

const neutraliser = () =>
  Object.assign(ligne(), {
    statut: "retenu",
    motif: "envoi arrêté : effacement demandé",
    objet: "[contenu effacé]",
    corpsHtml: "",
    corpsTexte: null,
  });
const pendantLEnvoi = (fn: () => void, resultat: () => Promise<unknown>) =>
  d.sendEmail.mockImplementationOnce(() => {
    fn();
    return resultat();
  });
const accepte = () => Promise.resolve({ messageId: "<relais-1@x>" });
const ambigu = () => Promise.reject(new Error("Unexpected socket close"));

describe("issue ambiguë sur une ligne qui a changé pendant l'envoi (A1)", () => {
  it.each([
    ["passée « echec » (rejouable)", { statut: "echec", motif: "ajout sans réponse" }],
    ["déjà remise en file, n = 2", { statut: "en_file", tentatives: 2 }],
  ])("ligne %s : préfixe, et le rejeu n = 2 n'envoie pas", async (_nom, changement) => {
    const run = processeur();
    pendantLEnvoi(() => Object.assign(ligne(), changement), ambigu);
    await run(job(), "t1");
    expect(ligne()["statut"]).toBe("echec");
    expect(String(ligne()["motif"]).startsWith(PREFIXE_ISSUE_INCONNUE)).toBe(true);
    await run(job({ n: 2 }, { id: "email-manuel-2" }), "t2");
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
  it("ligne neutralisée pendant l'envoi : reste « retenu », et la trace dit qu'on ne sait pas", async () => {
    pendantLEnvoi(neutraliser, ambigu);
    await processeur()(job());
    expect(ligne()["statut"]).toBe("retenu");
    expect(String(ligne()["motif"]).startsWith(PREFIXE_ISSUE_INCONNUE)).toBe(true);
    expect(ligne()["corpsHtml"]).toBe("");
  });
});

describe("changement pendant la lecture des pièces (A2, B1)", () => {
  const pendantLeTelechargement = (fn: () => void) => {
    d.tables["emailManuelPieceJointe"] = [piece()];
    d.getObjet.mockImplementation(async () => {
      fn();
      return Buffer.from("contenu");
    });
  };
  it("opposition posée : retenu, rien ne part", async () => {
    pendantLeTelechargement(() => {
      d.tables["emailOpposition"] = [{ id: "o-1", emailHash: h(MAIL) }];
    });
    await processeur()(job({ piecesIds: [P1] }));
    rienParti("retenu");
  });
  it("ligne neutralisée : rien ne part, la neutralisation reste intacte", async () => {
    pendantLeTelechargement(neutraliser);
    await processeur()(job({ piecesIds: [P1] }));
    rienParti("retenu");
    expect(ligne()["motif"]).toBe("envoi arrêté : effacement demandé");
  });
  it("ligne remise en file (n = 2) : le job n = 1 n'envoie pas", async () => {
    pendantLeTelechargement(() => Object.assign(ligne(), { tentatives: 2 }));
    await processeur()(job({ piecesIds: [P1] }));
    rienParti("en_file");
  });
});

describe("l'e-mail est parti, la ligne a changé (B2, A4)", () => {
  it("neutralisée pendant l'envoi : « envoye » avec date et identifiant, contenu toujours vidé", async () => {
    pendantLEnvoi(neutraliser, accepte);
    await processeur()(job());
    expect(ligne()).toMatchObject({
      statut: "envoye",
      idRelais: "<relais-1@x>",
      corpsHtml: "",
      corpsTexte: null,
      objet: "[contenu effacé]",
      motif: null,
    });
    expect(ligne()["envoyeLe"]).toBeInstanceOf(Date);
  });
  it.each(["echec", "retenu"])(
    "écritures en échec, puis ligne « %s » avant la reprise : réparée, un seul envoi",
    async (statut) => {
      d.echecsEcritureEnvoye.n = 3;
      const run = processeur();
      await expect(run(job(), "t1")).rejects.toThrow("DelayedError");
      ligne()["statut"] = statut;
      await run(job({}, { attemptsStarted: 2 }), "t2");
      expect(d.sendEmail).toHaveBeenCalledTimes(1);
      expect(ligne()).toMatchObject({ statut: "envoye", idRelais: "<relais-1@x>" });
    },
  );
});

describe("opposition « réseau » et ancienne adresse d'un apporteur (B3)", () => {
  it("fiche contact qui porte l'ancienne adresse confirmée : retenu", async () => {
    d.tables["apporteurReseau"] = [{ id: APPORTEUR, emailHash: h("nouvelle@exemple-fictif.fr") }];
    d.tables["apporteurChangementEmail"] = [
      { apporteurId: APPORTEUR, statut: "confirmee", ancienEmailHash: h(MAIL) },
    ];
    d.tables["apporteurReseauOpposition"] = [{ apporteurId: APPORTEUR, opposeeLe: new Date() }];
    await processeur()(job());
    rienParti("retenu");
    expect(ligne()["motif"]).toContain("réseau");
  });
  it("lecture de l'opposition « réseau » impossible : rien ne part", async () => {
    apporteur();
    d.pannes.add("apporteurReseauOpposition");
    await expect(processeur()(job())).rejects.toThrow("lecture impossible");
    rienParti("en_file");
  });
});

describe("protections des écritures (angle C, point 1)", () => {
  const refus = () => Promise.reject(Object.assign(new Error("550 refusé"), { responseCode: 550 }));
  const dernierEssai = () => processeur()(job({}, { attemptsMade: 4 }));
  it.each([
    ["remise en file (n = 2)", { statut: "en_file", tentatives: 2 }],
    ["retenue", { statut: "retenu", motif: "envoi arrêté : effacement demandé" }],
  ])("un refus n'écrit rien sur une ligne %s", async (_nom, changement) => {
    pendantLEnvoi(() => Object.assign(ligne(), changement), refus);
    await expect(dernierEssai()).rejects.toThrow();
    expect(ligne()["statut"]).toBe(changement.statut);
    expect(ligne()["motif"]).toBe("motif" in changement ? changement.motif : null);
  });
  it("un refus n'efface jamais un préfixe « issue inconnue »", async () => {
    const motif = `${PREFIXE_ISSUE_INCONNUE}à vérifier`;
    pendantLEnvoi(() => Object.assign(ligne(), { motif }), refus);
    await expect(dernierEssai()).rejects.toThrow();
    expect(ligne()).toMatchObject({ statut: "en_file", motif });
  });
  it.each(["en_file", "echec"])(
    "ligne « %s » déjà datée : repassée « envoye », sans envoi",
    async (statut) => {
      Object.assign(ligne(), { statut, envoyeLe: new Date(), idRelais: "<r@x>" });
      await processeur()(job());
      rienParti("envoye");
    },
  );
  it.each([
    ["objet absent", { objet: " " }],
    ["texte absent", { corpsTexte: "" }],
    ["Message-ID absent", { messageId: null }],
  ])("%s : échec sans envoi", async (_nom, over) => {
    Object.assign(ligne(), over);
    await processeur()(job());
    rienParti("echec");
  });
  it("six pièces pourtant saines : rien ne part", async () => {
    const ids = [1, 2, 3, 4, 5, 6].map((i) => `00000000-0000-4000-8000-0000000002a${i}`);
    d.tables["emailManuelPieceJointe"] = ids.map((id) =>
      piece({ id, cleStockage: `emails-manuels/${ID}/${id}.docx` }),
    );
    await processeur()(job({ piecesIds: ids }));
    rienParti("echec");
  });
  it("clé de stockage qui remonte avec « .. » : rien ne part", async () => {
    d.tables["emailManuelPieceJointe"] = [
      piece({ cleStockage: `emails-manuels/${ID}/../autre/x.docx` }),
    ];
    await processeur()(job({ piecesIds: [P1] }));
    rienParti("echec");
    expect(d.getObjet).not.toHaveBeenCalled();
  });
});

describe("rebonds", () => {
  const rebondi = { statut: "rebondi", rebondType: "hard", rebondiLe: new Date() };
  it("un rebond d'e-mail écrit à la main retient aussi un envoi automatique", async () => {
    Object.assign(ligne(), rebondi);
    expect(
      await verdictAvantEnvoi(MAIL, { template: "devis-envoi", marketing: false }),
    ).toMatchObject({ retenu: true, motif: "rebond_dur" });
  });
  it("et un nouvel e-mail écrit à la main vers cette adresse est retenu", async () => {
    d.tables["emailManuel"]!.push({ ...ligne(), id: "ancien", ...rebondi });
    await processeur()(job());
    rienParti("retenu");
    expect(ligne()["motif"]).toContain("rebond");
  });
  it("le worker ne supprime rien et n'écrit jamais `marketing: true`", () => {
    const src = readFileSync(
      path.join(process.cwd(), "src/server/queue/workers/email-manuel-worker.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/marketing:\s*true|\.delete(Many)?\(/);
    expect(src).not.toMatch(/from\s+["'][^"']*(suppression|next-auth|next\/headers)["']/);
  });
});

describe("worker tué pendant l'envoi d'une ligne close par le site (relecture du lot 3)", () => {
  const cle = `verrou:envoi-reponse:email-manuel:${ID}`;
  const poser = (jeton: string) => d.redis.set(cle, { v: jeton, expireAt: Date.now() + 3600_000 });

  it.each(["echec", "retenu"])(
    "relance sur « %s » : la trace dit « issue inconnue », rien ne part",
    async (statut) => {
      Object.assign(ligne(), { statut, motif: null });
      poser("email-manuel-1-1-1");
      await processeur()(job({}, { attemptsStarted: 2 }));
      expect(d.sendEmail).not.toHaveBeenCalled();
      expect(ligne()["motif"]).toContain(PREFIXE_ISSUE_INCONNUE);
    },
  );

  it("verrou d'un AUTRE job : rien n'est réécrit", async () => {
    Object.assign(ligne(), { statut: "echec", motif: "autre motif" });
    poser("email-manuel-9-1-1");
    await processeur()(job({}, { attemptsStarted: 2 }));
    expect(ligne()["motif"]).toBe("autre motif");
  });

  it("échec final du job sur une ligne close : la trace dit « issue inconnue »", async () => {
    Object.assign(ligne(), { statut: "echec", motif: null });
    poser("email-manuel-1-1-1");
    processeur();
    await d.handlers["failed"]!(job({}, { finishedOn: Date.now() }), new Error("tué"));
    await vi.waitFor(() => expect(ligne()["motif"]).toContain(PREFIXE_ISSUE_INCONNUE));
  });

  it("Redis en panne à l'échec final d'une ligne close : « issue inconnue »", async () => {
    Object.assign(ligne(), { statut: "echec", motif: "ajout sans réponse" });
    d.redisEnPanne = true;
    processeur();
    await d.handlers["failed"]!(job({}, { finishedOn: Date.now() }), new Error("tué"));
    await vi.waitFor(() => expect(ligne()["motif"]).toContain(PREFIXE_ISSUE_INCONNUE));
  });
});

describe("lectures dans le bon ordre (relecture du lot 3)", () => {
  it("un rebond arrivé pendant le téléchargement des pièces retient l'envoi", async () => {
    d.tables["emailManuelPieceJointe"] = [piece()];
    d.getObjet.mockImplementation(async () => {
      d.tables["emailLog"] = [
        { recipient: MAIL, status: "bounced", bounceType: "hard", bouncedAt: new Date() },
      ];
      return Buffer.from("contenu");
    });
    await processeur()(job({ piecesIds: [P1] }));
    rienParti("retenu");
  });

  it("un changement d'adresse NON confirmé ne relie pas à un apporteur", async () => {
    d.tables["apporteurChangementEmail"] = [
      { apporteurId: APPORTEUR, ancienEmailHash: h(MAIL), statut: "demandee" },
    ];
    d.tables["apporteurReseauOpposition"] = [{ apporteurId: APPORTEUR, opposeeLe: new Date() }];
    await processeur()(job());
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
});

describe("mise en file trop ancienne (règle des 23 h)", () => {
  const HEURE = 3600_000;
  const enFileDepuis = (ms: number) => {
    ligne()["misEnFileLe"] = new Date(Date.now() - ms);
  };
  const issueInconnue = () => {
    rienParti("echec");
    expect(String(ligne()["motif"]).startsWith(PREFIXE_ISSUE_INCONNUE)).toBe(true);
    expect(ligne()["motif"]).not.toContain("rien n'est parti");
  };

  it("au-delà de 23 h : rien ne part, issue inconnue, motif propre", async () => {
    enFileDepuis(23 * HEURE);
    await processeur()(job());
    issueInconnue();
    expect(ligne()["motif"]).toBe(MOTIF_MANUEL_TROP_ANCIEN);
  });
  it("juste sous 23 h : l'e-mail part", async () => {
    enFileDepuis(23 * HEURE - 60_000);
    await processeur()(job());
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
  it("interrupteur éteint et ligne ancienne : jamais « rien n'est parti »", async () => {
    vi.stubEnv("EMAIL_MANUEL_ACTIF", "false");
    enFileDepuis(30 * HEURE);
    await processeur()(job());
    issueInconnue();
  });
  it("échec final du job sur une ligne ancienne, verrou et marqueur expirés : issue inconnue", async () => {
    enFileDepuis(30 * HEURE);
    processeur();
    d.handlers["failed"]!(job({}, { finishedOn: Date.now() }), new Error("job stalled"));
    await vi.waitFor(() => expect(ligne()["statut"]).toBe("echec"));
    issueInconnue();
    expect(ligne()["motif"]).not.toBe(MOTIF_ECHEC_SANS_ENVOI);
  });
});
