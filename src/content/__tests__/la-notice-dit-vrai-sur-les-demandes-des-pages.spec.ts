/**
 * Fiche E5 — la notice de confidentialité dit vrai sur les demandes envoyées
 * depuis la page d'un collaborateur.
 *
 * À compléter par E2 et E7b : tant que ces fiches ne sont pas fusionnées, le
 * test lit seulement le texte. E7b ajoutera `RELANCES_DEMANDE_PAGE.length === 2`
 * (étapes `j2`, `j7`) pour « au plus deux fois » ; E2 ajoutera la fonction
 * `decisionInformation` (`avecCoordonnees` faux sans SIRET) pour « sans vos
 * coordonnées ».
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { PLAFOND_CONSERVATION_EN, PLAFOND_CONSERVATION_FR } from "../conservation-commissions";
import { LEGAL_PAGES } from "../legal";

const PHRASES_FR = [
  "Nous pouvons proposer votre demande au collaborateur indépendant dont vous avez utilisé la page. Avant de la prendre, il connaît seulement, quand nous les connaissons, le secteur de votre entreprise, sa tranche d'effectif, son département et votre besoin. Il ne reçoit ni le nom de votre entreprise, ni votre nom, ni vos coordonnées, ni votre message.",
  "S'il prend votre demande, nous lui transmettons votre message, votre nom, votre adresse e-mail, votre téléphone si vous l'avez donné et avez coché la case de rappel, ainsi que le nom de votre entreprise et la ville indiquée dans votre demande. Il peut alors, s'il le souhaite, vous contacter au sujet de votre demande, lui-même ou par une personne qu'il nous a déclarée.",
  "S'il ne la prend pas, il ne reçoit pas vos coordonnées. Axion-IA.com vous répond directement.",
  "Le collaborateur peut nous indiquer s'il a pu vous joindre, le nom de la personne qu'il a eue, quand et par quel moyen, la suite que vous souhaitez et sa date et, si vous ne souhaitez pas de suite, la raison que vous lui avez donnée. Il peut ajouter une courte note. Vous pouvez demander à lire ces informations.",
  "Nous utilisons ces informations pour répondre à votre demande, vous adresser des messages adaptés à votre situation et calculer la commission du collaborateur. Vous pouvez vous opposer à nos messages à tout moment, sans donner de raison.",
  "Si le collaborateur n'a pas réussi à vous joindre, nous pouvons vous envoyer un court message pour vous le dire.",
  'Sous la nouvelle règle, nous vous appelons, ou le collaborateur vous appelle, seulement si vous avez coché la case "être rappelé(e)" ou si vous le demandez ensuite. Cet accord vaut pour cette demande seulement.',
  "Le collaborateur est indépendant : il n'est pas salarié d'Axion-IA.com. AXION IA SAS et lui sont chacun responsables de l'usage qu'ils font de vos données.",
  "Nous traitons votre demande pour répondre aux démarches que vous avez faites avant un éventuel contrat (RGPD, article 6.1.b). La transmission au collaborateur, l'adaptation de nos messages et le calcul de sa commission reposent sur notre intérêt légitime (article 6.1.f).",
];

const PHRASES_EN = [
  "Before taking it, they only know, when we know them, your company's sector, its headcount range, its département and your need. They receive neither your company's name, nor your name, nor your contact details, nor your message.",
  "your telephone number if you gave one and ticked the call-back box",
  "whether they reached you, the name of the person they spoke to, when and by what means, the follow-up you want and its date and, if you do not want any",
  "they are not told about it in any way: Axion-IA.com replies to you alone",
  "we write to you at most twice about it, in addition to the short reminder message described above",
];

const ANCRE = "demandes-depuis-la-page-d-un-collaborateur";

function page() {
  return LEGAL_PAGES.find((p) => p.slug === "politique-confidentialite");
}
function section(locale: "fr" | "en") {
  return page()?.[locale].sections.find((s) => s.anchor === ANCRE);
}
function destinataires(locale: "fr" | "en") {
  return page()?.[locale].sections.find((s) =>
    locale === "fr"
      ? s.title === "Sous-processeurs et destinataires des données"
      : s.title === "Sub-processors and data recipients",
  );
}

describe("la notice dit vrai sur les demandes des pages de collaborateurs", () => {
  it("la rubrique existe en FR et en EN, à une ancre stable", () => {
    expect(section("fr")?.title).toBe("Demandes envoyées depuis la page d'un collaborateur");
    expect(section("en")?.title).toBe("Requests sent from a network member's page");
  });

  it("elle suit la rubrique « Personnes présentées par un apporteur d'affaires »", () => {
    for (const l of ["fr", "en"] as const) {
      const anchors = page()![l].sections.map((s) => s.anchor);
      const i = anchors.indexOf("personnes-presentees-par-un-apporteur");
      expect(i).toBeGreaterThanOrEqual(0);
      expect(anchors[i + 1]).toBe(ANCRE);
    }
  });

  it("le texte FR porte les faits du mécanisme", () => {
    const t = section("fr")!.body;
    expect(t).toContain("Axion-IA.com");
    expect(t).toContain("numéro SIRET");
    expect(t).toContain("nom, téléphone, adresse e-mail, ville, nom et SIRET de l'entreprise");
    expect(t).toContain("sans vos coordonnées");
    expect(t).toContain("au plus deux fois");
    expect(t).toContain("les effacent à la fin de celui-ci");
    expect(t).toContain(
      "démarches que vous avez faites avant un éventuel contrat (RGPD, article 6.1.b)",
    );
    expect(t).toContain("intérêt légitime (article 6.1.f)");
  });

  it("le texte FR reprend les neuf phrases validées, mot pour mot, dans l'ordre", () => {
    const t = section("fr")!.body;
    const phrases = PHRASES_FR;
    let depuis = 0;
    for (const p of phrases) {
      const i = t.indexOf(p, depuis);
      expect(i, p.slice(0, 40)).toBeGreaterThanOrEqual(depuis);
      depuis = i + p.length;
    }
  });

  it("le texte EN reprend les phrases validées, mot pour mot", () => {
    const t = section("en")!.body;
    for (const p of PHRASES_EN) expect(t, p.slice(0, 40)).toContain(p);
  });

  it("page pas encore complétée : rien n'est transmis, le collaborateur n'est informé de rien (FR et EN)", () => {
    const decision = readFileSync(
      join(process.cwd(), "src/server/equipe/demandes/decision.ts"),
      "utf8",
    );
    expect(decision).toContain('motif: "non_envoye_page_provisoire", avecCoordonnees: false');
    expect(section("fr")!.body).toContain(
      "il n'en est informé d'aucune façon : Axion-IA.com vous répond seule",
    );
    expect(section("fr")!.body).not.toContain("peut seulement être informé du nom");
    expect(section("en")!.body).not.toContain("may only be told the name of your company");
  });

  it("avant la prise, le nom de l'entreprise est retiré par le code et n'est pas promis par la notice", () => {
    const lecture = readFileSync(
      join(process.cwd(), "src/app/apporteur/dossier/[id]/[jeton]/demandes/lecture.ts"),
      "utf8",
    );
    expect(lecture).toMatch(
      /if \(appel && !appel\.coordonnees\) \{\s*if \(!reprise\) brut\.entreprise = null;/,
    );
    const fr = section("fr")!.body;
    const avantFr = fr.slice(fr.indexOf("Avant la prise."), fr.indexOf("À la prise."));
    expect(avantFr).toContain("Il ne reçoit ni le nom de votre entreprise");
    expect(avantFr).not.toContain("connaît seulement le nom de votre entreprise");
    const en = section("en")!.body;
    const avantEn = en.slice(en.indexOf("Before they take it."), en.indexOf("When they take it."));
    expect(avantEn).toContain("neither your company's name");
    expect(avantEn).not.toContain("only know your company's name");
  });

  it("le téléphone dépend de l'accord : sans la case de rappel, il n'est pas montré", () => {
    const vue = readFileSync(
      join(process.cwd(), "src/app/apporteur/dossier/[id]/[jeton]/demandes/appel/appel-vue.ts"),
      "utf8",
    );
    expect(vue).toContain("function coordonneesSelonAccord");
    expect(vue).toContain("if (!c || appel.rappelSouhaite === true) return c;");
    expect(vue).toContain("return { ...c, telephone: null };");
    expect(section("fr")!.body).toContain("et avez coché la case de rappel");
    expect(section("en")!.body).toContain("and ticked the call-back box");
  });

  it("la clause de plafond de conservation est la même dans les trois copies (deux rubriques de la notice, e-mail)", () => {
    const gabarit = readFileSync(
      join(process.cwd(), "src/lib/email/templates/entreprise-information-coordonnees.tsx"),
      "utf8",
    );
    expect(gabarit).toContain("PLAFOND_CONSERVATION_FR");
    for (const l of ["fr", "en"] as const) {
      const clause = l === "fr" ? PLAFOND_CONSERVATION_FR : PLAFOND_CONSERVATION_EN;
      const ancres = page()!
        [l].sections.filter((x) => x.body.includes(clause))
        .map((x) => x.anchor);
      expect(ancres).toContain(ANCRE);
      expect(ancres).toContain("personnes-presentees-par-un-apporteur");
    }
  });

  it("avant la prise, la notice ne cite pas la ville", () => {
    const t = section("fr")!.body;
    const avant = t.slice(0, t.indexOf("À la prise."));
    expect(avant).not.toMatch(/ville/i);
    expect(
      section("en")!.body.slice(0, section("en")!.body.indexOf("When they take it.")),
    ).not.toMatch(/\b(city|town)\b/i);
  });

  it("« votre besoin » avant la prise est vrai : le sujet choisi par le client sort de `details`, et la ville de la prise est celle qu'il a saisie", () => {
    const base = join(process.cwd(), "src/app/apporteur/dossier/[id]/[jeton]/demandes");
    const construire = readFileSync(join(base, "appel/construire-appel.ts"), "utf8");
    const lecture = readFileSync(join(base, "lecture.ts"), "utf8");
    expect(construire).toContain("export function besoinDepuisDetails");
    expect(construire).toContain("Sujet choisi par le client");
    expect(lecture).toContain("besoin: besoinsAppel.get(l.id) ?? null");
    // la ville montrée à la prise vient de `details`, saisi par le client
    expect(lecture).toContain("ville: masque ? null : chaine(d.ville)");
    expect(section("fr")!.body).toContain("et votre besoin");
    expect(section("fr")!.body).toContain(
      "le nom de votre entreprise et la ville indiquée dans votre demande",
    );
    expect(section("en")!.body).toContain("the city given in your request");
  });

  it("aucune promesse de délai chiffré dans la rubrique", () => {
    expect(section("fr")!.body).not.toMatch(/\b4 heures\b/);
    expect(section("en")!.body).not.toMatch(/\b4 hours\b/);
  });

  it("la conservation est de trois ans, mise à l'écart, sans suppression automatique annoncée (FR et EN)", () => {
    const fr = section("fr")!.body;
    expect(fr).toContain(
      "trois ans à compter de leur réception ou du dernier contact venu de vous, puis nous les retirons de nos outils de prospection et ne les conservons que le temps nécessaire à la preuve des commissions, dans la limite de cinq ans",
    );
    expect(fr).not.toContain("puis mise à l'écart");
    expect(fr).toContain("Elles ne sont pas supprimées automatiquement");
    expect(section("en")!.body).toContain("three years from receipt or from the last contact");
    expect(section("en")!.body).toContain("not deleted automatically");
  });

  it("le texte FR ne dit ni « apporteur d'affaires », ni « salarié », ni « représentant », ni « commercial »", () => {
    const t = section("fr")!.body;
    expect(t.replace("il n'est pas salarié d'Axion-IA.com", "")).not.toMatch(
      /apporteur d'affaires|salarié|représentant|commercial/i,
    );
  });

  it("le miroir EN porte les mêmes faits", () => {
    const t = section("en")!.body;
    expect(t).toContain("Axion-IA.com");
    expect(t).toContain("SIRET");
    expect(t).toMatch(/at most twice/);
    expect(t).toMatch(/without your contact details/);
    expect(t).toMatch(/erase them when that contract ends/);
  });

  it("la rubrique des destinataires nomme le collaborateur, FR et EN", () => {
    expect(destinataires("fr")!.body).toContain(
      "ce collaborateur est destinataire des données décrites à la rubrique « Demandes envoyées depuis la page d'un collaborateur ».",
    );
    expect(destinataires("en")!.body).toContain(
      "that member is a recipient of the data described in the section « Requests sent from a network member's page »",
    );
  });
  it("le rappel n'est promis que s'il est demandé (case « rappel » de la page Écrire à)", () => {
    // `src/lib/equipe/ecrire-a.ts` : « Si vous avez demandé un rappel, Axion-IA.com vous appelle. »
    expect(section("fr")!.body).toContain(
      "qui vous répond et, si vous demandez à être rappelé, vous rappelle.",
    );
    expect(section("fr")!.body).not.toContain("qui vous répond et vous rappelle.");
    expect(section("en")!.body).toContain("if you ask to be called back, calls you back");
  });

  it("les relances s'arrêtent sur une suite notée par l'équipe, pas sur une réponse lue d'office", () => {
    // `relances.ts` : arrêt sur visio, « joint », « répondu ailleurs », demande classée, opposition ;
    // une réponse par e-mail de la personne n'arrête rien tant qu'elle n'est pas notée.
    const code = readFileSync(
      join(process.cwd(), "src/server/equipe/demandes/relances.ts"),
      "utf8",
    );
    for (const motif of ['"visio"', '"joint"', '"repondu_ailleurs"', '"archivee"', '"opposition"'])
      expect(code).toContain(`arret = ${motif}`);
    expect(code).toMatch(/\{ etape: "j2", joursOuvres: 2 \},\s*\{ etape: "j7", joursOuvres: 7 \}/);
    expect(section("fr")!.body).toContain(
      "Tant que l'équipe n'a pas noté de suite à votre demande (rendez-vous pris, échange au téléphone, réponse notée, demande classée)",
    );
    expect(section("fr")!.body).not.toContain("Sans réponse de votre part");
    expect(section("en")!.body).toContain("As long as the team has not recorded a follow-up");
  });

  it("la conservation après mise à l'écart porte la règle de l'article 7.2 du contrat (FR et EN)", () => {
    const fr = page()!.fr.sections.find((x) =>
      x.body.includes("preuve des commissions de l'apporteur"),
    )!;
    expect(fr.body).toContain(
      "dans la limite de cinq ans à compter du dernier versement de commission relatif à votre entreprise ou, à défaut, de la fin de la réservation ou de l'attribution de votre entreprise à l'apporteur ou, si aucune n'est née, de l'enregistrement de sa déclaration",
    );
    expect(fr.body).not.toContain("après la fin de son contrat");
    const en = page()!.en.sections.find((x) =>
      x.body.includes("within five years from the last commission payment"),
    )!;
    expect(en.body).not.toContain("end of their contract");
  });

  it("les collaborateurs de l'ancienne règle peuvent être informés du nom et de la ville (FR et EN)", () => {
    expect(section("fr")!.body).toContain(
      "sans vos coordonnées. Ils peuvent aussi être informés du nom et de la ville de votre entreprise.",
    );
    expect(section("en")!.body).toContain("They may also be told your company's name and city.");
  });
});
