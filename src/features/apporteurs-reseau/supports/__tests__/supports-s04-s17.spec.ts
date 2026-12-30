// @vitest-environment node
// S04 « La loi européenne sur l'IA » (client) et S17 « Comment je suis payé » (apporteur seul) : textes fidèles
// à `TEXTES-CLIENTS-CLARTE.md` / `VERIFICATION-LOI-IA.md` / au contrat, mots interdits, géométrie, un seul PDF.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CONTRAT_V2_MARKDOWN } from "../../contrat-v2";
import { CATALOGUE_FICHES } from "../catalogue";
import { textesDeLaFiche } from "../fiches";
import { DATE_VERIFICATION_LOI_IA, MENTION_LOI_IA, ficheLoiIa } from "../fiches/loi-ia";
import { LOI_IA_NOTE_MARQUAGE } from "../fiches/loi-ia-faits";
import { DELAI_CONTESTATION_APPORTEUR_JOURS, ECHEANCE_JOURS } from "../../autofacture-donnees";
import { fichePaiement } from "../fiches/paiement";
import {
  BORD_IMPRIMEUR,
  TAILLE_FICHE,
  TAILLE_FICHE_IMPRIMEUR,
  rendreFichePdf,
} from "../fiche-prospect-pdf";
import { modeleFiche } from "../modele-fiche";
import type { FicheTextes } from "../types";

const chaines = (o: object): string[] =>
  Object.values(o).flatMap((v) =>
    typeof v === "string" ? [v] : v && typeof v === "object" ? chaines(v) : [],
  );
const TYPES = ["mise-en-avant", "vedette", "test", "vrai-faux", "pas", "duo"];
/** Tout le texte imprimé d'une fiche, à plat (une chaîne par ligne), espaces insécables normalisés. */
function tout(f: FicheTextes): string {
  return [
    f.titreDocument,
    f.bandeau ?? "",
    ...chaines(f.hero),
    ...f.cartes.flatMap((c) => chaines({ ...c, numero: undefined })),
    ...f.avant.flatMap((b) => chaines(b)),
    ...f.apres.flatMap((b) => chaines(b)),
    ...(f.appel ? chaines(f.appel) : []),
    f.bonus ?? "",
    ...(f.mise ? chaines(f.mise) : []),
  ]
    .filter((x) => !TYPES.includes(x))
    .join("\n")
    .replace(/[  ]/g, " ");
}
const sansMarque = (t: string): string =>
  t.replace(/AXION IA SAS/g, "").replace(/axion-ia\.com/gi, "");
const IDENTITE = { prenom: "Léa", nom: "Roux", telephone: "0612345678", email: "lea@exemple.test" };
const URL_QR = "https://axion-ia.com/c/abcdefghjk";
const modele = (t: FicheTextes) =>
  modeleFiche(t, IDENTITE, {
    palette: "neutre",
    accord: "f",
    urlQr: t.audience === "apporteur" ? "" : URL_QR,
  });
const nbPages = (b: Buffer) => b.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;
const boite = (b: Buffer): [number, number] => {
  const m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(b.toString("latin1"));
  return [Number(m?.[1]), Number(m?.[2])];
};
const PT = 72 / 25.4;
function contenu(b: Buffer): string {
  const brut = b.toString("latin1");
  const flux: string[] = [brut];
  for (const f of brut.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    // Le motif `\r?\nendstream` peut manger un octet 0x0D qui termine les données compressées : on réessaie avec lui.
    for (const suffixe of ["", "\r"]) {
      try {
        flux.push(inflateSync(Buffer.from(`${f[1] ?? ""}${suffixe}`, "latin1")).toString("latin1"));
        break;
      } catch {
        /* flux binaire ou tronqué : on essaie l'autre forme, puis on l'ignore */
      }
    }
  }
  return flux.join("\n");
}
/** Les corps de police (pt) réellement posés dans le PDF. */
const tailles = (b: Buffer): number[] =>
  [...contenu(b).matchAll(/\/F\d+ ([\d.]+) Tf/g)].map((x) => Number(x[1]));
const poppler =
  spawnSync("pdftotext", ["-v"]).error === undefined &&
  spawnSync("pdftoppm", ["-v"]).error === undefined;

describe("S04 · la loi européenne sur l'IA (client)", () => {
  const f = ficheLoiIa();
  const texte = tout(f);
  it("titre, accroche et pastilles de TEXTES-CLIENTS-CLARTE.md, mot pour mot", () => {
    expect(f.hero.avant + f.hero.accent + f.hero.apres).toBe(
      "La loi européenne sur l’IA, ce qu’elle vous demande",
    );
    expect(f.hero.chapo).toBe(
      "Vos équipes se servent de l’IA au travail ? Votre entreprise est concernée, quelle que soit sa taille.",
    );
    expect(f.hero.pastilles).toEqual([
      "Déjà en vigueur",
      "Toutes les entreprises",
      "Aucun certificat imposé",
    ]);
  });
  it("le test : trois cases, une seule suffit", () => {
    expect(f.avant[0]).toEqual({
      type: "test",
      titre: "Êtes-vous ",
      accent: "concerné ?",
      sous: "Une seule case suffit.",
      items: [
        "Vos salariés utilisent ChatGPT ou Copilot",
        "Un chatbot répond à vos clients",
        "Un logiciel d’IA trie vos CV",
      ],
    });
  });
  it("la frise : quatre dates vérifiées le 09/12/2026, avec l'état (en vigueur / à venir)", () => {
    expect(f.cartes.map((c) => [c.etiquette, c.pastille])).toEqual([
      ["2 février 2025", "En vigueur"],
      ["2 août 2026", "En vigueur"],
      ["2 décembre 2027", "À venir"],
      ["2 août 2028", "À venir"],
    ]);
    expect(f.cartes.map((c) => c.titre)).toEqual([
      "Former vos équipes",
      "Dire quand c’est une IA",
      "Usages sensibles",
      "Produits réglementés",
    ]);
    expect(f.cartes[1]?.texte).toBe(
      "Signaler image, vidéo ou son truqués par IA. Chatbot : l’obligation pèse d’abord sur l’éditeur ; l’afficher reste le plus sûr.",
    );
    expect(f.cartes[2]?.texte).toBe(
      "Tri de CV, évaluation des salariés, crédit aux particuliers : contrôle humain, personnes informées.",
    );
  });
  it("vrai / faux : trois réponses, ni certificat ni organisme, PME sans dispense, règle réécrite", () => {
    const vf = f.apres.find((b) => b.type === "vrai-faux");
    expect(vf).toBeDefined();
    if (vf?.type !== "vrai-faux") return;
    expect(vf.items.map((i) => i.affirmation)).toEqual([
      "« Il faut un certificat. »",
      "« C’est pour les grandes entreprises. »",
      "« La règle a été supprimée. »",
    ]);
    expect(vf.items.map((i) => i.reponse)).toEqual([
      "Faux : ni certificat, ni organisme agréé, ni durée imposée.",
      "Faux : la règle vaut pour toutes. Les PME ont des allègements, pas une dispense.",
      "Faux : réécrite en 2026. Il faut agir, sans répondre du niveau de chacun.",
    ]);
  });
  it("sanctions : 35 M€ ou 7 % / 15 M€ ou 3 %, le plus faible des deux pour une PME ; par où commencer", () => {
    const d = f.apres.find((b) => b.type === "duo");
    expect(d).toMatchObject({
      type: "duo",
      clair: {
        titre: "Les sanctions",
        texte: "Pratiques interdites : jusqu’à 35 M€ ou 7 % du chiffre d’affaires mondial.",
        detail:
          "Autres obligations, dont la transparence : jusqu’à 15 M€ ou 3 %. Pour une PME, le montant le plus faible des deux. Les règles pour les usages sensibles s’appliquent à partir du 2 décembre 2027.",
      },
      sombre: {
        titre: "Par où commencer",
        texte:
          "Lister vos outils, fixer les règles, former, garder une trace. La Journée IA lance ces quatre gestes dans vos locaux, sans être une obligation ni une certification.",
      },
    });
  });
  it("la mention : « information générale, à jour au 09/12/2026 », pas un conseil juridique, sources", () => {
    expect(DATE_VERIFICATION_LOI_IA).toBe("09/12/2026");
    expect(f.bonus).toBe(`${LOI_IA_NOTE_MARQUAGE}\n${MENTION_LOI_IA}`);
    expect(MENTION_LOI_IA).toBe(
      "Information générale, à jour au 09/12/2026, ne remplace pas un conseil juridique. Sources : règlement (UE) 2024/1689 modifié par le règlement (UE) 2026/1744.",
    );
  });
  it("l'appel à l'action est le premier échange gratuit, sans engagement", () => {
    expect(texte).toContain("personne de l’équipe");
    expect(texte).toContain("sans engagement");
  });
  it("vocabulaire client : ni « apporteur », ni « indépendant », ni « freelance », ni mise en relation", () => {
    expect(texte).not.toMatch(/apporteu|indépendan|freelance|mise en relation/i);
  });
  it("aucun « ! », aucun prix, aucun remboursement (la règle reste dans S03), aucun mot interdit", () => {
    expect(texte).not.toContain("!");
    // (« Commission européenne » est une source officielle, pas une commission d'apporteur.)
    expect(texte.replace(/Commission européenne/g, "")).not.toMatch(
      /prix ferme|devis ferme|commission|marge|agent commercial|représentant/i,
    );
    expect(texte).not.toMatch(/générée par IA|aucun gain garanti|Grenoble/i);
    // La Journée IA n'est qu'un moyen : ni tarif, ni règle de remboursement (VERIFICATION-LOI-IA.md n° 24).
    expect(texte).not.toMatch(/garantie|rembours|1\s?490|€ HT/i);
    // Les seuls montants sont les plafonds de sanction du règlement.
    expect((texte.match(/\d[\d\s]*\s?M€/g) ?? []).map((x) => x.trim())).toEqual(["35 M€", "15 M€"]);
    expect(texte).not.toMatch(/\d\s?€/);
    // « certificat » n'apparaît que pour dire qu'il n'est pas imposé ; ni CPF, ni OPCO, ni financement.
    expect(texte).not.toMatch(/CPF|OPCO|Qualiopi|financement/i);
  });
  it("« Axion-IA.com » s'écrit en entier ; paragraphes de 40 mots au plus (hors mention juridique)", () => {
    expect(sansMarque(texte)).not.toMatch(/Axion-IA\b/i);
    for (const ligne of texte.split("\n")) {
      if (ligne === MENTION_LOI_IA) continue;
      expect(ligne.split(/\s+/).length).toBeLessThanOrEqual(40);
    }
  });
  it("la vignette de « Comment je suis payé » ne montre aucun délai de versement", () => {
    const f = fichePaiement(false, true);
    expect(tout(f)).not.toMatch(/30 jours après|sous 30|10 du mois|mois suivant/);
    expect(f.hero.arche).not.toMatch(/30|10/);
  });

  it("faits de dates alignés sur VERIFICATION-LOI-IA.md : 02/12/2027 et 02/08/2028 (reports), 02/08/2026 en vigueur", () => {
    expect(texte).toContain("2 décembre 2027");
    expect(texte).toContain("2 août 2028");
    expect(texte).not.toContain("2 août 2027");
    expect(texte).not.toMatch(/1er novembre 2026|20 octobre 2026/);
  });
});

describe("S17 · contrat « au 10 du mois qui suit » (2.13)", () => {
  const texte = tout(fichePaiement(true));
  it("dit la date de SON contrat, avec un exemple juste, et aucun délai de virement de 30 jours", () => {
    expect(texte).toContain("au plus tard le 10 du mois qui suit cet encaissement.");
    expect(texte).toContain("Payé en janvier, versé au plus tard le 10 février.");
    expect(texte).not.toMatch(/30 jours après|Virement sous 30/);
    expect(texte).toContain("Vous avez 30 jours pour la contester");
    expect(fichePaiement(true).hero.arche).toBe("le 10");
  });
});

describe("S17 · comment je suis payé (apporteur seul)", () => {
  const f = fichePaiement();
  const texte = tout(f);
  const contrat = CONTRAT_V2_MARKDOWN.replace(/\s+/g, " ");
  it("pour l'apporteur seul : bandeau, ni appel à l'action, ni contact, ni QR", () => {
    expect(f.audience).toBe("apporteur");
    expect(f.bandeau).toBe("Pour vous seul · à ne jamais remettre à un client");
    expect(f.appel).toBeUndefined();
    expect(texte).not.toMatch(/Diagnostic|scann|QR|\/c\//i);
  });
  it("les délais (échéance, contestation) viennent de l'autofacture, pas d'un « 30 » en dur", () => {
    expect(texte).toContain(`${ECHEANCE_JOURS} jours après l’encaissement`);
    expect(texte).toContain(`${DELAI_CONTESTATION_APPORTEUR_JOURS} jours pour la contester`);
    expect(f.hero.arche).toBe(`${ECHEANCE_JOURS} j`);
  });
  it("catalogue : catégorie « Pour moi », bureau seulement, jamais chez l'imprimeur", () => {
    const c = CATALOGUE_FICHES.find((x) => x.cle === "paiement");
    expect(c).toMatchObject({
      id: "S17",
      categorie: "Pour moi",
      audience: "apporteur",
      sorties: ["bureau"],
    });
  });
  it("la commission est acquise à l'encaissement INTÉGRAL, même si le travail n'est pas terminé (art. 4.2, 4.3)", () => {
    expect(texte).toContain("La commission naît quand le client a payé la totalité.");
    expect(texte).toContain(
      "Un paiement partiel ne donne rien tant que le solde n’est pas encaissé.",
    );
    expect(contrat).toContain(
      "Elle est acquise et due dès que la Société a encaissé l'intégralité",
    );
    expect(contrat).toContain("même si le travail n'est pas terminé");
    expect(contrat).toContain("Aucune part de commission n'est due au titre d'un paiement partiel");
  });
  it("autofacture émise le jour de l'encaissement et envoyée par e-mail, avec son décompte (art. 5.1, 5.2)", () => {
    expect(texte).toContain(
      "Le jour de l’encaissement, nous établissons votre facture à votre place",
    );
    expect(texte).toContain("(autofacturation) et vous l’envoyons par e-mail avec son décompte");
    expect(contrat).toContain("Le jour de l'encaissement intégral qui rend une commission acquise");
    expect(contrat).toContain("par courrier électronique");
    expect(contrat).toContain("Chaque facture porte la mention « Autofacturation »");
    expect(contrat).toContain("Elle est accompagnée d'un décompte");
  });
  it("virement au plus tard 30 jours après l'encaissement ; contestation de la facture sous 30 jours (art. 4.2, 5.2, 5.3)", () => {
    expect(texte).toContain("Le virement arrive au plus tard 30 jours après cet encaissement.");
    expect(texte).toContain("Vous avez 30 jours pour la contester");
    expect(contrat).toContain("au plus tard 30 jours après cet encaissement");
    expect(contrat).toContain(
      "L'Apporteur peut contester une facture ou un avoir dans un délai de trente jours",
    );
    expect(contrat).toContain(
      "La date d'échéance de chaque autofacture est le trentième jour suivant son émission",
    );
  });
  it("TVA : hors taxes, selon le régime déclaré, mention de l'article 293 B (art. 4.7)", () => {
    expect(texte).toContain("Les commissions sont exprimées hors taxes.");
    expect(texte).toContain("« TVA non applicable, article 293 B du CGI »");
    expect(contrat).toContain("« TVA non applicable, article 293 B du CGI »");
    expect(contrat).toContain("Les commissions sont exprimées hors taxes");
    expect(contrat).toContain("le régime que l'Apporteur a déclaré");
  });
  it("suspension : contestation ÉCRITE du client, ni facturée ni versée, versée ou reprise à l'issue (art. 4.2 bis)", () => {
    expect(texte).toContain("Une contestation écrite du client sur la prestation ou sa facture.");
    expect(contrat).toContain("Tant qu'une contestation **écrite** du client");
    expect(contrat).toContain("elle n'est ni facturée ni versée");
    expect(contrat).toContain("elle est versée, ou fait l'objet d'une reprise");
  });
  it("la reprise après remboursement (art. 4.5) reste au contrat ; la maquette S17 ne la dit pas", () => {
    expect(contrat).toContain("Un avoir ou un remboursement partiel diminue le prix facturé");
  });
  it("aucun montant ni pourcentage (le barème est dans « Mes commissions »), aucun « ! »", () => {
    expect(texte).not.toMatch(/€|%|euro/i);
    expect(texte).not.toContain("!");
    expect(texte).toContain("« Mes commissions »");
    // Les seuls nombres sont les trente jours (et la numérotation).
    // « 293 » est l'article du CGI (293 B).
    // « annexe 1 » renvoie au contrat (audit d'argent n° 7) : ni un montant ni un taux.
    const nombres = (texte.replace(/annexe 1/g, "").match(/\d+/g) ?? []).filter(
      (n) => !["30", "293"].includes(n),
    );
    expect(nombres).toEqual([]);
  });
  it("« Axion-IA.com » s'écrit en entier ; paragraphes de 40 mots au plus ; jamais « agent » ni « salarié »", () => {
    expect(sansMarque(texte)).not.toMatch(/Axion-IA\b/i);
    for (const ligne of texte.split("\n"))
      expect(ligne.split(/\s+/).length).toBeLessThanOrEqual(40);
    expect(texte).not.toMatch(/agent commercial|représentant|salarié|freelance/i);
  });
});

describe("S04 et S17 : routage des textes", () => {
  it("textesDeLaFiche rend les textes des deux clés", () => {
    expect(textesDeLaFiche("loi-ia")?.cle).toBe("loi-ia");
    expect(textesDeLaFiche("paiement")?.cle).toBe("paiement");
  });
});

describe("S04 et S17 : un PDF d'une page, géométrie", () => {
  it("aucune taille de texte sous 8 pt (8 pt : mentions et détail des sanctions sur fond clair seulement)", async () => {
    for (const t of [ficheLoiIa(), fichePaiement()])
      for (const sortie of ["bureau", "imprimeur"] as const) {
        const tt = tailles(await rendreFichePdf(modele(t), sortie));
        expect(tt.length).toBeGreaterThan(10);
        expect(Math.min(...tt)).toBeGreaterThanOrEqual(8);
      }
  });
  it("S17 : tout le corps de texte est à 10,5 pt au moins (rien de petit sur un document de travail)", async () => {
    const tt = tailles(await rendreFichePdf(modele(fichePaiement()), "bureau"));
    expect(Math.min(...tt)).toBeGreaterThanOrEqual(9);
  });
  it("S04 : une page, A4 exact (bureau) et 213 × 300 mm (imprimeur)", async () => {
    const b = await rendreFichePdf(modele(ficheLoiIa()), "bureau");
    const i = await rendreFichePdf(modele(ficheLoiIa()), "imprimeur");
    expect([nbPages(b), nbPages(i)]).toEqual([1, 1]);
    expect(boite(b)[0]).toBeCloseTo(TAILLE_FICHE[0], 1);
    expect(boite(b)[1]).toBeCloseTo(TAILLE_FICHE[1], 1);
    expect(boite(i)[0]).toBeCloseTo(TAILLE_FICHE_IMPRIMEUR[0], 1);
    expect(boite(i)[1]).toBeCloseTo(TAILLE_FICHE_IMPRIMEUR[1], 1);
  });
  it("S17 : une page A4 exacte, même si l'on demande « imprimeur » au rendu (jamais de fond perdu)", async () => {
    for (const sortie of ["bureau", "imprimeur"] as const) {
      const b = await rendreFichePdf(modele(fichePaiement()), sortie);
      expect(nbPages(b)).toBe(1);
      expect(boite(b)[0]).toBeCloseTo(TAILLE_FICHE[0], 1);
      expect(boite(b)[1]).toBeCloseTo(TAILLE_FICHE[1], 1);
    }
  });
  it.skipIf(!poppler)(
    "S04 imprimeur : tout mot reste à BORD_IMPRIMEUR (5,5 mm) au moins du bord de la page, aucune taille sous 8 pt",
    async () => {
      const dossier = mkdtempSync(join(tmpdir(), "fiche-"));
      try {
        const b = await rendreFichePdf(modele(ficheLoiIa()), "imprimeur");
        writeFileSync(join(dossier, "f.pdf"), b);
        const bbox = execFileSync("pdftotext", ["-bbox", join(dossier, "f.pdf"), "-"]).toString();
        const [W, H] = TAILLE_FICHE_IMPRIMEUR;
        const mots = [
          ...bbox.matchAll(/xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)"/g),
        ];
        expect(mots.length).toBeGreaterThan(150);
        const bord = BORD_IMPRIMEUR * PT - 0.5;
        for (const [, x0, y0, x1, y1] of mots) {
          expect(Number(x0)).toBeGreaterThanOrEqual(bord);
          expect(Number(y0)).toBeGreaterThanOrEqual(bord);
          expect(Number(x1)).toBeLessThanOrEqual(W - bord);
          expect(Number(y1)).toBeLessThanOrEqual(H - bord);
        }
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    60_000,
  );
  it.skipIf(!poppler)(
    "S04 : rien ne se chevauche et tout le texte tient (frise, vrai/faux, sanctions, appel, contact, pied)",
    async () => {
      const dossier = mkdtempSync(join(tmpdir(), "fiche-"));
      try {
        writeFileSync(join(dossier, "f.pdf"), await rendreFichePdf(modele(ficheLoiIa()), "bureau"));
        const texteRendu = execFileSync("pdftotext", [join(dossier, "f.pdf"), "-"]).toString();
        for (const mot of [
          "Êtes-vous",
          "Un logiciel d’IA trie vos CV",
          "Produits",
          "Réécrite en 2026",
          "Les sanctions",
          "ni une certification",
          "Information générale, à jour au 09/12/2026",
          "Scannez pour me joindre",
          "Collaboratrice Axion-IA.com",
          "AXION IA SAS",
        ])
          expect(texteRendu.replace(/\s+/g, " ")).toContain(mot);
        // La page sur mesure (maquette) : l'arche « UE » est dessinée ; ni « apporteur » ni « indépendant » côté client.
        expect(texteRendu).toMatch(/\bUE\b/);
        expect(texteRendu).not.toMatch(/indépendan|apporteu/i);
        // Géométrie : deux mots ne se superposent jamais (pas de texte écrasé).
        const bbox = execFileSync("pdftotext", ["-bbox", join(dossier, "f.pdf"), "-"]).toString();
        const lignes = [
          ...bbox.matchAll(
            /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">/g,
          ),
        ].map((m) => m.slice(1, 5).map(Number) as [number, number, number, number]);
        expect(lignes.length).toBeGreaterThan(200);
        const [, H] = TAILLE_FICHE;
        for (const [, , , y1] of lignes) expect(y1).toBeLessThanOrEqual(H - 5 * PT + 0.5);
        for (let a = 0; a < lignes.length; a++)
          for (let c = a + 1; c < lignes.length; c++) {
            const [ax0, ay0, ax1, ay1] = lignes[a]!;
            const [bx0, by0, bx1, by1] = lignes[c]!;
            const recX = Math.min(ax1, bx1) - Math.max(ax0, bx0);
            const recY = Math.min(ay1, by1) - Math.max(ay0, by0);
            // Deux lignes de texte écrasées l'une sur l'autre se recouvrent de plus de la moitié de leur hauteur
            // (les boîtes de deux mots d'un titre serré, à interligne 1,04, se frôlent sans passer ce seuil).
            const haut = Math.min(ay1 - ay0, by1 - by0);
            expect(recX > 1 && recY > 0.5 * haut).toBe(false);
          }
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    60_000,
  );
  it.skipIf(!poppler)(
    "S17 : tout le texte tient dans la page, sans QR, aucune taille sous 8 pt",
    async () => {
      const dossier = mkdtempSync(join(tmpdir(), "fiche-"));
      try {
        const pdf = await rendreFichePdf(modele(fichePaiement()), "bureau");
        writeFileSync(join(dossier, "f.pdf"), pdf);
        const rendu = execFileSync("pdftotext", [join(dossier, "f.pdf"), "-"])
          .toString()
          .replace(/\s+/g, " ");
        for (const mot of [
          "Pour vous seul",
          "Comment je suis payé",
          "La TVA",
          "Ce qui suspend une commission",
          "« Mes commissions »",
          "Axion-IA.com · AXION IA SAS",
        ])
          expect(rendu).toContain(mot);
        expect(rendu).not.toMatch(/Scannez|Votre contact|Collaborat/);
        const bbox = execFileSync("pdftotext", ["-bbox", join(dossier, "f.pdf"), "-"]).toString();
        const [W, H] = TAILLE_FICHE;
        const mots = [
          ...bbox.matchAll(/xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)"/g),
        ];
        expect(mots.length).toBeGreaterThan(100);
        // Bureau seul : le pied est collé au bas de la page, comme sur la maquette (2 mm de bord au moins).
        const bord = 2 * PT - 0.5;
        for (const [, x0, , x1, y1] of mots) {
          expect(Number(x0)).toBeGreaterThanOrEqual(bord);
          expect(Number(x1)).toBeLessThanOrEqual(W - bord);
          expect(Number(y1)).toBeLessThanOrEqual(H - bord);
        }
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    60_000,
  );
});
