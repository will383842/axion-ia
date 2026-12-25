// L5c, temps 2 — de bout en bout au niveau service : le contact choisi à
// l'ouverture du lien est celui qui reçoit l'accusé des réponses.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ enqueue: vi.fn(), db: {} as Record<string, unknown> }));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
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
vi.mock("@/lib/prisma", () => ({ prisma: d.db }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: d.enqueue }));
vi.mock("@/server/visio/questionnaire-en-ligne/reponses", () => ({
  enregistrerReponsesEnLigne: vi
    .fn()
    .mockResolvedValue({ issue: "enregistre", clientId: "client", projetId: "p" }),
}));

import { GesteRefuse } from "@/server/visio/gestes-compte-rendu";
import { ouvrirLienEnLigne } from "@/server/visio/gestes-suivi";

import { envoyerReponsesAction } from "../[id]/[jeton]/actions";

const ID = "11111111-1111-4111-8111-111111111111";

interface Personne {
  id: string;
  clientId: string;
  statut: "actif" | "parti";
  adresses: Array<{ email: string; nature: string; effaceLe: Date | null }>;
}

const personne = (id: string, autre: Partial<Personne> = {}): Personne => ({
  id,
  clientId: "client",
  statut: "actif",
  adresses: [{ email: `${id}@exemple.fr`, nature: "pro", effaceLe: null }],
  ...autre,
});

const PERSONNES = [
  personne("alice"),
  personne("basile"),
  personne("ailleurs", { clientId: "autre-client" }),
  personne("parti", { statut: "parti" }),
  personne("efface", {
    adresses: [{ email: "x@exemple.fr", nature: "pro", effaceLe: new Date() }],
  }),
  personne("sans-adresse", { adresses: [] }),
];

let questionnaire: Record<string, unknown>;

Object.assign(d.db, {
  projet: { findUnique: vi.fn().mockResolvedValue(null) },
  questionnaireQuestion: { count: vi.fn().mockResolvedValue(2) },
  questionnaireCadrage: {
    findUnique: vi.fn(async () => ({ ...questionnaire })),
    update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      Object.assign(questionnaire, data);
    }),
  },
  clientContact: {
    findFirst: vi.fn(
      async (a: {
        where: { id: string; clientId: string };
        select: { adresses: { where: { effaceLe?: null } } };
      }) => {
        const p = PERSONNES.find((x) => x.id === a.where.id && x.clientId === a.where.clientId);
        if (!p) return null;
        const filtre = "effaceLe" in a.select.adresses.where;
        return { ...p, adresses: p.adresses.filter((x) => !filtre || x.effaceLe === null) };
      },
    ),
  },
});

const ouvrir = (contactId: string | null = null) => ouvrirLienEnLigne(d.db as never, ID, contactId);

async function repondre(): Promise<string[]> {
  const fd = new FormData();
  fd.set("questionnaireId", ID);
  fd.set("jeton", "a".repeat(43));
  fd.set("repondant", "saisie@ailleurs.fr");
  await expect(envoyerReponsesAction(fd)).rejects.toThrow("envoye=1");
  return d.enqueue.mock.calls
    .filter((c) => c[0] === "questionnaire-cadrage-recu")
    .map((c) => c[1] as string);
}

beforeEach(() => {
  d.enqueue.mockReset().mockResolvedValue({ enqueued: true });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  questionnaire = {
    id: ID,
    clientId: "client",
    projetId: "p",
    statut: "brouillon",
    contactDestinataireId: null,
  };
});

describe("le contact choisi à l'ouverture du lien reçoit l'accusé", () => {
  it("lien ouvert avec un contact, réponses envoyées : UN accusé à l'adresse de sa fiche", async () => {
    await expect(ouvrir("alice")).resolves.toContain("recevra un accusé");
    expect(questionnaire).toMatchObject({ mode: "en_ligne", statut: "copie" });
    expect(await repondre()).toEqual(["alice@exemple.fr"]);
  });

  it.each(["ailleurs", "parti", "efface", "sans-adresse", "inconnu"])(
    "contact « %s » : refus, rien n'est écrit",
    async (contactId) => {
      await expect(ouvrir(contactId)).rejects.toBeInstanceOf(GesteRefuse);
      expect(questionnaire).toMatchObject({ statut: "brouillon", contactDestinataireId: null });
      expect(questionnaire).not.toHaveProperty("mode");
    },
  );

  it("sans contact : le lien s'ouvre, le message le dit, aucun accusé", async () => {
    await expect(ouvrir()).resolves.toContain("aucune personne n'est choisie");
    expect(questionnaire).toMatchObject({ mode: "en_ligne", statut: "copie" });
    expect(await repondre()).toEqual([]);
  });

  it("réouverture sans nouveau choix : la personne désignée est gardée", async () => {
    await ouvrir("alice");
    await expect(ouvrir()).resolves.toContain("déjà choisie");
    expect(await repondre()).toEqual(["alice@exemple.fr"]);
  });

  it("réouverture sans choix, personne désignée partie : le message le dit", async () => {
    questionnaire["contactDestinataireId"] = "parti";
    await expect(ouvrir()).resolves.toContain("la personne choisie ne peut plus le recevoir");
  });

  it("réouverture avec un autre contact : le choix est remplacé", async () => {
    await ouvrir("alice");
    await ouvrir("basile");
    expect(await repondre()).toEqual(["basile@exemple.fr"]);
  });
});
