// La page du bouton de l'e-mail « après notre échange » (2026-12-08) :
// afficher la page n'écrit RIEN et ne lit RIEN en base ; une signature fausse montre l'écran
// neutre ; le POST passe par l'action (limite de débit, réponse neutre).

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaAppels = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: () =>
        new Proxy(() => undefined, {
          get:
            () =>
            (...a: unknown[]) =>
              prismaAppels(...a),
          apply: (...a: unknown[]) => prismaAppels(...a),
        }),
    },
  ),
}));
const coeur = vi.hoisted(() => vi.fn());
vi.mock("@/features/commercial-application/demande-contrat", () => ({
  enregistrerDemandeContrat: (...a: unknown[]) => coeur(...a),
}));
const limite = vi.hoisted(() => vi.fn(async () => ({ allowed: true })));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...a: unknown[]) => (limite as (...x: unknown[]) => unknown)(...a),
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => "ua",
}));

import PageDemandeContrat, {
  metadata,
} from "@/app/apporteur/dossier/demande-contrat/[fiche]/[signature]/page";
import { demanderContratAction } from "@/app/apporteur/dossier/demande-contrat/[fiche]/[signature]/actions";
import { TEXTES_DEMANDE_CONTRAT as T } from "@/app/apporteur/dossier/demande-contrat/[fiche]/[signature]/textes";
import { lienDemandeContrat } from "@/features/commercial-application/jeton-demande-contrat";

const ID = "11111111-1111-4111-8111-111111111111";
const signature = () => (lienDemandeContrat(ID, new Date()) ?? "").split("/").pop() ?? "";

beforeEach(() => {
  vi.clearAllMocks();
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
  limite.mockResolvedValue({ allowed: true });
});

async function rendre(fiche: string, sig: string) {
  const el = await PageDemandeContrat({ params: Promise.resolve({ fiche, signature: sig }) });
  return renderToStaticMarkup(el);
}

describe("GET : la page", () => {
  it("lien valable : titre, bouton, engagement — et AUCUNE lecture ni écriture", async () => {
    const html = await rendre(ID, signature());
    expect(html).toContain("Recevoir votre contrat d&#x27;apporteur d&#x27;affaires");
    expect(html).toContain("Je souhaite devenir apporteur d&#x27;affaires – recevoir mon contrat");
    expect(html).toContain(
      "Aucun engagement : vous signerez seulement si le contrat vous convient.",
    );
    expect(coeur).not.toHaveBeenCalled();
    expect(prismaAppels).not.toHaveBeenCalled();
  });

  it("signature fausse, expirée ou fiche mal formée : écran neutre, bouton absent", async () => {
    for (const [f, s] of [
      [ID, "x.y"],
      [ID, "1." + "A".repeat(43)],
      ["pas-un-uuid", signature()],
    ] as const) {
      const html = await rendre(f, s);
      expect(html).toContain("Ce lien n&#x27;est plus valable");
      expect(html).not.toContain("recevoir mon contrat");
    }
    expect(coeur).not.toHaveBeenCalled();
  });

  it("jamais indexée, sans référent", () => {
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
    expect((metadata as { referrer?: string }).referrer).toBe("same-origin");
  });

  it("ne porte aucune donnée personnelle (ni adresse, ni nom) dans le rendu", async () => {
    const html = await rendre(ID, signature());
    expect(html).not.toContain("@");
    expect(html).not.toMatch(/Camille|Martin/);
  });
});

describe("POST : l'action", () => {
  const fd = (o: Record<string, string> = {}) => {
    const f = new FormData();
    f.set("demande", ID);
    f.set("signature", "sig");
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return f;
  };

  it("premier clic, déjà enregistrée, dossier déjà ouvert : trois textes", async () => {
    coeur.mockResolvedValueOnce({ ok: true, etat: "enregistree" });
    expect(await demanderContratAction(fd())).toEqual({ ok: true, message: T.merci });
    coeur.mockResolvedValueOnce({ ok: true, etat: "deja" });
    expect(await demanderContratAction(fd())).toEqual({ ok: true, message: T.deja });
    coeur.mockResolvedValueOnce({ ok: true, etat: "deja-en-route" });
    expect(await demanderContratAction(fd())).toEqual({ ok: true, message: T.dejaEnRoute });
  });

  it("refus du cœur, panne, champ piège, limite de débit : réponse neutre {ok:false}", async () => {
    coeur.mockResolvedValueOnce({ ok: false });
    expect(await demanderContratAction(fd())).toEqual({ ok: false });
    coeur.mockRejectedValueOnce(new Error("base"));
    expect(await demanderContratAction(fd())).toEqual({ ok: false });
    expect(await demanderContratAction(fd({ site: "http://spam" }))).toEqual({ ok: false });
    limite.mockResolvedValueOnce({ allowed: false });
    expect(await demanderContratAction(fd())).toEqual({ ok: false });
    expect(coeur).toHaveBeenCalledTimes(2);
  });

  it("la limite de débit refuse quand elle est indisponible", async () => {
    await demanderContratAction(fd());
    expect((limite.mock.calls[0] as unknown[])[1]).toMatchObject({ surPanne: "refuser" });
  });
});

describe("textes", () => {
  it("sans point d'exclamation", () => {
    for (const t of Object.values(T)) expect(t).not.toContain("!");
  });
});
