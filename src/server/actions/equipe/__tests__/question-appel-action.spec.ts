/**
 * @vitest-environment node
 * A10a : l'action « Envoyer la question » de la console. Droits refusés, interrupteur éteint, double clic : jamais un
 * envoi de trop ; un envoi non parti peut être retenté ; la trace ne porte ni la question ni une coordonnée.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  allumes: new Set<string>(),
  auth: vi.fn(),
  admin: vi.fn(),
  emettre: vi.fn(),
  /** Nombre de lignes au journal des e-mails pour ce `jobId`. */
  journal: vi.fn(),
  dejaGare: vi.fn(),
  transaction: vi.fn(),
  fiche: { id: "m1" } as { id: string } | null,
  ligne: {} as Record<string, unknown>,
  derniere: "",
  remplacee: null as { id: string } | null,
  evenements: [] as {
    id: string;
    createdAt: Date;
    memberId: string | null;
    action: string;
    actor: string;
    details: Record<string, unknown>;
  }[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    consoleAppels: "equipe.console_appels",
    emailsDemandeAppel: "equipe.e_mails_demande_appel",
  },
  interrupteurEquipeActif: async (cle: string) => m.allumes.has(cle),
}));
vi.mock("@/server/equipe/demandes/controles-contact", () => ({
  controlerEtReserverContact: vi.fn(),
}));
vi.mock("@/server/email/outbox-service", () => ({ jobIdDejaGare: m.dejaGare }));
vi.mock("@/server/equipe/demandes/emetteurs-appel", () => ({
  emettreQuestionDeclaration: m.emettre,
  emailsSuiviAllumes: async () => m.allumes.has("equipe.e_mails_demande_appel"),
  jobIdQuestionDeclaration: (id: string) => `demande-appel-question-${id}`,
}));
vi.mock("@/lib/prisma", () => {
  const teamMemberEvent = {
    findFirst: async (a: { where: { details: { equals: string } } }) =>
      m.evenements.filter((e) => e.details["ligneId"] === a.where.details.equals).at(-1) ?? null,
    create: async (a: { data: Omit<(typeof m.evenements)[number], "id" | "createdAt"> }) => {
      const e = { id: `e${m.evenements.length + 1}`, createdAt: new Date(), ...a.data };
      m.evenements.push(e);
      return { id: e.id };
    },
    update: async (a: { where: { id: string }; data: { details: Record<string, unknown> } }) => {
      m.evenements.find((e) => e.id === a.where.id)!.details = a.data.details;
    },
  };
  const tx = {
    $queryRaw: async () => [],
    $executeRaw: async () => 0,
    teamMemberDemande: { findUnique: async () => ({ memberId: "m1", regime: "appel_v4" }) },
    teamMember: { findUnique: async () => m.fiche },
    teamMemberDemandeAppel: {
      findUnique: async () => m.ligne,
      findFirst: async (a: { orderBy?: unknown }) => (a.orderBy ? { id: m.derniere } : m.remplacee),
    },
    teamMemberEvent,
  };
  // Les transactions passent une par une, comme sous le verrou de la demande.
  let file: Promise<unknown> = Promise.resolve();
  m.transaction.mockImplementation((fn: (t: unknown) => Promise<unknown>) => {
    const r = file.then(() => fn(tx));
    file = r.catch(() => undefined);
    return r;
  });
  return {
    prisma: {
      $transaction: m.transaction,
      adminUser: { findUnique: m.admin },
      teamMemberDemande: { findUnique: async () => null },
      teamMemberEvent,
      emailLog: { count: m.journal },
    },
  };
});

import { poserQuestionAppel } from "../question-appel";

const D = "11111111-1111-4111-8111-111111111111";
const L = "33333333-3333-4333-8333-333333333333";
const QUESTION = "Pouvez-vous préciser l'heure de l'appel ?";
const formulaire = (champs: Record<string, string> = {}) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({
    demandeId: D,
    ligneId: L,
    derniereLigneId: L,
    question: QUESTION,
    ...champs,
  }))
    fd.set(k, v);
  return fd;
};
const poser = (champs?: Record<string, string>) => poserQuestionAppel(null, formulaire(champs));

beforeEach(() => {
  m.allumes = new Set(["equipe.console_appels", "equipe.e_mails_demande_appel"]);
  m.evenements.length = 0;
  m.transaction.mockClear();
  m.auth.mockReset().mockResolvedValue({ user: { id: "u1", role: "super_admin" } });
  m.admin.mockReset().mockResolvedValue({ role: "super_admin", status: "active" });
  m.emettre.mockReset().mockResolvedValue("mis-en-file");
  m.journal.mockReset().mockResolvedValue(0);
  m.dejaGare.mockReset().mockResolvedValue(false);
  m.fiche = { id: "m1" };
  m.derniere = L;
  m.remplacee = null;
  m.ligne = {
    id: L,
    demandeId: D,
    auteur: "apporteur",
    controle: "a_controler",
    controleAt: null,
  };
});

const rienNEstParti = () => {
  expect(m.emettre).not.toHaveBeenCalled();
  expect(m.evenements).toEqual([]);
};

describe("droits et interrupteurs : rien ne part", () => {
  it("sans session, rôle insuffisant, rôle retiré ou compte inactif en base", async () => {
    m.auth.mockResolvedValue(null);
    expect(await poser()).toMatchObject({ ok: false, code: "acces_refuse" });
    m.auth.mockResolvedValue({ user: { id: "u1", role: "admin" } });
    expect(await poser()).toMatchObject({ ok: false, code: "acces_refuse" });
    m.auth.mockResolvedValue({ user: { id: "u1", role: "super_admin" } });
    m.admin.mockResolvedValue({ role: "admin", status: "active" });
    expect(await poser()).toMatchObject({ ok: false, code: "acces_refuse" });
    m.admin.mockResolvedValue({ role: "super_admin", status: "disabled" });
    expect(await poser()).toMatchObject({ ok: false, code: "acces_refuse" });
    rienNEstParti();
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it.each(["equipe.console_appels", "equipe.e_mails_demande_appel"])(
    "%s éteint : refus, aucune écriture, aucun envoi",
    async (cle) => {
      m.allumes.delete(cle);
      expect(await poser()).toMatchObject({ ok: false, code: "interrupteur_eteint" });
      rienNEstParti();
      expect(m.transaction).not.toHaveBeenCalled();
    },
  );
});

describe("saisie et état de la ligne", () => {
  it("question vide, trop courte ou trop longue, identifiant faux", async () => {
    expect(await poser({ question: "  " })).toMatchObject({ code: "question_courte" });
    expect(await poser({ question: "?   \n    ?" })).toMatchObject({ code: "question_courte" });
    expect(await poser({ question: "a".repeat(501) })).toMatchObject({ code: "saisie_invalide" });
    expect(await poser({ ligneId: "x" })).toMatchObject({ code: "saisie_invalide" });
    rienNEstParti();
  });

  it("appel saisi par l'équipe, déjà tranché, d'une autre demande ou corrigé : refusé", async () => {
    const base = m.ligne;
    m.ligne = { ...base, auteur: "societe" };
    expect(await poser()).toMatchObject({ code: "introuvable" });
    m.ligne = { ...base, controle: "coherent", controleAt: new Date() };
    expect(await poser()).toMatchObject({ code: "deja_clos" });
    m.ligne = { ...base, demandeId: L };
    expect(await poser()).toMatchObject({ code: "introuvable" });
    m.ligne = base;
    m.remplacee = { id: D };
    expect(await poser()).toMatchObject({ code: "conflit" });
    rienNEstParti();
  });

  it("journal changé : conflit, avec la vraie dernière ligne", async () => {
    m.derniere = D;
    expect(await poser()).toMatchObject({ code: "conflit", derniereLigneId: D });
    rienNEstParti();
  });

  it("possible pendant un examen ouvert", async () => {
    m.ligne = { ...m.ligne, controle: "doute", controleAt: new Date() };
    expect(await poser()).toMatchObject({ ok: true });
  });
});

describe("une seule question par appel", () => {
  it("part une fois, avec une trace sans le texte de la question", async () => {
    expect(await poser({ question: `  ${QUESTION}\r\n` })).toMatchObject({ ok: true });
    expect(m.emettre.mock.calls).toEqual([[L, QUESTION]]);
    expect(m.evenements).toHaveLength(1);
    expect(m.evenements[0]).toMatchObject({
      memberId: "m1",
      action: "demande.appel_question",
      actor: "u1",
      details: { demandeId: D, ligneId: L, issue: "mis-en-file" },
    });
    expect(JSON.stringify(m.evenements)).not.toContain("préciser");
  });

  it("double clic simultané, puis nouveau clic : un seul envoi", async () => {
    const r = await Promise.all([poser(), poser()]);
    expect(r.filter((x) => x?.ok)).toHaveLength(1);
    expect(r.find((x) => !x?.ok)).toMatchObject({ code: "deja_posee" });
    expect(await poser({ question: "Une autre question ?" })).toMatchObject({ code: "deja_posee" });
    expect(m.emettre).toHaveBeenCalledTimes(1);
  });

  it("déjà au journal des e-mails ou en corbeille de validation : pas de second envoi", async () => {
    m.journal.mockResolvedValue(1);
    expect(await poser()).toMatchObject({ code: "deja_posee" });
    m.journal.mockResolvedValue(0);
    m.dejaGare.mockResolvedValue(true);
    expect(await poser()).toMatchObject({ code: "deja_posee" });
    rienNEstParti();
  });

  it("journal ou corbeille muets : on ne sait pas, rien ne part", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.dejaGare.mockResolvedValue(null);
    expect(await poser()).toMatchObject({ code: "erreur" });
    m.journal.mockRejectedValue(new Error("panne"));
    expect(await poser()).toMatchObject({ code: "erreur" });
    rienNEstParti();
  });

  it.each(["indisponible", "retenu", "ignore"])(
    "émetteur « %s » : l'écran le dit et un nouvel essai est possible",
    async (issue) => {
      m.emettre.mockResolvedValueOnce(issue);
      expect(await poser()).toMatchObject({ ok: false, code: "non_partie" });
      expect(m.evenements[0]!.details).toMatchObject({ issue });
      expect(await poser()).toMatchObject({ ok: true });
    },
  );

  it("émetteur en erreur : non partie, retentable", async () => {
    m.emettre.mockRejectedValueOnce(new Error("panne"));
    expect(await poser()).toMatchObject({ ok: false, code: "non_partie" });
    expect(await poser()).toMatchObject({ ok: true });
  });

  it("envoi interrompu (« en-cours ») : bloqué un court moment, puis retentable", async () => {
    await poser();
    m.evenements[0]!.details = { ...m.evenements[0]!.details, issue: "en-cours" };
    expect(await poser()).toMatchObject({ code: "deja_posee" });
    m.evenements[0]!.createdAt = new Date(Date.now() - 10 * 60_000);
    expect(await poser()).toMatchObject({ ok: true });
  });

  it("fiche de l'apporteur retirée : la trace est gardée sans rattachement", async () => {
    m.fiche = null;
    expect(await poser()).toMatchObject({ ok: true });
    expect(m.evenements[0]!.memberId).toBeNull();
  });
});
