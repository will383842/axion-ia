// L5c, temps 2 — l'accusé au client de ses réponses : au seul contact désigné, une fois,
// sans aucune réponse recopiée, et jamais au prix de l'enregistrement.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  enqueue: vi.fn(),
  enregistrer: vi.fn(),
  questionnaire: vi.fn(),
  contact: vi.fn(),
  capture: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({ captureException: d.capture }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn().mockResolvedValue("192.0.2.1") }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "empreinte" }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true }),
}));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/console" }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    projet: { findUnique: vi.fn().mockResolvedValue(null) },
    questionnaireCadrage: { findUnique: d.questionnaire },
    clientContact: { findFirst: d.contact },
  },
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: d.enqueue }));
vi.mock("@/server/visio/questionnaire-en-ligne/reponses", () => ({
  enregistrerReponsesEnLigne: d.enregistrer,
}));

import { envoyerReponsesAction } from "../[id]/[jeton]/actions";

const ID = "11111111-1111-4111-8111-111111111111";
const CLIENT = "22222222-2222-4222-8222-222222222222";
const CONTACT = "33333333-3333-4333-8333-333333333333";
const RETOUR = `REDIRECT /questionnaire/${ID}/${"a".repeat(43)}?envoye=1`;

const fiche = (autre: Record<string, unknown> = {}) => ({
  statut: "actif",
  civilite: "madame",
  prenom: "Alice",
  nomFamille: "Martin",
  adresses: [
    { email: "perso@exemple.fr", nature: "perso" },
    { email: "pro@exemple.fr", nature: "pro" },
  ],
  ...autre,
});

/** La fiche appartient à `clientDeLaFiche` : le double applique le filtre reçu. */
function poserContact(valeur: ReturnType<typeof fiche> | null, clientDeLaFiche = CLIENT) {
  d.contact.mockImplementation(async ({ where }: { where: { id: string; clientId?: string } }) =>
    where.id === CONTACT && (where.clientId ?? clientDeLaFiche) === clientDeLaFiche ? valeur : null,
  );
}

function envoyer() {
  const fd = new FormData();
  fd.set("questionnaireId", ID);
  fd.set("jeton", "a".repeat(43));
  fd.set("repondant", "saisie@ailleurs.fr, directrice");
  fd.set(`reponse_${CONTACT}`, "Notre secret de fabrication");
  return envoyerReponsesAction(fd);
}

const accuses = () => d.enqueue.mock.calls.filter((c) => c[0] === "questionnaire-cadrage-recu");

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  d.enqueue.mockResolvedValue({ enqueued: true });
  d.enregistrer.mockResolvedValue({ issue: "enregistre", clientId: CLIENT, projetId: "p" });
  d.questionnaire.mockResolvedValue({ contactDestinataireId: CONTACT });
  poserContact(fiche());
});

describe("accusé du questionnaire de cadrage", () => {
  it("part à l'adresse professionnelle de la fiche, clé fixe, repli, sans réponse", async () => {
    await expect(envoyer()).rejects.toThrow(RETOUR);
    expect(accuses()).toEqual([
      [
        "questionnaire-cadrage-recu",
        "pro@exemple.fr",
        "fr",
        {
          civilite: "madame",
          prenom: "Alice",
          nomFamille: "Martin",
          gabaritRepli: "contact-confirmed",
        },
        {
          jobId: `questionnaire-cadrage-recu-${ID}`,
          entityType: "QuestionnaireCadrage",
          entityId: ID,
          clientId: CLIENT,
        },
      ],
    ]);
  });

  it("les adresses effacées ne sont jamais lues", async () => {
    await expect(envoyer()).rejects.toThrow(RETOUR);
    expect(d.contact.mock.calls[0]?.[0].select.adresses.where).toEqual({ effaceLe: null });
  });

  it("rejeu ou double clic : un seul accusé", async () => {
    d.enregistrer
      .mockResolvedValueOnce({ issue: "enregistre", clientId: CLIENT, projetId: "p" })
      .mockResolvedValue({ issue: "deja_envoye" });
    await expect(envoyer()).rejects.toThrow(RETOUR);
    await expect(envoyer()).rejects.toThrow("REDIRECT");
    expect(accuses()).toHaveLength(1);
  });

  it.each([
    [
      "aucun contact désigné",
      () => d.questionnaire.mockResolvedValue({ contactDestinataireId: null }),
    ],
    ["contact absent", () => poserContact(null)],
    ["contact d'un autre client", () => poserContact(fiche(), "autre-client")],
    ["contact parti", () => poserContact(fiche({ statut: "parti" }))],
    ["adresse absente", () => poserContact(fiche({ adresses: [] }))],
  ])("%s : rien ne part, trace sans donnée personnelle", async (_cas, preparer) => {
    preparer();
    await expect(envoyer()).rejects.toThrow(RETOUR);
    expect(accuses()).toHaveLength(0);
    const traces = vi.mocked(console.warn).mock.calls.flat().join(" ");
    expect(traces).toContain(ID);
    expect(traces).not.toMatch(/@|Alice|Martin/);
  });

  it("adresse retenue par la liste de suppression : trace, l'envoi reste enregistré", async () => {
    d.enqueue.mockResolvedValue({ enqueued: false, retenu: "rebond" });
    await expect(envoyer()).rejects.toThrow(RETOUR);
    const traces = vi.mocked(console.warn).mock.calls.flat().join(" ");
    expect(traces).toContain("adresse retenue");
    expect(traces).not.toContain("@");
  });

  it("panne de la file : l'enregistrement n'échoue pas, Sentry sans donnée personnelle", async () => {
    d.enqueue.mockRejectedValue(new Error("pro@exemple.fr injoignable"));
    await expect(envoyer()).rejects.toThrow(RETOUR);
    const [erreur] = d.capture.mock.calls.at(-1) as [Error];
    expect(erreur.message).toContain("accusé non enfilé");
    expect(erreur.message).not.toContain("@");
  });
});
