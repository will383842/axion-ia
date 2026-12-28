// @vitest-environment node
// L'AFFICHE A4 de la Journée IA, version apporteur : rendu PDF « elle » et « lui », mots interdits, données
// manquantes (ni photo ni téléphone), interrupteur éteint par défaut.
import { execFileSync, spawnSync } from "node:child_process";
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

import * as AFFICHE from "../affiche-journee-ia";
import { CLE_AFFICHE_JOURNEE_IA, couleursAffiche, modeleAffiche } from "../affiche-journee-ia";
import { afficheJourneeIaActive } from "../affiche-journee-ia-donnees";
import { rendreAfficheJourneeIaPdf } from "../affiche-journee-ia-pdf";
import { exigerPagesMm, exigerPolicesIncorporees } from "./pdf-imprimeur-controles";
import { CATALOGUE_FICHES, ficheServie } from "../catalogue";

const DONNEES = {
  prenom: "Camille",
  nom: "Martin",
  telephone: "0612345678",
  photo: null,
  urlQr: "https://axion-ia.com/fr/equipe/camille-martin",
  pageEnLigne: true,
};

/** Toutes les chaînes d'un objet de textes, en profondeur (les données de la personne n'y sont pas). */
function chaines(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(chaines);
  // Un objet de textes se lit d'un trait (ses morceaux se suivent) ; une liste, ligne par ligne.
  if (v && typeof v === "object") return [Object.values(v).flatMap(chaines).join("")];
  return [];
}

/** Le texte de l'affiche : tout ce qu'elle écrit, hors données de la personne ; l'insécable devient une espace. */
function toutLeTexte(): string {
  const { BANDEAU_JOUR, ENTETE_RECTO, PROMESSE, CACHET, BRAS_DROIT, GAINS_RECTO, TOTAL_PILE } =
    AFFICHE;
  const { TITRE_PILE } = AFFICHE;
  const { MENTION_RECTO, ENTETE_VERSO, EXEMPLE_VERSO, ETAPES_VERSO, TITRE_FRISE, TABLEAU_VERSO } =
    AFFICHE;
  const { CARTES_VERSO, QUESTIONS_VERSO, AI_ACT_VERSO, MENTION_VERSO, APPEL, LIBELLE_CONTACT } =
    AFFICHE;
  return chaines([
    BANDEAU_JOUR,
    ENTETE_RECTO,
    PROMESSE,
    CACHET,
    BRAS_DROIT,
    GAINS_RECTO,
    TOTAL_PILE,
    TITRE_PILE,
    MENTION_RECTO,
    ENTETE_VERSO,
    EXEMPLE_VERSO,
    ETAPES_VERSO,
    TITRE_FRISE,
    TABLEAU_VERSO,
    CARTES_VERSO,
    QUESTIONS_VERSO,
    AI_ACT_VERSO,
    MENTION_VERSO,
    APPEL,
    LIBELLE_CONTACT,
  ])
    .join("\n")
    .replace(/\u00A0/g, " ");
}

/** Les interdits de la Journée IA : aucun ne figure dans un texte, un PDF ou une légende. */
function verifierInterdits(texte: string): void {
  expect(texte).not.toMatch(/questionnaire|formulaire/i);
  expect(texte).not.toMatch(/45\s*min/i);
  expect(texte).not.toMatch(/prix ferme|devis ferme/i);
  // « garanti » : seule occurrence admise, « non garanti » (exemple de calcul, exigé par le juriste).
  expect(texte.replace(/non garanti/gi, "")).not.toMatch(/garanti/i);
  expect(texte).not.toContain("!");
  expect(texte).not.toMatch(/obligatoire|collaborateurs?\b/i);
  expect(texte).not.toMatch(/Établi/i);
  expect(texte).not.toMatch(/backlink|dofollow|SEO|(?<!RCS )Grenoble/i);
  expect(texte).not.toMatch(/TPE et PME/i);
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

describe("textes de l'affiche V2.2 : les règles de la Journée IA", () => {
  const texte = toutLeTexte();
  it("aucun mot interdit : questionnaire, durée, « prix ferme », « garanti », « obligatoire », « ! »", () => {
    verifierInterdits(texte);
  });
  it("version apporteur : ni bouton « Réserver un appel » ni adresse axion-ia.com/appel", () => {
    expect(texte).not.toMatch(/Réserver un appel|axion-ia\.com\/appel|\/appel\b/i);
    expect(texte).toContain("Parlons-en : ");
    expect(texte).toContain("appelez ");
    expect(texte).toContain("Votre contact Axion-IA.com");
  });
  it("bandeau du recto : le matin, l'après-midi, le soir", () => {
    expect(AFFICHE.BANDEAU_JOUR.map((b) => b.titre)).toEqual([
      "Le matin",
      "L'après-midi",
      "Le soir",
    ]);
  });
  it("le Bras droit IA en vedette, dit comme l'offre publique : jamais gratuit, offert ni durée ; aucun kit conformité", () => {
    expect(AFFICHE.BRAS_DROIT.titre).toBe("Le Bras droit IA");
    expect(AFFICHE.BRAS_DROIT.sous).toContain("votre assistant intelligent");
    expect(AFFICHE.BRAS_DROIT.badge).toBe("Dès la fin de votre Journée IA");
    expect(texte).not.toMatch(/gratuit 1|offert|12 mois|kit conformité|pendant 1 an/i);
    expect(AFFICHE.GAINS_RECTO.map((g) => g.titre)).not.toContain(
      "Votre kit conformité IA, offert",
    );
  });
  it("« remboursée INTÉGRALEMENT » (cachet, titre du verso, mentions) ; « vos équipes »", () => {
    expect(AFFICHE.CACHET.join(" ")).toBe("Sinon, la journée est remboursée INTÉGRALEMENT.");
    expect(texte).toContain("Sinon, la journée est remboursée INTÉGRALEMENT.");
    expect(texte).toContain("remboursée intégralement");
    expect(texte).toContain("Vos équipes formées");
    expect(texte).toContain("vos équipes");
  });
  it("l'AI Act (art. 4) est formulé comme dans la maquette : « vous demande », jamais « obligatoire »", () => {
    expect(texte).toContain(
      "L'AI Act (art. 4) vous demande de prendre des mesures pour favoriser la maîtrise de l'IA de vos équipes : la formation de l'après-midi y répond, attestation pour chacun.",
    );
    expect(texte).toContain(
      "L'AI Act vous demande d'agir pour la maîtrise de l'IA de vos équipes : la formation y répond, attestation pour chacun.",
    );
    expect(texte).not.toMatch(/kit conformité|Il vous aide à être en règle/);
  });
  it("zone et prix : 1 490 € HT en France métropolitaine, outre-mer et hors de France sur devis (jamais 1 690)", () => {
    expect(texte).toContain("1 490 € HT en France métropolitaine");
    expect(texte).toContain(
      "sur devis outre-mer et hors de France (CGV art. 47.5) · en français ou en anglais",
    );
    expect(texte).not.toMatch(/1[\s\u00a0\u202f]?690/);
    expect(texte).not.toContain("outre-mer compris");
    expect(texte).toContain("Entreprises, associations, collectivités");
  });
  it("le chiffre phare et le remboursement : au moins 10 000 €, aucun « N fois le prix »", () => {
    expect(texte).toContain("Au moins 10 000 € trouvés");
    expect(texte).not.toMatch(/\d+ fois/);
    expect(texte).toContain("Au moins 10 000 € de gains identifiés par an.");
    expect(texte).toContain("Tout cela, pour");
    expect(texte).toContain("Moins de 100 € HT par personne formée (métropole, groupe de 15).");
  });
  it("A6 : « Sinon, remboursée » juste à côté de « Au moins 10 000 € … par an », aucun gain promis comme acquis", () => {
    const { PROMESSE, GAINS_RECTO, TOTAL_PILE, ENTETE_VERSO } = AFFICHE;
    // Héros : la ligne qui suit « … de gains identifiés par an. » commence par « Sinon ».
    expect(PROMESSE.plancherGras).toMatch(/^Sinon, la journée est remboursée/);
    // Première ligne de la pile : le titre « Au moins 10 000 € trouvés » (valeur « par an »), puis « Sinon ».
    expect(GAINS_RECTO[0]!.val.haut).toBe("par an");
    expect(GAINS_RECTO[0]!.texte).toMatch(/^Sinon, journée remboursée/);
    // Verso : le titre « Au moins 10 000 € de gains identifiés par an. » est suivi de « Sinon, … remboursée ».
    expect(ENTETE_VERSO.titre4).toMatch(/^Sinon, la journée est remboursée/);
    expect(TOTAL_PILE.pire).toMatch(/^Sinon, remboursée/);
    expect(texte).not.toMatch(/plancher, pas le plafond/);
    expect(texte).not.toMatch(/Au mieux|des années de gains|Au pire/);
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
  it("la phrase de la maquette est exacte : « Vous avancez seul avec le plan »", () => {
    const q = AFFICHE.QUESTIONS_VERSO[1]!;
    expect(q.texte).toBe(
      `Vous avancez seul avec le plan, ou vous nous confiez la suite${AFFICHE.NB}: `,
    );
    expect(q.texte).not.toContain("avançez");
  });
  it("légende du QR : la page de la personne si elle est en ligne, sinon la réservation", () => {
    expect(modeleAffiche({ ...DONNEES, palette: null }).legendeQr).toBe(
      "Scannez : la page de Camille",
    );
    expect(modeleAffiche({ ...DONNEES, pageEnLigne: false, palette: null }).legendeQr).toBe(
      "Scannez pour en savoir plus",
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
        const plat = texte.replace(/\s+/g, " ");
        expect(plat).toContain("Votre contact Axion-IA.com");
        expect(plat).toContain("Camille MARTIN");
        expect(plat).toContain("06 12 34 56 78");
        expect(plat).toContain("Parlons-en : appelez Camille.");
        expect(plat).toContain("LE MATIN");
        expect(plat).toContain("Le Bras droit IA");
        expect(plat).not.toMatch(/kit conformité|GRATUIT 1|offert/i);
        expect(plat).not.toMatch(/Réserver un appel|axion-ia\.com\/appel/i);
        verifierInterdits(plat);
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

  it("sortie imprimeur : A4 + 1,5 mm de fond perdu (213 × 300 mm)", async () => {
    const octets = await rendreAfficheJourneeIaPdf(
      modeleAffiche({ ...DONNEES, palette: null }),
      "imprimeur",
    );
    exigerPagesMm(octets, [213, 300], 2);
  }, 60_000);

  it.each(["bureau", "imprimeur"] as const)(
    "sortie %s : polices incorporées, aucune police standard (Helvetica, Times, Courier)",
    async (sortie) => {
      for (const palette of [null, "collaboratrice", "collaborateur"] as const) {
        const octets = await rendreAfficheJourneeIaPdf(
          modeleAffiche({ ...DONNEES, palette }),
          sortie,
        );
        exigerPolicesIncorporees(octets);
      }
    },
    120_000,
  );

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

/** « pdftotext » (poppler) est là ? Absent en CI : le test de zone de sécurité ÉCHOUE au lieu de passer en silence. */
const POPPLER = spawnSync("pdftotext", ["-v"]).error === undefined;

/** Les boîtes de chaque mot de chaque page (`pdftotext -bbox`), en mm depuis les bords : [gauche, haut, droite, bas]. */
function distancesAuxBords(octets: Buffer): { page: number; mot: string; mm: number }[] {
  const dossier = mkdtempSync(join(tmpdir(), "affiche-bbox-"));
  try {
    const f = join(dossier, "a.pdf");
    writeFileSync(f, octets);
    const xml = execFileSync("pdftotext", ["-bbox", f, "-"], { encoding: "utf8" });
    const PT_EN_MM = 25.4 / 72;
    const sortie: { page: number; mot: string; mm: number }[] = [];
    let n = 0;
    for (const p of xml.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)) {
      n += 1;
      const L = Number(p[1]);
      const H = Number(p[2]);
      for (const w of (p[3] ?? "").matchAll(
        /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)<\/word>/g,
      )) {
        const [x0, y0, x1, y1] = [w[1], w[2], w[3], w[4]].map(Number) as [
          number,
          number,
          number,
          number,
        ];
        sortie.push({
          page: n,
          mot: w[5] ?? "",
          mm: Math.min(x0, y0, L - x1, H - y1) * PT_EN_MM,
        });
      }
    }
    return sortie;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe("zone de sécurité de la page imprimeur : aucun texte à moins de 5,5 mm d'un bord", () => {
  // Fond perdu 1,5 mm + zone de sécurité 4 mm (gabarit d'imprimeur). Mesuré sur le VRAI PDF, pas sur des constantes :
  // les anciennes valeurs (bandeau du recto à 4,4 mm du haut, bande d'appel à 4,6 mm du bas) font rougir ce test.
  it.each([
    ["elle", "collaboratrice"],
    ["lui", "collaborateur"],
    ["sans palette", null],
  ] as const)(
    "%s : 5,5 mm au moins entre le moindre mot et le bord (recto et verso)",
    async (_n, palette) => {
      if (!POPPLER) {
        if (process.env.CI) {
          throw new Error(
            "pdftotext (poppler-utils) absent : la zone de sécurité n'est pas vérifiée.",
          );
        }
        return; // poste local sans poppler : rien à mesurer
      }
      const octets = await rendreAfficheJourneeIaPdf(
        modeleAffiche({ ...DONNEES, palette }),
        "imprimeur",
      );
      const mots = distancesAuxBords(octets);
      expect(mots.length).toBeGreaterThan(100);
      expect([...new Set(mots.map((m) => m.page))]).toEqual([1, 2]);
      const pire = [...mots].sort((a, b) => a.mm - b.mm)[0]!;
      // 0,01 mm de tolérance : arrondi des boîtes de pdftotext.
      expect(
        pire.mm,
        `« ${pire.mot} » (page ${pire.page}) à ${pire.mm.toFixed(2)} mm`,
      ).toBeGreaterThanOrEqual(5.49);
    },
    60_000,
  );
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
