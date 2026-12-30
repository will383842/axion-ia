/**
 * Famille « apporteurs » en 2027 (lot E5) : pastille de rubrique, « Ce qui se passe ensuite » sur deux messages
 * seulement, aucun mot ajouté ailleurs. Rendu forcé par l'aperçu : ne dépend pas de l'interrupteur.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { EmailJobName } from "@/server/queue/types";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../../templates";
import { famille2027 } from "../familles";
import { HABILLAGE_APPORTEURS } from "../familles/apporteurs";
import {
  NOMS_AVEC_PASTILLE_APPORTEURS,
  TITRE_ETAPES_APPORTEURS,
  etapesApporteurs,
  libellePastilleApporteurs,
} from "../familles/apporteurs-recap";
import type { ContexteHabillage } from "../habillage";
import { EMAILS_2027 } from "../interrupteur";

const NOMS = EMAIL_TEMPLATE_NAMES.filter((n) => famille2027(n) === "apporteurs");

type Rendu = { subject: string; html: string; text: string };
const rendus = new Map<string, Rendu>();

const decoder = (s: string): string =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|\u00a0|\u202f/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

async function rendre(nom: EmailJobName, payload: Record<string, unknown>): Promise<Rendu> {
  const r = await renderEmailTemplate(nom, "fr", payload, {
    destinataire: "camille.dupont@exemple.invalid",
    apercu2027: true,
  });
  return { subject: r.subject, html: r.html, text: r.text };
}

/** Le texte du bloc « Ce qui se passe ensuite » d'un HTML, ou null s'il n'y en a pas. */
function blocEtapes(html: string): string | null {
  const m = /<div data-bloc="etapes">([\s\S]*?)<\/div>/.exec(html);
  return m === null ? null : decoder(m[1] ?? "");
}

function surtitre(html: string): string | null {
  const m = /data-bloc="surtitre"[^>]*>([\s\S]*?)<\/td>/.exec(html);
  return m === null ? null : decoder(m[1] ?? "");
}

beforeAll(async () => {
  for (const nom of NOMS) rendus.set(nom, await rendre(nom, { ...PAYLOAD_EXEMPLE }));
}, 240_000);

describe("apporteurs : la famille est en service", () => {
  it("l'interrupteur est à « v2027 »", () => {
    expect(EMAILS_2027.apporteurs).toBe("v2027");
  });
});

describe("apporteurs : partition et sûreté", () => {
  it("la famille compte 89 noms d'envoi", () => {
    // 75 + les 10 e-mails apporteurs de la règle « appel réel » (A1 à A10b, lot S3, classés par motif),
    // + `apporteur-examen-appel-non-retenu` (nom propre de l'examen d'appel « non retenu », sans repli).
    // + `apporteur-prime-validee` (prime de challenge validée, éteint).
    expect(NOMS.length).toBe(89);
  });

  it("chaque message est estampillé « apporteurs » et ne porte que LinkedIn comme réseau", () => {
    for (const nom of NOMS) {
      const { html } = rendus.get(nom) ?? { html: "" };
      expect(html, nom).toContain('data-famille-2027="apporteurs"');
      expect(html, nom).not.toMatch(/facebook\.com|twitter\.com|\bx\.com/i);
    }
  });

  it("aucun NaN, undefined ni [object] dans l'objet, le HTML ou le texte", () => {
    for (const nom of NOMS) {
      const r = rendus.get(nom);
      for (const s of [r?.subject ?? "", decoder(r?.html ?? ""), r?.text ?? ""]) {
        expect(s, nom).not.toMatch(/\bNaN\b|\bundefined\b|\[object/);
      }
    }
  });
});

describe("apporteurs : pastille", () => {
  it("tous les noms listés appartiennent à la famille", () => {
    for (const nom of NOMS_AVEC_PASTILLE_APPORTEURS) expect(NOMS, nom).toContain(nom);
  });

  it("le rendu porte la pastille de sa rubrique, sauf si le titre la dit déjà", () => {
    for (const nom of NOMS_AVEC_PASTILLE_APPORTEURS) {
      const r = rendus.get(nom);
      const h1 = decoder(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(r?.html ?? "")?.[1] ?? "");
      const attendue = libellePastilleApporteurs(nom, h1);
      expect(surtitre(r?.html ?? ""), nom).toBe(attendue ?? null);
    }
  });

  it("jamais « apporteur d'affaires » dans une pastille", () => {
    for (const nom of NOMS_AVEC_PASTILLE_APPORTEURS) {
      expect(libellePastilleApporteurs(nom, undefined) ?? "", nom).not.toMatch(/d'affaires/i);
    }
  });

  it("aucune pastille sur les messages dont l'étiquette trancherait un vocabulaire ou un public", () => {
    for (const nom of NOMS) {
      if (/^(lead-apporteur-|apporteur-invitation-|garde-collaborateur-)/.test(nom)) {
        expect(libellePastilleApporteurs(nom, undefined), nom).toBeUndefined();
        expect(surtitre(rendus.get(nom)?.html ?? ""), nom).toBeNull();
      }
    }
    for (const nom of [
      "entreprise-prise-de-contact-apporteur",
      "apporteur-challenge-annonce",
      "apporteur-demande-avis",
    ]) {
      expect(libellePastilleApporteurs(nom, undefined), nom).toBeUndefined();
      expect(surtitre(rendus.get(nom)?.html ?? ""), nom).toBeNull();
    }
  });

  it("le tunnel vidéo de la première candidature reste sans pastille (« demande », jamais « candidature »)", async () => {
    for (const variante of ["vsl-abandon", "vsl-etape2", "dossier-commence"]) {
      const r = await rendre("lead-apporteur-recu", {
        ...PAYLOAD_EXEMPLE,
        variante,
        calendlyUrl: "https://axion-ia.com/fr/appel/apporteur",
      });
      expect(surtitre(r.html), variante).toBeNull();
    }
  });

  it("le surtitre posé par le gabarit prime, et un titre qui dit déjà la rubrique n'est pas répété", () => {
    const ctx = (eyebrow: string | undefined, title: string): ContexteHabillage =>
      ({
        nom: "apporteur-dossier-recu",
        famille2027: "apporteurs",
        payload: {},
        locale: "fr",
        layout: { eyebrow, title },
      }) as unknown as ContexteHabillage;
    expect(HABILLAGE_APPORTEURS.pastille?.(ctx("Du gabarit", "Autre titre"))).toBe("Du gabarit");
    expect(HABILLAGE_APPORTEURS.pastille?.(ctx(undefined, "Autre titre"))).toBe("Votre dossier");
    expect(HABILLAGE_APPORTEURS.pastille?.(ctx(undefined, "Votre dossier est bien reçu"))).toBe(
      undefined,
    );
  });
});

describe("apporteurs : « Ce qui se passe ensuite »", () => {
  const AVEC_BLOC = new Set(["apporteur-dossier-recu", "apporteur-apres-echange"]);

  it("seuls deux messages portent le bloc, avec trois étapes", () => {
    for (const nom of NOMS) {
      const bloc = blocEtapes(rendus.get(nom)?.html ?? "");
      if (AVEC_BLOC.has(nom)) {
        expect(bloc, nom).not.toBeNull();
        expect(bloc, nom).toContain(TITRE_ETAPES_APPORTEURS);
        const html = rendus.get(nom)?.html ?? "";
        const pastillesNumerotees = (html.match(/class="ax-num"/g) ?? []).length;
        expect(pastillesNumerotees, nom).toBe(3);
      } else {
        expect(bloc, nom).toBeNull();
      }
    }
  });

  it("dossier reçu : chaque étape est dite par le corps du même message", () => {
    const r = rendus.get("apporteur-dossier-recu");
    const corps = (r?.text ?? "").replace(/\s+/g, " ");
    expect(corps).toContain("Nous vérifions votre dossier");
    expect(corps).toContain("vous recevrez votre contrat contresigné par e-mail");
    expect(corps).toContain("Si un élément manque, nous vous le dirons par e-mail");
    const bloc = blocEtapes(r?.html ?? "") ?? "";
    expect(bloc).toContain("Nous vérifions votre dossier");
    expect(bloc).toContain("Vous recevez votre contrat contresigné");
    expect(bloc).toContain("Si un élément manque");
    // « Si un élément manque » vient avant le contrat contresigné, comme dans le corps.
    expect(bloc.indexOf("Si un élément manque")).toBeLessThan(
      bloc.indexOf("Vous recevez votre contrat contresigné"),
    );
  });

  it("coordonnées corrigées : la pastille ne parle pas de l'e-mail quand c'est le téléphone", async () => {
    const r = await rendre("apporteur-coordonnees-corrigees", {
      ...PAYLOAD_EXEMPLE,
      pourAdresse: "telephone",
    });
    expect(r.html).not.toContain("Votre adresse e-mail");
  });

  it("après l'échange, premier envoi avec bouton : le corps dit le clic, le contrat et l'absence d'engagement", async () => {
    const r = await rendre("apporteur-apres-echange", {
      contactName: "Camille Dupont",
      demandeUrl: "https://axion-ia.com/fr/apporteur/contrat/jeton",
      piecesJointes: ["rejoindre-le-reseau"],
    });
    const texte = r.text.replace(/\s+/g, " ");
    expect(texte).toContain(
      "un clic suffit : vous recevrez votre contrat, à lire et à signer en ligne",
    );
    expect(texte).toContain(
      "Ce clic ne vous engage à rien : vous signerez seulement si le contrat vous convient",
    );
    const bloc = blocEtapes(r.html) ?? "";
    expect(bloc).toContain("Vous cliquez sur le bouton");
    expect(bloc).toContain("Vous recevez votre contrat");
    expect(bloc).toContain("Vous signez seulement si le contrat vous convient");
    expect(r.text).toContain(TITRE_ETAPES_APPORTEURS);
  });

  it("après l'échange : ni rappel 1, ni rappel 2, ni bouton absent ou non https ne portent le bloc", async () => {
    const base = { contactName: "Camille Dupont", piecesJointes: [] as string[] };
    const url = "https://axion-ia.com/fr/apporteur/contrat/jeton";
    for (const p of [
      { ...base, demandeUrl: url, rappel: 1 },
      { ...base, demandeUrl: url, rappel: 2 },
      { ...base },
      { ...base, demandeUrl: "http://axion-ia.com/x" },
      { ...base, demandeUrl: "pas une adresse" },
    ]) {
      const r = await rendre("apporteur-apres-echange", p);
      expect(blocEtapes(r.html), JSON.stringify(p)).toBeNull();
    }
    expect(etapesApporteurs("apporteur-apres-echange", { rappel: 1, demandeUrl: url })).toBeNull();
  });

  it("le bloc n'ajoute aucun lien ni aucun chiffre", () => {
    for (const p of [
      etapesApporteurs("apporteur-dossier-recu", {}),
      etapesApporteurs("apporteur-apres-echange", { demandeUrl: "https://axion-ia.com/x" }),
    ]) {
      const texte = JSON.stringify(p);
      expect(texte).not.toMatch(/https?:|href|\d/);
    }
  });

  it("aucun autre nom de la famille n'a d'étapes", () => {
    for (const nom of NOMS) {
      if (AVEC_BLOC.has(nom)) continue;
      expect(etapesApporteurs(nom, { ...PAYLOAD_EXEMPLE }), nom).toBeNull();
    }
  });
});
