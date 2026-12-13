// @vitest-environment node
/**
 * Lot L7 — l'export art. 15 rend les échanges : réponses envoyées ET reçues
 * (texte entier déchiffré), un texte illisible avertit sans faire échouer.
 * Aucune donnée de personne : textes de test génériques.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { encryptPii } from "@/lib/pii-crypto";
import {
  exporterReponsesEnvoyees,
  exporterReponsesRecues,
  MENTION_AUTRE_ADRESSE,
} from "./rgpd-echanges";

const CLE = "b".repeat(64);
const ORIGINE = process.env["PII_ENCRYPTION_KEY"];
const date = new Date("2026-01-02T10:00:00.000Z");
const H = "a".repeat(64);
const H2 = "b".repeat(64);

beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = CLE;
});
afterEach(() => {
  if (ORIGINE === undefined) delete process.env["PII_ENCRYPTION_KEY"];
  else process.env["PII_ENCRYPTION_KEY"] = ORIGINE;
});

const recue = (corpsChiffre: string | null, excerpt: string | null = null, hash = H) => ({
  receivedAt: date,
  fromEmailHash: hash,
  subject: "Objet de test",
  excerpt,
  corpsChiffre,
  auto: false,
  piecesJointes: 2,
});

describe("export RGPD — réponses reçues", () => {
  it("rend le texte entier déchiffré, l'extrait et le nombre de pièces jointes", () => {
    const texte = "Bonjour, ceci est un texte de test.\nLigne deux.";
    const { reponses, avertissements } = exporterReponsesRecues(
      [recue(encryptPii(texte), encryptPii("Bonjour"))],
      H,
    );
    expect(avertissements).toEqual([]);
    expect(reponses[0]).toMatchObject({ texte, extrait: "Bonjour", piecesJointes: 2 });
  });

  it("rend null sans avertissement quand aucun texte n'est gardé (ancienne ligne)", () => {
    const { reponses, avertissements } = exporterReponsesRecues([recue(null)], H);
    expect(reponses[0]?.texte).toBeNull();
    expect(avertissements).toEqual([]);
  });

  it("un texte illisible (clé absente) avertit sans échouer et sans fuir le chiffré", () => {
    const chiffre = encryptPii("texte de test");
    delete process.env["PII_ENCRYPTION_KEY"];
    const { reponses, avertissements } = exporterReponsesRecues([recue(chiffre)], H);
    expect(reponses[0]?.texte).toBeNull();
    expect(avertissements).toHaveLength(1);
    expect(JSON.stringify(reponses)).not.toContain("enc:v1:");
  });

  it("une réponse d'une autre adresse : seulement la date et la mention, jamais le contenu", () => {
    const { reponses, avertissements } = exporterReponsesRecues(
      [
        recue(encryptPii("secret d'un tiers"), encryptPii("extrait tiers"), H2),
        recue(encryptPii("mon texte"), null, H),
      ],
      H,
    );
    expect(reponses[0]).toEqual({
      recueLe: date,
      objet: null,
      extrait: null,
      texte: null,
      reponseAutomatique: false,
      piecesJointes: null,
      mention: MENTION_AUTRE_ADRESSE,
    });
    expect(JSON.stringify(reponses[0])).not.toContain("tiers");
    expect(reponses[1]?.texte).toBe("mon texte");
    expect(avertissements.join(" ")).toContain("contact@axion-ia.com");
  });

  it("sans empreinte de la personne, rien n'est rendu", () => {
    const { reponses } = exporterReponsesRecues([recue(encryptPii("x"))], null);
    expect(reponses[0]?.texte).toBeNull();
  });

  it("un chiffré abîmé avertit sans échouer", () => {
    const { reponses, avertissements } = exporterReponsesRecues([recue("enc:v1:zz:zz")], H);
    expect(reponses[0]?.texte).toBeNull();
    expect(avertissements).toHaveLength(1);
  });
});

describe("export RGPD — réponses envoyées", () => {
  it("rend objet, texte, dates, état et note, sans le HTML", () => {
    const sorties = exporterReponsesEnvoyees([
      {
        repliedAt: date,
        sentAt: date,
        toEmail: "a@exemple.fr",
        subject: "Objet",
        bodyText: "Texte envoyé",
        deliveryStatus: "sent",
        failedAt: null,
        internalNote: null,
        livraisonEvenement: "rebond-mou",
        livraisonLe: date,
        livraisonMotif: "boîte pleine",
      },
    ]);
    expect(sorties[0]).toEqual({
      ecritLe: date,
      envoyeLe: date,
      adresseDestinataire: "a@exemple.fr",
      objet: "Objet",
      texte: "Texte envoyé",
      etat: "sent",
      echecLe: null,
      livraisonEvenement: "rebond-mou",
      livraisonLe: date,
      livraisonMotif: "boîte pleine",
      noteInterne: null,
    });
  });
});
