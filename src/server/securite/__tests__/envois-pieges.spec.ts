/** Un envoi qui remplit le champ piège est GARDÉ et marqué, jamais jeté. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { creer, limite, ranger } = vi.hoisted(() => ({
  creer: vi.fn(),
  limite: vi.fn(),
  ranger: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: creer } } }));
vi.mock("@/lib/client-ip", async (original) => ({
  ...(await original<typeof import("@/lib/client-ip-core")>()),
  getClientIp: async () => "203.0.113.7",
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: limite }));
vi.mock("@/server/careers/cv-storage", () => ({ storeCv: ranger, CV_MAX_BYTES: 8 * 1024 * 1024 }));

import { decryptPii } from "@/lib/pii-crypto";
import { ACTION_ENVOI_GARDE, retenirEnvoiPiege } from "../envois-pieges";

const saisie = (extra: Record<string, string> = {}): FormData => {
  const fd = new FormData();
  const champs: Record<string, string> = {
    prenom: "Claire",
    email: "claire@example.invalid",
    message: "Bonjour, je voudrais un échange sur une formation.",
    ax_reserve: "claire.fr",
    "cf-turnstile-response": "jeton",
    ...extra,
  };
  for (const [k, v] of Object.entries(champs)) fd.set(k, v);
  return fd;
};

const gardes = () =>
  creer.mock.calls.map((c) => c[0].data).filter((d) => d.action === ACTION_ENVOI_GARDE);
const contenu = (i = 0) => JSON.parse(decryptPii(gardes()[i].changes.contenu) as string);

beforeEach(() => {
  creer.mockReset().mockResolvedValue({});
  ranger.mockReset().mockResolvedValue("/stockage/x/cv.pdf");
  limite.mockReset().mockResolvedValue({ allowed: true });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("retenirEnvoiPiege", () => {
  it("garde la saisie, sans le champ piège ni le jeton, et la marque à vérifier", async () => {
    expect(await retenirEnvoiPiege("contact", "claire.fr", saisie())).toBe(true);
    expect(gardes()).toHaveLength(1);
    expect(gardes()[0].changes).toMatchObject({
      formulaire: "contact",
      forme: "domaine",
      robot: false,
    });
    expect(gardes()[0].changes.empreinte).toMatch(/^[0-9a-f]{64}$/);
    const { champs } = contenu();
    expect(champs.email).toBe("claire@example.invalid");
    expect(champs.message).toContain("formation");
    expect(champs).not.toHaveProperty("ax_reserve");
    expect(champs).not.toHaveProperty("cf-turnstile-response");
  });

  it("accepte aussi un objet (formulaires sans FormData)", async () => {
    await retenirEnvoiPiege("barometre", "x", { email: "a@example.invalid", reponses: ["a", "b"] });
    expect(contenu().champs.reponses).toContain("b");
  });

  it("garde le fichier joint d'une personne", async () => {
    const fd = saisie();
    fd.set("cv", new File(["%PDF-1.4 x"], "cv.pdf", { type: "application/pdf" }));
    await retenirEnvoiPiege("candidature-emploi", "x", fd);
    expect(ranger).toHaveBeenCalledTimes(1);
    expect(contenu().fichiers[0]).toMatchObject({
      champ: "cv",
      nom: "cv.pdf",
      chemin: "/stockage/x/cv.pdf",
    });
  });

  it("liens en masse : marqué robot, gardé, sans stocker le fichier", async () => {
    const fd = saisie({ message: "http://a.invalid http://b.invalid https://c.invalid" });
    fd.set("cv", new File(["x"], "cv.pdf"));
    await retenirEnvoiPiege("contact", "x", fd);
    expect(gardes()[0].changes.robot).toBe(true);
    expect(ranger).not.toHaveBeenCalled();
  });

  it("au-delà du plafond par connexion : plus rien d'ajouté, la trace reste", async () => {
    limite.mockResolvedValue({ allowed: false });
    expect(await retenirEnvoiPiege("contact", "x", saisie())).toBe(true);
    expect(gardes()).toHaveLength(0);
    expect(creer).toHaveBeenCalled();
  });

  it("base en panne : rend false, pour que la personne ne lise jamais « envoyé »", async () => {
    creer.mockRejectedValue(new Error("base"));
    expect(await retenirEnvoiPiege("contact", "x", saisie())).toBe(false);
  });
});
