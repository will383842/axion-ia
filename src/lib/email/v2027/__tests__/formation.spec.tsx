/**
 * Famille « formation » en 2027 (lot E3) : bloc « Informations pratiques » tiré de la charge déjà formatée,
 * durée de validité lue dans sa constante, aucun NaN ni « undefined ». Rendu forcé par l'aperçu : ne dépend pas de
 * l'interrupteur.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../../templates";
import { HEURES_VALIDITE_LIEN } from "../../templates/qualiopi-emargement-lien";
import { corpsParagraphes } from "../../templates/__tests__/regles-chassis";
import { famille2027 } from "../familles";
import { recapFormation } from "../familles/formation-recap";
import { EMAILS_2027 } from "../interrupteur";
import { adressesDuHtml } from "./regles-delivrabilite";

const NOMS = EMAIL_TEMPLATE_NAMES.filter((n) => famille2027(n) === "formation");
const AVEC_BLOC = [
  "qualiopi-convocation",
  "qualiopi-rappel-j7",
  "qualiopi-rappel-j1",
  "qualiopi-emargement-lien",
];
const rendus = new Map<string, { subject: string; html: string; text: string }>();

beforeAll(async () => {
  for (const nom of NOMS) {
    const r = await renderEmailTemplate(
      nom,
      "fr",
      { ...PAYLOAD_EXEMPLE },
      { destinataire: "camille.dupont@exemple.invalid", apercu2027: true },
    );
    rendus.set(nom, { subject: r.subject, html: r.html, text: r.text });
  }
}, 120_000);

const decoder = (s: string): string =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|\u00a0|\u202f/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

describe("formation : la famille est en service", () => {
  it("l'interrupteur est à « v2027 »", () => {
    expect(EMAILS_2027.formation).toBe("v2027");
  });
});

describe("formation : chaque message rendu en 2027", () => {
  it("la famille compte ses 19 noms", () => {
    expect(NOMS.length).toBe(19);
    for (const n of AVEC_BLOC) expect(NOMS, n).toContain(n);
  });

  it("estampille de famille, pastille « Formation » quand le gabarit n'en pose pas", () => {
    for (const nom of NOMS) {
      const { html } = rendus.get(nom) ?? { html: "" };
      expect(html, nom).toContain('data-famille-2027="formation"');
    }
    expect(decoder(rendus.get("qualiopi-convocation")?.html ?? "")).toContain("Formation");
  });

  it("aucun réseau social autre que LinkedIn", () => {
    for (const nom of NOMS) {
      const { html } = rendus.get(nom) ?? { html: "" };
      expect(html, nom).not.toMatch(/facebook\.com|twitter\.com|\bx\.com/i);
    }
  });

  it("aucun NaN, undefined, null ni [object] dans l'objet, le HTML ou le texte", () => {
    for (const nom of NOMS) {
      const r = rendus.get(nom);
      for (const s of [r?.subject ?? "", decoder(r?.html ?? ""), r?.text ?? ""]) {
        expect(s, nom).not.toMatch(/\bNaN\b|\bundefined\b|\[object|\bnull\b/);
      }
    }
  });

  it("les messages à informations pratiques portent le bloc, repris mot pour mot de la charge", () => {
    for (const nom of AVEC_BLOC) {
      const r = rendus.get(nom);
      expect(r?.html, nom).toContain('data-bloc="recapitulatif"');
      expect(decoder(r?.text ?? ""), nom).toMatch(/Informations pratiques|Votre lien de présence/);
    }
    const html = decoder(rendus.get("qualiopi-convocation")?.html ?? "");
    const payload = PAYLOAD_EXEMPLE as Record<string, unknown>;
    expect(html).toContain("Informations pratiques");
    for (const cle of ["dateDebut", "dateFin", "numeroSession", "titreFormation"]) {
      const v = payload[cle];
      if (typeof v === "string" && v !== "") expect(html, cle).toContain(v);
    }
  });

  it("les autres messages n'ont aucun bloc ajouté", () => {
    for (const nom of NOMS.filter((n) => !AVEC_BLOC.includes(n))) {
      expect(rendus.get(nom)?.html, nom).not.toContain('data-bloc="recapitulatif"');
    }
  });

  it("le lien de présence cite sa durée de validité depuis la constante", () => {
    const html = decoder(rendus.get("qualiopi-emargement-lien")?.html ?? "");
    expect(html).toContain(`${HEURES_VALIDITE_LIEN} heures après la fin de la session`);
  });

  it("le bloc n'ajoute aucun lien (budget du gabarit inchangé) et le corps du gabarit reste", () => {
    for (const nom of AVEC_BLOC) {
      const html = rendus.get(nom)?.html ?? "";
      expect(new Set(adressesDuHtml(html)).size, nom).toBeLessThanOrEqual(6);
      expect(corpsParagraphes(html).length, nom).toBeGreaterThan(0);
    }
  });
});

describe("recapFormation : valeurs telles que posées par l'émetteur", () => {
  const charge = {
    titreFormation: "Piloter son activité avec l'IA",
    dateDebut: "lundi 15 septembre 2026",
    dateFin: "mardi 16 septembre 2026",
    modalite: "Présentiel",
    lieu: "12 rue de l'Exemple, 38000 Grenoble",
    numeroSession: "SESS-2026-018",
  };

  it("convocation : formation, dates, modalité, lieu, session, caractère pour caractère", () => {
    const r = recapFormation("qualiopi-convocation", charge, "fr");
    expect(r?.titre).toBe("Informations pratiques");
    expect(r?.lignes).toEqual([
      { cle: "Formation", valeur: "Piloter son activité avec l'IA" },
      { cle: "Dates", valeur: "lundi 15 septembre 2026 au mardi 16 septembre 2026" },
      { cle: "Modalité", valeur: "Présentiel" },
      { cle: "Lieu", valeur: "12 rue de l'Exemple, 38000 Grenoble" },
      { cle: "Session", valeur: "SESS-2026-018" },
    ]);
  });

  it("un seul jour : la date n'est pas répétée ; lieu inconnu ou « Voir convocation » : ligne omise", () => {
    const r = recapFormation(
      "qualiopi-rappel-j1",
      { ...charge, dateFin: charge.dateDebut, lieu: "Voir convocation" },
      "fr",
    );
    expect(r?.lignes.find((l) => l.cle === "Dates")?.valeur).toBe("lundi 15 septembre 2026");
    expect(r?.lignes.some((l) => l.cle === "Lieu")).toBe(false);
  });

  it("jamais de NaN, undefined, nombre brut ni chaîne vide : la ligne est omise", () => {
    const r = recapFormation(
      "qualiopi-rappel-j7",
      {
        titreFormation: "NaN",
        dateDebut: undefined,
        dateFin: "  ",
        modalite: 3,
        numeroSession: "S1",
      },
      "fr",
    );
    expect(r?.lignes).toEqual([{ cle: "Session", valeur: "S1" }]);
    expect(recapFormation("qualiopi-convocation", {}, "fr")).toBeNull();
  });

  it("lien de présence sans demi-journée : durée = constante", () => {
    const r = recapFormation("qualiopi-emargement-lien", { titreFormation: "Atelier" }, "fr");
    expect(r?.lignes).toContainEqual({
      cle: "Valable",
      valeur: `${HEURES_VALIDITE_LIEN} heures après la fin de la session`,
    });
  });

  it("lien de présence : séance citée telle quelle, sans promettre les 48 h", () => {
    const r = recapFormation(
      "qualiopi-emargement-lien",
      { demiJourneeLibelle: "jeudi 15 octobre 2026, matin, de 09:00 à 13:00" },
      "fr",
    );
    expect(r?.lignes).toEqual([
      { cle: "À signer", valeur: "jeudi 15 octobre 2026, matin, de 09:00 à 13:00" },
    ]);
  });

  it("les autres noms et les noms inconnus n'ont aucun récapitulatif", () => {
    expect(recapFormation("qualiopi-portail-acces", charge, "fr")).toBeNull();
    expect(recapFormation("nom-inconnu", charge, "fr")).toBeNull();
  });

  it("la version anglaise reprend les mêmes valeurs", () => {
    const r = recapFormation("qualiopi-convocation", charge, "en");
    expect(r?.titre).toBe("Practical information");
    expect(r?.lignes.map((l) => l.valeur)).toContain("SESS-2026-018");
  });
});
