// POST /api/demande-client (lot L5) : GET sans écriture, jeton faux ou expiré, double POST = « déjà »,
// limite de débit, interrupteur éteint = aucune écriture.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  rate: vi.fn(),
  actif: vi.fn(),
  creneau: vi.fn(),
  rien: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/lib/client-ip", () => ({ ipDepuisEntetes: () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: (ip: string) => `h-${ip.length}` }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeTemoinClient: "equipe.garde_temoin_client" },
  interrupteurEquipeActif: m.actif,
}));
vi.mock("@/server/equipe/demandes/client-garde", () => ({
  enregistrerCreneauClient: m.creneau,
  enregistrerRienRecu: m.rien,
}));

import { GET, POST } from "../route";
import { signerLienClient } from "@/lib/equipe/lien-demande-client";

const ID = "11111111-2222-4333-8444-555555555555";

function requete(champs: Record<string, string>) {
  // Comme un formulaire HTML : application/x-www-form-urlencoded (aucune dépendance au multipart de l'exécution).
  return new Request("https://axion-ia.com/api/demande-client", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(champs).toString(),
  });
}
const statut = (r: Response) =>
  new URL(r.headers.get("Location")!, "https://x.test").searchParams.get("statut");

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "secret-de-test-assez-long");
  m.rate.mockReset().mockResolvedValue({ allowed: true });
  m.actif.mockReset().mockResolvedValue(true);
  m.creneau.mockReset().mockResolvedValue("ok");
  m.rien.mockReset().mockResolvedValue("ok");
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/demande-client", () => {
  it("le GET n'écrit rien (405)", async () => {
    const r = await GET();
    expect(r.status).toBe(405);
    expect(m.creneau).not.toHaveBeenCalled();
    expect(m.rien).not.toHaveBeenCalled();
  });

  it("jeton valide : écrit une fois, 303 vers la page, pas de référent", async () => {
    const jeton = signerLienClient(ID, "rien_recu", new Date())!;
    const r = await POST(requete({ id: ID, jeton, valeur: "rien_recu" }) as never);
    expect(r.status).toBe(303);
    expect(statut(r)).toBe("ok");
    expect(r.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(r.headers.get("Location")).toBe(`/fr/demande/${ID}/${jeton}?statut=ok`);
    expect(m.rien).toHaveBeenCalledTimes(1);
  });

  it("créneau : le code choisi est transmis, rien d'autre", async () => {
    const jeton = signerLienClient(ID, "creneau", new Date())!;
    await POST(requete({ id: ID, jeton, valeur: "2026-12-17_matin" }) as never);
    expect(m.creneau).toHaveBeenCalledWith(ID, "2026-12-17_matin", expect.any(Date));
  });

  it("la page du créneau permet aussi « je n'ai pas été appelé(e) »", async () => {
    const jeton = signerLienClient(ID, "creneau", new Date())!;
    await POST(requete({ id: ID, jeton, valeur: "rien_recu" }) as never);
    expect(m.rien).toHaveBeenCalledTimes(1);
    expect(m.creneau).not.toHaveBeenCalled();
  });

  it("le jeton du témoin ne choisit pas un créneau", async () => {
    const jeton = signerLienClient(ID, "rien_recu", new Date())!;
    await POST(requete({ id: ID, jeton, valeur: "2026-12-17_matin" }) as never);
    expect(m.creneau).not.toHaveBeenCalled();
  });

  it("double POST : le second rend « deja »", async () => {
    const jeton = signerLienClient(ID, "rien_recu", new Date())!;
    m.rien.mockResolvedValueOnce("ok").mockResolvedValueOnce("deja");
    expect(statut(await POST(requete({ id: ID, jeton, valeur: "rien_recu" }) as never))).toBe("ok");
    expect(statut(await POST(requete({ id: ID, jeton, valeur: "rien_recu" }) as never))).toBe(
      "deja",
    );
  });

  it("jeton falsifié : aucune écriture", async () => {
    const jeton = signerLienClient(ID, "rien_recu", new Date())!;
    const faux = jeton.slice(0, -2) + (jeton.endsWith("AA") ? "BB" : "AA");
    const r = await POST(requete({ id: ID, jeton: faux, valeur: "rien_recu" }) as never);
    expect(statut(r)).toBe("invalide");
    expect(m.rien).not.toHaveBeenCalled();
    expect(m.creneau).not.toHaveBeenCalled();
  });

  it("jeton expiré : « expire », aucune écriture", async () => {
    const vieux = new Date(Date.now() - 31 * 86_400_000);
    const jeton = signerLienClient(ID, "rien_recu", vieux)!;
    const r = await POST(requete({ id: ID, jeton, valeur: "rien_recu" }) as never);
    expect(statut(r)).toBe("expire");
    expect(m.rien).not.toHaveBeenCalled();
  });

  it("limite de débit : « limite », aucune lecture du jeton ni écriture", async () => {
    m.rate.mockResolvedValue({ allowed: false });
    const jeton = signerLienClient(ID, "rien_recu", new Date())!;
    const r = await POST(requete({ id: ID, jeton, valeur: "rien_recu" }) as never);
    expect(statut(r)).toBe("limite");
    expect(m.rien).not.toHaveBeenCalled();
  });

  it("interrupteur éteint : aucune écriture", async () => {
    m.actif.mockResolvedValue(false);
    const jeton = signerLienClient(ID, "rien_recu", new Date())!;
    const r = await POST(requete({ id: ID, jeton, valeur: "rien_recu" }) as never);
    expect(statut(r)).toBe("indisponible");
    expect(m.rien).not.toHaveBeenCalled();
  });

  it("adresse de retour : jamais une valeur libre", async () => {
    const r = await POST(requete({ id: "x/../y", jeton: "a b", valeur: "" }) as never);
    expect(r.headers.get("Location")).toBe("/fr/demande/lien?statut=invalide");
  });
});
