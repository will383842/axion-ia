/**
 * L5f (b) — la copie de convocation, UNE par entreprise.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

interface LigneCorbeille {
  template: string;
  jobId: string;
  payload: unknown;
  createdAt: Date;
  effaceLe: Date | null;
  statut: string;
  id?: string;
  refuseMotif?: string | null;
}

const enrollmentFindMany = vi.fn();
const activityFindMany = vi.fn();
const clientFindUnique = vi.fn();
const documentFindUnique = vi.fn();
const outboxFindMany = vi.fn();
const enqueueEmail = vi.fn();
const sessionFindMany = vi.fn();
const settingFindUnique = vi.fn();
const outboxUpdateMany = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    enrollment: { findMany: (a: unknown) => enrollmentFindMany(a) },
    activityLog: { findMany: (a: unknown) => activityFindMany(a) },
    client: { findUnique: (a: unknown) => clientFindUnique(a) },
    documentGenere: { findUnique: (a: unknown) => documentFindUnique(a) },
    emailOutbox: {
      findMany: (a: unknown) => outboxFindMany(a),
      updateMany: (a: unknown) => outboxUpdateMany(a),
    },
    trainingSession: { findMany: (a: unknown) => sessionFindMany(a) },
    setting: { findUnique: (a: unknown) => settingFindUnique(a) },
  },
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: (...a: unknown[]) => enqueueEmail(...a),
}));

import {
  enumererNoms,
  MOTIF_COPIE_PERIMEE,
  preparerCopiesConvocationEntreprise,
  STAGIAIRES_PAR_COPIE,
} from "./copies-convocation-entreprise";

const MAINTENANT = new Date("2026-11-05T08:00:00Z");
const CONVOQUEE = new Date("2026-11-05T07:00:00Z");

let corbeille: LigneCorbeille[] = [];

function inscrit(
  id: string,
  prenom: string,
  over: { client?: string | null; inter?: boolean; essai?: boolean; convoquee?: Date } = {},
) {
  return {
    id,
    estTestInterne: over.essai ?? false,
    clientId: over.client === undefined ? "c-a" : over.client,
    convocationEnvoyeeAt: over.convoquee ?? CONVOQUEE,
    trainee: { prenom, nom: "Test" },
    session: {
      id: "s1",
      estTestInterne: false,
      interEntreprises: over.inter ?? false,
      clientId: "c-a",
      numero: "AXI-SESS-2026-001",
      titreSession: "IA au quotidien",
      dateDebut: new Date("2026-11-10T08:00:00Z"),
      dateFin: new Date("2026-11-11T16:00:00Z"),
      modalite: "presentiel",
      lieuType: null,
      lieuIntitule: null,
      lieuAdresse: null,
      lieuCodePostal: null,
      lieuVille: null,
      lieuSalle: null,
      lieuVisioUrl: null,
    },
  };
}

/** Les pièces encore joignables, lues par identifiant. */
let registre: { id: string; type: string; numero: string; createdAt: Date }[] = [];
const piece = (id: string, type: string, numero: string) => ({
  id,
  type,
  numero,
  createdAt: CONVOQUEE,
});

/** Une trace d'envoi qui désigne ces pièces. */
const trace = (targetId: string, ids: string[], createdAt = CONVOQUEE) => ({
  targetId,
  createdAt,
  changes: { documents: ids.map((id) => ({ id })) },
});

/** L'état réel des inscriptions, relu par le retrait des copies périmées. */
let etat = new Map<string, Record<string, unknown>>();

function changer(
  id: string,
  over: { statut?: string; clientId?: string; session?: Record<string, unknown> },
) {
  const i = etat.get(id)!;
  etat.set(id, {
    ...i,
    ...over,
    session: { ...(i["session"] as object), ...(over.session ?? {}) },
  });
}

function poser(inscrits: ReturnType<typeof inscrit>[]) {
  for (const i of inscrits) {
    const trainee = { ...i.trainee, deletedAt: null };
    etat.set(i.id, { ...i, trainee, statut: "inscrit" });
  }
  enrollmentFindMany.mockImplementation(async (a: { where: { id?: { in: string[] } } }) =>
    a.where.id
      ? [...etat.values()].filter((i) => a.where.id!.in.includes(i["id"] as string))
      : inscrits,
  );
  activityFindMany.mockResolvedValue(
    inscrits.map((i) => ({
      targetId: i.id,
      createdAt: i.convocationEnvoyeeAt,
      changes: { documents: [{ id: `conv-${i.id}` }, { id: "prog" }, { id: "ri" }] },
    })),
  );
  registre = [
    ...inscrits.map((i) => piece(`conv-${i.id}`, "convocation", `DOC-${i.id}`)),
    piece("prog", "programme", "DOC-PROG"),
  ];
}

type Appel = [
  string,
  string,
  string,
  Record<string, unknown>,
  {
    jobId: string;
    entityType: string;
    entityId: string;
    exigerValidation: boolean;
    attachments: { filename: string }[];
  },
];
const appels = () => enqueueEmail.mock.calls as unknown as Appel[];

beforeEach(() => {
  vi.clearAllMocks();
  corbeille = [];
  etat = new Map();
  registre = [];
  documentFindUnique.mockImplementation(
    async (a: { where: { id: string } }) => registre.find((p) => p.id === a.where.id) ?? null,
  );
  sessionFindMany.mockResolvedValue([{ id: "s1" }]);
  settingFindUnique.mockResolvedValue(null);
  outboxUpdateMany.mockImplementation(
    async (a: { where: { id: string; statut: string }; data: Partial<LigneCorbeille> }) => {
      const l = corbeille.find((x) => x.id === a.where.id && x.statut === a.where.statut);
      if (l) Object.assign(l, a.data);
      return { count: l ? 1 : 0 };
    },
  );
  clientFindUnique.mockImplementation(async (a: { where: { id: string } }) => ({
    contactEmail: `rh@${a.where.id}.fr`,
  }));
  outboxFindMany.mockImplementation(
    async (a: {
      where: {
        OR?: { jobId: { startsWith: string } }[];
        jobId?: { startsWith: string };
        statut?: string;
        effaceLe?: null;
      };
    }) =>
      corbeille
        .filter((l) =>
          a.where.OR
            ? a.where.OR.some((o) => l.jobId.startsWith(o.jobId.startsWith))
            : l.jobId.startsWith(a.where.jobId!.startsWith) &&
              l.statut === a.where.statut &&
              l.effaceLe === a.where.effaceLe,
        )
        .map((l) => ({ ...l })),
  );
  enqueueEmail.mockImplementation(async (...a: unknown[]) => {
    const [template, , , payload, options] = a as Appel;
    corbeille.push({
      id: `l${corbeille.length + 1}`,
      template,
      jobId: options.jobId,
      payload,
      createdAt: MAINTENANT,
      effaceLe: null,
      statut: "a_valider",
    });
    return { enqueued: false, garePourValidation: true };
  });
});

describe("une copie par entreprise", () => {
  it("trois stagiaires : un e-mail garé, trois noms, chaque convocation et le programme une fois", async () => {
    poser([inscrit("e1", "Ana"), inscrit("e2", "Bo"), inscrit("e3", "Cy")]);

    expect(await preparerCopiesConvocationEntreprise(MAINTENANT)).toEqual({
      prepares: 1,
      erreurs: 0,
    });

    expect(appels()).toHaveLength(1);
    const [template, to, , payload, options] = appels()[0]!;
    expect(template).toBe("qualiopi-convocation");
    expect(to).toBe("rh@c-a.fr");
    expect(payload["stagiairePrenomNom"]).toBe("Ana Test, Bo Test et Cy Test");
    expect(payload["inscriptions"]).toEqual(["e1", "e2", "e3"]);
    expect(options.exigerValidation).toBe(true);
    expect(options.entityType).toBe("TrainingSession");
    expect(options.entityId).toBe("s1");
    expect(options.jobId).toMatch(/^qualiopi-convocation-copie-groupe-s1-c-a-[0-9a-f]{12}$/);
    expect(options.attachments.map((p) => p.filename)).toEqual([
      "DOC-e1 - Convocation.pdf",
      "DOC-e2 - Convocation.pdf",
      "DOC-e3 - Convocation.pdf",
      "DOC-PROG - Programme de formation.pdf",
    ]);
  });

  it("ni lien personnel, ni aménagement, ni lien de visio", async () => {
    poser([inscrit("e1", "Ana")]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    const payload = appels()[0]![3];
    expect(payload["copieEntreprise"]).toBe(true);
    for (const cle of [
      "lienPortail",
      "numeroAcces",
      "amenagements",
      "adaptations",
      "consignes",
      "lienVisio",
    ]) {
      expect(payload).not.toHaveProperty(cle);
    }
    expect(payload["piecesJointes"]).toEqual(["convocation", "programme de formation"]);
  });

  it("deux employeurs : deux e-mails, aucun nom croisé", async () => {
    poser([inscrit("e1", "Ana", { inter: true }), inscrit("e2", "Bo", { client: "c-b" })]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels().map((a) => [a[1], a[3]["stagiairePrenomNom"]])).toEqual([
      ["rh@c-a.fr", "Ana Test"],
      ["rh@c-b.fr", "Bo Test"],
    ]);
    expect(appels().map((a) => a[4].attachments.map((p) => p.filename))).toEqual([
      ["DOC-e1 - Convocation.pdf", "DOC-PROG - Programme de formation.pdf"],
      ["DOC-e2 - Convocation.pdf", "DOC-PROG - Programme de formation.pdf"],
    ]);
  });

  it("inter sans employeur : personne n'est prévenu ; intra : repli sur le client de la session", async () => {
    poser([inscrit("e1", "Ana", { inter: true, client: null })]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(enqueueEmail).not.toHaveBeenCalled();

    poser([inscrit("e2", "Bo", { client: null })]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels()[0]![1]).toBe("rh@c-a.fr");
  });

  it("au-delà de 15 stagiaires : un second e-mail", async () => {
    poser(Array.from({ length: STAGIAIRES_PAR_COPIE + 1 }, (_, n) => inscrit(`e${n}`, `P${n}`)));
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels().map((a) => (a[3]["inscriptions"] as string[]).length)).toEqual([15, 1]);
  });
});

describe("déjà couvert", () => {
  it("retardataire : un second e-mail avec lui seul", async () => {
    poser([inscrit("e1", "Ana")]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    poser([inscrit("e1", "Ana"), inscrit("e2", "Bo")]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels()).toHaveLength(2);
    expect(appels()[1]![3]["stagiairePrenomNom"]).toBe("Bo Test");
  });

  it("ligne refusée par le fondateur : non recréée", async () => {
    poser([inscrit("e1", "Ana")]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    corbeille[0]!.statut = "refuse";
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels()).toHaveLength(1);
  });

  it("ancienne copie par inscription déjà garée : pas de doublon", async () => {
    corbeille.push({
      template: "qualiopi-convocation",
      jobId: "qualiopi-convocation-copie-e1-20261110",
      payload: {},
      createdAt: CONVOQUEE,
      effaceLe: null,
      statut: "envoye",
    });
    poser([inscrit("e1", "Ana")]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(enqueueEmail).not.toHaveBeenCalled();
  });

  it("convoqué de nouveau après la copie (report) : une nouvelle copie", async () => {
    poser([inscrit("e1", "Ana")]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    poser([inscrit("e1", "Ana", { convoquee: new Date("2026-11-06T07:00:00Z") })]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels()).toHaveLength(2);
    expect(appels()[1]![4].jobId).not.toBe(appels()[0]![4].jobId);
  });

  it("charge neutralisée ou lecture en échec : rien pour cette entreprise, les autres passent", async () => {
    corbeille.push({
      template: "qualiopi-convocation",
      jobId: "qualiopi-convocation-copie-groupe-s1-c-a-000000000000",
      payload: {},
      createdAt: CONVOQUEE,
      effaceLe: null,
      statut: "envoye",
    });
    poser([inscrit("e1", "Ana"), inscrit("e2", "Bo", { client: "c-b" })]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels().map((a) => a[1])).toEqual(["rh@c-b.fr"]);

    enqueueEmail.mockClear();
    corbeille = [];
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // La 1re lecture est celle du retrait ; la 2e, la couverture de la 1re entreprise.
    outboxFindMany.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("base muette"));
    expect(await preparerCopiesConvocationEntreprise(MAINTENANT)).toEqual({
      prepares: 1,
      erreurs: 1,
    });
    expect(appels().map((a) => a[1])).toEqual(["rh@c-b.fr"]);
    erreur.mockRestore();
  });
});

describe("copie en attente devenue fausse", () => {
  async function garerDeux() {
    poser([inscrit("e1", "Ana", { inter: true }), inscrit("e2", "Bo", { inter: true })]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    enqueueEmail.mockClear();
  }

  function attendreRetrait(noms: string) {
    expect(corbeille[0]).toMatchObject({ statut: "refuse", refuseMotif: MOTIF_COPIE_PERIMEE });
    expect(appels().find((a) => a[1] === "rh@c-a.fr")![3]["stagiairePrenomNom"]).toBe(noms);
  }

  it("changement d'employeur : retirée, chacun reçoit une copie juste au même passage", async () => {
    await garerDeux();
    poser([inscrit("e1", "Ana", { inter: true }), inscrit("e2", "Bo", { client: "c-b" })]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    attendreRetrait("Ana Test");
    expect(appels().map((a) => [a[1], a[3]["stagiairePrenomNom"]])).toEqual([
      ["rh@c-a.fr", "Ana Test"],
      ["rh@c-b.fr", "Bo Test"],
    ]);
  });

  it.each(["abandon", "exclu"])(
    "%s : retirée, la copie neuve sans ce stagiaire",
    async (statut) => {
      await garerDeux();
      poser([inscrit("e1", "Ana", { inter: true })]);
      changer("e2", { statut });
      await preparerCopiesConvocationEntreprise(MAINTENANT);
      attendreRetrait("Ana Test");
    },
  );

  it("report : retirée, même quand plus personne n'est à convoquer", async () => {
    await garerDeux();
    poser([]);
    changer("e1", { session: { id: "s2" } });
    changer("e2", { session: { id: "s2" } });
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(corbeille[0]).toMatchObject({ statut: "refuse", refuseMotif: MOTIF_COPIE_PERIMEE });
    expect(enqueueEmail).not.toHaveBeenCalled();
  });

  it("inscription restée sur la session reportée : retirée", async () => {
    await garerDeux();
    poser([]);
    changer("e2", { session: { statut: "reportee" } });
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(corbeille[0]!.statut).toBe("refuse");
  });

  it.each(["approuve", "envoye"])("ligne %s : intouchée", async (statut) => {
    await garerDeux();
    corbeille[0]!.statut = statut;
    poser([inscrit("e1", "Ana", { inter: true })]);
    changer("e2", { statut: "abandon" });
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(corbeille[0]!.statut).toBe(statut);
    expect(outboxUpdateMany).not.toHaveBeenCalled();
    expect(enqueueEmail).not.toHaveBeenCalled();
  });

  it("approuvée entre la lecture et l'écriture : écriture conditionnelle, rien de changé", async () => {
    await garerDeux();
    changer("e2", { statut: "abandon" });
    sessionFindMany.mockImplementationOnce(async () => {
      corbeille[0]!.statut = "approuve";
      return [{ id: "s1" }];
    });
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(corbeille[0]!.statut).toBe("approuve");
    expect(outboxUpdateMany.mock.calls[0]![0]).toMatchObject({
      where: { id: "l1", statut: "a_valider" },
    });
  });

  it("stagiaire mis à l'écart, inscription restée active : retirée", async () => {
    await garerDeux();
    poser([inscrit("e1", "Ana", { inter: true })]);
    const e2 = etat.get("e2")!;
    etat.set("e2", { ...e2, trainee: { deletedAt: MAINTENANT } });
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    attendreRetrait("Ana Test");
  });

  it("copie toujours juste, ou session commencée : laissée en attente", async () => {
    await garerDeux();
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(outboxUpdateMany).not.toHaveBeenCalled();

    changer("e2", { statut: "abandon" });
    sessionFindMany.mockResolvedValue([]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(corbeille[0]!.statut).toBe("a_valider");
    expect(sessionFindMany.mock.calls[0]![0]).toMatchObject({
      where: { dateDebut: { gt: MAINTENANT } },
    });
  });
});

describe("sélection", () => {
  it("sans ligne de journal (convocation d'avant la v2) : rien", async () => {
    poser([inscrit("e1", "Ana")]);
    activityFindMany.mockResolvedValue([]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(enqueueEmail).not.toHaveBeenCalled();
  });

  it("sessions à venir, inscriptions actives, déjà convoquées", async () => {
    enrollmentFindMany.mockResolvedValue([]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(enrollmentFindMany.mock.calls[0]![0]).toMatchObject({
      where: {
        statut: { notIn: ["abandon", "exclu"] },
        convocationEnvoyeeAt: { not: null },
        session: { statut: "planifiee", dateDebut: { gt: MAINTENANT } },
      },
    });
  });

  it("stagiaire mis à l'écart, pièce annulée : écartés à la lecture", async () => {
    poser([inscrit("e1", "Ana")]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(enrollmentFindMany.mock.calls[0]![0]).toMatchObject({
      where: { trainee: { deletedAt: null } },
    });
    expect(documentFindUnique.mock.calls[0]![0]).toMatchObject({
      where: { annuleeAt: null, pdfUrl: { not: null } },
    });
  });

  it("stagiaire sans pièce : ni nommé, ni joint", async () => {
    poser([inscrit("e1", "Ana"), inscrit("e2", "Bo")]);
    registre = [piece("conv-e1", "convocation", "DOC-e1")];
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels()[0]![3]["stagiairePrenomNom"]).toBe("Ana Test");
    expect(appels()[0]![3]["inscriptions"]).toEqual(["e1"]);
    erreur.mockRestore();
  });

  it("ligne de journal plus ancienne que la convocation : rien", async () => {
    poser([inscrit("e1", "Ana")]);
    activityFindMany.mockResolvedValue([
      {
        targetId: "e1",
        createdAt: new Date("2026-11-04T07:00:00Z"),
        changes: { documents: [{ id: "conv-e1" }] },
      },
    ]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(enqueueEmail).not.toHaveBeenCalled();
  });

  it("ligne effacée dont la charge reste lisible : rien pour cette entreprise", async () => {
    corbeille.push({
      template: "qualiopi-convocation",
      jobId: "qualiopi-convocation-copie-groupe-s1-c-a-000000000000",
      payload: { inscriptions: ["autre"] },
      createdAt: CONVOQUEE,
      effaceLe: CONVOQUEE,
      statut: "envoye",
    });
    poser([inscrit("e1", "Ana")]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(enqueueEmail).not.toHaveBeenCalled();
  });

  it("mise en attente refusée : reprise au passage suivant", async () => {
    poser([inscrit("e1", "Ana")]);
    enqueueEmail.mockResolvedValueOnce({ enqueued: false, corbeilleIndisponible: true });
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await preparerCopiesConvocationEntreprise(MAINTENANT)).toEqual({
      prepares: 0,
      erreurs: 0,
    });
    expect(await preparerCopiesConvocationEntreprise(MAINTENANT)).toEqual({
      prepares: 1,
      erreurs: 0,
    });
    expect(appels()).toHaveLength(2);
    erreur.mockRestore();
  });

  it("essai vers une adresse hors liste blanche : la file n'est pas appelée", async () => {
    poser([inscrit("e1", "Ana", { essai: true })]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(enqueueEmail).not.toHaveBeenCalled();

    settingFindUnique.mockResolvedValue({ value: { adresses: ["rh@c-a.fr"] } });
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels()).toHaveLength(1);
  });

  it("session d'essai entière, adresse hors liste blanche : la file n'est pas appelée", async () => {
    const i = inscrit("e1", "Ana");
    i.session.estTestInterne = true;
    poser([i]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(enqueueEmail).not.toHaveBeenCalled();
  });

  it("inscription d'essai dans une session réelle : isolée, jugée comme essai", async () => {
    settingFindUnique.mockResolvedValue({ value: { adresses: ["rh@c-a.fr"] } });
    poser([inscrit("e1", "Ana"), inscrit("e2", "Bo", { essai: true })]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels().map((a) => [a[4].entityType, a[4].entityId])).toEqual([
      ["TrainingSession", "s1"],
      ["Enrollment", "e2"],
    ]);
  });
});

describe("pièces désignées par la trace d'envoi", () => {
  const fichiers = () => appels().map((a) => a[4].attachments.map((p) => p.filename));

  it("chaque pièce est lue une seule fois, par identifiant", async () => {
    poser([inscrit("e1", "Ana"), inscrit("e2", "Bo")]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    const lus = documentFindUnique.mock.calls.map((c) => (c[0] as { where: { id: string } }).where);
    expect(lus.map((w) => w.id).sort()).toEqual(["conv-e1", "conv-e2", "prog", "ri"]);
  });

  it("deux convocations valides : celle de la dernière trace", async () => {
    poser([inscrit("e1", "Ana")]);
    registre.push(piece("conv-e1-bis", "convocation", "DOC-e1-BIS"));
    activityFindMany.mockResolvedValue([
      trace("e1", ["conv-e1-bis", "prog"]),
      trace("e1", ["conv-e1", "prog"], new Date("2026-11-04T07:00:00Z")),
    ]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(fichiers()).toEqual([
      ["DOC-e1-BIS - Convocation.pdf", "DOC-PROG - Programme de formation.pdf"],
    ]);
  });

  it.each([
    ["convocations", "convocation"],
    ["programmes", "programme"],
  ])("la trace désigne deux %s valides : cette inscription n'est pas préparée", async (_, type) => {
    poser([inscrit("e1", "Ana"), inscrit("e2", "Bo")]);
    registre.push(piece("double", type, "DOC-DOUBLE"));
    activityFindMany.mockResolvedValue([
      trace("e1", ["conv-e1", "prog", "double"]),
      trace("e2", ["conv-e2", "prog"]),
    ]);
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels().map((a) => a[3]["inscriptions"])).toEqual([["e2"]]);
    const messages = erreur.mock.calls.flat().join(" ");
    expect(messages).toContain("inscription e1");
    expect(messages).not.toMatch(/Ana|Bo Test|@/);
    erreur.mockRestore();
  });

  it("programmes différents dans un lot : chacun avec celui qu'il a reçu", async () => {
    poser([inscrit("e1", "Ana"), inscrit("e2", "Bo"), inscrit("e3", "Cy")]);
    registre.push(piece("prog-2", "programme", "DOC-PROG-2"));
    activityFindMany.mockResolvedValue([
      trace("e1", ["conv-e1", "prog"]),
      trace("e2", ["conv-e2", "prog-2"]),
      trace("e3", ["conv-e3", "prog"]),
    ]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels().map((a) => a[3]["inscriptions"])).toEqual([["e1", "e3"], ["e2"]]);
    expect(fichiers()).toEqual([
      [
        "DOC-e1 - Convocation.pdf",
        "DOC-e3 - Convocation.pdf",
        "DOC-PROG - Programme de formation.pdf",
      ],
      ["DOC-e2 - Convocation.pdf", "DOC-PROG-2 - Programme de formation.pdf"],
    ]);
  });
});

it("énumération des noms", () => {
  expect(enumererNoms(["A"])).toBe("A");
  expect(enumererNoms(["A", "B"])).toBe("A et B");
  expect(enumererNoms(["A", "B", "C"])).toBe("A, B et C");
});

describe("programme remis devenu introuvable", () => {
  it("la copie est préparée sans lui, et le journal le dit, sans nom", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    poser([inscrit("e1", "Ana")]);
    documentFindUnique.mockImplementation(
      async (a: { where: { id: string; annuleeAt?: null } }) => {
        const p = registre.find((x) => x.id === a.where.id) ?? null;
        // Annulé : absent de la lecture « joignable », présent à la lecture du seul type.
        return a.where.id === "prog" && "annuleeAt" in a.where ? null : p;
      },
    );
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels()[0]![3]["entrepriseId"]).toBe("c-a");
    expect(appels()[0]![4].attachments).toHaveLength(1);
    const lignes = warn.mock.calls.flat().join(" ");
    expect(lignes).toContain("programme");
    expect(lignes).toContain("e1");
    expect(lignes).not.toContain("Ana");
    warn.mockRestore();
  });
});
