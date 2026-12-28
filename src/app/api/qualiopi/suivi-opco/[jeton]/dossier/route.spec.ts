/**
 * Téléchargement du dossier par l'entreprise : les conditions de l'envoi sont relues à CHAQUE
 * demande. Route et lecture du jeton réelles ; seuls la base et le stockage sont simulés.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  opcoSuiviMessage: { findUnique: vi.fn() },
  documentGenere: { findMany: vi.fn() },
  enrollment: { findMany: vi.fn() },
  clientFusion: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
const r2 = vi.hoisted(() => ({ signer: vi.fn() }));
vi.mock("@/lib/r2-storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  getSignedUrlR2: (...a: unknown[]) => r2.signer(...a),
}));

import { GET } from "./route";

const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCde";
const ZIP = "opco-suivi/d1/1--KIT-1_CONV-1--perimetre-entreprise.zip";
const ANCIEN = "opco-suivi/d1/1-salaries-du-client.zip";

const piece = (type: string, clientId: string | null, inscriptions = ["e1"]) => ({
  type,
  clientId,
  metadata: { perimetreEntreprise: { clientId: "c1", inscriptions } },
});

function message(
  p: { zipKey?: string; inter?: boolean; depot?: Date; clientDossier?: string; expire?: Date } = {},
) {
  db.opcoSuiviMessage.findUnique.mockResolvedValue({
    id: "m1",
    question: "depot",
    reponse: null,
    jetonExpireLe: p.expire ?? new Date(Date.now() + 86_400_000),
    suivi: {
      id: "s1",
      zipKey: p.zipKey ?? ZIP,
      zipNom: "dossier.zip",
      dossier: {
        id: "d1",
        depotFaitLe: p.depot ?? null,
        client: { id: p.clientDossier ?? "c1", opco: "atlas", opcoIdentifie: null },
        trainingSession: {
          titreSession: "IA au quotidien",
          interEntreprises: p.inter ?? true,
          client: { id: "c1", opco: "atlas", opcoIdentifie: null },
        },
      },
    },
  });
}

const telecharger = () =>
  GET(new Request("https://exemple.test/dossier"), { params: Promise.resolve({ jeton: JETON }) });

async function attendRefus(): Promise<void> {
  const r = await telecharger();
  expect(r.status).toBe(410);
  const page = await r.text();
  expect(page).toContain("n'est plus disponible au téléchargement");
  expect(page).not.toContain("Atlas");
  expect(r2.signer).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.stubEnv("OPCO_SUIVI_ENTREPRISE_ENABLED", "true");
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
  r2.signer.mockReset().mockResolvedValue("https://stockage.test/signe");
  db.documentGenere.findMany
    .mockReset()
    .mockResolvedValue([piece("kit_opco", null), piece("convention", "c1")]);
  db.enrollment.findMany.mockReset().mockResolvedValue([{ id: "e1", clientId: "c1" }]);
  db.clientFusion.findMany.mockReset().mockResolvedValue([]);
  message();
});
afterEach(() => vi.unstubAllEnvs());

describe("téléchargement du dossier", () => {
  it("dossier propre à l'entreprise → servi", async () => {
    const r = await telecharger();
    expect(r.status).toBe(302);
    expect(r.headers.get("Location")).toBe("https://stockage.test/signe");
  });

  it.each([
    ["ancien fichier", "opco-suivi/d1/1.zip"],
    ["fichier d'avant le contrôle de toutes les pièces", ANCIEN],
  ])("🔴 inter, %s → refusé", async (_nom, zipKey) => {
    message({ zipKey });
    await attendRefus();
  });

  it("🔴 inter : une personne a changé d'entreprise depuis l'envoi → refusé", async () => {
    db.enrollment.findMany.mockResolvedValue([{ id: "e1", clientId: "c2" }]);
    await attendRefus();
  });

  it("🔴 inter : une pièce du fichier n'est plus au registre → refusé", async () => {
    db.documentGenere.findMany.mockResolvedValue([piece("kit_opco", null)]);
    await attendRefus();
  });

  it("dossier déjà déposé → toujours servi : le financeur peut redemander des pièces", async () => {
    message({ depot: new Date("2026-12-01"), inter: false });
    expect((await telecharger()).status).toBe(302);
  });

  it("🔴 dossier déjà déposé, ancien fichier inter → refusé", async () => {
    message({ depot: new Date("2026-12-01"), zipKey: "opco-suivi/d1/1.zip" });
    await attendRefus();
  });

  it("🔴 dossier et session à deux entreprises différentes → refusé", async () => {
    message({ clientDossier: "c2", inter: false });
    await attendRefus();
  });

  it("🔴 contrôle illisible → refusé, jamais servi par défaut", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    db.documentGenere.findMany.mockRejectedValue(new Error("base indisponible"));
    await attendRefus();
    journal.mockRestore();
  });

  it("une seule entreprise : un ancien fichier reste servi, comme avant", async () => {
    message({ zipKey: "opco-suivi/d1/1.zip", inter: false });
    expect((await telecharger()).status).toBe(302);
    expect(db.documentGenere.findMany).not.toHaveBeenCalled();
  });

  it("lien expiré → page neutre, inchangée", async () => {
    message({ expire: new Date("2026-01-01") });
    expect((await telecharger()).status).toBe(404);
  });
});
