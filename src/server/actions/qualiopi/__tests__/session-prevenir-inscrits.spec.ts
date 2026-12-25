/**
 * L5d, temps 2 — « Prévenir les inscrits » : les douze garanties du plan, sur une base en mémoire.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const S1 = "11111111-1111-4111-8111-111111111111";
const S0 = "00000000-0000-4000-8000-000000000000";

type Objet = Record<string, unknown>;

const base = vi.hoisted(() => ({
  sessions: new Map<string, Record<string, unknown>>(),
  inscriptions: [] as Array<Record<string, unknown>>,
  clients: [] as Array<Record<string, unknown>>,
  journal: [] as Array<{
    targetId: string;
    action: string;
    changes: unknown;
    createdAt?: Date;
  }>,
  outbox: [] as Array<Record<string, unknown>>,
  verrous: new Set<string>(),
  rebonds: new Set<string>(),
  listeBlanche: new Set<string>(),
  options: [] as Array<Record<string, unknown>>,
  lectureSeule: false,
  /** Empreintes des adresses dont la personne a demandé l'effacement. */
  effacements: new Set<string>(),
  panneEffacement: false,
  /** Lignes de `email_logs` (retenue, échec, rebond). */
  logs: [] as Array<{ jobId: string; status: string }>,
  traces: [] as Array<Record<string, unknown>>,
  /** Simule une validation humaine entre la lecture des lignes et le refus. */
  valideEntreTemps: false,
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    trainingSession: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        base.sessions.get(where.id) ?? null,
    },
    trainer: { findUnique: async () => ({ prenom: "Camille", nom: "Roux" }) },
    client: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        base.clients.find((c) => c["id"] === where.id) ?? null,
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        base.clients.filter((c) => where.id.in.includes(c["id"] as string)),
    },
    emailOpposition: {
      findFirst: async ({ where }: { where: { emailHash: string } }) => {
        if (base.panneEffacement) throw new Error("base muette");
        return base.effacements.has(where.emailHash)
          ? { effacementDemandeLe: new Date("2026-01-01T00:00:00Z") }
          : null;
      },
    },
    emailLog: {
      findMany: async ({
        where,
      }: {
        where: { jobId: { in: string[] }; status: { in: string[] } };
      }) =>
        base.logs.filter(
          (l) => where.jobId.in.includes(l.jobId) && where.status.in.includes(l.status),
        ),
    },
    activityLog: {
      findMany: async ({ where }: { where: { targetId: string } }) =>
        base.journal.filter((j) => j.targetId === where.targetId),
    },
    enrollment: {
      // La simulation applique le `where` REÇU : un filtre oublié se voit.
      findMany: async ({
        where,
      }: {
        where: {
          sessionId?: string;
          id?: { in: string[] };
          statut?: { notIn: string[] };
          trainee?: { deletedAt: null };
        };
      }) =>
        base.inscriptions.filter(
          (i) =>
            (where.id === undefined || where.id.in.includes(i["id"] as string)) &&
            (where.sessionId === undefined || i["sessionId"] === where.sessionId) &&
            (where.statut === undefined || !where.statut.notIn.includes(i["statut"] as string)) &&
            (where.trainee === undefined ||
              (i["trainee"] as { deletedAt: unknown }).deletedAt === where.trainee.deletedAt),
        ),
    },
    emailOutbox: {
      findMany: async ({ where }: { where: { jobId: { contains: string }; statut?: string } }) =>
        base.outbox
          .filter(
            (l) =>
              (l["jobId"] as string).includes(where.jobId.contains) &&
              (where.statut === undefined || l["statut"] === where.statut),
          )
          .reverse(), // les plus récentes d'abord
      updateMany: async ({ where, data }: { where: Objet; data: Objet }) => {
        if (base.valideEntreTemps) {
          const v = base.outbox.find((x) => x["id"] === where["id"]);
          if (v) v["statut"] = "approuve";
        }
        const l = base.outbox.find(
          (x) => x["id"] === where["id"] && x["statut"] === where["statut"],
        );
        if (l) Object.assign(l, data);
        return { count: l ? 1 : 0 };
      },
    },
    $transaction: async (travail: (tx: unknown) => Promise<unknown>) => {
      const tenus: string[] = [];
      const tx = {
        $queryRaw: async (_s: TemplateStringsArray, cle: string) => {
          if (base.verrous.has(cle)) return [{ acquis: false }];
          base.verrous.add(cle);
          tenus.push(cle);
          return [{ acquis: true }];
        },
      };
      try {
        return await travail(tx);
      } finally {
        for (const c of tenus) base.verrous.delete(c);
      }
    },
  };
  return { prisma };
});

vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => {
    if (base.lectureSeule) throw new Error("forbidden: lecture seule");
    return { userId: "u1", role: "admin" };
  },
  logQualiopiActivity: async (trace: Record<string, unknown>) => {
    base.traces.push(trace);
  },
}));

// La file : la règle d'automatisation est « auto » — sans `exigerValidation`, l'e-mail partirait.
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: async (
    template: string,
    to: string,
    _locale: string,
    payload: Objet,
    options: Objet,
  ) => {
    base.options.push({ ...options, to });
    if (
      (options["entityType"] === "Enrollment" &&
        base.inscriptions.find((i) => i["id"] === options["entityId"])?.["estTestInterne"] ===
          true &&
        !base.listeBlanche.has(to)) === true
    ) {
      return { enqueued: false, essaiBloque: true };
    }
    if (base.rebonds.has(to)) return { enqueued: false, retenu: "rebond_dur" };
    if (options["exigerValidation"] !== true) return { enqueued: true };
    base.outbox.push({
      id: `o${base.outbox.length + 1}`,
      template,
      recipient: to,
      jobId: options["jobId"],
      payload: JSON.parse(JSON.stringify(payload)),
      statut: "a_valider",
      effaceLe: null,
    });
    return { enqueued: false, garePourValidation: true };
  },
}));

import { prevenirInscritsAction } from "@/server/actions/qualiopi/session-prevenir-inscrits";
import { lireAnnonce } from "@/server/qualiopi/sessions/lecture-annonce";
import { RELECTURES_AU_DEPART } from "@/server/email/relecture-au-depart";
import { hashEmailForLookup } from "@/lib/security/email-hash";

const session = (over: Objet = {}): Objet => ({
  statut: "planifiee",
  dateDebut: new Date("2099-11-10T08:00:00Z"),
  dateFin: new Date("2099-11-11T16:00:00Z"),
  jours: [],
  lieuType: "nos_locaux",
  lieuIntitule: "Salle des Lilas",
  lieuAdresse: null,
  lieuCodePostal: null,
  lieuVille: null,
  lieuSalle: null,
  lieuVisioUrl: null,
  formateurPrincipalId: "f1",
  titreSession: "Atelier",
  estTestInterne: false,
  interEntreprises: true,
  clientId: null,
  sessionReporteeId: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  formation: { dureeHeures: 14 },
  ...over,
});

const inscrit = (id: string, prenom: string, clientId: string, over: Objet = {}): Objet => ({
  id,
  sessionId: S1,
  statut: "planifiee",
  clientId,
  estTestInterne: false,
  createdAt: new Date("2026-02-01T00:00:00Z"),
  trainee: {
    prenom,
    nom: "Exemple",
    email: `${prenom.toLowerCase()}@exemple.fr`,
    deletedAt: null,
  },
  ...over,
});

const client = (id: string): Objet => ({
  id,
  contactEmail: `rh@${id}.fr`,
  contactCivilite: null,
  contactPrenom: null,
  contactNomFamille: null,
});

/** La session née d'un report : créée APRÈS les inscriptions, qui y sont déplacées. */
const reportee = { sessionReporteeId: S0, createdAt: new Date("2026-02-15T00:00:00Z") };

/** Une entrée du journal, postérieure aux inscriptions sauf mention contraire. */
const noter = (action: string, changes: unknown, createdAt = "2026-03-01T00:00:00Z") =>
  base.journal.push({ targetId: S1, action, changes, createdAt: new Date(createdAt) });

/** Le journal d'un changement de dates : la session est aux nouvelles, `avant` les anciennes. */
function datesChangees(debut = "2099-11-03", fin = "2099-11-04") {
  noter("qualiopi.session.dates.set", {
    avant: { dateDebut: `${debut}T08:00:00Z`, dateFin: `${fin}T16:00:00Z` },
  });
}

const cliquer = () => prevenirInscritsAction({ sessionId: S1 });
const bilan = async () => {
  const r = await cliquer();
  if ("error" in r) throw new Error(r.error);
  return r.data;
};
const charges = () => base.outbox.map((l) => l["payload"] as Objet);

beforeEach(() => {
  base.sessions = new Map([[S1, session()]]);
  base.inscriptions = [inscrit("i1", "Alix", "a"), inscrit("i2", "Bo", "b")];
  base.clients = [client("a"), client("b")];
  base.journal = [];
  base.outbox = [];
  base.options = [];
  base.verrous.clear();
  base.rebonds.clear();
  base.listeBlanche.clear();
  base.lectureSeule = false;
  base.effacements.clear();
  base.panneEffacement = false;
  base.logs = [];
  base.traces = [];
  base.valideEntreTemps = false;
});

describe("prévenir les inscrits", () => {
  it("1. changer, reporter ou annuler sans clic : aucune ligne (seul le bouton émet)", () => {
    for (const f of ["sessions", "session-jours", "sessions-recurrentes", "trainers"]) {
      const source = readFileSync(`src/server/actions/qualiopi/${f}.ts`, "utf8");
      expect(source).not.toMatch(/session-changement|prevenirInscrits|session-prevenir/);
    }
    datesChangees();
    expect(base.outbox).toHaveLength(0);
  });

  it("2. un clic : une ligne garée par personne, même avec une règle « auto »", async () => {
    datesChangees();
    expect(await bilan()).toEqual({
      prepares: 4,
      dejaPrepares: 0,
      sansAdresse: 0,
      retenus: 0,
      echecs: 0,
    });
    expect(base.outbox.map((l) => l["statut"])).toEqual(Array(4).fill("a_valider"));
    expect(base.options.every((o) => o["exigerValidation"] === true)).toBe(true);
    expect(base.options.map((o) => o["entityType"])).toEqual([
      "Enrollment",
      "Enrollment",
      "TrainingSession",
      "TrainingSession",
    ]);
    expect(charges()[0]).toMatchObject({
      cas: "modification",
      changements: ["dates"],
      ancienneDateDebut: "03/11/2099",
      dateDebut: "10/11/2099",
    });
  });

  it("3. second clic, et deux clics simultanés : aucun doublon", async () => {
    datesChangees();
    const [x, y] = await Promise.all([cliquer(), cliquer()]);
    expect([x, y].filter((r) => "error" in r)).toHaveLength(1);
    expect(base.outbox).toHaveLength(4);
    expect(await bilan()).toMatchObject({ prepares: 0, dejaPrepares: 4 });
    expect(base.outbox).toHaveLength(4);
    // Une ligne refusée par le fondateur peut être préparée de nouveau.
    base.outbox[0]!["statut"] = "refuse";
    expect(await bilan()).toMatchObject({ prepares: 1, dejaPrepares: 3 });
  });

  it("3 bis. un retour à un état annoncé autrefois se redit", async () => {
    datesChangees();
    const envoyer = () => base.outbox.forEach((l) => (l["statut"] = "envoye"));
    await bilan();
    envoyer();
    expect(await cliquer()).toHaveProperty("error");
    base.sessions.set(S1, session({ lieuIntitule: "Salle des Roses" }));
    expect((await bilan()).prepares).toBe(4);
    envoyer();
    base.sessions.set(S1, session());
    expect((await bilan()).prepares).toBe(4);
    envoyer();
    base.sessions.set(S1, session({ lieuIntitule: "Salle des Roses" }));
    expect((await bilan()).prepares).toBe(4);
  });

  it("4. les trois cas ne se mélangent pas, et un aller-retour ne donne rien", async () => {
    datesChangees("2099-11-10", "2099-11-11");
    expect(await cliquer()).toMatchObject({ error: expect.stringContaining("Rien n'a changé") });

    base.sessions.set(S1, session({ statut: "annulee" }));
    await bilan();
    expect(charges().every((c) => c["cas"] === "annulation")).toBe(true);
    expect(charges()[0]!["changements"]).toEqual([]);

    // Première affectation d'un formateur : pas un changement.
    base.outbox = [];
    base.journal = [];
    base.sessions.set(S1, session());
    base.journal.push({
      targetId: S1,
      action: "qualiopi.session.assign_formateur",
      changes: { formateurPrincipalId: "f1" },
    });
    expect(await cliquer()).toHaveProperty("error");

    base.journal.unshift({
      targetId: S1,
      action: "qualiopi.session.create",
      changes: { formateurPrincipalId: "f0" },
    });
    await bilan();
    expect(charges()[0]).toMatchObject({ cas: "modification", changements: ["formateur"] });

    base.sessions.set(S1, session({ statut: "realisee" }));
    expect(await cliquer()).toMatchObject({ error: expect.stringContaining("terminée") });
  });

  it("5. report : destinataires de la nouvelle session, anciennes dates correctes", async () => {
    base.sessions.set(S1, session(reportee));
    base.sessions.set(
      S0,
      session({
        statut: "reportee",
        dateDebut: new Date("2099-09-01T08:00:00Z"),
        dateFin: new Date("2099-09-02T16:00:00Z"),
      }),
    );
    expect((await bilan()).prepares).toBe(4);
    expect(charges()[0]).toMatchObject({
      cas: "report",
      sessionId: S1,
      ancienneDateDebut: "01/09/2099",
      ancienneDateFin: "02/09/2099",
      dateDebut: "10/11/2099",
    });
    const depuisAncienne = await prevenirInscritsAction({ sessionId: S0 });
    expect(depuisAncienne).toMatchObject({ error: expect.stringContaining("nouvelle session") });
  });

  it("6. l'entreprise A ne reçoit aucun nom de l'entreprise B", async () => {
    datesChangees();
    await bilan();
    const deA = base.outbox.find((l) => l["recipient"] === "rh@a.fr")!;
    expect((deA["payload"] as Objet)["stagiaires"]).toEqual(["Alix Exemple"]);
    expect(JSON.stringify(deA)).not.toContain("Bo Exemple");
  });

  it("7. session modifiée après la préparation : retenu au départ, puis refusé sans suppression", async () => {
    datesChangees();
    await bilan();
    const relire = (l: Objet) =>
      RELECTURES_AU_DEPART.get(l["template"] as string)!({
        template: l["template"],
        to: l["recipient"],
        payload: l["payload"],
      } as never);
    for (const l of base.outbox) expect(await relire(l)).toBeNull();

    base.sessions.set(S1, session({ lieuIntitule: "Salle des Roses" }));
    for (const l of base.outbox) {
      expect(await relire(l)).toBe("la session a changé depuis la préparation");
    }
    expect(await bilan()).toMatchObject({ prepares: 4 });
    expect(base.outbox).toHaveLength(8);
    expect(base.outbox.slice(0, 4).map((l) => l["statut"])).toEqual(Array(4).fill("refuse"));
    expect(base.outbox.slice(0, 4).every((l) => typeof l["refuseMotif"] === "string")).toBe(true);
  });

  it("8. une inscription sortie est exclue", async () => {
    datesChangees();
    base.inscriptions[1]!["statut"] = "abandon";
    expect((await bilan()).prepares).toBe(2);
    expect(base.outbox.map((l) => l["recipient"])).toEqual(["alix@exemple.fr", "rh@a.fr"]);
  });

  it("9. rebond dur : compté « retenu » ; sans adresse : compté à part", async () => {
    datesChangees();
    base.rebonds.add("alix@exemple.fr");
    base.clients[1]!["contactEmail"] = null;
    expect(await bilan()).toMatchObject({ prepares: 2, retenus: 1, sansAdresse: 1, echecs: 0 });
  });

  it("10. ni motif saisi ni lien de visio dans la charge", async () => {
    base.sessions.set(S1, session({ lieuVisioUrl: "https://zoom.example/j/42" }));
    datesChangees();
    base.journal[0]!.changes = {
      ...(base.journal[0]!.changes as Objet),
      motif: "MOTIF-SECRET",
      requalification: { motif: "MOTIF-SECRET" },
    };
    await bilan();
    const tout = JSON.stringify(charges());
    expect(tout).not.toContain("MOTIF-SECRET");
    expect(tout).not.toContain("zoom.example");
  });

  it("11. session d'essai : la liste blanche est respectée", async () => {
    datesChangees();
    base.inscriptions = [inscrit("i1", "Alix", "a", { estTestInterne: true })];
    expect(await bilan()).toMatchObject({ prepares: 0, retenus: 2 });
    // La ligne de l'entreprise d'une inscription d'essai isolée est jugée sur cette inscription.
    expect(base.options.map((o) => [o["entityType"], o["entityId"]])).toEqual([
      ["Enrollment", "i1"],
      ["Enrollment", "i1"],
    ]);
  });

  it("12. droits en lecture seule : refus, rien n'est préparé", async () => {
    datesChangees();
    base.lectureSeule = true;
    await expect(cliquer()).rejects.toThrow("forbidden");
    expect(base.outbox).toHaveLength(0);
  });
});

const envoyer = (sauf: string[] = []) =>
  base.outbox.forEach((l) => {
    if (l["statut"] === "a_valider" && !sauf.includes(l["recipient"] as string)) {
      l["statut"] = "envoye";
    }
  });
const enAttente = () => base.outbox.filter((l) => l["statut"] === "a_valider");
const pour = (adresse: string) =>
  enAttente().find((l) => l["recipient"] === adresse)?.["payload"] as Objet | undefined;
const salle = (nom: string, over: Objet = {}) => {
  noter("qualiopi.session.lieu.set", {
    avant: { lieuType: "nos_locaux", lieuIntitule: "Salle des Lilas" },
  });
  base.sessions.set(S1, session({ lieuIntitule: nom, ...over }));
};
const relireLigne = (l: Objet) =>
  RELECTURES_AU_DEPART.get(l["template"] as string)!({
    template: l["template"],
    to: l["recipient"],
    payload: l["payload"],
  } as never);

/** Deux stagiaires de la même entreprise « a ». */
const memeEntreprise = () => {
  base.inscriptions = [inscrit("i1", "Alix", "a"), inscrit("i2", "Bo", "a")];
};
const effacer = (adresse: string) => base.effacements.add(hashEmailForLookup(adresse)!);

describe("demande d'effacement", () => {
  it("la personne n'est ni nommée ni comptée, et l'entreprise reste prévenue", async () => {
    memeEntreprise();
    datesChangees();
    effacer("bo@exemple.fr");
    expect(await bilan()).toMatchObject({ prepares: 2, retenus: 1 });
    expect(JSON.stringify(base.outbox)).not.toContain("Bo Exemple");
    expect(pour("rh@a.fr")).toMatchObject({ stagiaires: ["Alix Exemple"], inscriptions: ["i1"] });
    expect(await relireLigne(base.outbox.find((l) => l["recipient"] === "rh@a.fr")!)).toBeNull();
  });

  it("entreprise sans autre stagiaire : aucun e-mail ; une ligne déjà préparée est refusée", async () => {
    datesChangees();
    await bilan();
    effacer("bo@exemple.fr");
    await bilan();
    expect(enAttente().map((l) => l["recipient"])).toEqual(["alix@exemple.fr", "rh@a.fr"]);
  });

  it("une panne de lecture fait échouer la préparation", async () => {
    datesChangees();
    base.panneEffacement = true;
    expect(await cliquer()).toMatchObject({ error: expect.stringContaining("échoué") });
    expect(base.outbox).toHaveLength(0);
  });
});

describe("le net se calcule par destinataire", () => {
  it.each([
    ["dates", () => datesChangees(), () => {}],
    [
      "report",
      () => {
        base.sessions.set(S1, session(reportee));
        base.sessions.set(
          S0,
          session({ statut: "reportee", dateDebut: new Date("2099-09-01T08:00:00Z") }),
        );
      },
      () => {},
    ],
  ])("envoi partiel (%s) puis lieu : le retardataire apprend tout", async (_n, preparer) => {
    preparer();
    await bilan();
    const cas = pour("bo@exemple.fr")!["cas"];
    envoyer(["bo@exemple.fr"]);
    salle("Salle des Roses", cas === "report" ? reportee : {});
    await bilan();
    expect(pour("alix@exemple.fr")).toMatchObject({ changements: ["lieu"] });
    if (cas === "report") expect(pour("bo@exemple.fr")).toMatchObject({ cas: "report" });
    else expect(pour("bo@exemple.fr")).toMatchObject({ changements: ["dates", "lieu"] });
  });

  it.each(["cancelled", "failed", "bounced"])(
    "un e-mail « %s » au départ n'est pas reçu : il se prépare de nouveau, pour lui seul",
    async (status) => {
      datesChangees();
      await bilan();
      envoyer();
      const perdue = base.outbox.find((l) => l["recipient"] === "bo@exemple.fr")!;
      base.logs.push({ jobId: `outbox-${perdue["id"] as string}`, status });
      expect(await bilan()).toMatchObject({ prepares: 1 });
      expect(enAttente().map((l) => l["recipient"])).toEqual(["bo@exemple.fr"]);
    },
  );

  it("un changement antérieur à l'inscription n'est pas annoncé à la personne", async () => {
    noter(
      "qualiopi.session.dates.set",
      { avant: { dateDebut: "2099-11-03T08:00:00Z", dateFin: "2099-11-04T16:00:00Z" } },
      "2026-01-15T00:00:00Z",
    );
    expect(await cliquer()).toMatchObject({ error: expect.stringContaining("inscription") });
  });
});

describe("horaires et journées", () => {
  const jour = (date: string, heureDebut = "09:00", heureFin = "17:00") => ({
    date: new Date(`${date}T00:00:00Z`),
    heureDebut,
    heureFin,
    trainerId: null,
  });
  const saisie = (dates: string[], createdAt?: string) =>
    noter("qualiopi.session.jours.save", { dates }, createdAt);

  it("une heure de début changée, même jour, avant comme après une annonce", async () => {
    noter("qualiopi.session.dates.set", {
      avant: { dateDebut: "2099-11-10T13:00:00Z", dateFin: "2099-11-11T16:00:00Z" },
    });
    expect((await bilan()).prepares).toBe(4);
    envoyer();
    base.sessions.set(S1, session({ dateDebut: new Date("2099-11-10T10:00:00Z") }));
    expect((await bilan()).prepares).toBe(4);
    expect(pour("alix@exemple.fr")).toMatchObject({ changements: ["dates"] });
  });

  it("première saisie : une journée déplacée est annoncée", async () => {
    // 2099-11-10 est un mardi : les journées proposées sont le 10 et le 11.
    base.sessions.set(S1, session({ jours: [jour("2099-11-10"), jour("2099-11-13")] }));
    saisie(["2099-11-10", "2099-11-13"]);
    await bilan();
    expect(pour("alix@exemple.fr")).toMatchObject({ changements: ["dates"] });
    envoyer();
    base.sessions.set(S1, session({ jours: [jour("2099-11-10"), jour("2099-11-12")] }));
    await bilan();
    expect(pour("alix@exemple.fr")).toMatchObject({ changements: ["dates"] });
  });

  it("première saisie : seuls les horaires changent", async () => {
    base.sessions.set(
      S1,
      session({ jours: [jour("2099-11-10", "13:00"), jour("2099-11-11", "13:00")] }),
    );
    saisie(["2099-11-10", "2099-11-11"]);
    expect((await bilan()).prepares).toBe(4);
  });

  it("origine inconnue : préparation permise, et signalée comme incertaine", async () => {
    base.sessions.set(S1, session({ jours: [jour("2099-11-10", "13:00")] }));
    saisie(["2099-11-10"], "2026-01-10T00:00:00Z");
    saisie(["2099-11-10"]);
    const lu = await lireAnnonce(S1, new Date());
    expect(lu?.refus).toBeNull();
    expect(lu?.stagiaires[0]?.verdict).toMatchObject({ incertain: true, changements: ["dates"] });
  });

  it("journées changées après une annonce", async () => {
    datesChangees();
    await bilan();
    envoyer();
    base.sessions.set(S1, session({ jours: [jour("2099-11-10")] }));
    expect((await bilan()).prepares).toBe(4);
  });
});

describe("formateur, lieu, report, annulation", () => {
  it("inscrite directement à la nouvelle session : on ne lui parle pas de l'ancienne", async () => {
    base.sessions.set(S1, session({ sessionReporteeId: S0 }));
    base.sessions.set(S0, session({ statut: "reportee" }));
    expect(await cliquer()).toHaveProperty("error");
  });

  it("affecté par la liste de choix puis remplacé : le remplacement est annoncé", async () => {
    noter("qualiopi.mission.rang_suivant", { trainerId: "f0" }, "2026-01-10T00:00:00Z");
    noter("qualiopi.session.assign_formateur", { formateurPrincipalId: "f1" });
    await bilan();
    expect(pour("alix@exemple.fr")).toMatchObject({ changements: ["formateur"] });
  });

  it("retiré et annoncé, puis remplaçant nommé : son nom est donné", async () => {
    noter("qualiopi.session.create", { formateurPrincipalId: "f1" }, "2026-01-10T00:00:00Z");
    base.sessions.set(S1, session({ formateurPrincipalId: null }));
    await bilan();
    envoyer();
    base.sessions.set(S1, session({ formateurPrincipalId: "f2" }));
    await bilan();
    expect(pour("alix@exemple.fr")).toMatchObject({
      changements: ["formateur"],
      formateurNom: "Camille Roux",
    });
  });

  it("lieu saisi pour la première fois : rien avant toute annonce, annoncé après", async () => {
    noter("qualiopi.session.lieu.set", { avant: {} });
    expect(await cliquer()).toHaveProperty("error");
    base.journal = [];
    base.sessions.set(S1, session(reportee));
    base.sessions.set(S0, session({ statut: "reportee", lieuType: null, lieuIntitule: null }));
    const lu = await lireAnnonce(S1, new Date());
    expect(lu?.stagiaires[0]?.verdict).toMatchObject({ nonCitesAuReport: ["lieu"] });
    await bilan();
    envoyer();
    await bilan();
    expect(pour("alix@exemple.fr")).toMatchObject({ changements: ["lieu"] });
  });

  it("report : ce que l'e-mail ne cite pas se dit au clic suivant", async () => {
    base.sessions.set(S1, session(reportee));
    base.sessions.set(S0, session({ statut: "reportee", formateurPrincipalId: "f0" }));
    await bilan();
    envoyer();
    await bilan();
    expect(pour("alix@exemple.fr")).toMatchObject({ changements: ["formateur"] });
  });

  it("une annulation ne s'annonce qu'une fois, une session passée jamais", async () => {
    base.sessions.set(S1, session({ statut: "annulee" }));
    await bilan();
    envoyer();
    expect(await cliquer()).toMatchObject({ error: expect.stringContaining("dernière annonce") });
    base.sessions.set(S1, session({ dateFin: new Date("2020-01-01T00:00:00Z") }));
    expect(await cliquer()).toMatchObject({ error: expect.stringContaining("terminée") });
  });
});

describe("lignes déjà préparées", () => {
  it("adresse ou nom corrigé : l'ancienne ligne est refusée, une nouvelle préparée", async () => {
    datesChangees();
    await bilan();
    (base.inscriptions[0]!["trainee"] as Objet)["email"] = "alix2@exemple.fr";
    (base.inscriptions[1]!["trainee"] as Objet)["prenom"] = "Bob";
    // Alix (adresse) et son entreprise inchangée ; Bob (prénom) et son entreprise (nom cité).
    expect(await bilan()).toMatchObject({ prepares: 3, dejaPrepares: 1 });
    expect(enAttente()).toHaveLength(4);
  });

  it("liste de participants changée : la ligne de l'entreprise est refaite", async () => {
    datesChangees();
    await bilan();
    base.inscriptions.push(inscrit("i3", "Cam", "a"));
    expect(await bilan()).toMatchObject({ prepares: 2 });
    expect(enAttente().filter((l) => l["recipient"] === "rh@a.fr")).toHaveLength(1);
  });

  it("inscription sortie ou stagiaire supprimé : ses lignes sont refusées et tracées", async () => {
    datesChangees();
    await bilan();
    base.inscriptions[0]!["statut"] = "abandon";
    (base.inscriptions[1]!["trainee"] as Objet)["deletedAt"] = new Date();
    base.traces = [];
    expect(await cliquer()).toMatchObject({ error: "Aucune personne inscrite à prévenir." });
    expect(enAttente()).toHaveLength(0);
    expect(base.traces).toMatchObject([{ changes: { refuses: 4 } }]);
  });

  it("validée pendant la préparation : comptée « déjà préparée », pas de doublon", async () => {
    datesChangees();
    await bilan();
    base.inscriptions.push(inscrit("i3", "Cam", "a"));
    base.valideEntreTemps = true;
    expect(await bilan()).toMatchObject({ prepares: 1, dejaPrepares: 4 });
    expect(base.traces.at(-1)?.["changes"]).not.toHaveProperty("refuses");
  });

  it("au-delà du budget de temps, le reste est compté en échec", async () => {
    datesChangees();
    let t = 0;
    const horloge = vi.spyOn(Date, "now").mockImplementation(() => (t += 30_000));
    try {
      expect(await bilan()).toMatchObject({ prepares: 1, echecs: 3 });
    } finally {
      horloge.mockRestore();
    }
  });
});

describe("un seul émetteur", () => {
  it("l'action n'est appelée que par le bouton de la fiche session", () => {
    const appelants = readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !/\.spec\.|__tests__/.test(f))
      .filter((f) => readFileSync(join("src", f), "utf8").includes("prevenirInscritsAction"));
    expect(appelants.sort()).toEqual([
      "components/admin/qualiopi/PrevenirInscritsBouton.tsx",
      "server/actions/qualiopi/session-prevenir-inscrits.ts",
    ]);
  });
});
