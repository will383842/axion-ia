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
}

const enrollmentFindMany = vi.fn();
const activityFindMany = vi.fn();
const clientFindUnique = vi.fn();
const documentFindMany = vi.fn();
const outboxFindMany = vi.fn();
const enqueueEmail = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    enrollment: { findMany: (a: unknown) => enrollmentFindMany(a) },
    activityLog: { findMany: (a: unknown) => activityFindMany(a) },
    client: { findUnique: (a: unknown) => clientFindUnique(a) },
    documentGenere: { findMany: (a: unknown) => documentFindMany(a) },
    emailOutbox: { findMany: (a: unknown) => outboxFindMany(a) },
  },
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: (...a: unknown[]) => enqueueEmail(...a),
}));

import {
  enumererNoms,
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

function poser(inscrits: ReturnType<typeof inscrit>[]) {
  enrollmentFindMany.mockResolvedValue(inscrits);
  activityFindMany.mockResolvedValue(
    inscrits.map((i) => ({
      targetId: i.id,
      createdAt: i.convocationEnvoyeeAt,
      changes: { documents: [{ id: `conv-${i.id}` }, { id: "prog" }, { id: "ri" }] },
    })),
  );
  documentFindMany.mockResolvedValue([
    ...inscrits.map((i) => ({
      id: `conv-${i.id}`,
      type: "convocation",
      numero: `DOC-${i.id}`,
      createdAt: CONVOQUEE,
    })),
    { id: "prog", type: "programme", numero: "DOC-PROG", createdAt: CONVOQUEE },
  ]);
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
  clientFindUnique.mockImplementation(async (a: { where: { id: string } }) => ({
    contactEmail: `rh@${a.where.id}.fr`,
  }));
  outboxFindMany.mockImplementation(
    async (a: { where: { OR: { jobId: { startsWith: string } }[] } }) =>
      corbeille.filter((l) => a.where.OR.some((o) => l.jobId.startsWith(o.jobId.startsWith))),
  );
  enqueueEmail.mockImplementation(async (...a: unknown[]) => {
    const [template, , , payload, options] = a as Appel;
    corbeille.push({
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
    outboxFindMany.mockRejectedValueOnce(new Error("base muette"));
    expect(await preparerCopiesConvocationEntreprise(MAINTENANT)).toEqual({
      prepares: 1,
      erreurs: 1,
    });
    expect(appels().map((a) => a[1])).toEqual(["rh@c-b.fr"]);
    erreur.mockRestore();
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

  it("inscription d'essai dans une session réelle : isolée, jugée comme essai", async () => {
    poser([inscrit("e1", "Ana"), inscrit("e2", "Bo", { essai: true })]);
    await preparerCopiesConvocationEntreprise(MAINTENANT);
    expect(appels().map((a) => [a[4].entityType, a[4].entityId])).toEqual([
      ["TrainingSession", "s1"],
      ["Enrollment", "e2"],
    ]);
  });
});

it("énumération des noms", () => {
  expect(enumererNoms(["A"])).toBe("A");
  expect(enumererNoms(["A", "B"])).toBe("A et B");
  expect(enumererNoms(["A", "B", "C"])).toBe("A, B et C");
});
