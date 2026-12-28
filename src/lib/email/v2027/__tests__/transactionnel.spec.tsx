/**
 * Famille « transactionnel » en 2027 (lot E1) : sécurité sans réseau ni opposition, confirmations de service qui
 * gardent « Ne plus recevoir », récapitulatif « Votre message » (sujet seulement), aucun NaN ni « undefined ».
 * Rendu forcé par l'aperçu : ne dépend pas de l'interrupteur.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../../templates";
import { famille2027 } from "../familles";
import { recapTransactionnel, sujetLisible } from "../familles/transactionnel-recap";
import { EMAILS_2027 } from "../interrupteur";
import { estMessageDeSecurite } from "../regles";

const NOMS = EMAIL_TEMPLATE_NAMES.filter((n) => famille2027(n) === "transactionnel");
const SECURITE = NOMS.filter((n) => estMessageDeSecurite(n));
const rendus = new Map<string, { subject: string; html: string; text: string }>();
const avecSujet = new Map<string, { html: string; text: string }>();
const SUJET = "Mise en place d'un assistant pour le service client";

const decoder = (s: string): string =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|\u00a0|\u202f/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

beforeAll(async () => {
  for (const nom of NOMS) {
    const contexte = { destinataire: "camille.dupont@exemple.invalid", apercu2027: true };
    const r = await renderEmailTemplate(nom, "fr", { ...PAYLOAD_EXEMPLE }, contexte);
    rendus.set(nom, { subject: r.subject, html: r.html, text: r.text });
    const s = await renderEmailTemplate(nom, "fr", { ...PAYLOAD_EXEMPLE, sujet: SUJET }, contexte);
    avecSujet.set(nom, { html: s.html, text: s.text });
  }
}, 120_000);

describe("transactionnel : la famille est en service", () => {
  it("l'interrupteur est à « v2027 »", () => {
    expect(EMAILS_2027.transactionnel).toBe("v2027");
  });
});

describe("transactionnel : chaque message rendu en 2027", () => {
  it("la famille compte les 18 noms du plan, dont les messages de sécurité", () => {
    for (const n of [
      "audit-confirmed",
      "implementation-confirmed",
      "contact-confirmed",
      "gdpr-export-link",
      "rgpd-demande-recue",
      "podcast-demande-recue",
      "chatbot-demande-transmise",
      "avis-recu",
      "reclamation-accuse",
      "reclamation-reponse",
      "quote-request-received",
      "submission-reply",
      "ressources-magic-link",
      "garde-client-temoin",
      "garde-client-message",
      "entreprise-demande-page-relance",
      "avis-refuse",
      "avis-publie",
    ]) {
      expect(NOMS, n).toContain(n);
    }
    expect(SECURITE.sort()).toEqual([
      // Espace client entreprise (ADR 0086, lot L3).
      "espace-client-invitation",
      "espace-client-lien",
      "gdpr-export-link",
      "ressources-magic-link",
    ]);
  });

  it("sécurité : aucun réseau, aucun lien d'opposition, estampille « non »", () => {
    for (const nom of SECURITE) {
      const html = rendus.get(nom)?.html ?? "";
      expect(html, nom).toContain('data-famille-2027="transactionnel"');
      expect(html, nom).toContain('data-desabonnement="non"');
      expect(html, nom).not.toContain("/api/unsubscribe");
      expect(html, nom).not.toMatch(/linkedin\.com|facebook\.com|twitter\.com|x\.com/i);
    }
  });

  it("confirmation de service : « Ne plus recevoir » gardé (défaut du § 5.2), LinkedIn seul", () => {
    for (const nom of ["contact-confirmed", "audit-confirmed", "quote-request-received"]) {
      const html = rendus.get(nom)?.html ?? "";
      expect(html, nom).toContain("/api/unsubscribe");
      expect(html, nom).toContain('data-desabonnement="oui"');
      expect(html, nom).not.toMatch(/facebook\.com|twitter\.com|\bx\.com/i);
    }
  });

  it("aucun NaN, undefined, null ni [object] dans l'objet, le HTML ou le texte", () => {
    for (const nom of NOMS) {
      const r = rendus.get(nom);
      for (const s of [r?.subject ?? "", decoder(r?.html ?? ""), r?.text ?? ""]) {
        expect(s, nom).not.toMatch(/\bNaN\b|\bundefined\b|\[object|\bnull\b/);
      }
    }
  });

  it("sans sujet dans la charge, aucun bloc « Votre message » n'est rendu", () => {
    for (const nom of NOMS) {
      expect(rendus.get(nom)?.html, nom).not.toContain('data-bloc="recapitulatif"');
    }
  });

  it("avec un sujet, les accusés de message le reprennent mot pour mot (HTML et texte brut)", () => {
    for (const nom of [
      "contact-confirmed",
      "audit-confirmed",
      "implementation-confirmed",
      "quote-request-received",
      "podcast-demande-recue",
      "entreprise-demande-page-relance",
    ]) {
      const r = avecSujet.get(nom);
      expect(r?.html, nom).toContain('data-bloc="recapitulatif"');
      expect(decoder(r?.html ?? ""), nom).toContain(`Votre message Sujet : ${SUJET}`);
      expect(r?.text, nom).toContain(`Sujet : ${SUJET}`);
    }
  });

  it("le sujet n'est jamais ajouté aux messages de sécurité, aux réponses ni au chatbot", () => {
    for (const nom of NOMS) {
      const accuse = recapTransactionnel(nom, { sujet: SUJET }, "fr") !== null;
      expect(avecSujet.get(nom)?.html.includes('data-bloc="recapitulatif"'), nom).toBe(accuse);
    }
    for (const nom of [...SECURITE, "submission-reply", "chatbot-demande-transmise"]) {
      expect(recapTransactionnel(nom, { sujet: SUJET }, "fr"), nom).toBeNull();
    }
  });
});

describe("recapTransactionnel : le sujet seulement, tel qu'envoyé", () => {
  it("reprend le sujet caractère pour caractère, en français et en anglais", () => {
    expect(recapTransactionnel("contact-confirmed", { sujet: SUJET }, "fr")).toEqual({
      titre: "Votre message",
      lignes: [{ cle: "Sujet", valeur: SUJET }],
    });
    expect(recapTransactionnel("contact-confirmed", { sujet: SUJET }, "en")).toEqual({
      titre: "Your message",
      lignes: [{ cle: "Subject", valeur: SUJET }],
    });
  });

  it("ne reprend ni la référence, ni le code de sous-type, ni le message", () => {
    const r = recapTransactionnel(
      "audit-confirmed",
      { submissionId: "demo-1", subType: "audit-flash", auditType: "express", message: "Bonjour" },
      "fr",
    );
    expect(r).toBeNull();
  });

  it("jamais de NaN, undefined, nombre brut, chaîne vide ni message entier : le bloc est omis", () => {
    for (const v of [undefined, null, 12, "", "   ", "undefined", "NaN pour vous", "a\nb"]) {
      expect(recapTransactionnel("contact-confirmed", { sujet: v }, "fr"), String(v)).toBeNull();
    }
    expect(sujetLisible("x".repeat(121))).toBeNull();
    expect(sujetLisible("  Un sujet  ")).toBe("Un sujet");
  });

  it("un nom hors liste n'a aucun récapitulatif", () => {
    expect(recapTransactionnel("nom-inconnu", { sujet: SUJET }, "fr")).toBeNull();
  });
});
