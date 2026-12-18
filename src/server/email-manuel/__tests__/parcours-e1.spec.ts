// @vitest-environment node

/**
 * Parcours E1 — « Envoyer un e-mail » depuis la console : brouillon, aperçu figé, mise en file.
 * Base et file SIMULÉES en mémoire ; les règles testées sont celles du vrai code.
 *
 * Verrouillé : acte et interrupteur refusent avant toute lecture ; un double clic ne crée qu'une
 * ligne et qu'un job ; le destinataire ne se choisit que parmi les adresses de la fiche ; une ligne
 * d'un autre auteur ou d'un autre client est « introuvable » ; ce qui part est l'aperçu (empreinte) ;
 * un premier contact opposé est bloqué, un échange en cours n'est qu'un bandeau ; une pièce retirée
 * ne compte plus ; un échec de mise en file rend le brouillon.
 */

import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const h = vi.hoisted(() => ({
  env: {
    EMAIL_MANUEL_ACTIF: "true" as string,
    EMAIL_MANUEL_NOM_EXPEDITEUR: "Axion-IA",
    EMAIL_MANUEL_SIGNATURE: "L'équipe Axion-IA",
  },
  emails: [] as Array<Record<string, any>>, // eslint-disable-line @typescript-eslint/no-explicit-any
  pieces: [] as Array<Record<string, any>>, // eslint-disable-line @typescript-eslint/no-explicit-any
  logs: [] as Array<Record<string, any>>, // eslint-disable-line @typescript-eslint/no-explicit-any
  opposee: vi.fn(),
  verdict: vi.fn(),
  enqueue: vi.fn(),
}));

vi.mock("@/env", () => ({ env: h.env }));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (s: string) => `chiffre:${s}`,
  decryptPii: (s: string) => s.replace(/^chiffre:/, ""),
  isDecryptedEmailUsable: (s: string) => /@/.test(s),
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (s: string) => createHash("sha256").update(s.toLowerCase()).digest("hex"),
}));
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: async (
    _n: string,
    _l: string,
    p: { objet: string; bodyMarkdown: string },
    o: { destinataire: string },
  ) => ({
    subject: p.objet,
    html: `<html>${p.objet}|${p.bodyMarkdown}|${o.destinataire}</html>`,
    text: `${p.objet}\n${p.bodyMarkdown}`,
    famille: "C",
  }),
}));
vi.mock("@/server/email/opposition", () => ({ estOpposee: h.opposee }));
vi.mock("@/server/email/verdict-envoi", () => ({ verdictAvantEnvoi: h.verdict }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: h.enqueue }));

const sha = (s: string): string => createHash("sha256").update(s.toLowerCase()).digest("hex");
const ADMIN = "00000000-0000-4000-8000-0000000000a1";
const AUTRE_ADMIN = "00000000-0000-4000-8000-0000000000a2";
const CLIENT = "00000000-0000-4000-8000-0000000000c1";
const AUTRE_CLIENT = "00000000-0000-4000-8000-0000000000c2";
const PROJET = "00000000-0000-4000-8000-0000000000d1";
const PROJET_AUTRE = "00000000-0000-4000-8000-0000000000d2";
const CONTACT = "00000000-0000-4000-8000-0000000000b1";
const ADRESSE = "00000000-0000-4000-8000-0000000000e1";
const ADRESSE_AUTRE_CLIENT = "00000000-0000-4000-8000-0000000000e2";
const MAIL = "alice@exemple-fictif.fr";
const CLE = "cle-test-0123456789abcdef";

function correspond(row: Ligne, where: Ligne): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (v && typeof v === "object" && !(v instanceof Date)) {
      if ("in" in v) return (v.in as unknown[]).includes(row[k]);
      if ("not" in v) return row[k] !== v.not;
    }
    return row[k] === v;
  });
}

const contacts = [
  {
    id: CONTACT,
    clientId: CLIENT,
    nom: "Alice Fictive",
    prenom: "Alice",
    fonction: "DG",
    statut: "actif",
    partiLe: null,
    estContactFacturation: true,
    createdAt: new Date(1),
    adresses: [{ id: ADRESSE, email: MAIL, effaceLe: null }],
  },
  {
    id: "00000000-0000-4000-8000-0000000000b2",
    clientId: AUTRE_CLIENT,
    nom: "Bob",
    prenom: "Bob",
    fonction: null,
    statut: "actif",
    partiLe: null,
    estContactFacturation: false,
    createdAt: new Date(1),
    adresses: [{ id: ADRESSE_AUTRE_CLIENT, email: "bob@exemple-fictif.fr", effaceLe: null }],
  },
];

function table(rows: () => Ligne[]) {
  return {
    findUnique: async ({ where }: { where: Ligne }) =>
      rows().find((r) => correspond(r, where)) ?? null,
    findFirst: async ({ where }: { where: Ligne }) =>
      rows().find((r) => correspond(r, where)) ?? null,
    findMany: async ({ where }: { where: Ligne }) => rows().filter((r) => correspond(r, where)),
    updateMany: async ({ where, data }: { where: Ligne; data: Ligne }) => {
      const cibles = rows().filter((r) => correspond(r, where));
      for (const c of cibles) Object.assign(c, data);
      return { count: cibles.length };
    },
  };
}

const faux = vi.hoisted(() => ({ prisma: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return faux.prisma;
  },
}));

function monterBase(): void {
  const emailManuel = {
    ...table(() => h.emails),
    create: async ({ data }: { data: Ligne }) => {
      if (h.emails.some((e) => e["cleIdempotence"] === data["cleIdempotence"])) {
        throw Object.assign(new Error("unique"), { code: "P2002" });
      }
      const l = {
        statut: "brouillon",
        corpsHtml: null,
        corpsTexte: null,
        messageId: null,
        premierContact: false,
        tutoiement: false,
        misEnFileLe: null,
        ...data,
      };
      h.emails.push(l);
      return l;
    },
  };
  const base = {
    client: table(() => [{ id: CLIENT }, { id: AUTRE_CLIENT }]),
    projet: table(() => [
      { id: PROJET, clientId: CLIENT },
      { id: PROJET_AUTRE, clientId: AUTRE_CLIENT },
    ]),
    clientContact: {
      findMany: async ({ where }: { where: Ligne }) =>
        contacts.filter((c) => c.clientId === where["clientId"]),
    },
    clientContactAdresse: {
      findFirst: async ({ where }: { where: Ligne }) =>
        contacts
          .flatMap((c) =>
            c.adresses.map((a) => ({ ...a, contactId: c.id, emailHash: sha(a.email) })),
          )
          .find((a) => correspond(a, where)) ?? null,
    },
    emailManuel,
    emailManuelPieceJointe: table(() => h.pieces),
    emailLog: table(() => h.logs),
    $queryRaw: async (_s: TemplateStringsArray, ...v: string[]) =>
      h.emails
        .filter((e) => e["id"] === v[0] && e["ecritParId"] === v[1] && e["statut"] === "brouillon")
        .map((e) => ({ id: e["id"] })),
  };
  faux.prisma = { ...base, $transaction: async (fn: (tx: unknown) => unknown) => fn(base) };
}

import { ouvrirBrouillon, modifierBrouillon, lireBrouillonDeLAuteur } from "../brouillon";
import { envoyerEmailManuel } from "../envoyer";
import { gelerBrouillon } from "../geler";
import { retirerPieceJointe } from "../retirer-piece";

const acteur = { id: ADMIN, role: "admin", nom: "Admin Test" };

async function ouvrir(cle = CLE) {
  const r = await ouvrirBrouillon({ acteur, clientId: CLIENT, cleIdempotence: cle });
  if (!r.ok) throw new Error(r.message);
  return r.brouillon;
}
async function saisirEtGeler(id: string) {
  const m = await modifierBrouillon({
    acteur,
    emailManuelId: id,
    adresseId: ADRESSE,
    objet: "Suite à notre échange",
    corpsSource: "Bonjour Alice,\n\nVoici la suite.",
    tutoiement: false,
  });
  if (!m.ok) throw new Error(m.message);
  const g = await gelerBrouillon({ acteur, emailManuelId: id });
  if (!g.ok) throw new Error(g.message);
  return g;
}

beforeEach(() => {
  h.env.EMAIL_MANUEL_ACTIF = "true";
  h.emails.length = 0;
  h.pieces.length = 0;
  h.logs.length = 0;
  h.opposee.mockReset().mockResolvedValue(false);
  h.verdict.mockReset().mockResolvedValue({ retenu: false });
  h.enqueue.mockReset().mockResolvedValue({ enqueued: true });
  monterBase();
});

describe("gardes : acte et interrupteur", () => {
  it("sans l'acte, refus net avant toute lecture ni écriture", async () => {
    const r = await ouvrirBrouillon({
      acteur: { ...acteur, role: "editor" },
      clientId: CLIENT,
      cleIdempotence: CLE,
    });
    expect(r).toMatchObject({ ok: false, refus: "acte" });
    expect(h.emails).toHaveLength(0);
  });
  it("interrupteur éteint : refus, aucune ligne", async () => {
    h.env.EMAIL_MANUEL_ACTIF = "false";
    const r = await ouvrirBrouillon({ acteur, clientId: CLIENT, cleIdempotence: CLE });
    expect(r).toMatchObject({ ok: false, refus: "eteint" });
    expect(h.emails).toHaveLength(0);
  });
  it("interrupteur éteint : aperçu et envoi refusés aussi", async () => {
    const b = await ouvrir();
    h.env.EMAIL_MANUEL_ACTIF = "false";
    expect(await gelerBrouillon({ acteur, emailManuelId: b.id })).toMatchObject({
      refus: "eteint",
    });
    expect(await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: "x" })).toMatchObject(
      { refus: "eteint" },
    );
    expect(h.enqueue).not.toHaveBeenCalled();
  });
});

describe("brouillon", () => {
  it("double clic : la même clé rend la même ligne, une seule en base", async () => {
    const a = await ouvrir();
    const b = await ouvrir();
    expect(b.id).toBe(a.id);
    expect(h.emails).toHaveLength(1);
  });
  it("le projet visé est stocké ; celui d'un autre client est refusé", async () => {
    const ok = await ouvrirBrouillon({
      acteur,
      clientId: CLIENT,
      projetId: PROJET,
      cleIdempotence: "cle-projet-0123456789a",
    });
    expect(ok).toMatchObject({ ok: true, brouillon: { projetId: PROJET } });
    const ko = await ouvrirBrouillon({
      acteur,
      clientId: CLIENT,
      projetId: PROJET_AUTRE,
      cleIdempotence: "cle-projet-0123456789b",
    });
    expect(ko).toMatchObject({ ok: false, refus: "inconnu" });
    expect(h.emails).toHaveLength(1);
  });
  it("même clé, autre auteur ou autre client : introuvable, rien n'est révélé", async () => {
    await ouvrir();
    const autreAuteur = await ouvrirBrouillon({
      acteur: { ...acteur, id: AUTRE_ADMIN },
      clientId: CLIENT,
      cleIdempotence: CLE,
    });
    expect(autreAuteur).toMatchObject({ ok: false, refus: "inconnu" });
    const autreClient = await ouvrirBrouillon({
      acteur,
      clientId: AUTRE_CLIENT,
      cleIdempotence: CLE,
    });
    expect(autreClient).toMatchObject({ ok: false, refus: "inconnu" });
  });
  it("brouillon d'un autre auteur : introuvable pour lire, modifier, geler, envoyer et retirer une pièce", async () => {
    const b = await ouvrir();
    const autre = { ...acteur, id: AUTRE_ADMIN };
    expect(await lireBrouillonDeLAuteur(autre, b.id)).toBeNull();
    expect(
      await modifierBrouillon({
        acteur: autre,
        emailManuelId: b.id,
        adresseId: ADRESSE,
        objet: "Objet",
        corpsSource: "Corps",
        tutoiement: false,
      }),
    ).toMatchObject({ refus: "inconnu" });
    expect(await gelerBrouillon({ acteur: autre, emailManuelId: b.id })).toMatchObject({
      refus: "inconnu",
    });
    expect(
      await envoyerEmailManuel({ acteur: autre, emailManuelId: b.id, empreinte: "x" }),
    ).toMatchObject({ refus: "inconnu" });
    expect(
      await retirerPieceJointe({ acteur: autre, emailManuelId: b.id, pieceId: ADRESSE }),
    ).toMatchObject({ refus: "inconnu" });
  });
  it("le destinataire se choisit parmi les contacts de CETTE fiche, jamais ailleurs", async () => {
    const b = await ouvrir();
    const r = await modifierBrouillon({
      acteur,
      emailManuelId: b.id,
      adresseId: ADRESSE_AUTRE_CLIENT,
      objet: "Objet",
      corpsSource: "Corps",
      tutoiement: false,
    });
    expect(r).toMatchObject({ ok: false, refus: "inconnu" });
    expect(h.emails[0]?.["contactId"]).toBe(CONTACT);
  });
});

describe("aperçu figé et envoi", () => {
  it("l'aperçu écrit le rendu sur la ligne ; l'envoi ne pose que des identifiants dans la file", async () => {
    const b = await ouvrir();
    const g = await saisirEtGeler(b.id);
    expect(h.emails[0]?.["corpsHtml"]).toBe(g.html);
    expect(h.emails[0]?.["messageId"]).toBe(`<email-manuel-${b.id}@axion-ia.com>`);
    const r = await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte });
    expect(r).toEqual({ ok: true, dejaParti: false });
    expect(h.emails[0]?.["statut"]).toBe("en_file");
    const [gabarit, to, , charge, options] = h.enqueue.mock.calls[0] as [
      string,
      string,
      string,
      Ligne,
      Ligne,
    ];
    expect(gabarit).toBe("email-manuel");
    expect(to).toBe("");
    expect(JSON.stringify(charge)).not.toContain(MAIL);
    expect(charge).toEqual({ emailManuelId: b.id, piecesIds: [] });
    expect(options).toMatchObject({ jobId: `email-manuel-${b.id}`, bypassValidation: true });
  });
  it("double clic sur Envoyer : un seul job", async () => {
    const b = await ouvrir();
    const g = await saisirEtGeler(b.id);
    const un = await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte });
    const deux = await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte });
    expect(un).toMatchObject({ ok: true, dejaParti: false });
    expect(deux).toMatchObject({ ok: true, dejaParti: true });
    expect(h.enqueue).toHaveBeenCalledTimes(1);
  });
  it("un texte modifié après l'aperçu ne part pas : l'empreinte ne correspond plus", async () => {
    const b = await ouvrir();
    const g = await saisirEtGeler(b.id);
    h.emails[0]!["corpsHtml"] = "<html>autre texte</html>";
    const r = await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte });
    expect(r).toMatchObject({ ok: false, refus: "apercu_perime" });
    expect(h.enqueue).not.toHaveBeenCalled();
    expect(h.emails[0]?.["statut"]).toBe("brouillon");
  });
  it("sans aperçu, rien ne part", async () => {
    const b = await ouvrir();
    expect(await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: "x" })).toMatchObject(
      { refus: "apercu_perime" },
    );
  });
  it("file injoignable : le brouillon est rendu, rien n'est parti", async () => {
    h.enqueue.mockResolvedValue({ enqueued: false });
    const b = await ouvrir();
    const g = await saisirEtGeler(b.id);
    const r = await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte });
    expect(r).toMatchObject({ ok: false, refus: "file" });
    expect(h.emails[0]?.["statut"]).toBe("brouillon");
  });
  it("adresse écartée (effacement, rebond dur) : retenue à l'enfilage", async () => {
    h.verdict.mockResolvedValue({ retenu: true, motif: "rebond_dur", depuis: null });
    const b = await ouvrir();
    const g = await saisirEtGeler(b.id);
    expect(
      await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte }),
    ).toMatchObject({ refus: "retenu" });
    expect(h.enqueue).not.toHaveBeenCalled();
  });
});

describe("opposition à la prospection", () => {
  it("PREMIER contact opposé : bloqué à l'aperçu et refusé à l'enfilage", async () => {
    h.opposee.mockResolvedValue(true);
    const b = await ouvrir();
    const g = await saisirEtGeler(b.id);
    expect(g.premierContact).toBe(true);
    expect(g.blocage).toMatch(/opposée/);
    expect(g.avertissement).toBeNull();
    const r = await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte });
    expect(r).toMatchObject({ ok: false, refus: "oppose" });
    expect(h.enqueue).not.toHaveBeenCalled();
    expect(h.emails[0]?.["statut"]).toBe("brouillon");
  });
  it("échange déjà en cours avec une personne opposée : bandeau d'avertissement, envoi permis", async () => {
    h.opposee.mockResolvedValue(true);
    h.emails.push({
      id: "00000000-0000-4000-8000-0000000000f9",
      destinataireHash: sha(MAIL),
      statut: "envoye",
    });
    const b = await ouvrir();
    const g = await saisirEtGeler(b.id);
    expect(g.premierContact).toBe(false);
    expect(g.blocage).toBeNull();
    expect(g.avertissement).toMatch(/échange déjà en cours/);
    expect(
      await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte }),
    ).toMatchObject({ ok: true });
  });
  it("un échange antérieur lu dans le journal des envois compte aussi", async () => {
    h.logs.push({ recipient: MAIL, status: "sent" });
    const b = await ouvrir();
    expect((await saisirEtGeler(b.id)).premierContact).toBe(false);
  });
  it("lecture de l'opposition en panne à l'enfilage : rien ne part", async () => {
    const b = await ouvrir();
    const g = await saisirEtGeler(b.id);
    h.opposee.mockRejectedValue(new Error("base muette"));
    await expect(
      envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte }),
    ).rejects.toThrow();
    expect(h.enqueue).not.toHaveBeenCalled();
  });
});

describe("pièces jointes", () => {
  const piece = (id: string, statut = "acceptee") => ({
    id,
    emailManuelId: "",
    nomFichier: `${id}.pdf`,
    tailleOctets: 1000,
    statut,
    antivirus: "sain",
    creeLe: new Date(),
  });
  it("seules les pièces acceptées et saines sont montrées et partent", async () => {
    const b = await ouvrir();
    const p1 = "00000000-0000-4000-8000-0000000001a1";
    h.pieces.push(
      { ...piece(p1), emailManuelId: b.id },
      { ...piece("00000000-0000-4000-8000-0000000001a2", "attendue"), emailManuelId: b.id },
    );
    const g = await saisirEtGeler(b.id);
    expect(g.pieces.map((p) => p.id)).toEqual([p1]);
    await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte });
    expect((h.enqueue.mock.calls[0] as unknown[])[3]).toEqual({
      emailManuelId: b.id,
      piecesIds: [p1],
    });
  });
  it("pièce retirée : ligne gardée (refusee), plus montrée ; l'aperçu précédent est périmé", async () => {
    const b = await ouvrir();
    const p1 = "00000000-0000-4000-8000-0000000001a1";
    h.pieces.push({ ...piece(p1), emailManuelId: b.id });
    const g = await saisirEtGeler(b.id);
    expect(await retirerPieceJointe({ acteur, emailManuelId: b.id, pieceId: p1 })).toEqual({
      ok: true,
    });
    expect(h.pieces).toHaveLength(1);
    expect(h.pieces[0]).toMatchObject({ statut: "refusee", motifRefus: "retiree" });
    expect(
      await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte }),
    ).toMatchObject({ refus: "apercu_perime" });
    const g2 = await gelerBrouillon({ acteur, emailManuelId: b.id });
    expect(g2).toMatchObject({ ok: true, pieces: [] });
  });
  it("retirer une pièce d'un e-mail déjà en file : introuvable", async () => {
    const b = await ouvrir();
    const p1 = "00000000-0000-4000-8000-0000000001a1";
    h.pieces.push({ ...piece(p1), emailManuelId: b.id });
    const g = await saisirEtGeler(b.id);
    await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte });
    expect(await retirerPieceJointe({ acteur, emailManuelId: b.id, pieceId: p1 })).toMatchObject({
      refus: "inconnu",
    });
    expect(h.pieces[0]?.["statut"]).toBe("acceptee");
  });
});
