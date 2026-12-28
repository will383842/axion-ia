/**
 * Délivrabilité du châssis 2027 sur TOUS les gabarits (lot E0 ; plan § 4 et § 6).
 *
 * Chaque nom d'envoi est rendu dans le châssis 2027 (aperçu allumé : l'interrupteur reste éteint) avec les
 * données d'exemple de la console. Pour chaque famille et chaque règle de `regles-delivrabilite.ts`,
 * l'ensemble des gabarits qui la violent doit ÉGALER la liste figée de `cliquets/<famille>.ts` : une
 * violation nouvelle rougit, et une dette soldée rougit tant qu'elle reste listée (deux sens).
 *
 * La liste des gabarits n'est jamais recopiée : elle vient de `EMAIL_TEMPLATE_NAMES`.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../../templates";
import { famille2027 } from "../familles";
import { FAMILLES_EMAIL_2027, type FamilleEmail2027 } from "../interrupteur";
import { CLIQUETS } from "./cliquets";
import {
  ALARME_POIDS_OCTETS,
  REGLES_V2027,
  SENS_UNIQUE,
  mesurer,
  type RegleV2027,
  type RenduMesure,
} from "./regles-delivrabilite";

const rendus: RenduMesure[] = [];
const constat = new Map<string, Set<RegleV2027>>();

beforeAll(async () => {
  for (const nom of EMAIL_TEMPLATE_NAMES) {
    const famille = famille2027(nom);
    if (famille === null) throw new Error(`Sans famille 2027 : ${nom}`);
    const r = await renderEmailTemplate(
      nom,
      "fr",
      { ...PAYLOAD_EXEMPLE },
      { destinataire: "camille.dupont@exemple.invalid", apercu2027: true },
    );
    const rendu: RenduMesure = {
      nom,
      famille2027: famille,
      subject: r.subject,
      html: r.html,
      text: r.text,
    };
    rendus.push(rendu);
    constat.set(nom, mesurer(rendu));
  }
}, 300_000);

describe("rendu 2027 de tous les gabarits", () => {
  it("chaque gabarit rend sans erreur, avec le châssis 2027 estampillé à sa famille", () => {
    expect(rendus.length).toBe(EMAIL_TEMPLATE_NAMES.length);
    for (const r of rendus) {
      expect(r.html, r.nom).toContain(`data-famille-2027="${r.famille2027}"`);
      expect(r.html, r.nom).toMatch(/data-famille="[ABCD]"/);
      expect(r.text.trim().length, r.nom).toBeGreaterThan(0);
    }
  });

  it("aucun message n'approche du seuil de coupure de Gmail (alarme dure à 90 Ko)", () => {
    const trop = rendus.filter((r) => Buffer.byteLength(r.html, "utf8") > ALARME_POIDS_OCTETS);
    expect(trop.map((r) => r.nom)).toEqual([]);
  });

  it("le logo est l'URL historique, jamais l'image lourde du lockup", () => {
    for (const r of rendus) {
      expect(r.html, r.nom).toContain("/email/axion-ia-logo-pill.png");
      expect(r.html, r.nom).not.toContain("axion-qualiopi-lockup");
    }
  });
});

describe.each(FAMILLES_EMAIL_2027)(
  "cliquet de délivrabilité 2027 : %s",
  (famille: FamilleEmail2027) => {
    it.each(REGLES_V2027)("règle « %s » : les violations égalent les dettes figées", (regle) => {
      const noms = rendus.filter((r) => r.famille2027 === famille).map((r) => r.nom);
      const violent = noms.filter((n) => constat.get(n)?.has(regle) === true).sort();
      const dettes = [...CLIQUETS[famille].dettes[regle]].sort();
      const nouvelles = violent.filter((n) => !dettes.includes(n));
      expect(
        nouvelles,
        `Violation(s) NOUVELLE(S) de « ${regle} » en famille ${famille} : ${nouvelles.join(", ")}. ` +
          `Corrigez le rendu (habillage de la famille), n'ajoutez pas une dette.`,
      ).toEqual([]);
      if (!SENS_UNIQUE.has(regle)) {
        const soldees = dettes.filter((n) => !violent.includes(n));
        expect(
          soldees,
          `Dette(s) de « ${regle} » SOLDÉE(S) en famille ${famille} : ${soldees.join(", ")}. ` +
            `Retirez-les de cliquets/${famille}.ts (le cliquet ne fait que diminuer).`,
        ).toEqual([]);
      }
    });
  },
);

describe("tests du test : les détecteurs rougissent pour de bon", () => {
  const sain: RenduMesure = {
    nom: "contact-confirmed",
    famille2027: "transactionnel",
    subject: "Objet",
    text: "Titre\n\nCorps",
    html:
      '<html lang="fr"><head><title>Objet</title></head><body data-famille="B" data-desabonnement="oui">' +
      '<img src="https://axion-ia.com/email/axion-ia-logo-pill.png" alt="Axion-IA.com" width="180" height="76"/>' +
      '<h1>Titre</h1><span data-bloc="debut-corps"></span><p>Corps</p><span data-bloc="fin-corps"></span>' +
      '<a href="https://axion-ia.com/api/unsubscribe?token=x">x</a></body></html>',
  };
  it("un rendu sain ne viole rien", () => {
    expect([...mesurer(sain)]).toEqual([]);
  });
  it("détecte un bleu, un lien Facebook, une image en trop, un http://, un domaine tiers", () => {
    const mauvais: RenduMesure = {
      ...sain,
      html: sain.html.replace(
        "</body>",
        '<a href="http://example.com/x" style="color:#1a4dd9">x</a><a href="https://www.facebook.com/a">f</a>' +
          '<img src="https://axion-ia.com/p.png" alt="" width="1" height="1"/></body>',
      ),
    };
    const f = mesurer(mauvais);
    for (const r of [
      "bleu",
      "reseauHorsLinkedin",
      "images",
      "lienHttp",
      "domaineHorsListe",
    ] as const) {
      expect(f.has(r), r).toBe(true);
    }
  });
  it("lien d'opposition : fautif en alertes et en famille A, exigé partout ailleurs (facturation comprise)", () => {
    const sans = sain.html
      .replace('<a href="https://axion-ia.com/api/unsubscribe?token=x">x</a>', "")
      .replace('data-desabonnement="oui"', 'data-desabonnement="non"');
    const fautif = (r: Partial<RenduMesure>) => mesurer({ ...sain, ...r }).has("opposition");
    expect(fautif({ famille2027: "alertes" })).toBe(true);
    expect(fautif({ famille2027: "alertes", html: sans })).toBe(false);
    const familleA = (html: string) => html.replace('data-famille="B"', 'data-famille="A"');
    expect(fautif({ nom: "ressources-magic-link", html: familleA(sain.html) })).toBe(true);
    expect(fautif({ nom: "ressources-magic-link", html: familleA(sans) })).toBe(false);
    for (const famille2027 of ["facturation", "informatif"] as const) {
      expect(fautif({ famille2027 }), famille2027).toBe(false);
      expect(fautif({ famille2027, html: sans }), famille2027).toBe(true);
    }
    // L'estampille `data-desabonnement` doit aussi dire la vérité.
    const menteur = sain.html.replace('data-desabonnement="oui"', 'data-desabonnement="non"');
    expect(fautif({ famille2027: "facturation", html: menteur })).toBe(true);
  });
  it("détecte un objet trop long, un « Diagnostic IA », un texte brut qui commence par le logo", () => {
    const f = mesurer({
      ...sain,
      subject: "Diagnostic IA : ".padEnd(70, "x"),
      text: "[Axion-IA.com]\nTitre\nCorps",
    });
    expect(f.has("objetTrop60")).toBe(true);
    expect(f.has("objetDiagnosticIA")).toBe(true);
    expect(f.has("texteBrutCommenceParLeLogo")).toBe(true);
  });
});
