/**
 * Famille « informatif » en 2027 (lot E8) : pastille, récapitulatif chiffré du rapport du simulateur, lien
 * d'opposition visible et LinkedIn seul, aucun NaN ni « undefined ». Rendu forcé par l'aperçu : ne dépend pas de l'interrupteur. La charge du rapport est CONSTRUITE ICI (`payloads-exemple.ts` n'est pas modifié).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../../templates";
import type { EmailJobName } from "@/server/queue/types";
import { corpsParagraphes } from "../../templates/__tests__/regles-chassis";
import { famille2027 } from "../familles";
import { recapInformatif } from "../familles/informatif-recap";
import { EMAILS_2027 } from "../interrupteur";
import { mesurer, type RenduMesure } from "./regles-delivrabilite";

const NOMS = EMAIL_TEMPLATE_NAMES.filter((n) => famille2027(n) === "informatif");
const DESTINATAIRE = "camille.dupont@exemple.invalid";

/** Ce que l'outil pose dans la charge du rapport : des nombres déjà calculés. */
const CHARGE_ROI = {
  contactName: "Camille",
  reportUrl: "https://axion-ia.com/fr/simulateur/rapport?r=exemple",
  sectorLabel: "Industrie",
  headcount: 24,
  savedHoursPerYear: 1234,
  savedEurPerYear: 67890,
  savedEurLow: 45000,
  savedEurHigh: 90500,
  fteRecovered: 0.75,
  topTasks: [
    { label: "Devis et relances", hours: 120, eur: 6600, weeks: 3 },
    { label: "Comptes rendus d'entretien", hours: 90, eur: 4950, weeks: 2 },
  ],
} as const;

interface Rendu {
  subject: string;
  html: string;
  text: string;
}

async function rendre(
  nom: EmailJobName,
  payload: Record<string, unknown>,
  locale: "fr" | "en" = "fr",
): Promise<Rendu> {
  const r = await renderEmailTemplate(nom, locale, payload, {
    destinataire: DESTINATAIRE,
    apercu2027: true,
  });
  return { subject: r.subject, html: r.html, text: r.text };
}

const decoder = (s: string): string =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|\u00a0|\u202f/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

const rendus = new Map<string, Rendu>();
let roi: Rendu;
let roiEn: Rendu;
let guideNu: Rendu;
let guideInscrit: Rendu;
let guideReseau: Rendu;
let avisRelance: Rendu;

beforeAll(async () => {
  for (const nom of NOMS) rendus.set(nom, await rendre(nom, { ...PAYLOAD_EXEMPLE }));
  roi = await rendre("roi-report", { ...CHARGE_ROI });
  roiEn = await rendre("roi-report", { ...CHARGE_ROI }, "en");
  guideNu = await rendre("guide-ia-envoi", { downloadToken: "jeton-de-demonstration" });
  guideInscrit = await rendre("guide-ia-envoi", {
    downloadToken: "jeton-de-demonstration",
    unsubscribeToken: "jeton-de-demonstration",
  });
  guideReseau = await rendre("guide-ia-envoi", {
    downloadToken: "jeton-de-demonstration",
    reseau: true,
    pageGuide: true,
    oppositionToken: "jeton-de-demonstration",
  });
  avisRelance = await rendre("avis-demande-client", {
    prenom: "Camille",
    etape: "relance",
    lien: "https://axion-ia.com/fr/avis?t=exemple",
    prestation: "la Journée IA",
  });
}, 120_000);

describe("informatif : la famille est en service", () => {
  it("l'interrupteur est à « v2027 »", () => {
    expect(EMAILS_2027.informatif).toBe("v2027");
  });
});

describe("informatif : chaque message rendu en 2027", () => {
  it("la famille compte ses 4 noms", () => {
    expect([...NOMS].sort()).toEqual([
      "avis-demande-client",
      "guide-ia-envoi",
      "newsletter-confirm-optin",
      "roi-report",
    ]);
  });

  it("estampille de famille et pastille propre à chaque message", () => {
    const pastilles: Record<string, string> = {
      "newsletter-confirm-optin": "La lettre",
      "guide-ia-envoi": "Le guide",
      "roi-report": "Estimation",
      "avis-demande-client": "Votre avis",
    };
    for (const nom of NOMS) {
      const html = rendus.get(nom)?.html ?? "";
      expect(html, nom).toContain('data-famille-2027="informatif"');
      expect(html, nom).toMatch(/data-bloc="surtitre"[^>]*>\s*([^<]*)</);
      expect(decoder(html), nom).toContain(pastilles[nom] ?? "?");
    }
  });

  it("les variantes de charge respectent les 13 règles de délivrabilité (aucune faute)", () => {
    const variantes: Array<[string, string, Rendu]> = [
      ["roi-report", "roi", roi],
      ["guide-ia-envoi", "guide nu", guideNu],
      ["guide-ia-envoi", "guide inscrit", guideInscrit],
      ["guide-ia-envoi", "guide réseau", guideReseau],
      ["avis-demande-client", "avis relance", avisRelance],
      ...NOMS.map((n): [string, string, Rendu] => [n, n, rendus.get(n) as Rendu]),
    ];
    for (const [nom, libelle, r] of variantes) {
      const mesure: RenduMesure = {
        nom,
        famille2027: "informatif",
        subject: r.subject,
        html: r.html,
        text: r.text,
      };
      expect([...mesurer(mesure)], libelle).toEqual([]);
    }
  });

  it("aucun NaN, undefined, null ni [object] dans l'objet, le HTML ou le texte", () => {
    const tous: Array<[string, Rendu]> = [
      ...NOMS.map((n): [string, Rendu] => [n, rendus.get(n) as Rendu]),
      ["roi fr", roi],
      ["roi en", roiEn],
      ["guide nu", guideNu],
      ["guide inscrit", guideInscrit],
      ["guide réseau", guideReseau],
      ["avis relance", avisRelance],
    ];
    for (const [libelle, r] of tous) {
      for (const s of [r.subject, decoder(r.html), r.text]) {
        expect(s, libelle).not.toMatch(/\bNaN\b|\bundefined\b|\[object|\bnull\b/);
      }
    }
  });

  it("aucun réseau autre que LinkedIn, jamais Facebook ni X", () => {
    for (const nom of NOMS) {
      expect(rendus.get(nom)?.html ?? "", nom).not.toMatch(
        /facebook\.com|twitter\.com|instagram\.com|\bx\.com|youtube\.com/i,
      );
    }
    expect(roi.html).toContain("linkedin.com/company/");
    expect(guideNu.html).toContain("linkedin.com/company/");
  });

  it("lien d'opposition visible dans le pied, hors confirmation de la lettre (famille A, jamais de lien)", () => {
    for (const [libelle, r] of [
      ["roi", roi],
      ["guide nu", guideNu],
      ["guide inscrit", guideInscrit],
      ["guide réseau", guideReseau],
      ["avis relance", avisRelance],
    ] as const) {
      expect(r.html, libelle).toContain('data-desabonnement="oui"');
      expect(r.html, libelle).toMatch(/data-bloc="(opposition|desabonnement)"/);
      expect(r.html, libelle).toContain("/api/unsubscribe");
    }
    const confirm = rendus.get("newsletter-confirm-optin")?.html ?? "";
    expect(confirm).toContain('data-desabonnement="non"');
    expect(confirm).not.toContain("/api/unsubscribe");
  });

  it("le corps du gabarit reste : le texte brut porte ses paragraphes", () => {
    for (const nom of NOMS) {
      const r = rendus.get(nom);
      expect(corpsParagraphes(r?.html ?? "").length, nom).toBeGreaterThan(0);
    }
  });
});

describe("roi-report : les montants sont ceux de la charge, mis en forme comme dans le corps", () => {
  it("le bloc « Votre estimation » reprend fourchette, heures et temps plein", () => {
    const html = decoder(roi.html);
    expect(roi.html).toContain('data-bloc="recapitulatif"');
    expect(html).toContain("Votre estimation");
    expect(html).toContain("67 890 €");
    expect(html).toContain("de 45 000 € à 90 500 €");
    expect(html).toContain("1 234");
    expect(html).toContain("0,75");
    // L'objet porte le même montant que le bloc.
    expect(decoder(roi.subject)).toContain("67 890 €");
  });

  it("la valeur annuelle et son libellé ne sont écrits qu'une fois, en HTML comme en texte brut", () => {
    for (const [r, libelle, montant] of [
      [roi, "Valeur annuelle du temps récupérable", "67 890 €"],
      [roiEn, "Annual value of the time you can recover", "€67,890"],
    ] as const) {
      const corps = decoder(r.html.slice(r.html.indexOf("<body")));
      for (const sortie of [corps, decoder(r.text)]) {
        expect(sortie.split(libelle)).toHaveLength(2);
        expect(sortie.split(montant)).toHaveLength(2);
      }
    }
  });

  it("la version anglaise reprend les mêmes nombres", () => {
    const html = decoder(roiEn.html);
    expect(html).toContain("Your estimate");
    expect(html).toContain("€67,890");
    expect(html).toContain("€45,000 to €90,500");
  });

  it("les autres messages n'ont aucun récapitulatif", () => {
    for (const nom of NOMS.filter((n) => n !== "roi-report")) {
      expect(rendus.get(nom)?.html, nom).not.toContain('data-bloc="recapitulatif"');
    }
  });
});

describe("recapInformatif : jamais de chiffre faux", () => {
  it("nombres repris tels que posés, sans calcul ni arrondi", () => {
    const r = recapInformatif("roi-report", CHARGE_ROI, "fr");
    expect(r?.lignes.map((l) => l.cle)).toEqual([
      "Fourchette réaliste",
      "Heures par an",
      "Équivalent temps plein",
    ]);
    expect(r?.lignes[0]?.valeur).toBe(
      `de ${new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(45000)} à ${new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(90500)}`,
    );
  });

  it("sans valeur annuelle exploitable : aucun bloc, jamais « 0 € » ni « NaN »", () => {
    for (const v of [undefined, Number.NaN, Number.POSITIVE_INFINITY, -5, "18000", null]) {
      expect(recapInformatif("roi-report", { ...CHARGE_ROI, savedEurPerYear: v }, "fr")).toBeNull();
    }
    expect(recapInformatif("roi-report", {}, "fr")).toBeNull();
  });

  it("une ligne dont le nombre manque ou est faux est omise, les autres restent", () => {
    const r = recapInformatif(
      "roi-report",
      {
        savedEurPerYear: 1000,
        savedEurLow: Number.NaN,
        savedEurHigh: 2000,
        savedHoursPerYear: undefined,
        fteRecovered: 2,
      },
      "fr",
    );
    expect(r?.lignes).toHaveLength(1);
    expect(JSON.stringify(r)).not.toMatch(/NaN|undefined|null/);
  });

  it("les autres noms et les noms inconnus n'ont aucun récapitulatif", () => {
    for (const nom of ["guide-ia-envoi", "avis-demande-client", "newsletter-confirm-optin", "x"]) {
      expect(recapInformatif(nom, CHARGE_ROI, "fr"), nom).toBeNull();
    }
  });
});
