// La file `apporteur-crons` porte deux passages depuis le 2026-09-27 : les
// rappels de l'invitation (08:00 UTC) et le relevé des réponses Zoho (toutes
// les 15 minutes). Le processeur les aiguille par le NOM du job — un relevé
// qui lancerait les rappels toutes les 15 minutes, ou l'inverse, ne se verrait
// nulle part ailleurs.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  relances: vi.fn(),
  reponses: vi.fn(),
  invitations: vi.fn(),
  facturation: vi.fn(),
  quotidien: vi.fn(),
  archivage: vi.fn(),
  sansNouvelles: vi.fn(),
  retourSansNouvelles: vi.fn(),
  annuler: vi.fn(),
  envoyes: vi.fn(),
  contacts: vi.fn(),
  nonRanges: vi.fn(),
}));

vi.mock("bullmq", () => ({
  Worker: class {
    constructor(...args: unknown[]) {
      d.ctor(...args);
    }
    on(): this {
      return this;
    }
  },
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/features/commercial-application/relances-invitation-apporteur", () => ({
  passerRelancesInvitation: (...a: unknown[]) => d.relances(...a),
}));
vi.mock("@/features/commercial-application/reponses-entrantes-apporteur", () => ({
  passerReponsesEntrantes: (...a: unknown[]) => d.reponses(...a),
}));

vi.mock("@/features/admin-emails/zoho-envoyes/passage", () => ({
  passerEnvoyesZoho: (...a: unknown[]) => d.envoyes(...a),
}));
vi.mock("@/features/admin-submissions/reponses-entrantes-contact", () => ({
  passerReponsesContacts: (...a: unknown[]) => d.contacts(...a),
}));
vi.mock("@/features/emails-non-ranges/releve", () => ({
  passerEmailsNonRanges: (...a: unknown[]) => d.nonRanges(...a),
}));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: (...a: unknown[]) => d.annuler(...a),
}));
vi.mock("@/features/commercial-application/invitation-auto", () => ({
  passerInvitationsAuto: (...a: unknown[]) => d.invitations(...a),
}));

vi.mock("@/features/commercial-application/archivage-auto-apporteurs", () => ({
  archiverApporteursTermines: (...a: unknown[]) => d.archivage(...a),
}));

vi.mock("@/features/commercial-application/archivage-sans-nouvelles", () => ({
  archiverSansNouvelles: (...a: unknown[]) => d.sansNouvelles(...a),
  rouvrirSansNouvelles: (...a: unknown[]) => d.retourSansNouvelles(...a),
}));

vi.mock("@/features/apporteurs-reseau/passage-quotidien", () => ({
  passerFacturationApporteurs: (...a: unknown[]) => d.facturation(...a),
  passerReseauApporteurs: (...a: unknown[]) => d.quotidien(...a),
}));

import { startApporteurCronsWorker } from "../apporteur-crons-worker";

type Processeur = (job: Record<string, unknown>) => Promise<void>;

beforeEach(() => {
  process.env["REDIS_URL"] = "redis://doublure:6379";
  d.relances.mockResolvedValue({ personnes: 0, envoyees: { j3: 0, j7: 0 }, ecartees: {} });
  d.reponses.mockResolvedValue({
    lus: 0,
    reconnus: 0,
    enregistrees: { humaines: 0, automatiques: 0 },
    dejaConnues: 0,
    erreurs: 0,
  });
  d.envoyes.mockReset();
  d.envoyes.mockResolvedValue({ lus: 0, rattaches: 0, enregistres: 0, erreurs: 0 });
  d.contacts.mockReset();
  d.contacts.mockResolvedValue({
    lus: 0,
    reconnus: 0,
    enregistrees: { humaines: 0, automatiques: 0 },
    dejaConnues: 0,
    ecartes: {},
    sansCorps: 0,
    reportes: 0,
    erreurs: 0,
  });
  d.invitations.mockResolvedValue({ fichesCreees: 0, envoyees: 0, ecartees: {}, aReessayer: 0 });
  d.facturation.mockResolvedValue({ autofacturesEmises: 0, erreurs: 0 });
  d.quotidien.mockResolvedValue({ autofacturesEmises: 0, erreurs: 0 });
  d.facturation.mockClear();
  d.quotidien.mockClear();
  d.sansNouvelles.mockReset();
  d.sansNouvelles.mockResolvedValue({
    personnesExaminees: 0,
    personnesArchivees: 0,
    archivees: 0,
    abandonnees: 0,
    ecrit: true,
  });
  d.retourSansNouvelles.mockReset();
  d.retourSansNouvelles.mockResolvedValue({ rouvertes: 0, personnes: 0, ecrit: true });
  d.archivage.mockReset();
  d.archivage.mockResolvedValue({
    archivees: 0,
    laisseesOuvertes: 0,
    desarchivees: 0,
    personnesContresignees: 0,
    personnesNonRetenues: 0,
    ecrit: true,
  });
});

describe("🔴 l'archivage automatique des apporteurs (2026-10-07)", () => {
  it("le passage des invitations archive aussi, sur une fenêtre de 7 jours, en écrivant", async () => {
    await processeur()({ name: "invitation-auto", data: { type: "invitation-auto" } });
    expect(d.archivage).toHaveBeenCalledTimes(1);
    const arg = d.archivage.mock.calls[0]![0] as { appliquer: boolean; depuis: Date };
    expect(arg.appliquer).toBe(true);
    const jours = (Date.now() - arg.depuis.getTime()) / (24 * 3600 * 1000);
    expect(Math.round(jours)).toBe(7);
  });

  it("une panne de l'archivage ne fait pas échouer le passage des invitations", async () => {
    d.archivage.mockRejectedValue(new Error("base lente"));
    await expect(
      processeur()({ name: "invitation-auto", data: { type: "invitation-auto" } }),
    ).resolves.toBeUndefined();
    expect(d.invitations).toHaveBeenCalled();
  });

  it("les autres passages n'archivent pas", async () => {
    await processeur()({ name: "relance-invitation", data: { type: "relance-invitation" } });
    await processeur()({ name: "reponses-entrantes", data: { type: "reponses-entrantes" } });
    expect(d.archivage).not.toHaveBeenCalled();
    // Les cas suivants comptent leurs appels sans remise à zéro.
    d.reponses.mockClear();
    d.relances.mockClear();
  });
});

describe("🔴 l'archivage des « Sans nouvelles » (2026-12-08)", () => {
  // Les cas suivants du fichier comptent leurs appels sans remise à zéro.
  afterEach(() => {
    d.reponses.mockClear();
    d.relances.mockClear();
    d.invitations.mockClear();
  });

  it("`reseau-quotidien` range les « Sans nouvelles » en écrivant, AVANT le réseau", async () => {
    const ordre: string[] = [];
    d.sansNouvelles.mockImplementation(async () => {
      ordre.push("archivage");
      return { personnesExaminees: 0, personnesArchivees: 0, archivees: 0, abandonnees: 0 };
    });
    d.quotidien.mockImplementation(async () => {
      ordre.push("reseau");
      return { autofacturesEmises: 0, erreurs: 0 };
    });
    await processeur()({ name: "reseau-quotidien", data: { type: "reseau-quotidien" } });
    expect(d.sansNouvelles).toHaveBeenCalledWith({ appliquer: true });
    expect(ordre).toEqual(["archivage", "reseau"]);
  });

  it("une panne de l'archivage n'empêche pas le passage du réseau", async () => {
    d.sansNouvelles.mockRejectedValue(new Error("base lente"));
    d.quotidien.mockClear();
    await expect(
      processeur()({ name: "reseau-quotidien", data: { type: "reseau-quotidien" } }),
    ).resolves.toBeUndefined();
    expect(d.quotidien).toHaveBeenCalledTimes(1);
  });

  it("`relance-invitation` ne range plus rien : il n'est plus au programme", async () => {
    await processeur()({ name: "relance-invitation", data: { type: "relance-invitation" } });
    expect(d.sansNouvelles).not.toHaveBeenCalled();
  });

  it("le job qui déclenche l'archivage figure dans le `programme` de queues.ts", () => {
    const queues = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    const debut = queues.indexOf("const programme: Array<{");
    const fin = queues.indexOf("const wanted = new Set(programme", debut);
    expect(debut).toBeGreaterThan(0);
    expect(fin).toBeGreaterThan(debut);
    expect(queues.slice(debut, fin)).toMatch(/type: "reseau-quotidien" as const/);
  });

  it("`invitation-auto` rouvre les « Sans nouvelles » qui se sont manifestés, et n'en range aucun", async () => {
    await processeur()({ name: "invitation-auto", data: { type: "invitation-auto" } });
    expect(d.retourSansNouvelles).toHaveBeenCalledWith({ appliquer: true });
    expect(d.sansNouvelles).not.toHaveBeenCalled();
  });

  it("une panne du retour ne fait pas échouer les invitations", async () => {
    d.retourSansNouvelles.mockRejectedValue(new Error("base lente"));
    d.invitations.mockClear();
    await expect(
      processeur()({ name: "invitation-auto", data: { type: "invitation-auto" } }),
    ).resolves.toBeUndefined();
    expect(d.invitations).toHaveBeenCalledTimes(1);
  });

  it("`reponses-entrantes` ne touche pas aux « Sans nouvelles »", async () => {
    await processeur()({ name: "reponses-entrantes", data: { type: "reponses-entrantes" } });
    expect(d.sansNouvelles).not.toHaveBeenCalled();
    expect(d.retourSansNouvelles).not.toHaveBeenCalled();
  });
});

function processeur(): Processeur {
  startApporteurCronsWorker();
  return d.ctor.mock.calls.at(-1)?.[1] as Processeur;
}

describe("🔴 l'aiguillage de la file apporteur-crons", () => {
  it("un job `reponses-entrantes` relève les réponses, et ne lance PAS les rappels", async () => {
    await processeur()({ name: "reponses-entrantes", data: { type: "reponses-entrantes" } });
    expect(d.reponses).toHaveBeenCalledTimes(1);
    expect(d.relances).not.toHaveBeenCalled();
    // R6 (2026-10-10) : le relevé reçoit de quoi arrêter les relances d'attente.
    const opts = d.reponses.mock.calls[0]?.[0] as { annulerRelances?: unknown };
    expect(typeof opts?.annulerRelances).toBe("function");
  });

  it("un job `relance-invitation` lance les rappels, et ne relève pas Zoho", async () => {
    d.reponses.mockClear();
    d.relances.mockClear();
    await processeur()({ name: "relance-invitation", data: { type: "relance-invitation" } });
    expect(d.relances).toHaveBeenCalledTimes(1);
    expect(d.reponses).not.toHaveBeenCalled();
  });

  it("le programme pose le relevé toutes les 15 minutes, jobId stable, SANS les rappels d'invitation", () => {
    const queues = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    expect(queues).toMatch(/PATTERN_REPONSES_ENTRANTES = "\*\/15 \* \* \* \*"/);
    expect(queues).toMatch(
      /type: "reponses-entrantes" as const,\s*pattern: PATTERN_REPONSES_ENTRANTES,\s*jobId: "apporteur-reponses-entrantes-cron"/,
    );
    // 26/10 (ordre de Will) : le passage quotidien des rappels n'est PLUS au programme ;
    // la purge exhaustive l'ôte de la file au démarrage du worker.
    expect(queues).not.toMatch(/jobId: "apporteur-relance-invitation-cron"/);
  });

  it("un job `invitation-auto` invite, et ne lance ni les rappels ni le relevé", async () => {
    d.reponses.mockClear();
    d.relances.mockClear();
    d.invitations.mockClear();
    await processeur()({ name: "invitation-auto", data: { type: "invitation-auto" } });
    expect(d.invitations).toHaveBeenCalledTimes(1);
    expect(d.relances).not.toHaveBeenCalled();
    expect(d.reponses).not.toHaveBeenCalled();
  });

  it("le programme pose l'invitation automatique toutes les 5 minutes, jobId stable", () => {
    const queues = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    expect(queues).toMatch(/PATTERN_INVITATION_AUTO = "\*\/5 \* \* \* \*"/);
    expect(queues).toMatch(
      /type: "invitation-auto" as const,\s*pattern: PATTERN_INVITATION_AUTO,\s*jobId: "apporteur-invitation-auto-cron"/,
    );
  });
});

describe("🔴 la facturation des commissions : job horaire distinct du quotidien", () => {
  it("un job `reseau-facturation` lance la facturation, et PAS le passage quotidien", async () => {
    await processeur()({ name: "reseau-facturation", data: { type: "reseau-facturation" } });
    expect(d.facturation).toHaveBeenCalledTimes(1);
    expect(d.quotidien).not.toHaveBeenCalled();
    expect(d.relances).not.toHaveBeenCalled();
  });

  it("un job `reseau-quotidien` lance le passage quotidien, et PAS la facturation seule", async () => {
    await processeur()({ name: "reseau-quotidien", data: { type: "reseau-quotidien" } });
    expect(d.quotidien).toHaveBeenCalledTimes(1);
    expect(d.facturation).not.toHaveBeenCalled();
  });

  it("le programme pose la facturation TOUTES LES HEURES (minute 10 UTC), jobId stable, à côté du quotidien", () => {
    const queues = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    expect(queues).toMatch(/PATTERN_RESEAU_FACTURATION = "10 \* \* \* \*"/);
    expect(queues).toMatch(
      /type: "reseau-facturation" as const,\s*pattern: PATTERN_RESEAU_FACTURATION,\s*jobId: "apporteur-reseau-facturation-cron"/,
    );
    expect(queues).toMatch(/PATTERN_RESEAU_QUOTIDIEN = "0 7 \* \* \*"/);
  });
});

describe("🔴 les e-mails écrits à la main dans Zoho (2026-12)", () => {
  it("un job `emails-zoho-envoyes` relève le dossier Envoyés, et ne lance NI les rappels NI le relevé des réponses", async () => {
    d.relances.mockClear();
    d.reponses.mockClear();
    d.invitations.mockClear();
    await processeur()({ name: "emails-zoho-envoyes", data: { type: "emails-zoho-envoyes" } });
    expect(d.envoyes).toHaveBeenCalledTimes(1);
    expect(d.relances).not.toHaveBeenCalled();
    expect(d.reponses).not.toHaveBeenCalled();
    expect(d.invitations).not.toHaveBeenCalled();
  });

  it("le nom est connu du worker (sinon il serait journalisé « inconnu » et ignoré)", async () => {
    const { NOMS_CONNUS } = await import("../apporteur-crons-worker");
    expect(NOMS_CONNUS).toContain("emails-zoho-envoyes");
  });

  it("le programme pose le relevé à :04/:19/:34/:49, jobId stable, charge `{ type, tick }` seulement", () => {
    const queues = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    expect(queues).toMatch(/PATTERN_EMAILS_ZOHO_ENVOYES = "4,19,34,49 \* \* \* \*"/);
    expect(queues).toMatch(
      /type: "emails-zoho-envoyes" as const,\s*pattern: PATTERN_EMAILS_ZOHO_ENVOYES,\s*jobId: "apporteur-emails-zoho-envoyes-cron"/,
    );
    // La charge posée par la boucle du programme : { type, tick } — rien d'un e-mail.
    expect(queues).toMatch(
      /apporteurCronsQueue\.add\(\s*type,\s*\{ type, tick: new Date\(\)\.toISOString\(\) \}/,
    );
  });

  it("le compte rendu journalisé ne porte ni adresse ni objet", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    d.envoyes.mockResolvedValue({ lus: 41, rattaches: 3, enregistres: 3, erreurs: 0 });
    await processeur()({ name: "emails-zoho-envoyes", data: { type: "emails-zoho-envoyes" } });
    expect(warn).toHaveBeenCalledWith(
      "[zoho-envoyes] 3 e-mail(s) manuel(s) rattaché(s) sur 41 lu(s)",
    );
    warn.mockRestore();
  });
});

describe("🔴 les réponses des contacts du site (lot L5b, 2026-12)", () => {
  it("un job `contacts-reponses-entrantes` lance le relevé des contacts, et ne lance NI les rappels NI le relevé des apporteurs", async () => {
    d.relances.mockClear();
    d.reponses.mockClear();
    d.invitations.mockClear();
    d.envoyes.mockClear();
    await processeur()({
      name: "contacts-reponses-entrantes",
      data: { type: "contacts-reponses-entrantes" },
    });
    expect(d.contacts).toHaveBeenCalledTimes(1);
    expect(d.relances).not.toHaveBeenCalled();
    expect(d.reponses).not.toHaveBeenCalled();
    expect(d.invitations).not.toHaveBeenCalled();
    expect(d.envoyes).not.toHaveBeenCalled();
  });

  it("les jobs des apporteurs et des envoyés ne lancent pas le relevé des contacts", async () => {
    await processeur()({ name: "reponses-entrantes", data: { type: "reponses-entrantes" } });
    await processeur()({ name: "emails-zoho-envoyes", data: { type: "emails-zoho-envoyes" } });
    expect(d.contacts).not.toHaveBeenCalled();
  });

  it("le nom est connu du worker (sinon il serait journalisé « inconnu » et ignoré)", async () => {
    const { NOMS_CONNUS } = await import("../apporteur-crons-worker");
    expect(NOMS_CONNUS).toContain("contacts-reponses-entrantes");
  });

  it("le programme pose le relevé à :11/:26/:41/:56, jobId stable, charge `{ type, tick }` seulement", () => {
    const queues = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    expect(queues).toMatch(/PATTERN_CONTACTS_REPONSES_ENTRANTES = "11,26,41,56 \* \* \* \*"/);
    expect(queues).toMatch(
      /type: "contacts-reponses-entrantes" as const,\s*pattern: PATTERN_CONTACTS_REPONSES_ENTRANTES,\s*jobId: "apporteur-contacts-reponses-entrantes-cron"/,
    );
  });

  it("le compte rendu journalisé ne porte que des nombres", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    d.contacts.mockResolvedValue({
      lus: 41,
      reconnus: 2,
      enregistrees: { humaines: 2, automatiques: 1 },
      dejaConnues: 0,
      ecartes: {},
      sansCorps: 0,
      reportes: 0,
      erreurs: 0,
    });
    await processeur()({
      name: "contacts-reponses-entrantes",
      data: { type: "contacts-reponses-entrantes" },
    });
    expect(warn).toHaveBeenCalledWith(
      "[contacts-reponses] 2 réponse(s), 1 réponse(s) automatique(s), sur 41 message(s) lu(s)",
    );
    warn.mockRestore();
  });

  it("un relevé suspendu (éteint, config absente…) ne journalise rien : il l'a déjà dit lui-même", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    d.contacts.mockResolvedValue({
      suspendu: "eteint",
      lus: 0,
      reconnus: 0,
      enregistrees: { humaines: 0, automatiques: 0 },
      dejaConnues: 0,
      ecartes: {},
      sansCorps: 0,
      reportes: 0,
      erreurs: 0,
    });
    await processeur()({
      name: "contacts-reponses-entrantes",
      data: { type: "contacts-reponses-entrantes" },
    });
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("🔴 les e-mails non rangés (2026-12)", () => {
  const job = { name: "emails-non-ranges", data: { type: "emails-non-ranges" } };
  const bilan = { lus: 4, enregistres: 0, illisibles: 0, bloque: false };

  it("le job lance ce relevé et AUCUN autre passage", async () => {
    const autres = [d.relances, d.reponses, d.invitations, d.envoyes, d.contacts, d.annuler];
    for (const f of autres) f.mockClear();
    d.nonRanges.mockReset().mockResolvedValue({ mode: "eteint", suspendu: "eteint" });
    await processeur()(job);
    expect(d.nonRanges).toHaveBeenCalledTimes(1);
    for (const f of autres) expect(f).not.toHaveBeenCalled();
  });

  it("le programme le pose à :13/:28/:43/:58, jobId stable", () => {
    const queues = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    expect(queues).toMatch(/PATTERN_EMAILS_NON_RANGES = "13,28,43,58 \* \* \* \*"/);
    expect(queues).toMatch(
      /type: "emails-non-ranges" as const,\s*pattern: PATTERN_EMAILS_NON_RANGES,\s*jobId: "apporteur-emails-non-ranges-cron"/,
    );
  });

  it.each([
    ["essai : toujours dit", { mode: "essai", reception: bilan }, 1],
    ["rien de neuf : se tait", { mode: "actif", reception: bilan }, 0],
    ["une ligne écrite : dit", { mode: "actif", reception: { ...bilan, enregistres: 1 } }, 1],
    ["curseur bloqué : dit", { mode: "actif", spam: { ...bilan, bloque: true } }, 1],
  ])("%s", async (_nom, r, fois) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    d.nonRanges.mockReset().mockResolvedValue(r);
    await processeur()(job);
    expect(warn).toHaveBeenCalledTimes(fois);
    warn.mockRestore();
  });
});
