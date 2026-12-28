// « Présenté par » (lot 5-F1) : à l'effacement d'une des deux personnes, le lien est coupé et son identifiant vidé ;
// l'export dit à la personne présentée qui l'a présentée, et rien d'un tiers au présentateur.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => {
  const ecritures: Array<{ modele: string; arg: unknown }> = [];
  const reponses: Record<string, (arg: unknown) => unknown> = {};
  const prisma = new Proxy(
    {},
    {
      get: (_t, modele: string) =>
        new Proxy(
          {},
          {
            get: (_m, methode: string) => async (arg: unknown) => {
              if (/^(create|update|updateMany|deleteMany|delete|upsert)$/.test(methode))
                ecritures.push({ modele: `${modele}.${methode}`, arg });
              const r = reponses[`${modele}.${methode}`];
              if (r) return r(arg);
              if (methode === "findMany") return [];
              if (methode.startsWith("find")) return null;
              return { count: 0 };
            },
          },
        ),
    },
  );
  return { ecritures, reponses, prisma };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string) => `h:${e.toLowerCase()}`,
  hashEmail: (e: string) => `h:${e.toLowerCase()}`,
}));

import { eraseReseauApporteurForEmail, eraseSubmissionsForEmail } from "@/lib/rgpd-erase";
import { couperPresentationsPourEmail } from "@/lib/rgpd-presentation-coupure";
import { exporterReseauApporteurPour } from "@/lib/rgpd-reseau-apporteur";

const liens = () =>
  h.ecritures
    .filter((e) => e.modele === "presentationContact.updateMany")
    .map((e) => e.arg as { where: unknown; data: Record<string, unknown> });
const MOTIF = "effacement RGPD";
const COUPURE = { coupeLe: expect.any(Date), coupeMotif: MOTIF };

beforeEach(() => {
  h.ecritures.length = 0;
  for (const k of Object.keys(h.reponses)) delete h.reponses[k];
});

describe("effacement", () => {
  it("d'une candidature : le lien est coupé et la personne présentée n'y est plus désignée", async () => {
    h.reponses["submission.findMany"] = () => [{ id: "s1" }];
    await eraseSubmissionsForEmail("c@exemple.invalid");
    const ou = { submissionId: { in: ["s1"] } };
    expect(liens()).toEqual([
      { where: { AND: [ou, { coupeLe: null }] }, data: COUPURE },
      { where: ou, data: { coupeMotif: MOTIF, submissionId: null, presenteId: null } },
    ]);
  });

  it("d'une fiche : coupé des deux côtés, le présentateur avec son code", async () => {
    h.reponses["apporteurReseau.findUnique"] = () => ({
      id: "f1",
      submissionId: "s1",
      signeParSocieteAt: new Date(),
      contratCle: null,
      contratSigneCle: "c",
      _count: { commissions: 1 },
    });
    await eraseReseauApporteurForEmail("a@exemple.invalid");
    // Par la candidature AUSSI : un dossier pas rattaché est coupé quand même.
    const presentee = { OR: [{ presenteId: "f1" }, { submissionId: "s1" }] };
    expect(liens().map((l) => [l.where, l.data])).toEqual([
      [{ AND: [presentee, { coupeLe: null }] }, COUPURE],
      [presentee, { coupeMotif: MOTIF, presenteId: null, submissionId: null }],
      [{ AND: [{ presentateurId: "f1" }, { coupeLe: null }] }, COUPURE],
      [{ presentateurId: "f1" }, { coupeMotif: MOTIF, presentateurId: null, codeLien: null }],
    ]);
    expect(h.ecritures.some((e) => /presentationContact\.delete/.test(e.modele))).toBe(false);
    // Dossier conservé : son code ne doit plus rien désigner.
    expect(h.ecritures.filter((e) => e.modele === "apporteurCarteCode.updateMany")).toEqual([
      {
        modele: "apporteurCarteCode.updateMany",
        arg: {
          where: { apporteurId: "f1", desactiveLe: null },
          data: { desactiveLe: expect.any(Date) },
        },
      },
    ]);
  });

  it("demande d'effacement (mise à l'écart) : liens coupés des deux côtés, rien de vidé", async () => {
    h.reponses["submission.findMany"] = () => [{ id: "s1" }];
    h.reponses["apporteurReseau.findUnique"] = () => ({ id: "f1", submissionId: "s2" });
    await couperPresentationsPourEmail("a@exemple.invalid");
    const ou = {
      OR: [{ submissionId: { in: ["s1", "s2"] } }, { presenteId: "f1" }, { presentateurId: "f1" }],
    };
    expect(liens()).toEqual([
      { where: { AND: [ou, { coupeLe: null }] }, data: COUPURE },
      // Un lien déjà coupé pour auto-présentation prend AUSSI ce motif : la console ne montre plus le nom.
      { where: ou, data: { coupeMotif: MOTIF } },
    ]);
    // La carte de visite continue de marcher : rien n'est changé tant que personne n'a décidé.
    expect(h.ecritures.some((e) => e.modele.startsWith("apporteurCarteCode"))).toBe(false);
  });
});

describe("export", () => {
  it("la personne présentée apprend qui l'a présentée", async () => {
    h.reponses["submission.findMany"] = () => [{ id: "s1" }];
    h.reponses["presentationContact.findMany"] = () => [
      { presentateurId: "a1", presenteLe: new Date("2027-03-02"), source: "lien" },
    ];
    h.reponses["apporteurReseau.findMany"] = () => [{ id: "a1", prenom: "Alix", nom: "Durand" }];
    const e = await exporterReseauApporteurPour("c@exemple.invalid");
    expect(e.presentateurs).toEqual([
      { nom: "Alix Durand", presenteLe: new Date("2027-03-02"), source: "lien" },
    ]);
  });

  it("qui m'a présenté : le nom du BON présentateur, même quand il y en a plusieurs", async () => {
    const presenteLe = new Date("2027-03-02");
    h.reponses["submission.findMany"] = () => [{ id: "s1" }, { id: "s2" }];
    h.reponses["presentationContact.findMany"] = () => [
      { presentateurId: "a2", presenteLe, source: "lien" },
      { presentateurId: "a1", presenteLe, source: "champ" },
    ];
    h.reponses["apporteurReseau.findMany"] = () => [
      { id: "a1", prenom: "Alix", nom: "Un" },
      { id: "a2", prenom: "Bao", nom: "Deux" },
    ];
    const e = await exporterReseauApporteurPour("c@exemple.invalid");
    expect(e.presentateurs?.map((x) => x.nom)).toEqual(["Bao Deux", "Alix Un"]);
  });

  it("qui m'a présenté : trouvé par la candidature de la fiche, même adresse changée", async () => {
    h.reponses["apporteurReseau.findUnique"] = (arg) =>
      JSON.stringify(arg).includes("emailHash")
        ? { id: "f1", statut: "signe" }
        : { submissionId: "s9" };
    const vus: unknown[] = [];
    h.reponses["presentationContact.findMany"] = (arg) => {
      vus.push((arg as { where: unknown }).where);
      return [];
    };
    await exporterReseauApporteurPour("c@exemple.invalid");
    expect(vus).toContainEqual({ OR: [{ presenteId: "f1" }, { submissionId: "s9" }] });
  });

  it("le présentateur ne reçoit que la date, l'origine et la coupure", async () => {
    h.reponses["apporteurReseau.findUnique"] = () => ({ id: "a1", statut: "signe" });
    const vus: unknown[] = [];
    h.reponses["presentationContact.findMany"] = (arg) => {
      vus.push((arg as { select: unknown }).select);
      return vus.length === 1 ? [LIGNE] : [];
    };
    const LIGNE = { presenteLe: new Date("2027-03-02"), source: "lien", coupeLe: null };
    const e = await exporterReseauApporteurPour("a@exemple.invalid");
    expect(e.apporteur?.contactsPresentes).toEqual([LIGNE]);
    expect(vus[0]).toEqual({ presenteLe: true, source: true, coupeLe: true });
  });
});
