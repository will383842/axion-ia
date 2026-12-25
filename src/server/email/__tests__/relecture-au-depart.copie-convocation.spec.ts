/**
 * La copie de convocation groupée, relue au départ : elle ne part pas si elle est devenue fausse
 * entre sa préparation et son envoi.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  inscriptions: [] as Array<Record<string, unknown>>,
  session: null as null | { id: string },
  pieces: new Map<string, { annuleeAt: Date | null; remplaceeParNumero: string | null }>(),
  panne: false,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    enrollment: {
      findMany: async () => {
        if (etat.panne) throw new Error("base muette");
        return etat.inscriptions;
      },
    },
    trainingSession: { findUnique: async () => etat.session },
    documentGenere: {
      findUnique: async (a: { where: { numero: string } }) =>
        etat.pieces.get(a.where.numero) ?? null,
    },
  },
}));

import { relireCopieConvocation } from "@/server/email/relecture-copie-convocation";
import { RELECTURES_AU_DEPART } from "@/server/email/relecture-au-depart";

const DEBUT = new Date("2026-11-10T08:00:00Z");
const FIN = new Date("2026-11-11T16:00:00Z");

const session = (over: Record<string, unknown> = {}) => ({
  statut: "planifiee",
  interEntreprises: false,
  clientId: "c-a",
  dateDebut: DEBUT,
  dateFin: FIN,
  lieuType: null,
  lieuIntitule: "Salle des Lilas",
  lieuAdresse: null,
  lieuCodePostal: null,
  lieuVille: null,
  lieuSalle: null,
  lieuVisioUrl: null,
  ...over,
});

const inscrit = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  statut: "inscrit",
  clientId: "c-a",
  trainee: { deletedAt: null },
  session: session(),
  ...over,
});

const job = {
  template: "qualiopi-convocation",
  to: "rh@exemple.fr",
  entityType: "TrainingSession",
  entityId: "s1",
  payload: {
    copieEntreprise: true,
    inscriptions: ["e1", "e2"],
    entrepriseId: "c-a",
    dateDebut: "10/11/2026",
    dateFin: "11/11/2026",
    lieu: "Salle des Lilas",
  },
  attachments: [
    { r2Key: "documents/2026/convocation/DOC-1.pdf" },
    { r2Key: "documents/2026/programme/DOC-PROG.pdf" },
  ],
};

const lire = (j: object = job) => relireCopieConvocation(j as typeof job);

beforeEach(() => {
  etat.inscriptions = [inscrit("e1"), inscrit("e2")];
  etat.session = { id: "s1" };
  etat.pieces = new Map(
    ["DOC-1", "DOC-PROG"].map((n) => [n, { annuleeAt: null, remplaceeParNumero: null }]),
  );
  etat.panne = false;
});

describe("copie de convocation groupée au départ", () => {
  it("est branchée au registre du départ", () => {
    expect(RELECTURES_AU_DEPART.get("qualiopi-convocation")).toBe(relireCopieConvocation);
  });

  it("nominal : rien n'a bougé, elle part", async () => {
    expect(await lire()).toBeNull();
  });

  it("la convocation du stagiaire et l'ancienne copie ne sont pas relues", async () => {
    etat.panne = true;
    expect(await lire({ ...job, payload: {} })).toBeNull();
    expect(await lire({ ...job, payload: { copieEntreprise: true } })).toBeNull();
  });

  it("session annulée", async () => {
    etat.inscriptions = [inscrit("e1", { session: session({ statut: "annulee" }) }), inscrit("e2")];
    expect(await lire()).toBe("la session est annulée");
  });

  it("session effacée", async () => {
    etat.inscriptions = [];
    etat.session = null;
    expect(await lire()).toBe("la session n'existe plus");
  });

  it.each([{ dateDebut: new Date("2026-11-12T08:00:00Z") }, { dateFin: new Date("2026-11-13") }])(
    "dates changées",
    async (over) => {
      etat.inscriptions = [inscrit("e1", { session: session(over) }), inscrit("e2")];
      expect(await lire()).toBe("les dates de la session ont changé");
    },
  );

  it("lieu changé", async () => {
    etat.inscriptions = [
      inscrit("e1", { session: session({ lieuIntitule: "Salle des Pins" }) }),
      inscrit("e2"),
    ];
    expect(await lire()).toBe("le lieu de la session a changé");
  });

  it.each([
    ["abandon", [inscrit("e1"), inscrit("e2", { statut: "abandon" })]],
    ["inscription effacée", [inscrit("e1")]],
    ["stagiaire mis à l'écart", [inscrit("e1"), inscrit("e2", { trainee: { deletedAt: DEBUT } })]],
    ["autre entreprise", [inscrit("e1"), inscrit("e2", { clientId: "c-b" })]],
  ])("un stagiaire cité n'est plus inscrit : %s", async (_nom, inscriptions) => {
    etat.inscriptions = inscriptions;
    expect(await lire()).toMatch(/n'est plus inscrit/);
  });

  it("pièce annulée, remplacée ou disparue", async () => {
    etat.pieces.set("DOC-1", { annuleeAt: DEBUT, remplaceeParNumero: null });
    expect(await lire()).toBe("la pièce jointe DOC-1 est annulée");
    etat.pieces.set("DOC-1", { annuleeAt: null, remplaceeParNumero: "DOC-2" });
    expect(await lire()).toBe("la pièce jointe DOC-1 est remplacée");
    etat.pieces.delete("DOC-1");
    expect(await lire()).toBe("la pièce jointe DOC-1 n'existe plus");
  });

  it("lecture en panne : l'erreur remonte, rien n'est inventé", async () => {
    etat.panne = true;
    await expect(lire()).rejects.toThrow("base muette");
  });
});
