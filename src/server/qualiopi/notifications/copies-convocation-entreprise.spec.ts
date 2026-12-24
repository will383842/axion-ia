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
const documentFindMany = vi.fn();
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
    documentGenere: { findMany: (a: unknown) => documentFindMany(a) },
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
  for (const i of inscrits) etat.set(i.id, { ...i, statut: "inscrit" });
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
  etat = new Map();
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
    expect(documentFindMany.mock.calls[0]![0]).toMatchObject({
      where: { annuleeAt: null, pdfUrl: { not: null } },
    });
  });

  it("stagiaire sans pièce : ni nommé, ni joint", async () => {
    poser([inscrit("e1", "Ana"), inscrit("e2", "Bo")]);
    documentFindMany.mockResolvedValue([
      { id: "conv-e1", type: "convocation", numero: "DOC-e1", createdAt: CONVOQUEE },
    ]);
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

it("énumération des noms", () => {
  expect(enumererNoms(["A"])).toBe("A");
  expect(enumererNoms(["A", "B"])).toBe("A et B");
  expect(enumererNoms(["A", "B", "C"])).toBe("A, B et C");
});
