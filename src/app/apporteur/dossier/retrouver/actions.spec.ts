// « Retrouver mon espace » : la réponse ne dit JAMAIS si l'adresse est celle d'un apporteur ;
// le lien part seulement à une fiche du réseau (pas refusée ni résiliée), dans la limite des
// envois ; un robot (champ piège) et un abus n'envoient rien.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  fiche: vi.fn(),
  envoyer: vi.fn(),
  limite: vi.fn(),
  renouveler: vi.fn(async (..._a: unknown[]) => "envoye"),
  refusee: vi.fn(async (..._a: unknown[]) => undefined),
  logs: vi.fn(async (..._a: unknown[]) => [] as unknown[]),
  noter: vi.fn(async (..._a: unknown[]) => undefined),
  argent: vi.fn<(...a: unknown[]) => Promise<boolean>>(async () => false),
  marque: vi.fn<(...a: unknown[]) => Promise<boolean>>(async () => false),
  alerteMarque: vi.fn(async (..._a: unknown[]) => undefined),
  factures: vi.fn<(...a: unknown[]) => Promise<boolean>>(async () => false),
  retrait: vi.fn<(...a: unknown[]) => Promise<unknown>>(async () => null),
}));
vi.mock("@/features/apporteurs-reseau/espace-solde", () => ({
  facturesAGarder: (...a: unknown[]) => h.factures(...a),
}));
vi.mock("@/features/apporteurs-reseau/changement-email-blocages", () => ({
  oppositionSansRetourActive: (...a: unknown[]) => h.marque(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: (...a: unknown[]) => h.fiche(...a) },
    emailLog: { findMany: (...a: unknown[]) => h.logs(...a) },
  },
}));
vi.mock("@/features/apporteurs-reseau/renouvellement-lien", () => ({
  renouvelerLienExpire: (...a: unknown[]) => h.renouveler(...a),
  alerterDemandeLienRefusee: (...a: unknown[]) => h.refusee(...a),
  alerterLienBloqueParContestation: (...a: unknown[]) => h.alerteMarque(...a),
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({
  envoyer: (...a: unknown[]) => h.envoyer(...a),
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  argentEnJeu: (...a: unknown[]) => h.argent(...a),
  retraitDe: (...a: unknown[]) => h.retrait(...a),
}));
vi.mock("@/features/apporteurs-reseau/journal-connexions-requete", () => ({
  noterConnexionDeLaRequete: (...a: unknown[]) => h.noter(...a),
}));
vi.mock("@/features/apporteurs-reseau/jeton", () => ({
  urlDossier: (id: string, v: number) => `https://axion-ia.com/apporteur/dossier/${id}/jeton-v${v}`,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: (...a: unknown[]) => h.limite(...a) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.7" }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => {
    if (v === "corrompu") throw new Error("[pii-crypto] tag length mismatch");
    if (v === "sans-cle") return "[encrypted — key missing]";
    return v ? v.replace(/^(chiffre:|enc:v1:)/, "") : v;
  },
  PII_DECRYPT_PLACEHOLDER: "[encrypted — key missing]",
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string) => (e ? `h:${e}` : null),
}));

import { demanderLienEspace } from "./actions";
import { MESSAGE_RETROUVER } from "./messages";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const demande = (champs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return demanderLienEspace(undefined, f);
};

beforeEach(() => {
  vi.clearAllMocks();
  h.limite.mockResolvedValue({ allowed: true });
  h.envoyer.mockResolvedValue("envoye");
  h.fiche.mockResolvedValue(null);
  h.marque.mockResolvedValue(false);
});

describe("la réponse est toujours la même", () => {
  it("adresse inconnue : le message générique, aucun envoi", async () => {
    expect(await demande({ email: "inconnue@exemple.fr" })).toEqual({
      envoye: true,
      message: MESSAGE_RETROUVER,
    });
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("apporteur signé : le même message, et son lien part", async () => {
    h.fiche.mockResolvedValue({
      id: ID,
      prenom: "Claire",
      statut: "signe",
      versionLien: 3,
      email: "chiffre:claire.enregistree@exemple.fr",
    });
    expect(await demande({ email: " Claire@Exemple.fr " })).toEqual({
      envoye: true,
      message: MESSAGE_RETROUVER,
    });
    expect(h.fiche).toHaveBeenCalledWith(
      expect.objectContaining({ where: { emailHash: "h:claire@exemple.fr" } }),
    );
    expect(h.envoyer).toHaveBeenCalledWith({
      gabarit: "apporteur-lien-espace",
      // l'adresse ENREGISTRÉE, pas celle saisie
      destinataire: "claire.enregistree@exemple.fr",
      payload: { prenom: "Claire", lien: `https://axion-ia.com/apporteur/dossier/${ID}/jeton-v3` },
      entityType: "ApporteurReseau",
      entityId: ID,
    });
  });

  it.each(["dossier_en_cours", "a_completer", "a_verifier"])(
    "dossier « %s » : le lien part",
    async (statut) => {
      h.fiche.mockResolvedValue({
        id: ID,
        prenom: "Claire",
        statut,
        versionLien: 1,
        email: "chiffre:c@exemple.fr",
      });
      await demande({ email: "claire@exemple.fr" });
      expect(h.envoyer).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["refuse", "resilie"])(
    "dossier « %s » : le même message, rien ne part",
    async (statut) => {
      h.fiche.mockResolvedValue({
        id: ID,
        prenom: "Claire",
        statut,
        versionLien: 1,
        email: "chiffre:c@exemple.fr",
      });
      expect((await demande({ email: "claire@exemple.fr" })).message).toBe(MESSAGE_RETROUVER);
      expect(h.envoyer).not.toHaveBeenCalled();
    },
  );
});

describe("dossier résilié avec de l'argent en jeu (B1 bis)", () => {
  it("le lien du mode restreint est renvoyé ; sans argent, rien", async () => {
    h.fiche.mockResolvedValue({
      id: ID,
      prenom: "Claire",
      statut: "resilie",
      versionLien: 1,
      email: "chiffre:c@exemple.fr",
    });
    h.argent.mockResolvedValueOnce(true);
    await demande({ email: "claire@exemple.fr" });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });
});

describe("contrat terminé et tout versé, avec des factures à garder", () => {
  const fiche = {
    id: ID,
    prenom: "Claire",
    statut: "resilie",
    versionLien: 1,
    email: "chiffre:c@exemple.fr",
  };

  it("le lien part ; jamais pour une fiche retirée du réseau", async () => {
    h.fiche.mockResolvedValue(fiche);
    h.factures.mockResolvedValueOnce(true);
    await demande({ email: "claire@exemple.fr" });
    expect(h.envoyer).toHaveBeenCalledTimes(1);

    h.envoyer.mockClear();
    h.factures.mockResolvedValueOnce(true);
    h.retrait.mockResolvedValueOnce({ le: new Date() });
    await demande({ email: "claire@exemple.fr" });
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});

describe("adresse enregistrée", () => {
  it.each([
    ["vide", ""],
    ["chiffré corrompu (decryptPii lève)", "corrompu"],
    ["clé absente (placeholder)", "sans-cle"],
  ])("adresse enregistrée illisible — %s : rien ne part, la même réponse", async (_cas, email) => {
    h.fiche.mockResolvedValue({ id: ID, prenom: "Claire", statut: "signe", versionLien: 1, email });
    expect(await demande({ email: "claire@exemple.fr" })).toEqual({
      envoye: true,
      message: MESSAGE_RETROUVER,
    });
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});

describe("prénom de la fiche : jamais chiffré dans l'e-mail", () => {
  const fiche = (prenom: string | null) => ({
    id: ID,
    prenom,
    statut: "signe",
    versionLien: 1,
    email: "chiffre:c@exemple.fr",
  });

  it("le prénom chiffré part déchiffré", async () => {
    h.fiche.mockResolvedValue(fiche("enc:v1:Claire"));
    await demande({ email: "claire@exemple.fr" });
    expect(h.envoyer.mock.calls[0]![0].payload.prenom).toBe("Claire");
  });

  it.each([
    ["decryptPii lève", "corrompu"],
    ["clé absente (placeholder)", "sans-cle"],
    ["rien", null],
    ["chiffré resté chiffré", "enc:v1:enc:v1:x"],
  ])("prénom illisible — %s : l'e-mail part, prénom vide, même réponse", async (_cas, prenom) => {
    h.fiche.mockResolvedValue(fiche(prenom));
    expect(await demande({ email: "claire@exemple.fr" })).toEqual({
      envoye: true,
      message: MESSAGE_RETROUVER,
    });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    expect(h.envoyer.mock.calls[0]![0].payload.prenom).toBe("");
  });
});

describe("abus", () => {
  it("limite atteinte (ou indisponible) : le message générique, sans même chercher la fiche", async () => {
    h.limite.mockResolvedValueOnce({ allowed: true }).mockResolvedValueOnce({ allowed: false });
    expect((await demande({ email: "claire@exemple.fr" })).message).toBe(MESSAGE_RETROUVER);
    expect(h.fiche).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("la limite refuse quand elle est indisponible (envoi d'e-mail)", async () => {
    await demande({ email: "claire@exemple.fr" });
    for (const appel of h.limite.mock.calls) {
      expect(appel[1]).toMatchObject({ surPanne: "refuser" });
    }
  });

  it("champ piège rempli : rien n'est cherché ni envoyé", async () => {
    await demande({ email: "claire@exemple.fr", site: "http://spam" });
    expect(h.fiche).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("adresse mal formée : on le dit, sans rien chercher", async () => {
    expect(await demande({ email: "pas-une-adresse" })).toEqual({
      envoye: false,
      message: "Cette adresse e-mail ne semble pas valide.",
    });
    expect(h.fiche).not.toHaveBeenCalled();
  });
});

describe("historique des connexions : « lien demandé »", () => {
  const fiche = {
    id: ID,
    prenom: "Claire",
    statut: "signe",
    versionLien: 3,
    email: "chiffre:claire@exemple.fr",
  };

  it("adresse connue : noté, et la réponse est celle de l'adresse inconnue", async () => {
    h.fiche.mockResolvedValue(fiche);
    const connue = await demande({ email: "claire@exemple.fr" });
    expect(h.noter).toHaveBeenCalledTimes(1);
    expect(h.noter).toHaveBeenCalledWith(ID, "lien_demande", 3);
    h.fiche.mockResolvedValue(null);
    expect(await demande({ email: "inconnue@exemple.fr" })).toEqual(connue);
  });

  it("adresse inconnue : rien n'est noté", async () => {
    await demande({ email: "inconnue@exemple.fr" });
    expect(h.noter).not.toHaveBeenCalled();
  });

  it("e-mail non parti (retenu) : rien n'est noté", async () => {
    h.fiche.mockResolvedValue(fiche);
    h.envoyer.mockResolvedValue("retenu");
    await demande({ email: "claire@exemple.fr" });
    expect(h.noter).not.toHaveBeenCalled();
  });

  it("dossier refusé : aucun lien, rien n'est noté", async () => {
    h.fiche.mockResolvedValue({ ...fiche, statut: "refuse" });
    await demande({ email: "claire@exemple.fr" });
    expect(h.noter).not.toHaveBeenCalled();
  });
});

describe("lien du dossier expiré (30 jours)", () => {
  const dossier = (o: Record<string, unknown> = {}) => ({
    id: ID,
    prenom: "Claire",
    statut: "dossier_en_cours",
    versionLien: 3,
    email: "chiffre:claire.enregistree@exemple.fr",
    signeParApporteurAt: null,
    submissionId: null,
    creeAt: new Date(Date.now() - 90 * 86_400_000),
    ...o,
  });
  it("renouvelle le lien au lieu d'envoyer un lien mort ; réponse inchangée", async () => {
    h.fiche.mockResolvedValue(dossier());
    expect(await demande({ email: "claire@exemple.fr" })).toEqual({
      envoye: true,
      message: MESSAGE_RETROUVER,
    });
    expect(h.renouveler).toHaveBeenCalledWith(ID, 3);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
  it("quota par dossier dépassé : rien n'est renouvelé, même réponse", async () => {
    h.fiche.mockResolvedValue(dossier());
    h.limite.mockImplementation(async (cle: string) => ({ allowed: !cle.includes(":10min:") }));
    expect((await demande({ email: "claire@exemple.fr" })).message).toBe(MESSAGE_RETROUVER);
    expect(h.renouveler).not.toHaveBeenCalled();
    expect(h.refusee).toHaveBeenCalledWith(ID);
  });
  it("quota des 10 min refusé : le quota du JOUR n'est pas consommé", async () => {
    h.fiche.mockResolvedValue(dossier());
    h.limite.mockImplementation(async (cle: string) => ({ allowed: !cle.includes(":10min:") }));
    await demande({ email: "claire@exemple.fr" });
    expect(h.limite.mock.calls.map((c) => String(c[0]))).not.toContain(
      `apporteur:lien-expire:jour:${ID}`,
    );
  });
  it("lien encore valide : le lien de l'espace part comme avant", async () => {
    h.fiche.mockResolvedValue(dossier({ creeAt: new Date() }));
    await demande({ email: "claire@exemple.fr" });
    expect(h.renouveler).not.toHaveBeenCalled();
    expect(h.envoyer).toHaveBeenCalled();
  });
});

describe("contestation « sans retour » active (réaudit 3592, M1)", () => {
  const fiche = {
    id: ID,
    prenom: "Claire",
    statut: "signe",
    versionLien: 3,
    email: "chiffre:claire.enregistree@exemple.fr",
  };

  it("aucun lien ne part, la réponse est la MÊME, l'équipe est prévenue", async () => {
    h.fiche.mockResolvedValue(fiche);
    h.marque.mockResolvedValue(true);
    expect(await demande({ email: "claire@exemple.fr" })).toEqual({
      envoye: true,
      message: MESSAGE_RETROUVER,
    });
    expect(h.marque).toHaveBeenCalledWith(ID);
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.noter).not.toHaveBeenCalled();
    expect(h.alerteMarque).toHaveBeenCalledWith(ID);
  });

  it("le renouvellement d'un lien expiré est bloqué aussi", async () => {
    h.fiche.mockResolvedValue({
      ...fiche,
      statut: "dossier_en_cours",
      signeParApporteurAt: null,
      submissionId: null,
      creeAt: new Date("2020-01-01T00:00:00Z"),
    });
    h.marque.mockResolvedValue(true);
    await demande({ email: "claire@exemple.fr" });
    expect(h.renouveler).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.alerteMarque).toHaveBeenCalledTimes(1);
  });

  it("sans marque, le lien part comme avant ; adresse inconnue : marque jamais lue", async () => {
    h.fiche.mockResolvedValue(fiche);
    await demande({ email: "claire@exemple.fr" });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    expect(h.alerteMarque).not.toHaveBeenCalled();
    h.fiche.mockResolvedValue(null);
    h.marque.mockClear();
    await demande({ email: "inconnue@exemple.fr" });
    expect(h.marque).not.toHaveBeenCalled();
  });
});
