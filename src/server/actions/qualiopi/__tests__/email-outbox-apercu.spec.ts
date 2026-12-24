/**
 * I2-3 — aperçu exact d'un e-mail de la file « à valider ».
 *
 * 1. Pour la même saisie, la charge rendue par l'aperçu est égale à celle
 *    qu'`approuverEmailAction` passe à `enqueueEmail` (et l'objet forcé aussi).
 * 2. Message personnalisé : présent pour un gabarit qui le lit, jamais injecté sinon.
 * 3. L'objet saisi remplace l'objet de la file.
 * 4. Statut ≠ `a_valider`, rôle sans écriture, identifiant inconnu, ligne effacée, gabarit
 *    formateur hors super-admin : refus sans rendu.
 * 5. Lien d'opposition masqué, aucun `href`.
 * Seuls le rendu, la file et la base sont simulés ; aucun e-mail ne part.
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const JETON = "JETONMARQUEURabcdef0123456789ZZ";
const OPPOSITION = `https://axion-ia.com/fr/opposition?t=${JETON}`;
const HTML = `<html><body><div data-skip-in-text="true">Pré-entête test</div><p>Bonjour</p><a href="${OPPOSITION}">Se désabonner</a></body></html>`;
const TEXTE = `Bonjour\nSe désabonner : ${OPPOSITION}`;

const h = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  update: vi.fn(),
  enqueue: vi.fn(),
  render: vi.fn(),
  garde: vi.fn(),
  log: vi.fn(),
  pieces: vi.fn(),
  role: { v: "super_admin" },
  jeton: vi.fn(),
}));

// Adresse publique réelle : la garde du lien de signature est alors active, comme en production.
vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://axion-ia.com" }));
// Ouverture du code scellé : sans clé ici. Le masque (`masquerCode`) reste le vrai.
vi.mock("@/server/email/code-en-file", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/code-en-file")>()),
  payloadPourRendu: (_t: string, p: Record<string, unknown>) => p,
  codeDuPayload: () => null,
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: h.role.v } }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/qualiopi/documents/signature/lien-precedent", () => ({
  ligneDuLien: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/server/qualiopi/documents/signature/token-document", () => ({
  revoquerJetonPrecis: vi.fn(),
  creerTokenDocument: (...a: unknown[]) => h.jeton(...a),
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: () => h.garde(),
  logQualiopiActivity: (...a: unknown[]) => h.log(...a),
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: (...a: unknown[]) => h.enqueue(...a) }));
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: (...a: unknown[]) => h.render(...a),
}));
vi.mock("@/server/email/pieces-jointes-apercu", () => ({
  piecesJointesPourApercu: (...a: unknown[]) => h.pieces(...a),
}));
vi.mock("@/server/qualiopi/documents/signature/lien-a-l-envoi", async (importOriginal) => {
  const reel =
    await importOriginal<typeof import("@/server/qualiopi/documents/signature/lien-a-l-envoi")>();
  return {
    ...reel,
    // Une charge à marqueur : pas de jeton réel, mais la même pose du lien qu'à l'envoi.
    envoyerAvecLienALEnvoi: async (a: Parameters<typeof reel.envoyerAvecLienALEnvoi>[0]) =>
      reel.lireMarqueur(a.payload)
        ? {
            type: "envoi" as const,
            res: await a.enfiler(
              reel.payloadPourEnvoi(a.payload, "https://exemple.test/signer/reel"),
              a.ligne.recipient,
            ),
          }
        : reel.envoyerAvecLienALEnvoi(a),
  };
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailOutbox: {
      findUnique: (...a: unknown[]) => h.findUnique(...a),
      updateMany: (...a: unknown[]) => h.updateMany(...a),
      update: (...a: unknown[]) => h.update(...a),
    },
  },
}));

import {
  apercuEmailEnAttenteAction as apercuOutboxAction,
  approuverEmailAction,
} from "@/server/actions/qualiopi/email-outbox";

const ID = "00000000-0000-4000-8000-000000000001";
// Gabarit qui lit le message personnalisé / gabarit qui ne le lit pas : voir `outbox-policy.ts`.
import { GABARITS_QUI_LISENT_LE_MESSAGE } from "@/server/email/outbox-policy";
const LIT = [...GABARITS_QUI_LISENT_LE_MESSAGE][0] ?? "";
const NE_LIT_PAS = "contact-confirmed";

const ligne = (over: Record<string, unknown> = {}) => ({
  id: ID,
  template: LIT,
  recipient: "destinataire@exemple.test",
  locale: "fr",
  payload: { montant: 42 },
  sujet: "Objet de la file",
  statut: "a_valider",
  clientId: null,
  entityType: "Devis",
  entityId: "devis-1",
  attachments: [{ filename: "devis.pdf", r2Key: "k/devis.pdf" }],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.role.v = "super_admin";
  h.garde.mockResolvedValue({ userId: "u-1", role: "super_admin" });
  h.pieces.mockResolvedValue([{ nom: "devis.pdf", taille: 10, href: "/fr/adm/x" }]);
  h.findUnique.mockResolvedValue(ligne());
  h.updateMany.mockResolvedValue({ count: 1 });
  h.update.mockResolvedValue({});
  h.enqueue.mockResolvedValue({ enqueued: true });
  h.render.mockResolvedValue({ subject: "Objet du gabarit", html: HTML, text: TEXTE });
});

describe("apercuEmailEnAttenteAction", () => {
  it("1) rend avec la charge exacte que l'approbation met en file (même saisie)", async () => {
    const saisie = {
      id: ID,
      sujet: "Objet corrigé",
      messagePersonnalise: "Merci de votre retour.",
    };
    const r = await apercuOutboxAction(saisie);
    expect("data" in r).toBe(true);
    await approuverEmailAction(saisie);

    const [gabarit, locale, charge, options] = h.render.mock.calls[0]!;
    const [gabaritFile, destFile, localeFile, chargeFile, optionsFile] = h.enqueue.mock.calls[0]!;
    expect(gabarit).toBe(gabaritFile);
    expect(locale).toBe(localeFile);
    expect(charge).toEqual(chargeFile);
    expect(options).toEqual({ destinataire: destFile });
    expect(optionsFile.sujetForce).toBe("Objet corrigé");
    if ("data" in r) expect(r.data.objet).toBe(optionsFile.sujetForce);
  });

  it("2) le message personnalisé n'est injecté que pour un gabarit qui le lit", async () => {
    await apercuOutboxAction({ id: ID, messagePersonnalise: "Un mot." });
    expect(h.render.mock.calls[0]![2]).toMatchObject({ messagePersonnalise: "Un mot." });

    h.render.mockClear();
    h.findUnique.mockResolvedValue(ligne({ template: NE_LIT_PAS }));
    await apercuOutboxAction({ id: ID, messagePersonnalise: "Un mot." });
    expect(h.render.mock.calls[0]![2]).not.toHaveProperty("messagePersonnalise");
  });

  it("3) l'objet saisi remplace celui de la file ; inchangé, le gabarit décide (comme le worker)", async () => {
    const a = await apercuOutboxAction({ id: ID, sujet: "Objet saisi" });
    const b = await apercuOutboxAction({ id: ID });
    if (!("data" in a) || !("data" in b)) throw new Error("aperçu attendu");
    expect(a.data.objet).toBe("Objet saisi");
    expect(b.data.objet).toBe("Objet du gabarit");
  });

  it("4) refuse sans rendre : statut autre, identifiant inconnu, personne sans session", async () => {
    h.findUnique.mockResolvedValue(ligne({ statut: "envoye" }));
    expect("error" in (await apercuOutboxAction({ id: ID }))).toBe(true);
    h.findUnique.mockResolvedValue(null);
    expect("error" in (await apercuOutboxAction({ id: ID }))).toBe(true);
    h.findUnique.mockResolvedValue(ligne());
    h.garde.mockRejectedValue(new Error("unauthorized"));
    await expect(apercuOutboxAction({ id: ID })).rejects.toThrow();
    expect(h.render).not.toHaveBeenCalled();
    expect(h.enqueue).not.toHaveBeenCalled();
  });

  it("5) le lien d'opposition est masqué et le HTML n'a aucun href ni jeton", async () => {
    const r = await apercuOutboxAction({ id: ID });
    if (!("data" in r)) throw new Error("aperçu attendu");
    const tout = JSON.stringify(r.data);
    expect(tout).not.toContain(JETON);
    expect(r.data.html).not.toMatch(/href=/i);
    expect(r.data.texte).not.toContain(JETON);
    expect(r.data.piecesJointes).toEqual([expect.objectContaining({ nom: "devis.pdf" })]);
    expect(r.data.a).toBe("destinataire@exemple.test");
  });

  it("n'écrit rien en base, n'enfile rien", async () => {
    await apercuOutboxAction({ id: ID });
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.update).not.toHaveBeenCalled();
    expect(h.enqueue).not.toHaveBeenCalled();
  });

  it("un rôle sans écriture est refusé : ni rendu ni lien de pièce jointe", async () => {
    h.findUnique.mockResolvedValue(ligne({ template: NE_LIT_PAS }));
    h.garde.mockRejectedValue(new Error("forbidden"));
    await expect(apercuOutboxAction({ id: ID })).rejects.toThrow("forbidden");
    expect(h.findUnique).not.toHaveBeenCalled();
    expect(h.render).not.toHaveBeenCalled();
    expect(h.pieces).not.toHaveBeenCalled();
  });

  it("ligne effacée (effaceLe) : refus sans rendu ni pièce jointe", async () => {
    h.findUnique.mockResolvedValue(ligne({ effaceLe: new Date("2026-12-01T00:00:00Z") }));
    expect(await apercuOutboxAction({ id: ID })).toEqual({ error: "Email introuvable" });
    expect(h.render).not.toHaveBeenCalled();
    expect(h.pieces).not.toHaveBeenCalled();
  });

  it("gabarit formateur indépendant : réservé au super-admin, comme l'approbation", async () => {
    h.findUnique.mockResolvedValue(ligne({ template: "formateur-issue-non-retenu" }));
    h.garde.mockResolvedValue({ userId: "u-1", role: "editor" });
    const r = await apercuOutboxAction({ id: ID });
    expect(r).toEqual({ error: expect.stringContaining("super-admin") });
    expect(r).toEqual(await approuverEmailAction({ id: ID }));
    expect(h.render).not.toHaveBeenCalled();
    expect(h.pieces).not.toHaveBeenCalled();

    h.garde.mockResolvedValue({ userId: "u-1", role: "super_admin" });
    expect("data" in (await apercuOutboxAction({ id: ID }))).toBe(true);
  });

  it("code à six chiffres : masqué dans l'objet, le HTML et le texte", async () => {
    h.findUnique.mockResolvedValue(ligne({ template: "devis-code-signature", payload: {} }));
    h.render.mockResolvedValue({
      subject: "Votre code 482913",
      html: "<p>Code : 482913</p>",
      text: "Code : 482913",
    });
    const r = await apercuOutboxAction({ id: ID });
    if (!("data" in r)) throw new Error("aperçu attendu");
    expect(JSON.stringify(r.data)).not.toContain("482913");
  });

  it("six chiffres hors gabarit à code (référence, montant) : laissés tels quels", async () => {
    h.findUnique.mockResolvedValue(ligne({ template: NE_LIT_PAS }));
    h.render.mockResolvedValue({
      subject: "Dossier 482913",
      html: "<p>Référence 482913</p>",
      text: "Référence 482913",
    });
    const r = await apercuOutboxAction({ id: ID });
    if (!("data" in r)) throw new Error("aperçu attendu");
    expect(r.data.objet).toBe("Dossier 482913");
    expect(r.data.texte).toContain("482913");
    expect(r.data.html).toContain("482913");
  });

  it.each(["devis-envoi", "relance-devis-client"])(
    "%s : lien de signature que le worker refuserait, erreur claire et aucun rendu",
    async (template) => {
      h.findUnique.mockResolvedValue(
        ligne({
          template,
          payload: { signatureUrl: "https://ailleurs.test/fr/portail/signer/a.b" },
        }),
      );
      const r = await apercuOutboxAction({ id: ID });
      expect(r).toEqual({ error: expect.stringContaining("ne partirait pas") });
      expect(h.render).not.toHaveBeenCalled();
    },
  );

  it("le rôle de la session commande le lien des pièces jointes", async () => {
    h.findUnique.mockResolvedValue(ligne({ template: NE_LIT_PAS }));
    for (const role of ["editor", "admin"]) {
      h.garde.mockResolvedValue({ userId: "u-1", role });
      await apercuOutboxAction({ id: ID });
      expect(h.pieces).toHaveBeenLastCalledWith(expect.anything(), expect.any(String), role);
    }
  });

  it("annexe écartée : le rendu ne la promet pas (champ `ecartee`, pas le texte de la remarque)", async () => {
    h.findUnique.mockResolvedValue(
      ligne({
        template: "apporteur-dossier-lien",
        payload: { annexesJointes: ["livret", "fiche-loi-ia"] },
      }),
    );
    h.pieces.mockResolvedValue([
      { nom: "Livret-apporteur-Axion-IA.com.pdf", ecartee: true, remarque: "libellé libre" },
    ]);
    await apercuOutboxAction({ id: ID });
    expect(h.render.mock.calls[0]![2]).toEqual({ annexesJointes: ["fiche-loi-ia"] });
  });

  it("charge à marqueur de lien : mêmes gabarit, langue, charge et objet à l'aperçu et à l'envoi", async () => {
    const marqueur = {
      v: 1,
      nature: "devis-renvoi",
      documentGenereId: "piece-1",
      partie: "client",
      devisId: "devis-1",
    };
    h.findUnique.mockResolvedValue(
      ligne({
        template: "devis-envoi",
        payload: { montant: 42, lienSignatureALEnvoi: marqueur },
      }),
    );
    const saisie = { id: ID, sujet: "Objet corrigé", messagePersonnalise: "Un mot." };
    const r = await apercuOutboxAction(saisie);
    await approuverEmailAction(saisie);
    if (!("data" in r)) throw new Error("aperçu attendu");
    const [gabarit, locale, charge] = h.render.mock.calls[0]!;
    const [gabaritFile, , localeFile, chargeFile, options] = h.enqueue.mock.calls[0]!;
    expect([gabarit, locale]).toEqual([gabaritFile, localeFile]);
    // Seule l'adresse diffère : factice à l'aperçu, vraie à l'envoi.
    expect({ ...charge, signatureUrl: "" }).toEqual({ ...chargeFile, signatureUrl: "" });
    expect(charge).not.toHaveProperty("lienSignatureALEnvoi");
    expect(options.sujetForce).toBe(r.data.objet);
  });

  it.each([
    ["devis-envoi", "aperçu d'un e-mail de devis"],
    ["relance-devis-client", "aperçu d'un e-mail de devis"],
    ["devis-commande-confirmation", "aperçu d'un e-mail de devis"],
    ["visio-email-suivi", "aperçu d'un e-mail de suivi de rendez-vous"],
    ["piece-exemplaire-signe", "aperçu d'un e-mail de remise d'un exemplaire signé"],
  ])("%s : refusé sans rendu ni écriture hors accès aux échanges", async (template, refus) => {
    h.findUnique.mockResolvedValue(ligne({ template }));
    for (const role of ["editor", "secretaire", "responsable_qualite", "reader"]) {
      h.role.v = role;
      const r = await apercuOutboxAction({ id: ID });
      expect(r).toEqual({ error: expect.stringContaining(refus) });
    }
    expect(h.render).not.toHaveBeenCalled();
    expect(h.pieces).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it.each(["devis-commande-confirmation", "visio-email-suivi", "piece-exemplaire-signe"])(
    "%s : rendu pour super_admin et admin",
    async (template) => {
      h.findUnique.mockResolvedValue(ligne({ template }));
      for (const role of ["super_admin", "admin"]) {
        h.role.v = role;
        expect("data" in (await apercuOutboxAction({ id: ID }))).toBe(true);
      }
    },
  );

  it("lien créé à l'envoi : aucun jeton, aucun lien montré, rien d'écrit", async () => {
    const marqueur = {
      v: 1,
      nature: "devis-renvoi",
      documentGenereId: "piece-1",
      partie: "client",
      devisId: "devis-1",
    };
    h.findUnique.mockResolvedValue(
      ligne({ template: "devis-envoi", payload: { lienSignatureALEnvoi: marqueur } }),
    );
    h.render.mockImplementation(async (_t, _l, charge: Record<string, string>) => ({
      subject: "Objet",
      html: `<a href="${charge["signatureUrl"]}">Signer</a>`,
      text: `Signer : ${charge["signatureUrl"]}`,
    }));
    const r = await apercuOutboxAction({ id: ID });
    if (!("data" in r)) throw new Error("aperçu attendu");
    // Le gabarit reçoit une adresse (le bouton s'affiche), jamais le marqueur.
    const charge = h.render.mock.calls[0]![2];
    expect(charge).toHaveProperty("signatureUrl");
    expect(charge).not.toHaveProperty("lienSignatureALEnvoi");
    expect(JSON.stringify(r.data)).not.toContain("ApercuSansLien");
    expect(r.data.html).not.toMatch(/href=/i);
    expect(r.data.lienCreeALEnvoi).toBe(true);
    expect(h.jeton).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.update).not.toHaveBeenCalled();
    expect(h.enqueue).not.toHaveBeenCalled();
  });

  it("un lien déjà écrit dans la ligne n'est jamais montré", async () => {
    const lien = `https://axion-ia.com/fr/portail/signer/${JETON}.${JETON}`;
    h.findUnique.mockResolvedValue(
      ligne({ template: "relance-devis-client", payload: { signatureUrl: lien } }),
    );
    h.render.mockResolvedValue({
      subject: "Objet",
      html: `<a href="${lien}">Signer</a>`,
      text: lien,
    });
    const r = await apercuOutboxAction({ id: ID });
    if (!("data" in r)) throw new Error("aperçu attendu");
    expect(JSON.stringify(r.data)).not.toContain(JETON);
  });

  it("devis à objet choisi : l'aperçu montre l'objet que l'envoi imposera", async () => {
    h.findUnique.mockResolvedValue(
      ligne({ template: "devis-envoi", payload: { sujetChoisi: "Objet de la file" } }),
    );
    const r = await apercuOutboxAction({ id: ID });
    await approuverEmailAction({ id: ID });
    if (!("data" in r)) throw new Error("aperçu attendu");
    expect(h.enqueue.mock.calls[0]![4].sujetForce).toBe("Objet de la file");
    expect(r.data.objet).toBe("Objet de la file");
  });

  it("garde de source : ni console., ni Sentry, ni cache dans l'action d'aperçu", () => {
    const src = readFileSync("src/server/actions/qualiopi/email-outbox-apercu.ts", "utf8");
    expect(src).not.toMatch(/console\./);
    expect(src).not.toMatch(/Sentry\.capture/);
    expect(src).not.toMatch(/use cache|unstable_cache/);
    // Pas un point d'entrée : seule l'action de `email-outbox.ts`, gardée, l'appelle.
    expect(src).not.toMatch(/^"use server"/m);
  });
});

// Relevés et commissions d'apporteur : le même droit que leurs pièces.
describe.each([
  "apporteur-releve",
  "apporteur-releve-mensuel",
  "apporteur-commission-avoir-client",
])("aperçu de « %s »", (template) => {
  it.each(["super_admin", "admin", "responsable_qualite", "secretaire", "editor"])(
    "rôle %s",
    async (role) => {
      h.role.v = role;
      h.garde.mockResolvedValue({ userId: "u-1", role });
      h.findUnique.mockResolvedValue(ligne({ template }));
      const r = await apercuOutboxAction({ id: ID });
      const admin = role === "super_admin" || role === "admin";
      expect("data" in r).toBe(admin);
      expect(h.render).toHaveBeenCalledTimes(admin ? 1 : 0);
    },
  );
});
