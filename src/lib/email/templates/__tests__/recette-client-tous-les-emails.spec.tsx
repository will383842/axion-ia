/**
 * REFONTE-426 : recette des e-mails qu'un client peut recevoir.
 *
 * Chaque gabarit client est rendu avec la charge d'exemple, puis avec des textes longs. On contrôle
 * l'objet, les valeurs parasites, les liens (https, présents dans le texte brut) et la marque.
 * Les champs facultatifs absents sont couverts par `champs-vides.spec.tsx`.
 */
import { describe, expect, it, vi } from "vitest";
import { CATALOGUE } from "@/server/email/apercu/catalogue";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import type { EmailJobName } from "@/server/queue/types";
import { renderEmailTemplate } from "../index";

vi.mock("../../review-stats", () => ({
  getPublishedReviewStats: async () => ({ count: 0, avg: 0 }),
}));

/** Destinataires qui ne sont pas des clients (équipe, formateurs, candidats, apporteurs). */
const HORS_CLIENT =
  /^(apporteur-|lead-apporteur|formateur-|candidature-|garde-collaborateur|equipe-|demande-appel-(?!client)|vivier-)/;
const INTERNES: ReadonlySet<string> = new Set([
  "qualiopi-alerte-interne",
  "alerte-demande-client",
  "recap-demandes-clients",
  "devis-signe-a-contresigner",
  "questionnaire-reponses-recues",
  "qualiopi-adaptation-formateur",
  "autofacture-transmission",
]);
const CLIENTS = (Object.keys(CATALOGUE) as EmailJobName[]).filter(
  (n) => !HORS_CLIENT.test(n) && !INTERNES.has(n),
);

const LONG =
  "Accompagnement des équipes administratives et commerciales à la rédaction assistée des devis, des relances et des comptes rendus";
const CHAMPS_LONGS = [
  "clientNom",
  "contactName",
  "contactNom",
  "stagiairePrenomNom",
  "companyName",
  "raisonSociale",
  "titreFormation",
  "intituleFormation",
  "lieu",
  "messagePersonnalise",
];
const CHARGES = {
  exemple: { ...PAYLOAD_EXEMPLE },
  long: { ...PAYLOAD_EXEMPLE, ...Object.fromEntries(CHAMPS_LONGS.map((c) => [c, LONG])) },
};

const PARASITE = /\bundefined\b|\bnull\b|\bNaN\b|\[object Object\]|Invalid Date|\{\{?[^}]{0,40}\}/;
/** « Axion-IA » seul ; « Axion-IA.com », la raison sociale « SAS » et les adresses sont permis. */
const MARQUE_SEULE = /Axion-IA(?!\.com| SAS|[\w.@/-])/;

describe("e-mails clients : rendu complet", () => {
  it("la liste n'est pas vide", () => {
    expect(CLIENTS.length).toBeGreaterThan(60);
  });

  it.each(CLIENTS)("%s", async (nom) => {
    for (const [mode, charge] of Object.entries(CHARGES)) {
      const r = await renderEmailTemplate(nom, "fr", charge, {
        destinataire: "client@exemple.invalid",
      });
      const tout = `${r.subject}\n${r.text}`;
      expect(r.subject.trim(), mode).not.toBe("");
      expect(tout, mode).not.toMatch(PARASITE);
      expect(tout, mode).not.toMatch(MARQUE_SEULE);
      const liens = [...r.html.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) =>
        m[1]!.replaceAll("&amp;", "&"),
      );
      for (const lien of liens) {
        // Hors production, l'origine du site est locale (`site-url.ts`).
        expect(lien, mode).toMatch(/^(https:\/\/|http:\/\/localhost:3000|mailto:|tel:)/);
        if (!lien.startsWith("mailto:") && !lien.startsWith("tel:")) {
          expect(r.text.replaceAll("\n", ""), `${mode} ${lien}`).toContain(
            lien.split("?")[0]!.replace(/\/$/, ""),
          );
        }
      }
    }
  });
});
