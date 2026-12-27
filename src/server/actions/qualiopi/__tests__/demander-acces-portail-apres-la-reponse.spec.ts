// @vitest-environment node
/**
 * Demande d'un lien d'accès au portail :
 *  - la réponse part avant tout travail (sa durée ne dit pas si l'adresse est connue) ;
 *  - compteur de débit en panne = demande refusée, avec la même réponse neutre.
 * Le VRAI limiteur tourne ici, sur un Redis simulé en panne ou en marche.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  taches: [] as Array<() => Promise<void>>,
  after: vi.fn(),
  demander: vi.fn(),
  capturer: vi.fn(),
  exec: vi.fn(),
  headers: vi.fn(),
  cles: [] as string[],
}));
vi.mock("next/server", () => ({ after: m.after }));
vi.mock("next/headers", () => ({ headers: m.headers, cookies: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => {
  const pipe = {
    zremrangebyscore: () => pipe,
    zadd: (cle: string) => {
      m.cles.push(cle);
      return pipe;
    },
    zcard: () => pipe,
    pexpire: () => pipe,
    exec: m.exec,
  };
  return { redis: { pipeline: () => pipe, zrem: async () => 1 } };
});
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: m.capturer }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireSuperAdmin: vi.fn(),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/qualiopi/portail/portail-service", () => ({
  creerAcces: vi.fn(),
  verifierToken: vi.fn(),
  revoquerAcces: vi.fn(),
  demanderAccesParEmail: m.demander,
}));

import { demanderAccesPortailAction } from "../portail";

const NEUTRE = { data: { ok: true } };
const demande = () => demanderAccesPortailAction({ email: "personne@exemple-fictif.fr" });
const jouerApres = async () => {
  for (const t of m.taches.splice(0)) await t();
};

describe("demanderAccesPortailAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.taches.length = 0;
    m.cles.length = 0;
    m.after.mockImplementation((t: () => Promise<void>) => void m.taches.push(t));
    m.headers.mockResolvedValue(new Headers());
    m.demander.mockResolvedValue(undefined);
    m.exec.mockResolvedValue([
      [null, 0],
      [null, 1],
      [null, 1],
      [null, 1],
    ]);
  });

  it("répond avant de créer l'accès et d'envoyer le lien", async () => {
    expect(await demande()).toEqual(NEUTRE);
    expect(m.demander).not.toHaveBeenCalled();
    await jouerApres();
    expect(m.demander).toHaveBeenCalledWith("personne@exemple-fictif.fr");
  });

  it("une erreur d'envoi ne change pas la réponse et remonte à Sentry", async () => {
    m.demander.mockRejectedValue(new Error("file en panne"));
    expect(await demande()).toEqual(NEUTRE);
    await expect(jouerApres()).resolves.toBeUndefined();
    expect(m.capturer).toHaveBeenCalledTimes(1);
  });

  it("compteur en panne : même réponse, aucun envoi", async () => {
    m.exec.mockRejectedValue(new Error("Redis injoignable"));
    expect(await demande()).toEqual(NEUTRE);
    await jouerApres();
    expect(m.demander).not.toHaveBeenCalled();
  });

  it("IP puis adresse : une IP refusée ne consomme pas le quota de l'adresse", async () => {
    const compteur = (n: number) => [
      [null, 0],
      [null, 1],
      [null, n],
      [null, 1],
    ];
    await demande();
    expect(m.cles).toHaveLength(2);
    expect(m.cles[1]).toContain("portail:reacces:email:personne@exemple-fictif.fr");

    m.taches.length = 0;
    m.cles.length = 0;
    m.exec.mockResolvedValueOnce(compteur(6));
    expect(await demande()).toEqual(NEUTRE);
    expect(m.cles).toHaveLength(1);
    expect(m.taches).toHaveLength(0);

    m.exec.mockResolvedValueOnce(compteur(1)).mockResolvedValueOnce(compteur(11));
    expect(await demande()).toEqual(NEUTRE);
    expect(m.taches).toHaveLength(0);
  });

  it("si la programmation après la réponse est refusée, le lien part quand même", async () => {
    m.after.mockImplementation(() => {
      throw new Error("hors d'une requête");
    });
    expect(await demande()).toEqual(NEUTRE);
    expect(m.demander).toHaveBeenCalledTimes(1);
  });

  it("adresse du demandeur illisible : même réponse, aucun envoi", async () => {
    m.headers.mockRejectedValue(new Error("en-têtes indisponibles"));
    expect(await demande()).toEqual(NEUTRE);
    await jouerApres();
    expect(m.demander).not.toHaveBeenCalled();
  });
});
