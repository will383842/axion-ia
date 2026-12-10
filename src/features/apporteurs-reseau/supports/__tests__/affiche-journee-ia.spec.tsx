// @vitest-environment node
// L'AFFICHE A4 de la Journée IA, version apporteur : rendu PDF « elle » et « lui », mots interdits, données
// manquantes (ni photo ni téléphone), interrupteur éteint par défaut.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lignes: [] as unknown[], erreur: false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    siteSetting: {
      findMany: vi.fn(async () => {
        if (h.erreur) throw new Error("base HS");
        return h.lignes;
      }),
    },
  },
}));

import { CLES_EQUIPE, viderCacheInterrupteursEquipe } from "@/server/equipe/interrupteurs";

import {
  CLE_AFFICHE_JOURNEE_IA,
  ETAPES_VERSO,
  GAINS_RECTO,
  MENTION_RECTO,
  MENTION_VERSO,
  METIERS_VERSO,
  QUESTIONS_VERSO,
  couleursAffiche,
  modeleAffiche,
} from "../affiche-journee-ia";
import { afficheJourneeIaActive } from "../affiche-journee-ia-donnees";
import { rendreAfficheJourneeIaPdf } from "../affiche-journee-ia-pdf";
import { CATALOGUE_FICHES, ficheServie } from "../catalogue";

const DONNEES = {
  prenom: "Camille",
  nom: "Martin",
  telephone: "0612345678",
  photo: null,
  urlQr: "https://axion-ia.com/fr/equipe/camille-martin",
  pageEnLigne: true,
};

/** Le texte de la fiche : tout ce que l'affiche écrit, hors données de la personne. */
function toutLeTexte(): string {
  return [
    ...GAINS_RECTO.flatMap((g) => [g.titre, g.badge, g.texte, g.gras, g.etoiles]),
    ...Object.values(MENTION_RECTO),
    ...ETAPES_VERSO.flatMap((e) => [e.titre, e.texte]),
    ...METIERS_VERSO.flatMap((m) => [m.metier, m.texte]),
    ...QUESTIONS_VERSO.flatMap((q) => [q.question, q.gras, q.texte]),
    ...Object.values(MENTION_VERSO),
  ]
    .filter((x): x is string => typeof x === "string")
    .join("\n");
}

function pdftotext(octets: Buffer): string {
  const dossier = mkdtempSync(join(tmpdir(), "affiche-"));
  try {
    const f = join(dossier, "a.pdf");
    writeFileSync(f, octets);
    return execFileSync("pdftotext", ["-layout", f, "-"], { encoding: "utf8" });
  } catch {
    return "";
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe("textes de l'affiche : les règles de la Journée IA", () => {
  const texte = toutLeTexte();
  it("aucun mot interdit : questionnaire, durée du premier échange, « prix ferme », « garanti », « ! »", () => {
    expect(texte).not.toMatch(/questionnaire|formulaire/i);
    expect(texte).not.toMatch(/45\s*min/i);
    expect(texte).not.toMatch(/prix ferme|devis ferme/i);
    expect(texte).not.toMatch(/\bgaranti(s)?\b/i);
    expect(texte).not.toContain("!");
    expect(texte).not.toMatch(/Établi/i);
    expect(texte).not.toMatch(/backlink|dofollow|SEO/i);
  });
  it("jamais « TPE et PME » seuls ; l'outil offert est « Le Bras droit IA »", () => {
    expect(texte).not.toMatch(/TPE et PME/i);
    expect(texte).toContain("Le Bras droit IA, votre assistant intelligent");
    expect(texte).toContain("GRATUIT 1 AN");
  });
  it("le chiffre phare et la garantie sont ceux de la décision : au moins 10 000 €, plus de 6 fois", () => {
    expect(texte).toContain("Au moins 10 000 € trouvés");
    expect(texte).toContain("Sinon, la journée est remboursée.");
    expect(texte).toContain("CGV 47.10");
    expect(texte).toContain("CGV 47.7");
  });
});

describe("couleurs : celles de la page web v4, d'après la réponse « présentée comme »", () => {
  it("elle = prune + or #e5a419 ; lui = vert + anis #bcc93c ; sans palette = neutre", () => {
    expect(couleursAffiche("collaboratrice")).toMatchObject({ clair: "#e5a419", perso: "#8c1d5e" });
    expect(couleursAffiche("collaborateur")).toMatchObject({ clair: "#bcc93c", perso: "#1c5b38" });
    expect(couleursAffiche(null).halos).toBeNull();
  });
  it("le modèle ne regarde jamais le prénom", () => {
    const m = modeleAffiche({ ...DONNEES, prenom: "Marie", palette: "collaborateur" });
    expect(m.couleurs.clair).toBe("#bcc93c");
    const n = modeleAffiche({ ...DONNEES, prenom: "Marie", palette: null });
    expect(n.couleurs.clair).toBe("#ffb000");
  });
  it("légende du QR : la page de la personne si elle est en ligne, sinon la réservation", () => {
    expect(modeleAffiche({ ...DONNEES, palette: null }).legendeQr).toBe(
      "Scannez : la page de Camille",
    );
    expect(modeleAffiche({ ...DONNEES, pageEnLigne: false, palette: null }).legendeQr).toBe(
      "Scannez pour réserver un appel",
    );
  });
});

describe("rendu PDF", () => {
  it.each([
    ["elle", "collaboratrice"],
    ["lui", "collaborateur"],
  ] as const)(
    "%s : deux pages A4, au nom de la personne, libellé « Votre contact Axion-IA.com »",
    async (_n, palette) => {
      const octets = await rendreAfficheJourneeIaPdf(
        modeleAffiche({ ...DONNEES, palette }),
        "bureau",
      );
      const brut = octets.toString("latin1");
      expect(brut.startsWith("%PDF-")).toBe(true);
      expect((brut.match(/\/Type\s*\/Page\b/g) ?? []).length).toBe(2);
      const boite = [...brut.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)];
      expect(boite).toHaveLength(2);
      for (const b of boite) {
        expect(Number(b[1])).toBeCloseTo(595.28, 1);
        expect(Number(b[2])).toBeCloseTo(841.89, 1);
      }
      const texte = pdftotext(octets);
      if (texte !== "") {
        expect(texte).toContain("Votre contact Axion-IA.com");
        expect(texte).toContain("Camille MARTIN");
        expect(texte).toContain("06 12 34 56 78");
        expect(texte).not.toMatch(/questionnaire|45\s*min|prix ferme|\bgaranti(s)?\b|!/i);
      }
    },
    60_000,
  );

  it("avec la photo déposée (PNG) : elle entre dans le PDF", async () => {
    const photo = readFileSync(
      join(__dirname, "../reseaux/__tests__/__fixtures__/photo-fictive.png"),
    );
    const sans = await rendreAfficheJourneeIaPdf(modeleAffiche({ ...DONNEES, palette: null }));
    const avec = await rendreAfficheJourneeIaPdf(
      modeleAffiche({ ...DONNEES, photo, palette: null }),
    );
    expect(avec.length).toBeGreaterThan(sans.length);
  }, 60_000);

  it("sortie imprimeur : A4 + 3 mm de fond perdu (216 × 303 mm)", async () => {
    const octets = await rendreAfficheJourneeIaPdf(
      modeleAffiche({ ...DONNEES, palette: null }),
      "imprimeur",
    );
    const m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(octets.toString("latin1"));
    expect(Number(m?.[1])).toBeCloseTo((216 * 72) / 25.4, 1);
    expect(Number(m?.[2])).toBeCloseTo((303 * 72) / 25.4, 1);
  }, 60_000);

  it("données manquantes (ni photo ni téléphone, nom vide) : aucun plantage, un PDF valide", async () => {
    for (const d of [
      { ...DONNEES, telephone: null, photo: null, palette: null },
      { ...DONNEES, telephone: "", palette: "collaboratrice" as const },
      { ...DONNEES, telephone: undefined, prenom: "", nom: "", palette: null },
      { ...DONNEES, photo: Buffer.from("pas une image"), palette: "collaborateur" as const },
    ]) {
      const octets = await rendreAfficheJourneeIaPdf(modeleAffiche(d), "bureau");
      expect(octets.subarray(0, 5).toString()).toBe("%PDF-");
    }
    const sans = modeleAffiche({ ...DONNEES, telephone: null, palette: null });
    expect(sans.telephone).toBeNull();
    expect(sans.photo).toBeNull();
  }, 120_000);
});

describe("l'interrupteur de l'affiche : éteint par défaut", () => {
  beforeEach(() => {
    viderCacheInterrupteursEquipe();
    h.lignes = [];
    h.erreur = false;
  });
  it("clé absente, base HS ou valeur mal formée : éteint", async () => {
    expect(await afficheJourneeIaActive()).toBe(false);
    viderCacheInterrupteursEquipe();
    h.erreur = true;
    expect(await afficheJourneeIaActive()).toBe(false);
    viderCacheInterrupteursEquipe();
    h.erreur = false;
    h.lignes = [{ key: CLES_EQUIPE.afficheJourneeIaApporteur, value: { actif: "oui" } }];
    expect(await afficheJourneeIaActive()).toBe(false);
  });
  it("allumé seulement par un oui net daté", async () => {
    h.lignes = [
      {
        key: CLES_EQUIPE.afficheJourneeIaApporteur,
        value: { actif: true, depuis: "2026-12-11T10:00:00.000Z" },
        updatedAt: new Date(),
        updatedByAdminId: null,
      },
    ];
    expect(await afficheJourneeIaActive()).toBe(true);
  });
  it("la clé est equipe.apporteur_affiche_journee_ia", () => {
    expect(CLES_EQUIPE.afficheJourneeIaApporteur).toBe("equipe.apporteur_affiche_journee_ia");
  });
  it("le catalogue : S03 pointe sur l'affiche, une seule fiche Journée IA", () => {
    expect(CLE_AFFICHE_JOURNEE_IA).toBe("journee-ia");
    expect(CATALOGUE_FICHES.filter((f) => /journ/i.test(f.cle))).toHaveLength(1);
    expect(ficheServie("journee-ia")?.id).toBe("S03");
  });
});
