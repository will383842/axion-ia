// @vitest-environment node
// CON-2b : colonne « Page » de la liste des apporteurs — huit états, ordre de priorité, lectures groupées.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  membres: [] as Array<{ apporteurReseauId: string; status: string; photoEtat: string }>,
  refus: [] as Array<{ apporteurId: string; annuleAt: Date | null }>,
  mails: [] as Array<{ entityId: string; sentAt: Date | null }>,
  invits: [] as Array<{ apporteurId: string; enfileeAt: Date }>,
  appels: { m: 0, r: 0, e: 0, i: 0 },
  erreurs: { m: false, r: false, e: false, i: false },
}));
const absente = () => Object.assign(new Error("absente"), { code: "P2021" });

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: {
      findMany: async () => {
        h.appels.m++;
        if (h.erreurs.m) throw absente();
        return h.membres;
      },
    },
    teamPageRefus: {
      findMany: async () => {
        h.appels.r++;
        if (h.erreurs.r) throw absente();
        return h.refus;
      },
    },
    teamPageInvitation: {
      findMany: async () => {
        h.appels.i++;
        if (h.erreurs.i) throw absente();
        return h.invits;
      },
    },
    emailLog: {
      findMany: async () => {
        h.appels.e++;
        if (h.erreurs.e) throw absente();
        return h.mails;
      },
    },
  },
}));

import { lirePagesEquipeDesApporteurs } from "../page-equipe-console";

const M = (status: string, photoEtat = "aucune", id = "a") => ({
  apporteurReseauId: id,
  status,
  photoEtat,
});

beforeEach(() => {
  h.membres = [];
  h.refus = [];
  h.mails = [];
  h.invits = [];
  h.appels = { m: 0, r: 0, e: 0, i: 0 };
  h.erreurs = { m: false, r: false, e: false, i: false };
});

describe("lirePagesEquipeDesApporteurs", () => {
  it("rien du tout : « Pas invitée »", async () => {
    const r = await lirePagesEquipeDesApporteurs(["a"]);
    expect(r.a).toMatchObject({ etat: "pas_invitee", libelle: "Pas invitée" });
  });
  it("invitée : date JJ/MM", async () => {
    h.mails = [{ entityId: "a", sentAt: new Date("2026-12-07T10:00:00Z") }];
    const r = await lirePagesEquipeDesApporteurs(["a"]);
    expect(r.a).toMatchObject({ etat: "invitee", libelle: "Invitée le 07/12" });
    expect(r.a!.le).toBeInstanceOf(Date);
  });
  it("[CON-2c] registre des invitations : date de mise en file, devant le repli", async () => {
    h.invits = [{ apporteurId: "a", enfileeAt: new Date("2026-12-08T09:00:00Z") }];
    h.mails = [{ entityId: "a", sentAt: new Date("2026-12-01T10:00:00Z") }];
    expect((await lirePagesEquipeDesApporteurs(["a"])).a).toMatchObject({
      etat: "invitee",
      libelle: "Invitée le 08/12",
    });
  });
  it("refus actif", async () => {
    h.mails = [{ entityId: "a", sentAt: new Date() }];
    h.refus = [{ apporteurId: "a", annuleAt: null }];
    expect((await lirePagesEquipeDesApporteurs(["a"])).a).toMatchObject({
      etat: "refus",
      libelle: "Ne souhaite pas de page",
    });
  });
  it("refus annulé : ne compte pas", async () => {
    h.refus = [{ apporteurId: "a", annuleAt: new Date() }];
    expect((await lirePagesEquipeDesApporteurs(["a"])).a!.etat).toBe("pas_invitee");
  });
  it("photo à refaire passe devant le refus", async () => {
    h.membres = [M("brouillon", "a_refaire")];
    h.refus = [{ apporteurId: "a", annuleAt: null }];
    expect((await lirePagesEquipeDesApporteurs(["a"])).a).toMatchObject({
      etat: "photo_a_refaire",
      libelle: "Photo à refaire",
    });
  });
  it("en_apercu → « Aperçu en relecture », devant la photo à refaire", async () => {
    h.membres = [M("en_apercu", "a_refaire")];
    expect((await lirePagesEquipeDesApporteurs(["a"])).a).toMatchObject({
      etat: "en_apercu",
      libelle: "Aperçu en relecture",
    });
  });
  it("a_valider → « À valider », devant en_apercu possible", async () => {
    h.membres = [M("a_valider", "a_refaire")];
    expect((await lirePagesEquipeDesApporteurs(["a"])).a).toMatchObject({
      etat: "a_valider",
      libelle: "À valider",
    });
  });
  it("retire → « Retirée », devant tout sauf publie", async () => {
    h.membres = [M("retire", "a_refaire")];
    h.refus = [{ apporteurId: "a", annuleAt: null }];
    expect((await lirePagesEquipeDesApporteurs(["a"])).a).toMatchObject({
      etat: "retiree",
      libelle: "Retirée",
    });
  });
  it("publie → « En ligne », priorité maximale", async () => {
    h.membres = [M("publie", "a_refaire")];
    h.refus = [{ apporteurId: "a", annuleAt: null }];
    h.mails = [{ entityId: "a", sentAt: new Date() }];
    expect((await lirePagesEquipeDesApporteurs(["a"])).a).toMatchObject({
      etat: "en_ligne",
      libelle: "En ligne",
    });
  });
  it("quatre requêtes au plus pour N apporteurs, une clé par identifiant", async () => {
    const ids = ["a", "b", "c", "d"];
    const r = await lirePagesEquipeDesApporteurs(ids);
    expect(Object.keys(r).sort()).toEqual(ids);
    expect(h.appels).toEqual({ m: 1, r: 1, e: 1, i: 1 });
  });
  it("aucun identifiant : aucune requête", async () => {
    expect(await lirePagesEquipeDesApporteurs([])).toEqual({});
    expect(h.appels).toEqual({ m: 0, r: 0, e: 0, i: 0 });
  });
  it("table absente (P2021) : traitée comme aucune ligne", async () => {
    h.erreurs = { m: true, r: true, e: true, i: true };
    expect((await lirePagesEquipeDesApporteurs(["a"])).a!.etat).toBe("pas_invitee");
  });
});
