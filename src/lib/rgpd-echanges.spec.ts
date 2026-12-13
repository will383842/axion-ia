// @vitest-environment node
/**
 * Lot L7 — l'export art. 15 rend les échanges : réponses envoyées ET reçues
 * (texte entier déchiffré), un texte illisible avertit sans faire échouer.
 * Aucune donnée de personne : textes de test génériques.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { encryptPii } from "@/lib/pii-crypto";
import { exporterReponsesEnvoyees, exporterReponsesRecues } from "./rgpd-echanges";

const CLE = "b".repeat(64);
const ORIGINE = process.env["PII_ENCRYPTION_KEY"];
const date = new Date("2026-01-02T10:00:00.000Z");

beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = CLE;
});
afterEach(() => {
  if (ORIGINE === undefined) delete process.env["PII_ENCRYPTION_KEY"];
  else process.env["PII_ENCRYPTION_KEY"] = ORIGINE;
});

const recue = (corpsChiffre: string | null, excerpt: string | null = null) => ({
  receivedAt: date,
  subject: "Objet de test",
  excerpt,
  corpsChiffre,
  auto: false,
  piecesJointes: 2,
});

describe("export RGPD — réponses reçues", () => {
  it("rend le texte entier déchiffré, l'extrait et le nombre de pièces jointes", () => {
    const texte = "Bonjour, ceci est un texte de test.\nLigne deux.";
    const { reponses, avertissements } = exporterReponsesRecues([
      recue(encryptPii(texte), encryptPii("Bonjour")),
    ]);
    expect(avertissements).toEqual([]);
    expect(reponses[0]).toMatchObject({ texte, extrait: "Bonjour", piecesJointes: 2 });
  });

  it("rend null sans avertissement quand aucun texte n'est gardé (ancienne ligne)", () => {
    const { reponses, avertissements } = exporterReponsesRecues([recue(null)]);
    expect(reponses[0]?.texte).toBeNull();
    expect(avertissements).toEqual([]);
  });

  it("un texte illisible (clé absente) avertit sans échouer et sans fuir le chiffré", () => {
    const chiffre = encryptPii("texte de test");
    delete process.env["PII_ENCRYPTION_KEY"];
    const { reponses, avertissements } = exporterReponsesRecues([recue(chiffre)]);
    expect(reponses[0]?.texte).toBeNull();
    expect(avertissements).toHaveLength(1);
    expect(JSON.stringify(reponses)).not.toContain("enc:v1:");
  });

  it("un chiffré abîmé avertit sans échouer", () => {
    const { reponses, avertissements } = exporterReponsesRecues([recue("enc:v1:zz:zz")]);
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
        subject: "Objet",
        bodyText: "Texte envoyé",
        deliveryStatus: "sent",
        internalNote: null,
      },
    ]);
    expect(sorties[0]).toEqual({
      ecritLe: date,
      envoyeLe: date,
      objet: "Objet",
      texte: "Texte envoyé",
      etat: "sent",
      noteInterne: null,
    });
  });
});

describe("la route d'export branche les échanges", () => {
  const route = readFileSync(join(process.cwd(), "src/app/api/gdpr-export/route.ts"), "utf8");
  it("lit corps_chiffre et les réponses envoyées, et les rend", () => {
    expect(route).toMatch(/corpsChiffre:\s*true/);
    expect(route).toMatch(/prisma\.submissionReply\.findMany\(/);
    expect(route).toMatch(/^\s*reponsesEnvoyees,\s*$/m);
    expect(route).toMatch(/reponsesRecues:\s*reponsesRecues\.reponses/);
    expect(route).toMatch(/avertissements\.push\(\.\.\.reponsesRecues\.avertissements\)/);
  });
  it("ne copie jamais le HTML des réponses envoyées", () => {
    const lecture = route.slice(route.indexOf("prisma.submissionReply.findMany("));
    expect(lecture.slice(0, 500)).not.toMatch(/bodyHtml/);
  });
});
