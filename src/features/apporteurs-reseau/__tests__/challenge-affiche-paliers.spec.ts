// @vitest-environment node
// L'affiche et la fiche à plusieurs niveaux. Montants, dates et seuils INVENTÉS.
import { Font } from "@react-pdf/renderer";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { modeleAffiche, type RegleAffiche } from "../challenge-affiche";
import { afficheHtml } from "../challenge-affiche-html";
import { lireFaitsAffiche } from "../challenge-affiche-paliers";
import { pdfDemande, rendreAffichePdf } from "../challenge-affiche-pdf";
import { genererReglement } from "../challenge-reglement-genere";
import { formulesInterdites } from "../challenge-textes-interdits";
import { rendreFicheChallengePdf, taillePage } from "../supports/challenge-paliers/pdf";

const VERSEMENT =
  "Chaque niveau atteint est versé au plus tard le 9 juin 2031, ou 47 jours après la remise du dernier rapport nécessaire pour l'atteindre si cette date est plus tardive.";
const REGLEMENT = `Participation libre, sans inscription. Votre contrat doit être en cours le jour où le client signe la commande.
Les Journées IA que vous avez apportées vous-même. Une Journée commandée par vous ou par votre propre entreprise non plus.
Une Journée compte seulement si son prix net facturé, remises déduites, est d'au moins 777 € HT.
Une personne attend 12 jours après la remise du rapport. ${VERSEMENT}
Il faut les autres pièces prévues par votre contrat.`;

const NIVEAUX = [
  { seuil: 3, montantHtCents: 11_100 },
  { seuil: 5, montantHtCents: 22_200 },
  { seuil: 8, montantHtCents: 333_300 },
];

const regle = (reglement: string, niveaux = NIVEAUX): RegleAffiche => ({
  titre: "Mars 2031 : trois niveaux de prime",
  produit: "journee-ia",
  seuil: niveaux[0]!.seuil,
  primeHtCents: niveaux[0]!.montantHtCents,
  debutLe: "2031-03-01",
  finLe: "2031-03-31",
  paiementJusquAu: "2031-05-02",
  affiche: null,
  niveaux,
  faits: lireFaitsAffiche(reglement),
});

const pages = (pdf: Buffer) =>
  [...pdf.toString("latin1").matchAll(/\/Type\s*\/Page\b(?!s)/g)].length;

describe("modèle à plusieurs niveaux", () => {
  const m = modeleAffiche(regle(REGLEMENT));
  const p = m.paliers!;

  it("une ligne par niveau, « HT en tout » à côté de chaque montant, sans case à cocher", () => {
    expect(p.titre).toBe("Trois niveaux de prime");
    expect(p.niveaux.map((n) => `${n.depuis} | ${n.montant} ${n.mention}`)).toEqual([
      "À partir de 3 Journées IA | 111 € HT en tout",
      "À partir de 5 Journées IA | 222 € HT en tout",
      "À partir de 8 Journées IA | 3 333 € HT en tout",
    ]);
    expect(m.seuil.dessiner).toBe(false);
  });

  it("exemple : le premier nombre au-dessus de l'avant-dernier niveau, sous le dernier", () => {
    expect(p.exemple).toBe("Avec 6 Journées : 222 € HT en tout.");
    const colles = modeleAffiche(
      regle(REGLEMENT, [NIVEAUX[0]!, { seuil: 4, montantHtCents: 22_200 }]),
    );
    expect(colles.paliers!.exemple).toBeNull();
  });

  it("conditions et dates lues dans le règlement", () => {
    const tout = JSON.stringify(p);
    for (const x of ["apportée vous-même", "contrat est en cours", "777 € HT", "12 jours après"])
      expect(tout).toContain(x);
    expect(p.calendrier.at(-1)!.quand).toBe("Au plus tard le 9 juin 2031*");
    expect(p.note).toContain("47 jours après");
    expect(formulesInterdites(tout)).toEqual([]);
  });

  it("ce que le règlement ne dit pas n'est ni affiché ni promis", () => {
    const vide = JSON.stringify(modeleAffiche(regle("Règlement sans rien.")).paliers);
    for (const x of ["apportée", "contrat est en cours", "prix net", "versée", "sans inscription"])
      expect(vide).not.toContain(x);
  });

  it.each([
    ["une réserve inconnue après la date", "Versé au plus tard le 9 juin 2031, sauf retard."],
    ["deux dates différentes", `${VERSEMENT} Il est versé au plus tard le 1er juillet 2031.`],
  ])("versement illisible (%s) : aucune date promise", (_n, texte) => {
    expect(lireFaitsAffiche(texte).versement).toBeNull();
  });

  it("une date d'EXEMPLE n'est pas une promesse : aucune date de versement", () => {
    const parNiveau =
      "Chaque niveau a sa propre date : il est versé au plus tard 21 jours après le paiement. Exemple : le premier niveau est versé au plus tard le 24 juillet 2031.";
    expect(lireFaitsAffiche(parNiveau).versement).toBeNull();
    expect(JSON.stringify(modeleAffiche(regle(parNiveau)).paliers)).not.toContain("24 juillet");
  });

  it("quelques jours d'un mois ne sont pas le mois", () => {
    const m2 = modeleAffiche({ ...regle(REGLEMENT), debutLe: "2031-03-06", finLe: "2031-03-07" });
    const texte = JSON.stringify(m2);
    expect(texte).toContain("facturée entre le 6 et le 7 mars 2031");
    expect(texte).not.toContain("en mars");
    expect(JSON.stringify(p)).toContain("facturée en mars");
  });

  it("accord demandé et avenant refusé : dits quand le règlement les dit, sinon tus", () => {
    const n = modeleAffiche(
      regle(
        `${REGLEMENT} Vous acceptez ce règlement dans votre espace avant le versement d'une prime. Si vous avez refusé, avant la publication de ce règlement, l’avenant à votre contrat, ce challenge s'ouvre à vous dès que vous l'acceptez.`,
      ),
    ).paliers!.note!;
    expect(n).toContain("acceptez le règlement");
    expect(n).toContain("refusé, avant la publication du règlement, l'avenant");
    expect(p.note).not.toContain("avenant");
  });

  it("un seul niveau : pas d'autre gabarit, et aucune fiche", () => {
    const seul = modeleAffiche(regle(REGLEMENT, [NIVEAUX[0]!]));
    expect(seul.paliers).toBeUndefined();
    expect(rendreFicheChallengePdf(seul)).toBeNull();
  });
});

describe("versement : le règlement écrit par le vrai générateur", () => {
  const genere = (paiementJusquAu: string, carenceJours: number | null) =>
    genererReglement({
      debutLe: "2031-03-01",
      finLe: "2031-03-31",
      paiementJusquAu,
      marches: NIVEAUX.map((n) => ({ ...n, typeRecompense: "argent", libelleRecompense: null })),
      prixNetMinimumCents: 77_700,
      carenceJours,
    });

  it.each([
    ["2031-05-02", "2031-06-10", "mai 2031", "de mai 2031", "10 juin 2031"],
    ["2031-04-17", "2031-05-10", "avril 2031", "d’avril 2031", "10 mai 2031"],
  ])(
    "client au plus tard le %s, avec attente : date, astérisque et note",
    (paiement, jour, moisVerification, duMois, enLettres) => {
      const texte = genere(paiement, 30);
      expect(lireFaitsAffiche(texte).versement).toEqual({
        jour,
        joursApresRapport: null,
        moisVerification,
      });
      const p = modeleAffiche(regle(texte)).paliers!;
      expect(p.calendrier.at(-1)!.quand).toBe(`Au plus tard le ${enLettres}*`);
      expect(p.note).toContain(
        `* Ou le 10 du mois qui suit la fin de la vérification du dernier rapport nécessaire, si elle finit après le mois ${duMois}.`,
      );
    },
  );

  it("sans attente : la date, sans astérisque ni note de date", () => {
    const texte = genere("2031-05-02", null);
    expect(lireFaitsAffiche(texte).versement).toEqual({
      jour: "2031-06-10",
      joursApresRapport: null,
      moisVerification: null,
    });
    const p = modeleAffiche(regle(texte)).paliers!;
    expect(p.calendrier.at(-1)!.quand).toBe("Au plus tard le 10 juin 2031");
    expect(p.note ?? "").not.toContain("*");
  });

  it("affiche et fiche tiennent toujours sur une page", async () => {
    const m = modeleAffiche(regle(genere("2031-04-17", 30)));
    expect(pages(await rendreAffichePdf(m))).toBe(1);
    expect(pages(await rendreFicheChallengePdf(m)!)).toBe(1);
    expect(pages(await rendreFicheChallengePdf(m, "imprimeur")!)).toBe(1);
  }, 60_000);
});

describe("rendus à plusieurs niveaux", () => {
  const quatre = [...NIVEAUX, { seuil: 12, montantHtCents: 4_444_400 }];
  it.each([
    ["trois niveaux", NIVEAUX],
    ["quatre niveaux", quatre],
  ])(
    "%s : affiche et fiche tiennent sur une page, bureau et imprimeur",
    async (_n, niveaux) => {
      const m = modeleAffiche(regle(REGLEMENT, niveaux));
      expect(pages(await rendreAffichePdf(m))).toBe(1);
      expect(pages(await rendreFicheChallengePdf(m)!)).toBe(1);
      expect(pages(await rendreFicheChallengePdf(m, "imprimeur")!)).toBe(1);
    },
    60_000,
  );

  it("fond perdu de 3 mm à l'imprimeur", () => {
    const [l, h] = taillePage("imprimeur");
    expect([l, h].map((v) => Math.round((v * 25.4) / 72))).toEqual([216, 303]);
  });

  it("la fiche se sert par la route de l'affiche, jamais à un seul niveau", async () => {
    const m = modeleAffiche(regle(REGLEMENT));
    const r = await pdfDemande(m, "2031-03-01", "http://x/pdf?doc=fiche&sortie=imprimeur&dl=1");
    expect(r!.headers.get("Content-Disposition")).toContain("fiche-challenge-imprimeur-mars-2031");
    const seul = modeleAffiche(regle(REGLEMENT, [NIVEAUX[0]!]));
    expect(await pdfDemande(seul, "2031-03-01", "http://x/pdf?doc=fiche")).toBeNull();
    expect((await pdfDemande(seul, "2031-03-01", "http://x/pdf"))!.status).toBe(200);
  }, 60_000);

  it("ne change la césure d'aucun autre PDF du processus", () => {
    // Font est partagé : une règle globale changerait l'affiche à un seul seuil.
    expect(Font.getHyphenationCallback()).toBeNull();
  });

  it("la page web de secours échappe et montre chaque niveau", () => {
    const html = afficheHtml(modeleAffiche({ ...regle(REGLEMENT), titre: "<b> prime" }));
    expect(html).toContain("&lt;b&gt;");
    expect(html.match(/class="niveau"/g)).toHaveLength(3);
  });
});
