/** Un envoi qui remplit le champ piège est GARDÉ et marqué, jamais jeté. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { creer, maj, lire, limite, ranger, prevenir, vider } = vi.hoisted(() => ({
  creer: vi.fn(),
  maj: vi.fn(),
  lire: vi.fn(),
  limite: vi.fn(),
  ranger: vi.fn(),
  prevenir: vi.fn(),
  vider: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { activityLog: { create: creer, update: maj, findFirst: lire, updateMany: vider } },
}));
vi.mock("@/lib/client-ip", async (original) => ({
  ...(await original<typeof import("@/lib/client-ip-core")>()),
  getClientIp: async () => "203.0.113.7",
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: limite }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "empreinte-ip" }));
vi.mock("@/server/careers/cv-storage", () => ({ storeCv: ranger, CV_MAX_BYTES: 8 * 1024 * 1024 }));
vi.mock("@/server/notifications/apres-reponse", () => ({ notifyApresReponse: prevenir }));

import { decryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  ACTION_ENVOI_GARDE,
  MARQUE_COUPE,
  retenirEnvoiPiege,
  retirerEnvoisRetenus,
} from "../envois-pieges";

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
const contenu = (i = 0) => {
  const derniere = maj.mock.calls.at(-1)?.[0].data.changes ?? gardes()[i].changes;
  return JSON.parse(decryptPii(derniere.contenu) as string);
};
const fichier = (nom: string) => new File(["x"], nom);

beforeEach(() => {
  creer.mockReset().mockResolvedValue({ id: "ligne-1" });
  maj.mockReset().mockResolvedValue({ id: "ligne-1" });
  lire.mockReset().mockResolvedValue(null);
  vider.mockReset().mockResolvedValue({ count: 1 });
  ranger.mockReset().mockResolvedValue("/stockage/x/cv.pdf");
  limite.mockReset().mockResolvedValue({ allowed: true });
  prevenir.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("retenirEnvoiPiege", () => {
  it("garde la saisie, sans le champ piège ni le jeton, et la marque à vérifier", async () => {
    expect(await retenirEnvoiPiege("contact", "claire.fr", saisie())).toEqual({
      fichiersNonGardes: 0,
    });
    expect(gardes()).toHaveLength(1);
    expect(gardes()[0].changes).toMatchObject({
      formulaire: "contact",
      forme: "domaine",
      robot: false,
      empreinte: hashEmailForLookup("claire@example.invalid"),
    });
    const { champs } = contenu();
    expect(champs.message).toContain("formation");
    expect(champs).not.toHaveProperty("ax_reserve");
    expect(champs).not.toHaveProperty("cf-turnstile-response");
    expect(prevenir).not.toHaveBeenCalled();
  });

  it("accepte aussi un objet (formulaires sans FormData)", async () => {
    await retenirEnvoiPiege("x", "x", { email: "a@example.invalid", reponses: ["a", "b"] });
    expect(contenu().champs.reponses).toContain("b");
  });

  it("lit l'adresse rangée dans un champ JSON (payload)", async () => {
    const fd = new FormData();
    fd.set("payload", JSON.stringify({ identite: { email: "j@example.invalid" } }));
    await retenirEnvoiPiege("candidature-commerciale", "x", fd);
    expect(gardes()[0].changes.empreinte).toBe(hashEmailForLookup("j@example.invalid"));
  });

  it("plafond : 10 par heure et par connexion ; au-delà false, et RIEN en base", async () => {
    await retenirEnvoiPiege("contact", "x", saisie());
    expect(limite.mock.calls[0]).toEqual([
      "champ-piege:garde:203.0.113.7",
      { limit: 10, windowSec: 3600 },
    ]);
    creer.mockClear();
    limite.mockResolvedValue({ allowed: false });
    expect(await retenirEnvoiPiege("contact", "x", saisie())).toBe(false);
    expect(creer).not.toHaveBeenCalled();
  });

  it("rafale ou liens : marqué robot, mais les fichiers sont gardés quand même", async () => {
    limite.mockImplementation(async (cle: string) => ({ allowed: !cle.includes("rafale") }));
    const fd = saisie();
    fd.set("cv", fichier("cv.pdf"));
    fd.set("photo", fichier("moi.HEIC"));
    expect(await retenirEnvoiPiege("candidature-emploi", "x", fd)).toEqual({
      fichiersNonGardes: 0,
    });
    expect(gardes()[0].changes.robot).toBe(true);
    expect(ranger).toHaveBeenCalledTimes(2);
  });

  it("trois liens ordinaires (LinkedIn, GitHub, site) ne font pas un robot", async () => {
    await retenirEnvoiPiege(
      "candidature-emploi",
      "x",
      saisie({ message: "https://a.invalid https://b.invalid https://c.invalid" }),
    );
    expect(gardes()[0].changes.robot).toBe(false);
  });

  it("fichier non conservé : compté, pour que l'écran le dise", async () => {
    ranger.mockRejectedValue(new Error("disque"));
    const fd = saisie();
    fd.set("a", fichier("a.pdf"));
    fd.set("b", fichier("b.exe"));
    expect(await retenirEnvoiPiege("candidature-emploi", "x", fd)).toEqual({
      fichiersNonGardes: 2,
    });
  });

  it("au-delà de trois fichiers, les suivants sont comptés, pas oubliés", async () => {
    const fd = saisie();
    for (const n of ["a", "b", "c", "d"]) fd.set(n, fichier(`${n}.pdf`));
    expect(await retenirEnvoiPiege("x", "x", fd)).toEqual({ fichiersNonGardes: 1 });
    expect(contenu().fichiers).toHaveLength(4);
  });

  it("un texte trop long est coupé ET le dit", async () => {
    await retenirEnvoiPiege("contact", "x", saisie({ message: "a".repeat(25_000) }));
    expect(contenu().champs.message.endsWith(MARQUE_COUPE)).toBe(true);
  });

  it("formulaire anonyme : ni IP, ni adresse, ni heure ; l'empreinte de retrait est rangée", async () => {
    await retenirEnvoiPiege(
      "barometre-questionnaire",
      "x",
      { q1: "a", codeRetraitHash: "ab", website: "x" },
      { anonyme: true, codeRetraitHash: "ab" },
    );
    const traces = creer.mock.calls.map((c) => c[0].data);
    expect(traces.map((d) => d.ipAddress)).toEqual([null, null]);
    expect(gardes()[0].changes).toMatchObject({ codeRetraitHash: "ab", empreinte: null });
    for (const trace of traces) {
      expect(trace.createdAt.toISOString()).toMatch(/T00:00:00\.000Z$/);
    }
    expect(contenu().champs).not.toHaveProperty("codeRetraitHash");
    expect(limite.mock.calls[0]![0]).not.toContain("203.0.113.7");
  });

  it("retrait par code : vide l'envoi gardé portant cette empreinte, et lui seul", async () => {
    await retirerEnvoisRetenus("ab");
    expect(vider).toHaveBeenCalledWith({
      where: { action: ACTION_ENVOI_GARDE, changes: { path: ["codeRetraitHash"], equals: "ab" } },
      data: { changes: { retireLe: expect.stringMatching(/T00:00:00\.000Z$/) } },
    });
  });

  it("deuxième étape : reprend le prénom, l'adresse et l'empreinte de la première", async () => {
    await retenirEnvoiPiege("lead", "x", saisie(), { suiteId: "lien-1" });
    lire.mockResolvedValue({ changes: gardes()[0].changes });
    creer.mockClear();
    await retenirEnvoiPiege("lead (étape 2)", undefined, { telephone: "0" }, { suiteDe: "lien-1" });
    expect(lire.mock.calls[0]![0].where.changes).toEqual({ path: ["suiteId"], equals: "lien-1" });
    expect(gardes()[0].changes.empreinte).toBe(hashEmailForLookup("claire@example.invalid"));
    expect(contenu().champs).toMatchObject({
      etape1_prenom: "Claire",
      etape1_email: "claire@example.invalid",
    });
  });

  it.each([
    ["reclamation", "La salle était froide."],
    ["appel-rappel", "Rappelez-moi."],
    ["contact", "Au titre du RGPD, supprimez mes données."],
    ["contact", "Merci d'effacer toutes mes coordonnées."],
  ])("%s : prévient l'équipe, sans aucune donnée de la personne", async (formulaire, message) => {
    await retenirEnvoiPiege(formulaire, "x", saisie({ message }));
    expect(prevenir).toHaveBeenCalledTimes(1);
    const envoye = JSON.stringify(prevenir.mock.calls[0]![0]);
    expect(envoye).toContain("envois-a-verifier");
    for (const donnee of ["Claire", "example.invalid", message]) {
      expect(envoye).not.toContain(donnee);
    }
  });

  it("base en panne : rend false, pour que la personne ne lise jamais « envoyé »", async () => {
    creer.mockRejectedValue(new Error("base"));
    expect(await retenirEnvoiPiege("contact", "x", saisie())).toBe(false);
  });

  it.each([
    "Je demande l'effacement de mes données.",
    "Suppression de mes données, merci.",
    "Je souhaite un accès à mes données.",
    "Merci de supprimer mon compte.",
    "Je voudrais une copie de l'ensemble de mes informations.",
    "Quelles données me concernant détenez-vous ?",
    "Mes données doivent être supprimées.",
    "Je demande que mes données soient effacées.",
    "Effacez-moi de votre base.",
  ])("demande sur les données (« %s ») : prévient l'équipe", async (message) => {
    await retenirEnvoiPiege("contact", "x", saisie({ message }));
    expect(prevenir).toHaveBeenCalledTimes(1);
  });

  it.each([
    "Nous voulons une formation sur les données de nos clients.",
    "Comment accéder à la formation ?",
    "Je souhaite supprimer les tâches répétitives de mon équipe.",
  ])("message ordinaire (« %s ») : aucune alerte", async (message) => {
    await retenirEnvoiPiege("contact", "x", saisie({ message }));
    expect(prevenir).not.toHaveBeenCalled();
  });

  it("une alerte par nature et par heure : quarante réclamations n'épuisent pas le quota", async () => {
    for (let i = 0; i < 40; i++) {
      creer.mockResolvedValue({ id: `ligne-${i}` });
      await retenirEnvoiPiege("reclamation", "x", saisie());
    }
    await retenirEnvoiPiege("appel-rappel", "x", saisie());
    const cles = new Set(prevenir.mock.calls.map((c) => c[0].dedupKey));
    expect(cles.size).toBe(2);
    for (const [alerte] of prevenir.mock.calls) expect(alerte.dedupTtlSec).toBe(3600);
  });

  it("base en panne : aucun fichier n'est écrit sur le disque", async () => {
    creer.mockRejectedValue(new Error("base"));
    const fd = saisie();
    fd.set("cv", fichier("cv.pdf"));
    expect(await retenirEnvoiPiege("candidature-emploi", "x", fd)).toBe(false);
    expect(ranger).not.toHaveBeenCalled();
  });

  it("chemin non inscrit après coup : les fichiers sont annoncés non gardés", async () => {
    maj.mockRejectedValue(new Error("base"));
    const fd = saisie();
    fd.set("cv", fichier("cv.pdf"));
    expect(await retenirEnvoiPiege("candidature-emploi", "x", fd)).toEqual({
      fichiersNonGardes: 1,
    });
  });
});
