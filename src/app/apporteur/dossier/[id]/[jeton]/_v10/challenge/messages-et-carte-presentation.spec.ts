// @vitest-environment node
// « Présenter un contact » (lot 5-F2) : les textes passent les filtres, le QR se lit, la carte suit le réglage.
import jsQR from "jsqr";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { TEXTES_CARTE_PRESENTATION } from "@/features/apporteurs-reseau/supports/carte-presentation";
import { fabriquerCartePresentation } from "@/features/apporteurs-reseau/supports/rendu/carte-presentation";

import { INTERDITS_ESPACE } from "../../l-espace-ne-compare-jamais.spec";
import { messagesPresentation } from "./messages-presentation";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const LIEN = "https://exemple.invalid/fr/apporteur-affaires?presente-par=abcdefghjk";
const MESSAGES = messagesPresentation(LIEN);
const TEXTES = [
  ...MESSAGES.flatMap((m) => [m.titre, m.copier, m.texte]),
  ...Object.values(TEXTES_CARTE_PRESENTATION),
];

async function lireQr(png: Buffer): Promise<string | undefined> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
}

describe("textes de présentation", () => {
  it("trois messages, chacun avec le lien", () => {
    expect(MESSAGES.map((m) => m.cle)).toEqual(["linkedin", "sms", "email"]);
    for (const m of MESSAGES) {
      expect(m.texte).toContain(LIEN);
      // Contrat, article 22 bis.3 : l'expéditeur dit son statut (formule retenue pour les outils de communication).
      expect(m.texte).toContain("sous mon propre statut professionnel");
    }
  });

  it.each(TEXTES)("sans formule interdite, somme ni parrainage : %s", (texte) => {
    expect(formulesInterdites(texte)).toEqual([]);
    expect(texte).not.toMatch(INTERDITS_ESPACE);
    expect(texte.replace(LIEN, "")).not.toMatch(
      /€|euros?\b|\d|prime|parrain|commission|gain|récompense|abonnement|Grenoble|Axion-IA(?!\.com)/i,
    );
  });
});

describe("carte et QR", () => {
  beforeEach(() => vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true"));
  afterEach(() => vi.unstubAllEnvs());

  it("réglage éteint ou pas de lien : aucune carte", async () => {
    expect(await fabriquerCartePresentation(null)).toBeNull();
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "");
    expect(await fabriquerCartePresentation(LIEN)).toBeNull();
  });

  it("le QR, relu pixel par pixel, rend le lien ; le PDF a deux pages", async () => {
    const carte = await fabriquerCartePresentation(LIEN);
    const png = Buffer.from(carte!.qr.split(",")[1]!, "base64");
    expect(await lireQr(png)).toBe(LIEN);
    const pdf = Buffer.from(carte!.pdf.split(",")[1]!, "base64").toString("latin1");
    expect(pdf.startsWith("%PDF")).toBe(true);
    expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(2);
    expect(pdf).toMatch(/\/Subtype \/Image\b/);
  }, 30_000);
});
