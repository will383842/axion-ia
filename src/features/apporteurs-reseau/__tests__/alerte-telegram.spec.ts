import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const captureMessage = vi.fn();
vi.mock("@sentry/nextjs", () => ({
  captureMessage: (...a: unknown[]) => captureMessage(...a),
  captureException: vi.fn(),
}));
const sendTelegramRaw = vi.fn();
vi.mock("@/server/notifications/channels/telegram", () => ({
  sendTelegramRaw: (...a: unknown[]) => sendTelegramRaw(...a),
}));
const isDuplicate = vi.fn();
const libererDedup = vi.fn();
vi.mock("@/server/notifications/dedup", () => ({
  isDuplicate: (...a: unknown[]) => isDuplicate(...a),
  libererDedup: (...a: unknown[]) => libererDedup(...a),
}));

import {
  alerterContresignature,
  alerterDemandeAide,
  alerterDemandeNonRappelee,
  alerterEntreprisePresentee,
  alerterPageEquipeBloquee,
  alerterSignatureApporteur,
} from "../alerte-telegram";

const SALON = "-100000000001";
const SALON_PRESENTATIONS = "-100000000003";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  for (const k of Object.keys(process.env)) if (k.startsWith("TELEGRAM_")) delete process.env[k];
  process.env["TELEGRAM_BOT_TOKEN"] = "123:jeton-fictif";
  process.env["TELEGRAM_CHAT_ID_APPORTEURS"] = SALON;
  process.env["TELEGRAM_CHAT_ID_PRESENTATIONS"] = SALON_PRESENTATIONS;
  process.env["TELEGRAM_CHAT_ID_MESSAGES"] = "-100000000002";
  isDuplicate.mockResolvedValue(false);
  sendTelegramRaw.mockResolvedValue(true);
});

const SIGNATURE = {
  cleSignature: "apporteur-dossier-a-verifier-abc-1",
  prenom: "Éloïse",
  nom: "Lefèvre",
  lienConsole: "https://exemple.test/admin/apporteurs/abc",
};

describe("alerte Telegram — signature", () => {
  it("part dans le salon Apporteurs, avec le lien, sans nom complet", async () => {
    expect(await alerterSignatureApporteur(SIGNATURE)).toBe("envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(1);
    const arg = sendTelegramRaw.mock.calls[0]![0] as { text: string; chatId: string };
    expect(arg.chatId).toBe(SALON);
    expect(arg.text).toContain("✍️ Un apporteur a signé son contrat : Éloïse L.");
    expect(arg.text).toContain(
      "À vérifier puis contresigner : https://exemple.test/admin/apporteurs/abc",
    );
    expect(arg.text).not.toContain("Lefèvre");
  });

  it("une seule alerte par signature : la seconde est dédoublonnée", async () => {
    isDuplicate.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    expect(await alerterSignatureApporteur(SIGNATURE)).toBe("envoye");
    expect(await alerterSignatureApporteur(SIGNATURE)).toBe("deja_envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(1);
  });

  it("variable absente : rien n'est envoyé, pas de Sentry", async () => {
    delete process.env["TELEGRAM_CHAT_ID_APPORTEURS"];
    expect(await alerterSignatureApporteur(SIGNATURE)).toBe("non_configure");
    expect(sendTelegramRaw).not.toHaveBeenCalled();
    expect(captureMessage).not.toHaveBeenCalled();
  });

  it("Telegram refuse : ne lève pas, libère la clé, Sentry sans donnée personnelle", async () => {
    sendTelegramRaw.mockResolvedValue(false);
    expect(await alerterSignatureApporteur(SIGNATURE)).toBe("echec");
    expect(libererDedup).toHaveBeenCalled();
    expect(JSON.stringify(captureMessage.mock.calls)).not.toMatch(/Éloïse|Lefèvre|exemple\.test/);
  });

  it("Telegram lève : ne lève pas non plus", async () => {
    sendTelegramRaw.mockRejectedValue(new Error("réseau"));
    await expect(alerterSignatureApporteur(SIGNATURE)).resolves.toBe("echec");
  });

  it("aucun bot configuré : rien n'est envoyé", async () => {
    delete process.env["TELEGRAM_BOT_TOKEN"];
    expect(await alerterSignatureApporteur(SIGNATURE)).toBe("non_configure");
    expect(sendTelegramRaw).not.toHaveBeenCalled();
  });
});

describe("alerte Telegram — entreprise présentée", () => {
  const PRESENTATION = {
    presentationId: "pres-1",
    denomination: "Boulangerie Martin",
    ville: "Grenoble",
    recueAt: new Date("2026-10-05T12:30:00Z"), // 14:30 à Paris (heure d'été)
    prenom: "Éloïse",
    nom: "Lefèvre",
    lienConsole: "https://exemple.test/admin/apporteurs/entreprises?onglet=a-traiter",
  };

  it("part dans le salon Présentations, avec prénom + initiale et la date de Paris", async () => {
    expect(await alerterEntreprisePresentee(PRESENTATION)).toBe("envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(1);
    const arg = sendTelegramRaw.mock.calls[0]![0] as { text: string; chatId: string };
    expect(arg.chatId).toBe(SALON_PRESENTATIONS);
    expect(arg.text).toBe(
      "🏢 Entreprise présentée : Boulangerie Martin (Grenoble) · par Éloïse L. · le 05/10/2026 à 14:30 (Paris) · https://exemple.test/admin/apporteurs/entreprises?onglet=a-traiter",
    );
  });

  it("🔴 aucun nom complet dans le texte", async () => {
    await alerterEntreprisePresentee(PRESENTATION);
    const arg = sendTelegramRaw.mock.calls[0]![0] as { text: string };
    expect(arg.text).not.toContain("Lefèvre");
    expect(arg.text).toContain("Éloïse L.");
  });

  it("ville absente : « ville inconnue », rien d'autre ne change", async () => {
    await alerterEntreprisePresentee({ ...PRESENTATION, ville: null });
    const arg = sendTelegramRaw.mock.calls[0]![0] as { text: string };
    expect(arg.text).toContain("(ville inconnue)");
  });

  it("variable absente : rien n'est envoyé, pas de Sentry — et surtout pas dans Apporteurs", async () => {
    delete process.env["TELEGRAM_CHAT_ID_PRESENTATIONS"];
    expect(await alerterEntreprisePresentee(PRESENTATION)).toBe("non_configure");
    expect(sendTelegramRaw).not.toHaveBeenCalled();
    expect(captureMessage).not.toHaveBeenCalled();
  });

  it("idempotence : la seconde alerte de la même présentation est dédoublonnée", async () => {
    isDuplicate.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    expect(await alerterEntreprisePresentee(PRESENTATION)).toBe("envoye");
    expect(await alerterEntreprisePresentee(PRESENTATION)).toBe("deja_envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(1);
  });
});

describe("alerte Telegram — contresignature", () => {
  it("part dans le salon Apporteurs", async () => {
    await alerterContresignature({
      apporteurId: "abc",
      prenom: "Éloïse",
      nom: "Lefèvre",
      envoi: "envoye",
    });
    const arg = sendTelegramRaw.mock.calls[0]![0] as { text: string; chatId: string };
    expect(arg.chatId).toBe(SALON);
    expect(arg.text).toBe("✅ Contrat contresigné : Éloïse L., e-mail et pièces jointes envoyés.");
  });

  it("e-mail en validation : message dédié, pas de « PAS parti »", async () => {
    await alerterContresignature({
      apporteurId: "abe",
      prenom: "Éloïse",
      nom: "Lefèvre",
      envoi: "en-validation",
    });
    const arg = sendTelegramRaw.mock.calls[0]![0] as { text: string };
    expect(arg.text).toContain("en attente de validation dans la console");
    expect(arg.text).not.toContain("PAS parti");
  });

  it("e-mail non parti : le message ne dit pas « envoyés » et demande la relance", async () => {
    await alerterContresignature({
      apporteurId: "abd",
      prenom: "Éloïse",
      nom: "Lefèvre",
      envoi: "echec",
    });
    const arg = sendTelegramRaw.mock.calls[0]![0] as { text: string };
    expect(arg.text).not.toContain("envoyés");
    expect(arg.text).toContain("PAS parti");
    expect(arg.text).toContain("echec");
  });
});

describe("alerte Telegram — demande d'aide (salon Message apporteur)", () => {
  const AIDE = {
    apporteurId: "abc",
    prenom: "Éloïse",
    nom: "Lefèvre",
    sujet: "Mon contrat",
    lienConsole: "https://exemple.test/admin/apporteurs/abc",
  };

  it("part dans le salon dédié, qui sonne, sans nom complet", async () => {
    process.env["TELEGRAM_CHAT_ID_MESSAGES_APPORTEURS"] = "-100000000009";
    expect(await alerterDemandeAide(AIDE)).toBe("envoye");
    const arg = sendTelegramRaw.mock.calls[0]![0] as {
      text: string;
      chatId: string;
      silent: boolean;
    };
    expect(arg.chatId).toBe("-100000000009");
    expect(arg.silent).toBe(false);
    expect(arg.text).toBe(
      "💬 Message apporteur : Éloïse L. · Mon contrat · https://exemple.test/admin/apporteurs/abc",
    );
    expect(arg.text).not.toContain("Lefèvre");
    expect(arg.text).not.toMatch(/@|\+33/);
  });

  it("variable absente : repli sur le salon de messages", async () => {
    expect(await alerterDemandeAide(AIDE)).toBe("envoye");
    expect((sendTelegramRaw.mock.calls[0]![0] as { chatId: string }).chatId).toBe("-100000000002");
  });

  it("non configuré : rien n'est envoyé, sans erreur", async () => {
    delete process.env["TELEGRAM_BOT_TOKEN"];
    expect(await alerterDemandeAide(AIDE)).toBe("non_configure");
    expect(sendTelegramRaw).not.toHaveBeenCalled();
  });

  it("échec d'envoi ou exception : ne lève jamais, libère la clé", async () => {
    sendTelegramRaw.mockResolvedValueOnce(false);
    expect(await alerterDemandeAide(AIDE)).toBe("echec");
    expect(libererDedup).toHaveBeenCalledTimes(1);
    sendTelegramRaw.mockRejectedValueOnce(new Error("réseau"));
    expect(await alerterDemandeAide(AIDE)).toBe("echec");
  });
});

describe("alerte Telegram — page bloquée par l'équipe IA (lot 6)", () => {
  const E = { memberId: "m-1", prenom: "Éloïse", nom: "Lefèvre", cause: "bloquee_photo" };

  it("prénom + initiale et cause en code : ni nom complet, ni e-mail", async () => {
    expect(await alerterPageEquipeBloquee(E)).toBe("envoye");
    const arg = sendTelegramRaw.mock.calls[0]![0] as { text: string };
    expect(arg.text).toContain("Bloquée par l'équipe IA");
    expect(arg.text).toContain("Éloïse L.");
    expect(arg.text).toContain("bloquee_photo");
    expect(arg.text).not.toContain("Lefèvre");
    expect(arg.text).not.toContain("@");
  });

  it("dédoublonnage existant : une seconde alerte identique ne repart pas", async () => {
    isDuplicate.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    expect(await alerterPageEquipeBloquee(E)).toBe("envoye");
    expect(await alerterPageEquipeBloquee(E)).toBe("deja_envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(1);
  });

  it("la cause est nettoyée : aucun texte libre ne passe", async () => {
    await alerterPageEquipeBloquee({ ...E, cause: "Prénom Nom <a@b.fr>" });
    const arg = sendTelegramRaw.mock.calls[0]![0] as { text: string };
    expect(arg.text).not.toMatch(/@|<|Nom/);
  });
});

describe("alerte Telegram — demande de page non rappelée", () => {
  const D = {
    demandeId: "d1",
    etape: "reprise" as const,
    prenomPersonne: "Camille",
    entreprise: "Boulangerie Martin",
    lienConsole: "https://exemple.test/admin/collaborateurs/demandes/d1",
  };
  beforeEach(() => {
    process.env["TELEGRAM_CHAT_ID_CLIENTS"] = "-100000000009";
  });
  const texte = () => (sendTelegramRaw.mock.calls[0]![0] as { text: string }).text;

  it("échéance : fenêtre de suivi interne écoulée, sans promettre 18 h / 11 h ni « caduque »", async () => {
    await alerterDemandeNonRappelee({ ...D, motif: "echeance" });
    expect(texte()).toContain("La fenêtre de suivi interne est écoulée");
    expect(texte()).toContain("À Axion-IA.com de reprendre");
    expect(texte()).not.toMatch(/18 h|11 h|caduque|4 heures/);
  });
  it("heure limite (garde) : c'est ce motif seul qui parle de 18 h / 11 h", async () => {
    await alerterDemandeNonRappelee({ ...D, motif: "garde_echue" });
    expect(texte()).toContain("offre caduque");
  });
  it("heure limite (garde) : ni prénom ni entreprise dans le texte (RGPD C7)", async () => {
    await alerterDemandeNonRappelee({ ...D, motif: "garde_echue" });
    expect(texte()).toContain("Heure limite passée sans clic");
    expect(texte()).toContain(D.lienConsole);
    expect(texte()).not.toContain("Camille");
    expect(texte()).not.toContain("Boulangerie Martin");
  });
  it("heure limite (garde) sans identité transmise : texte propre", async () => {
    await alerterDemandeNonRappelee({
      demandeId: "d2",
      etape: "reprise",
      motif: "garde_echue",
      lienConsole: D.lienConsole,
    });
    expect(texte()).not.toMatch(/undefined|la personne|l'entreprise/);
  });
  it("e-mail non remis : on ne dit pas que l'offre est caduque", async () => {
    await alerterDemandeNonRappelee({ ...D, motif: "email_non_remis" });
    expect(texte()).toContain("L'e-mail à Camille n'a pas été remis");
    expect(texte()).not.toMatch(/4 heures|caduque|n'a pas rappelé/);
    expect(texte()).not.toMatch(/@|\+33/);
  });
});
