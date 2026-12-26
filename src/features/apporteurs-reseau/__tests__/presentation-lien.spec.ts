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
  };
  const egal = (v: unknown, c: unknown): boolean =>
    c !== null && typeof c === "object" && "in" in c
      ? (c as { in: unknown[] }).in.includes(v)
      : v === c;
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
  return {
    etat,
    prisma: {
      apporteurReseau: table("apporteurs"),
      apporteurCarteCode: table("cartes"),
      submission: table("candidatures"),
      presentationContact: table("liens"),
    },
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
function candidature(id: string, email: string, nom = "Camille Exemple") {
  h.etat.candidatures.push({ id, contactEmailHash: `h:${email}`, contactName: nom });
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
      codeDuLien: CODE_A,
    });
    expect(h.limite).toHaveBeenCalledWith(expect.stringMatching(/^presentation:/), {
      limit: 10,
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

  it("refuse l'auto-présentation à la candidature et à la création de la fiche", async () => {
    await enregistrerPresentation({
      ...candidature("s1", "a@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    expect(h.etat.liens).toEqual([]);

    h.etat.apporteurs[0]!.siren = "123456789";
    await enregistrerPresentation({
      ...candidature("s2", "autre@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    h.etat.apporteurs.push(
      fiche("f-c", "autre@exemple.invalid", { siren: "123456789", statut: "a_verifier" }),
    );
    await rattacherPresentation("s2", "f-c");
    expect(h.etat.liens[0]).toMatchObject({ presenteId: null, coupeMotif: "auto-présentation" });
  });

  it("ne touche jamais au parrainage du contrat", async () => {
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid"),
      codeDuLien: CODE_A,
    });
    h.etat.apporteurs.push(
      fiche("f-c", "c@exemple.invalid", { submissionId: "s1", statut: "a_verifier" }),
    );
    await rattacherPresentation("s1", "f-c");
    expect(h.etat.liens[0]).toMatchObject({ presenteId: "f-c" });
    expect(h.etat.apporteurs[2]).not.toHaveProperty("parrainId");
  });
});

describe("la liste, à deux apporteurs", () => {
  it("chacun ne voit que ses présentés : prénom, initiale, état", async () => {
    await enregistrerPresentation({
      ...candidature("s1", "c@exemple.invalid", "Camille Exemple"),
      codeDuLien: CODE_A,
    });
    await enregistrerPresentation({
      ...candidature("s2", "d@exemple.invalid", "Dominique"),
      codeDuLien: CODE_B,
    });
    h.etat.apporteurs.push(
      fiche("f-d", "d@exemple.invalid", { submissionId: "s2", prenom: "Dominique", nom: "Martin" }),
    );

    expect(await listerContactsPresentes(A)).toEqual([
      {
        prenom: "Camille",
        initiale: "E.",
        etat: "candidature_recue",
        presenteLe: expect.any(Date),
      },
    ]);
    expect(await listerContactsPresentes(B)).toEqual([
      { prenom: "Dominique", initiale: "M.", etat: "contrat_signe", presenteLe: expect.any(Date) },
    ]);
  });
});
