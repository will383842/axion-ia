/**
 * @vitest-environment node
 *
 * « J'ai essayé, pas de réponse » puis la reprise et les alertes, sur UN SEUL état en mémoire : la vraie action écrit, les vrais
 * passages lisent. Ce n'est pas un test par construction : si l'action écrivait `rappelPersonneAt`, la reprise ne trouverait plus rien.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const h = vi.hoisted(() => ({
  demandes: [] as Array<Record<string, unknown>>,
  evenements: [] as Array<Record<string, unknown>>,
  base: {} as never,
}));

function correspond(valeur: unknown, filtre: unknown): boolean {
  if (filtre === null) return valeur === null || valeur === undefined;
  if (filtre instanceof Date || typeof filtre !== "object") {
    return valeur instanceof Date && filtre instanceof Date
      ? valeur.getTime() === filtre.getTime()
      : valeur === filtre;
  }
  const f = filtre as Record<string, unknown>;
  const v = valeur as Date | string | null | undefined;
  const t = (x: unknown) => (x instanceof Date ? x.getTime() : (x as number));
  if ("not" in f && (v === null || v === undefined)) return false;
  if ("lte" in f && !(v && t(v) <= t(f.lte))) return false;
  if ("gte" in f && !(v && t(v) >= t(f.gte))) return false;
  if ("gt" in f && !(v && t(v) > t(f.gt))) return false;
  if ("in" in f && !(f.in as unknown[]).includes(v)) return false;
  return true;
}
function filtrer(lignes: Ligne[], where: Record<string, unknown>): Ligne[] {
  return lignes.filter((l) =>
    Object.entries(where).every(([k, f]) => {
      if (k === "details") {
        const d = l.details as Record<string, unknown> | null;
        return d?.demandeId === (f as { equals: unknown }).equals;
      }
      return correspond(l[k], f);
    }),
  );
}

const base = {
  teamMemberDemande: {
    findFirst: async (a: { where: Record<string, unknown> }) =>
      filtrer(h.demandes, a.where)[0] ?? null,
    findMany: async (a: { where: Record<string, unknown> }) => filtrer(h.demandes, a.where),
    updateMany: async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const l = filtrer(h.demandes, a.where);
      for (const x of l) Object.assign(x, a.data);
      return { count: l.length };
    },
  },
  teamMemberEvent: {
    findFirst: async (a: { where: Record<string, unknown> }) =>
      filtrer(h.evenements, a.where)[0] ?? null,
    create: async (a: { data: Record<string, unknown> }) => {
      h.evenements.push({ ...a.data, createdAt: new Date() });
      return {};
    },
  },
  emailLog: { findMany: async () => [] },
  submission: { findMany: async () => [{ id: "s1", companyName: "Boulangerie Martin" }] },
  teamMember: { findMany: async () => [{ id: "m1", firstName: "Camille" }] },
};

h.base = base as never;

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "iphash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => ({ id: "a1", statut: "signe", restreint: false }),
}));
vi.mock("@/features/apporteurs-reseau/signature", () => ({ etatDeLaPage: () => "signe" }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "equipe.fenetre_rappel" },
  interrupteurEquipeActif: async () => true,
}));
// Relais paresseux : `base` est défini après le hissage des imports.
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy({}, { get: (_c, k) => (h.base as Record<string | symbol, unknown>)[k] }),
}));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterDemandeNonRappelee: vi.fn(),
}));

import { passerAlertesDemandes } from "@/server/equipe/demandes/alertes-reprise";
import { passerRepriseDemandes } from "@/server/equipe/demandes/reprise";

import { indiquerEssaiPersonneAction } from "../actions";

const DEMANDE = "11111111-1111-4111-8111-111111111111";
const FIN = new Date("2026-12-14T09:00:00.000Z");
const APRES = new Date("2026-12-14T10:00:00.000Z");

function fd(): FormData {
  const f = new FormData();
  f.set("id", "a1");
  f.set("jeton", "j");
  f.set("demandeId", DEMANDE);
  return f;
}

beforeEach(() => {
  h.evenements = [];
  h.demandes = [
    {
      id: DEMANDE,
      submissionId: "s1",
      memberId: "m1",
      apporteurId: "a1",
      informe: "avec_coordonnees",
      regime: "autre",
      creeAt: new Date("2026-12-14T03:00:00.000Z"),
      transmiseAt: null,
      fenetreRappelFinAt: FIN,
      rappelPersonneAt: null,
      repriseAt: null,
      repriseMotif: null,
      rappelAxionAt: null,
      rappelAxionIssue: null,
      relance1At: null,
      relance2At: null,
      relancesMotif: null,
      calendlyEventId: null,
      issue: "en_cours",
    },
  ];
});

describe("essai, puis reprise, puis alertes (état partagé)", () => {
  it("l'essai n'écrit qu'un événement ; la reprise et l'alerte passent comme sans essai", async () => {
    expect(await indiquerEssaiPersonneAction(fd())).toEqual({ ok: true });
    expect(h.evenements.map((e) => e.action)).toEqual(["demande.essai_personne"]);
    expect(h.demandes[0]!.rappelPersonneAt).toBeNull();

    expect(await passerRepriseDemandes(APRES, base as never)).toEqual({ reprises: 1 });
    expect(h.demandes[0]).toMatchObject({ repriseAt: FIN, repriseMotif: "echeance" });

    const alerter = vi.fn().mockResolvedValue("envoye");
    expect(await passerAlertesDemandes(APRES, base as never, alerter)).toEqual({
      reprise: 1,
      nonRecontacte: 0,
    });
    expect(alerter).toHaveBeenCalledTimes(1);
  });

  it("après la reprise, un essai tardif est refusé et n'écrit rien", async () => {
    await passerRepriseDemandes(APRES, base as never);
    const avant = h.evenements.length;
    const r = await indiquerEssaiPersonneAction(fd());
    expect(r.ok).toBe(false);
    expect(h.evenements.length).toBe(avant);
  });
});
