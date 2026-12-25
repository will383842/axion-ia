/**
 * Famille « alertes » en 2027 (lot E7) : les 7 gabarits rendent compacts, sans salutation, sans opposition,
 * sans réseau, avec la phrase de réception et le bouton du gabarit ; la carte lit la charge sans rien inventer.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { renderEmailTemplate } from "../../templates";
import { FAMILLES_EMAIL_2027 } from "../interrupteur";
import { EMAIL_TEMPLATE_NAMES } from "../../templates";
import { famille2027 } from "../familles";
import { lignesRecapAlerte } from "../familles/alertes-recap";
import { PHRASE_RECEPTION_ALERTE } from "../familles/alertes";

const ALERTES = EMAIL_TEMPLATE_NAMES.filter((n) => famille2027(n) === "alertes");
const rendus = new Map<string, { subject: string; html: string; text: string }>();

beforeAll(async () => {
  for (const nom of ALERTES) {
    const r = await renderEmailTemplate(
      nom,
      "fr",
      { ...PAYLOAD_EXEMPLE },
      { destinataire: "equipe@exemple.invalid", apercu2027: true },
    );
    rendus.set(nom, { subject: r.subject, html: r.html, text: r.text });
  }
}, 120_000);

describe("famille alertes 2027", () => {
  it("compte les 7 gabarits de la famille", () => {
    expect(ALERTES.length).toBe(7);
    expect(FAMILLES_EMAIL_2027).toContain("alertes");
  });

  it.each(ALERTES)(
    "%s : phrase de réception, pastille, ni opposition ni réseau ni salutation",
    (nom) => {
      const r = rendus.get(nom);
      expect(r).toBeDefined();
      const { html, text } = r!;
      expect(html).toContain('data-desabonnement="non"');
      expect(html).toContain(PHRASE_RECEPTION_ALERTE);
      expect(text).toContain(PHRASE_RECEPTION_ALERTE);
      expect(html).toContain('data-bloc="surtitre"');
      expect(html).not.toMatch(/linkedin\.com|facebook\.com|twitter\.com|x\.com/i);
      expect(html).not.toMatch(/\/api\/unsubscribe|data-bloc="(desabonnement|opposition)"/);
      // Ni salutation en tête de corps (le texte libre d'un candidat, plus bas, peut en contenir une).
      const debutCorps = html.slice(html.indexOf('data-bloc="debut-corps"'));
      const premier = debutCorps.replace(/<[^>]+>/g, " ").trim();
      expect(premier).not.toMatch(/^(Bonjour|Bonsoir|Madame|Monsieur)\b/);
      expect(Buffer.byteLength(html, "utf8")).toBeLessThanOrEqual(40 * 1024);
    },
  );

  it("la carte ne figure que sur les gabarits qui portent des faits, avant le corps", () => {
    for (const nom of ALERTES) {
      const attendu = lignesRecapAlerte(nom, PAYLOAD_EXEMPLE).length > 0;
      const html = rendus.get(nom)!.html;
      expect(html.includes('data-bloc="recapitulatif"'), nom).toBe(attendu);
      if (attendu) {
        expect(html.indexOf('data-bloc="recapitulatif"'), nom).toBeLessThan(
          html.indexOf('data-bloc="debut-corps"'),
        );
      }
    }
  });
});

describe("alertes-recap : lit la charge, n'invente rien", () => {
  it("rend les valeurs rognées telles quelles, sans ligne pour une valeur absente", () => {
    expect(
      lignesRecapAlerte("apporteur-declaration-recue", {
        entreprise: " Dupont SAS ",
        apporteur: "",
      }),
    ).toEqual([{ cle: "Entreprise", valeur: "Dupont SAS" }]);
    expect(
      lignesRecapAlerte("questionnaire-reponses-recues", { client: "ACME", projet: "Cadrage" }),
    ).toEqual([
      { cle: "Client", valeur: "ACME" },
      { cle: "Projet", valeur: "Cadrage" },
    ]);
    expect(
      lignesRecapAlerte("candidature-commercial-recap", { prenom: "Léa", nom: "Roy" }),
    ).toEqual([{ cle: "Candidat", valeur: "Léa Roy" }]);
    expect(lignesRecapAlerte("alerte-demande-client", {})).toEqual([]);
  });

  it("les gabarits sans faits structurés n'ont pas de carte", () => {
    for (const nom of [
      "qualiopi-alerte-interne",
      "devis-signe-a-contresigner",
      "recap-demandes-clients",
    ]) {
      expect(lignesRecapAlerte(nom, PAYLOAD_EXEMPLE)).toEqual([]);
    }
  });
});
