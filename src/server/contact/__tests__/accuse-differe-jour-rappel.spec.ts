// @vitest-environment node

/**
 * [DEM-1h] Accusé DIFFÉRÉ d'une demande venue d'une page : le jour promis part de la réception de la
 * demande (pas de l'envoi), n'existe que si `equipe.fenetre_rappel` est allumé et que la personne a
 * demandé un rappel, et reste une date (« lundi 7 décembre »).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  findUnique: vi.fn(),
  count: vi.fn(),
  enqueueEmail: vi.fn(),
  demande: vi.fn(),
  membre: vi.fn(),
  interrupteur: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { findUnique: h.findUnique },
    submissionAttachment: { count: h.count },
    teamMemberDemande: { findUnique: h.demande },
    teamMember: { findUnique: h.membre },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v ? v.replace(/^enc:/, "") : v),
  encryptPii: (v: string | null) => v,
  PII_DECRYPT_PLACEHOLDER: "[encrypted — key missing]",
  isDecryptedEmailUsable: (v: string | null) => Boolean(v && v.includes("@")),
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: h.enqueueEmail }));
vi.mock("@/server/equipe/interrupteurs", () => ({ interrupteurEquipeActif: h.interrupteur }));

import { envoyerAccuseDiffere } from "../accuse-contact";

const SUB = "11111111-1111-4111-8111-111111111111";
// Lundi 7 décembre 2026, 10 h 05 à Paris ; l'accusé part le lendemain, pièces jointes enfin reçues.
const RECUE = new Date(Date.UTC(2026, 11, 7, 9, 5));

const demande = () => ({
  contactName: "enc:Exemple Test",
  contactEmail: "enc:client@example.invalid",
  locale: "fr",
  companyName: "—",
  sector: null,
  employeesCount: null,
  details: { unifiedType: "audit", accuseDiffere: "contact-confirmed", equipe: { slug: "marie" } },
  deletedAt: null,
  submittedAt: RECUE,
});

function ligne(o: { rappelSouhaite: boolean; transmiseAt: Date | null; informe?: string }) {
  h.demande.mockResolvedValue({
    memberId: "m-1",
    informe: o.transmiseAt ? "avec_coordonnees" : "non_envoye_interrupteur",
    ...o,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  h.count.mockResolvedValue(1);
  h.enqueueEmail.mockResolvedValue({ enqueued: true });
  h.findUnique.mockResolvedValue(demande());
  h.membre.mockResolvedValue({ firstName: "Marie", slug: "marie", categoryAnswers: null });
  h.interrupteur.mockResolvedValue(true);
});

const equipeEnvoye = () => h.enqueueEmail.mock.calls[0]![3].equipe;

describe("jour du rappel dans l'accusé différé", () => {
  it("souhait de rappel, personne non informée : lundi 7 décembre (2 h ouvrées après réception)", async () => {
    ligne({ rappelSouhaite: true, transmiseAt: null });
    await envoyerAccuseDiffere(SUB);
    expect(equipeEnvoye().rappelLe).toBe("lundi 7 décembre");
  });

  it("fenêtre ouverte (personne informée) : la fenêtre de 4 h s'ajoute, 10 h 05 → 16 h 05 le même jour", async () => {
    ligne({ rappelSouhaite: true, transmiseAt: RECUE });
    await envoyerAccuseDiffere(SUB);
    expect(equipeEnvoye().rappelLe).toBe("lundi 7 décembre");
  });

  it("le jour part de la réception, pas de l'envoi : demande reçue lundi 17 h 30 → mardi 8 décembre", async () => {
    h.findUnique.mockResolvedValue({
      ...demande(),
      submittedAt: new Date(Date.UTC(2026, 11, 7, 16, 30)),
    });
    ligne({ rappelSouhaite: true, transmiseAt: RECUE });
    await envoyerAccuseDiffere(SUB);
    expect(equipeEnvoye().rappelLe).toBe("mardi 8 décembre");
  });

  it("avec coordonnées, #7 pas encore parti à l'envoi de l'accusé : la fenêtre compte, lundi 14 h → mardi 8 décembre", async () => {
    h.findUnique.mockResolvedValue({
      ...demande(),
      submittedAt: new Date(Date.UTC(2026, 11, 7, 13, 0)),
    });
    ligne({ rappelSouhaite: true, transmiseAt: null, informe: "avec_coordonnees" });
    await envoyerAccuseDiffere(SUB);
    expect(equipeEnvoye().rappelLe).toBe("mardi 8 décembre");
  });

  it("personne informée SANS coordonnées : aucune fenêtre, lundi 14 h → lundi 7 décembre", async () => {
    h.findUnique.mockResolvedValue({
      ...demande(),
      submittedAt: new Date(Date.UTC(2026, 11, 7, 13, 0)),
    });
    ligne({ rappelSouhaite: true, transmiseAt: RECUE, informe: "sans_coordonnees_deja_suivie" });
    await envoyerAccuseDiffere(SUB);
    expect(equipeEnvoye().rappelLe).toBe("lundi 7 décembre");
  });

  it("sans coordonnées : l'accusé ne dit pas que la personne est informée du souhait (audit n°20)", async () => {
    ligne({ rappelSouhaite: true, transmiseAt: RECUE, informe: "sans_coordonnees_deja_suivie" });
    await envoyerAccuseDiffere(SUB);
    expect(equipeEnvoye().rappelSouhaite).toBe(false);
    h.enqueueEmail.mockClear();
    ligne({ rappelSouhaite: true, transmiseAt: RECUE, informe: "avec_coordonnees" });
    await envoyerAccuseDiffere(SUB);
    expect(equipeEnvoye().rappelSouhaite).toBe(true);
  });

  it("sans souhait de rappel : aucun jour", async () => {
    ligne({ rappelSouhaite: false, transmiseAt: null });
    await envoyerAccuseDiffere(SUB);
    expect(equipeEnvoye()).not.toHaveProperty("rappelLe");
  });

  it("interrupteur éteint : textes actuels, aucun jour", async () => {
    h.interrupteur.mockResolvedValue(false);
    ligne({ rappelSouhaite: true, transmiseAt: null });
    await envoyerAccuseDiffere(SUB);
    expect(equipeEnvoye()).not.toHaveProperty("rappelLe");
  });

  it("interrupteur illisible : textes actuels, l'accusé part quand même", async () => {
    h.interrupteur.mockRejectedValue(new Error("base indisponible"));
    ligne({ rappelSouhaite: true, transmiseAt: null });
    expect(await envoyerAccuseDiffere(SUB)).toBe(true);
    expect(equipeEnvoye()).not.toHaveProperty("rappelLe");
  });
});

describe("accusé différé sous le régime garde + appel [D10]", () => {
  const lundi21 = () => ({
    ...demande(),
    submittedAt: new Date(Date.UTC(2026, 11, 21, 14, 30)),
  });
  const ligneAppel = (promesseClientAt: Date | null) =>
    h.demande.mockResolvedValue({
      memberId: "m-1",
      informe: "avec_coordonnees",
      rappelSouhaite: true,
      transmiseAt: null,
      regime: "appel_v4",
      promesseClientAt,
    });

  it("promesse vers 19 h : mardi 22 décembre (et non lundi, fenêtre ancienne)", async () => {
    h.findUnique.mockResolvedValue(lundi21());
    ligneAppel(new Date(Date.UTC(2026, 11, 21, 18, 0)));
    await envoyerAccuseDiffere(SUB);
    expect(equipeEnvoye().rappelLe).toBe("mardi 22 décembre");
  });

  it("promesse la veille d'un week-end après 18 h : lundi", async () => {
    h.findUnique.mockResolvedValue(lundi21());
    ligneAppel(new Date(Date.UTC(2026, 11, 18, 18, 0)));
    await envoyerAccuseDiffere(SUB);
    expect(equipeEnvoye().rappelLe).toBe("lundi 21 décembre");
  });

  it("heure non écrite : phrase sans jour, l'accusé part", async () => {
    h.findUnique.mockResolvedValue(lundi21());
    ligneAppel(null);
    expect(await envoyerAccuseDiffere(SUB)).toBe(true);
    expect(equipeEnvoye()).not.toHaveProperty("rappelLe");
  });
});
