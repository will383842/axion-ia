// « Présenter un contact » (lot 5-F1) : un test par exigence du lien, deux apporteurs, effacement, export.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown>;
  const etat = {
    apporteurs: [] as Ligne[],
    cartes: [] as Ligne[],
    candidatures: [] as Ligne[],
    liens: [] as Ligne[],
    oppositions: [] as Ligne[],
  };
  const egal = (v: unknown, c: unknown): boolean => {
    if (c === null || typeof c !== "object") return v === c;
    if ("in" in c) return (c as { in: unknown[] }).in.includes(v);
    if ("not" in c) return v !== c.not;
    if ("lt" in c) return (v as Date) < (c.lt as Date);
    if ("path" in c) {
      const { path, equals } = c as unknown as { path: string[]; equals: unknown };
      return (v as Ligne | null)?.[path[0]!] === equals;
    }
    return v === c;
  };
  const correspond = (l: Ligne, ou: Ligne): boolean =>
    Object.entries(ou).every(([k, c]) => {
      if (k === "OR") return (c as Ligne[]).some((o) => correspond(l, o));
      if (k === "AND") return (c as Ligne[]).every((o) => correspond(l, o));
      return egal(l[k] ?? null, c);
    });
  const table = (nom: keyof typeof etat) => ({
    findUnique: vi.fn(
      async ({ where }: { where: Ligne }) => etat[nom].find((l) => correspond(l, where)) ?? null,
    ),
    findFirst: vi.fn(
      async ({ where }: { where: Ligne }) => etat[nom].find((l) => correspond(l, where)) ?? null,
    ),
    findMany: vi.fn(async ({ where }: { where: Ligne }) =>
      etat[nom].filter((l) => correspond(l, where)),
    ),
    create: vi.fn(async ({ data }: { data: Ligne }) => {
      const l = {
        id: `l${etat[nom].length}`,
        presenteId: null,
        coupeLe: null,
        presenteLe: new Date("2027-03-02T10:00:00Z"),
        ...data,
      };
      etat[nom].push(l);
      return l;
    }),
    update: vi.fn(async ({ where, data }: { where: Ligne; data: Ligne }) =>
      Object.assign(
        etat[nom].find((l) => correspond(l, where))!,
        data,
      ),
    ),
    updateMany: vi.fn(async ({ where, data }: { where: Ligne; data: Ligne }) => {
      const t = etat[nom].filter((l) => correspond(l, where));
      t.forEach((l) => Object.assign(l, data));
      return { count: t.length };
    }),
  });
  const prisma = {
    apporteurReseau: table("apporteurs"),
    apporteurCarteCode: table("cartes"),
    submission: table("candidatures"),
    presentationContact: table("liens"),
    emailOpposition: table("oppositions"),
    $executeRaw: vi.fn(async () => 0),
    $transaction: vi.fn(async (f: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
      f(prisma),
    ),
  };
  return {
    etat,
    prisma,
    limite: vi.fn(async () => ({ allowed: true })),
    sentry: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: h.limite }));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: h.sentry }));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string) => `h:${e.toLowerCase()}`,
}));

import {
  DELAI_RATTACHEMENT_MS,
  codeSaisi,
  enregistrerPresentation,
  lienPresentation,
  listerContactsPresentes,
  rattacherPresentation,
  urlPresentation,
} from "../presentation-lien";

const A = "apporteur-a";
const B = "apporteur-b";
const CODE_A = "aaaaaaaaaa";
const CODE_B = "bbbbbbbbbb";
const entetes = { get: () => null };

function fiche(id: string, email: string, plus: Record<string, unknown> = {}) {
  return {
    id,
    statut: "signe",
    effaceLe: null,
    resilieAt: null,
    siren: null,
    email,
    emailHash: `h:${email}`,
    telephone: null,
    iban: null,
    submissionId: null,
    prenom: "Alix",
    nom: "Durand",
    ...plus,
  };
}
const APPORTEUR = { unifiedType: "recrutement", subType: "candidature-commerciale" };
function candidature(id: string, email: string, details: object = APPORTEUR) {
  h.etat.candidatures.push({
    id,
    contactEmailHash: `h:${email}`,
    submittedAt: new Date(2027, 2, 1 + h.etat.candidatures.length),
    details,
  });
  return { submissionId: id, candidat: { email, telephone: null }, entetes };
}

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true");
  h.etat.apporteurs = [fiche(A, "a@exemple.invalid"), fiche(B, "b@exemple.invalid")];
  h.etat.cartes = [
    { code: CODE_A, apporteurId: A, desactiveLe: null },
    { code: CODE_B, apporteurId: B, desactiveLe: null },
  ];
  h.etat.candidatures = [];
  h.etat.liens = [];
  h.limite.mockResolvedValue({ allowed: true });
});
afterEach(() => vi.unstubAllEnvs());

describe("le lien personnel", () => {
  it("ne porte que le code tiré au hasard : rien de l'apporteur n'est montré au visiteur", async () => {
    const lien = await lienPresentation(A);
    expect(lien).toBe(urlPresentation(CODE_A));
    expect(new URL(lien!).pathname).toBe("/fr/devenir-commercial-ia/candidature");
    expect(new URL(lien!).search).toBe(`?presente-par=${CODE_A}`);
    expect(lien).not.toMatch(/alix|durand|exemple\.invalid/i);
  });

  it("n'est pas devinable : un texte qui n'est pas un code ne lit rien", async () => {
    expect(codeSaisi("apporteur-a")).toBeNull();
    expect(codeSaisi(urlPresentation(CODE_A))).toBe(CODE_A);
    h.prisma.apporteurCarteCode.findUnique.mockClear();
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuChamp: "Alix Durand",
    });
    expect(h.prisma.apporteurCarteCode.findUnique).not.toHaveBeenCalled();
    expect(h.etat.liens).toEqual([]);
  });

  it("est révocable : désactivé, il ne se montre plus et n'enregistre plus rien", async () => {
    h.etat.cartes[0]!.desactiveLe = new Date();
    expect(await lienPresentation(A)).toBeNull();
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    expect(h.etat.liens).toEqual([]);
  });

  it("limite le débit par adresse", async () => {
    h.limite.mockResolvedValue({ allowed: false });
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      entetes: { get: (n: string) => (/ip|forwarded/i.test(n) ? "203.0.113.7" : null) },
      codeDuLien: CODE_A,
    });
    expect(h.limite).toHaveBeenCalledWith(expect.stringMatching(/^presentation:[0-9a-f]{16,}$/), {
      limit: 20,
      windowSec: 3600,
      surPanne: "laisser-passer",
    });
    expect(h.etat.liens).toEqual([]);
  });

  it("éteint : aucune lecture, aucune écriture", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "TRUE");
    h.prisma.apporteurCarteCode.findUnique.mockClear();
    h.prisma.presentationContact.findMany.mockClear();
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    expect(await lienPresentation(A)).toBeNull();
    expect(await listerContactsPresentes(A)).toEqual([]);
    expect(h.prisma.apporteurCarteCode.findUnique).not.toHaveBeenCalled();
    expect(h.prisma.presentationContact.findMany).not.toHaveBeenCalled();
  });
});

describe("« présenté par »", () => {
  it("le premier lien gagne, même avec une seconde candidature", async () => {
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    await enregistrerPresentation({
      ...candidature("s2", "c@exemple.invalid"),
      codeDuLien: CODE_B,
    });
    expect(h.etat.liens).toHaveLength(1);
    expect(h.etat.liens[0]).toMatchObject({
      presentateurId: A,
      submissionId: "s1",
      source: "lien",
    });
  });

  it("le champ sert quand l'adresse ne porte pas de code", async () => {
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuChamp: ` ${CODE_B.toUpperCase()} `,
    });
    expect(h.etat.liens[0]).toMatchObject({ presentateurId: B, source: "champ" });
  });

  it("refuse l'auto-présentation à la candidature (même téléphone, autre adresse)", async () => {
    h.etat.apporteurs[0]!.telephone = "+33 6 00 00 00 01";
    const c = candidature("s1", "autre@exemple.invalid");
    await enregistrerPresentation({
      ...c,
      candidat: { ...c.candidat, telephone: "06 00 00 00 01" },
      codeDuLien: CODE_A,
    });
    expect(h.etat.liens).toEqual([]);
  });

  it("refuse l'auto-présentation quand le SIREN arrive après la création de la fiche", async () => {
    h.etat.apporteurs[0]!.siren = "123456789";
    await enregistrerPresentation({
      ...candidature("s2", "autre@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    h.etat.apporteurs.push(fiche("f-c", "autre@exemple.invalid", { statut: "dossier_en_cours" }));
    await rattacherPresentation("f-c");
    expect(h.etat.liens[0]).toMatchObject({ presenteId: "f-c", coupeLe: null });
    h.etat.apporteurs[2]!.siren = "123456789";
    await rattacherPresentation("f-c");
    expect(h.etat.liens[0]).toMatchObject({ coupeMotif: "auto-présentation" });
    const coupeLe = h.etat.liens[0]!.coupeLe;
    expect(coupeLe).toBeInstanceOf(Date);
    h.prisma.presentationContact.updateMany.mockClear();
    await rattacherPresentation("f-c");
    expect(h.prisma.presentationContact.updateMany).not.toHaveBeenCalled();
    expect(await listerContactsPresentes(A)).toEqual([]);
  });

  it("fiche ouverte avec le SIREN du présentateur : présentation écartée ET reliée à la fiche", async () => {
    h.etat.apporteurs[0]!.siren = "123456789";
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    h.etat.apporteurs.push(fiche("f-c", "c@exemple.invalid", { siren: "123456789" }));
    await rattacherPresentation("f-c");
    expect(h.etat.liens[0]).toMatchObject({ presenteId: "f-c", coupeMotif: "auto-présentation" });
  });

  it("effacement passé entre la lecture et l'écriture : le lien ne revient pas", async () => {
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    h.etat.apporteurs.push(fiche("f-c", "c@exemple.invalid", { submissionId: "s1" }));
    const lien = h.etat.liens[0]!;
    h.prisma.presentationContact.findFirst.mockImplementationOnce(async () => {
      const lu = { ...lien };
      Object.assign(lien, { coupeLe: new Date(), coupeMotif: "effacement RGPD" });
      return lu;
    });
    await rattacherPresentation("f-c");
    expect(lien).toMatchObject({ presenteId: null, coupeMotif: "effacement RGPD" });
  });

  it("une autre fiche reliée entre la lecture et l'écriture : la première reste", async () => {
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    h.etat.apporteurs.push(fiche("f-c", "c@exemple.invalid", { submissionId: "s1" }));
    const lien = h.etat.liens[0]!;
    h.prisma.presentationContact.findFirst.mockImplementationOnce(async () => {
      const lu = { ...lien };
      lien.presenteId = "f-premiere";
      return lu;
    });
    await rattacherPresentation("f-c");
    expect(lien).toMatchObject({ presenteId: "f-premiere", coupeLe: null });
  });

  it("présentateur relié à lui-même : lien coupé, sans « présenté par soi-même » (refusé par la base)", async () => {
    candidature("s1", "a@exemple.invalid");
    h.etat.liens.push({
      id: "l0",
      presentateurId: A,
      submissionId: "s1",
      presenteId: null,
      coupeLe: null,
    });
    await rattacherPresentation(A);
    expect(h.etat.liens[0]).toMatchObject({ presenteId: null, coupeMotif: "auto-présentation" });
    expect(h.etat.liens[0]!.coupeLe).toBeInstanceOf(Date);
  });

  it("ne touche jamais au parrainage du contrat", async () => {
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    h.etat.apporteurs.push(
      fiche("f-c", "c@exemple.invalid", { submissionId: "s1", statut: "a_verifier" }),
    );
    await rattacherPresentation("f-c");
    expect(h.etat.liens[0]).toMatchObject({ presenteId: "f-c" });
    expect(h.etat.apporteurs[2]).not.toHaveProperty("parrainId");
  });

  it("rattache la fiche ouverte depuis une autre candidature de la même personne", async () => {
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    candidature("s2", "c@exemple.invalid");
    h.etat.apporteurs.push(fiche("f-c", "c@exemple.invalid", { submissionId: "s2" }));
    await rattacherPresentation("f-c");
    expect(h.etat.liens[0]).toMatchObject({ submissionId: "s1", presenteId: "f-c" });
  });

  it("ne rattache rien quand l'interrupteur est éteint", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "");
    h.prisma.presentationContact.findUnique.mockClear();
    await rattacherPresentation("f-c");
    expect(h.prisma.presentationContact.findUnique).not.toHaveBeenCalled();
  });

  it("une personne déjà connue avant le lien n'est pas présentée ; une ancienne demande de client compte", async () => {
    candidature("s0", "c@exemple.invalid");
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    for (const statut of ["dossier_en_cours", "signe", "refuse", "resilie"]) {
      const email = `${statut}@exemple.invalid`;
      h.etat.apporteurs.push(fiche(`f-${statut}`, email, { statut }));
      await enregistrerPresentation({
        ...candidature(`s-${statut}`, email),
        codeDuLien: CODE_A,
      });
    }
    expect(h.etat.liens).toEqual([]);

    candidature("s8", "k@exemple.invalid", { unifiedType: "contact" });
    await enregistrerPresentation({
      ...candidature("s9", "k@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    expect(h.etat.liens).toHaveLength(1);
  });

  it("le lien passe avant le champ ; désactivé, le code saisi sert", async () => {
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
      codeDuChamp: CODE_B,
    });
    h.etat.cartes[0]!.desactiveLe = new Date();
    await enregistrerPresentation({
      ...candidature("s2", "d@exemple.invalid"),
      codeDuLien: CODE_A,
      codeDuChamp: CODE_B,
    });
    expect(h.etat.liens).toMatchObject([
      { presentateurId: A, source: "lien" },
      { presentateurId: B, source: "champ" },
    ]);
  });

  it.each([{ statut: "a_verifier" }, { effaceLe: new Date() }, { resilieAt: new Date() }])(
    "le présentateur doit avoir un contrat en vigueur (%o)",
    async (plus) => {
      Object.assign(h.etat.apporteurs[0]!, plus);
      expect(await lienPresentation(A)).toBeNull();
      await enregistrerPresentation({
        ...candidature("s1", "c@exemple.invalid"),
        codeDuLien: CODE_A,
      });
      expect(h.etat.liens).toEqual([]);
    },
  );

  it("après une demande d'effacement, le présentateur n'a plus de lien et ne présente plus", async () => {
    h.etat.oppositions = [{ emailHash: "h:a@exemple.invalid", effacementDemandeLe: new Date() }];
    expect(await lienPresentation(A)).toBeNull();
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    expect(h.etat.liens).toEqual([]);
    // Une simple opposition à la prospection ne ferme pas le lien.
    h.etat.oppositions = [{ emailHash: "h:a@exemple.invalid", effacementDemandeLe: null }];
    expect(await lienPresentation(A)).toContain(CODE_A);
    h.etat.oppositions = [];
  });

  it("une présentation enregistrée reste la seule, même si une candidature plus ancienne arrive après", async () => {
    await enregistrerPresentation({
      ...candidature("s2", "c@exemple.invalid"),
      codeDuLien: CODE_B,
    });
    const ancienne = candidature("s1", "c@exemple.invalid");
    h.etat.candidatures.at(-1)!.submittedAt = new Date(2027, 0, 1);
    h.etat.candidatures.reverse();
    await enregistrerPresentation({ ...ancienne, codeDuLien: CODE_A });
    expect(h.etat.liens).toMatchObject([{ submissionId: "s2", presentateurId: B }]);
  });

  it("le verrou par personne est pris avant toute lecture de ses candidatures", async () => {
    h.prisma.$executeRaw.mockClear();
    h.prisma.submission.findMany.mockClear();
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    expect(h.prisma.$executeRaw).toHaveBeenCalledTimes(1);
    expect(h.prisma.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      h.prisma.submission.findMany.mock.invocationCallOrder[0]!,
    );
  });

  it("ne lève jamais : base en panne signalée, doublon ignoré", async () => {
    const c = { ...candidature("s1", "c@exemple.invalid"), codeDuLien: CODE_A };
    h.sentry.mockClear();
    h.prisma.presentationContact.create.mockRejectedValueOnce(
      Object.assign(new Error("doublon"), { code: "P2002" }),
    );
    await enregistrerPresentation(c);
    expect(h.sentry).not.toHaveBeenCalled();
    h.prisma.presentationContact.create.mockRejectedValueOnce(new Error("panne"));
    await enregistrerPresentation(c);
    expect(h.sentry).toHaveBeenCalledTimes(1);
  });
});

describe("pannes et limite", () => {
  it("le rattachement ne lève jamais : la panne est signalée", async () => {
    h.sentry.mockClear();
    h.prisma.presentationContact.findUnique.mockRejectedValueOnce(new Error("panne"));
    await expect(rattacherPresentation("f-c")).resolves.toBeUndefined();
    expect(h.sentry).toHaveBeenCalledTimes(1);
  });

  it("base qui ne répond pas : l'appelant n'attend que le délai, et le retard est signalé", async () => {
    vi.useFakeTimers();
    try {
      h.sentry.mockClear();
      h.prisma.presentationContact.findUnique.mockReturnValueOnce(new Promise(() => {}));
      const fini = vi.fn();
      void rattacherPresentation("f-c").then(fini);
      await vi.advanceTimersByTimeAsync(DELAI_RATTACHEMENT_MS - 1);
      expect(fini).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(fini).toHaveBeenCalledTimes(1);
      expect(h.sentry).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("limite de débit atteinte : rien d'enregistré, signalé sans donnée personnelle", async () => {
    h.sentry.mockClear();
    h.limite.mockResolvedValue({ allowed: false });
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    expect(h.etat.liens).toEqual([]);
    expect(h.sentry).toHaveBeenCalledTimes(1);
    expect(String(h.sentry.mock.calls[0]?.[0])).not.toContain("exemple.invalid");
  });

  it("deux candidatures de la même personne : une seule présentation, dans les deux ordres", async () => {
    for (const ordre of [
      [0, 1],
      [1, 0],
    ]) {
      h.etat.candidatures = [];
      h.etat.liens = [];
      const envois = [
        { ...candidature("s1", "c@exemple.invalid"), codeDuLien: CODE_A },
        { ...candidature("s2", "c@exemple.invalid"), codeDuLien: CODE_B },
      ];
      for (const i of ordre) await enregistrerPresentation(envois[i]!);
      expect(h.etat.liens).toMatchObject([{ submissionId: "s1", presentateurId: A }]);
    }
  });
});

describe("la liste, à deux apporteurs", () => {
  const presenter = async (id: string, code: string, plus: Record<string, unknown>) => {
    const email = `${id}@exemple.invalid`;
    await enregistrerPresentation({ ...candidature(`s-${id}`, email), codeDuLien: code });
    h.etat.apporteurs.push(fiche(id, email, { submissionId: `s-${id}`, ...plus }));
    await rattacherPresentation(id);
  };

  it("chacun ne voit que ses présentés : prénom, initiale, état, RIEN d'autre (article 4.6)", async () => {
    await presenter("c", CODE_A, { prenom: "Camille", nom: "Exemple", statut: "a_verifier" });
    await presenter("d", CODE_B, { prenom: "Dominique", nom: "Martin" });
    expect(await listerContactsPresentes(A)).toEqual([
      { prenom: "Camille", initiale: "E.", etat: "en_signature" },
    ]);
    expect(await listerContactsPresentes(B)).toEqual([
      { prenom: "Dominique", initiale: "M.", etat: "signe" },
    ]);
  });

  it("refusé, contrat terminé, effacé ou simple candidature : absent de la liste", async () => {
    await presenter("r", CODE_A, { statut: "refuse" });
    await presenter("t", CODE_A, { statut: "resilie", resilieAt: new Date() });
    await presenter("p", CODE_A, { resilieAt: new Date() });
    await presenter("e", CODE_A, { effaceLe: new Date() });
    await enregistrerPresentation({
      ...candidature("s-x", "x@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    expect(h.etat.liens).toHaveLength(5);
    expect(await listerContactsPresentes(A)).toEqual([]);
  });

  it.each(["06 00 00 00 01", "[erased-rgpd-art17]", "[encrypted — key missing]"])(
    "jamais un numéro ni un marqueur technique à la place d'un nom (%s)",
    async (valeur) => {
      await presenter("m", CODE_A, { prenom: valeur, nom: valeur });
      expect(await listerContactsPresentes(A)).toEqual([
        { prenom: "Contact", initiale: "", etat: "signe" },
      ]);
    },
  );

  it("jamais une adresse e-mail à la place d'un prénom", async () => {
    await presenter("m", CODE_A, { prenom: "m@exemple.invalid", nom: "" });
    expect(await listerContactsPresentes(A)).toEqual([
      { prenom: "Contact", initiale: "", etat: "signe" },
    ]);
  });
});
