/**
 * Recette des e-mails au châssis 2027, en LECTURE SEULE : rend chaque nom de EMAIL_TEMPLATE_NAMES avec
 * `apercu2027: true` (l'interrupteur n'est pas touché, rien n'est envoyé) et écrit `mesures.json`.
 * Avec `RECETTE_SORTIE=<dossier>`, dépose aussi le HTML et le texte de chaque e-mail (pour `captures.mjs`).
 *
 * Il CONSTATE, il ne juge pas : seul l'échec d'écriture ou un nom oublié le fait échouer.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "@/lib/email/templates";
import { famille2027 } from "@/lib/email/v2027/familles";
import { EMAIL_LEGAL } from "@/lib/email/legal-footer";
import { estMessageDeSecurite } from "@/lib/email/v2027/regles";
import { TEXTES } from "@/lib/email/v2027/textes";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";

const ICI = import.meta.dirname;
const SORTIE = process.env.RECETTE_SORTIE;

const ENTITES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};
const decoder = (s: string): string =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (tout, n: string) => ENTITES[n.toLowerCase()] ?? tout);

/** Espaces réunies ; traits d'union insécables ramenés au trait d'union ordinaire ; remplissage retiré. */
const lisser = (s: string): string =>
  s
    .replace(/[\u200B-\u200F\u2060\uFEFF\u034F\u00AD]/g, "")
    .replace(/[\u2010\u2011]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

/** Texte lu par le destinataire : sans en-tête ni commentaires conditionnels Outlook, avec le préambule. */
const texteVisible = (html: string): string =>
  lisser(
    decoder(
      html
        .replace(/<head[\s\S]*?<\/head>/gi, " ")
        .replace(/<!--[\s\S]*?-->/g, " ")
        .replace(/<\/?(p|div|td|tr|table|li|ul|ol|h[1-6]|br|hr|section)\b[^>]*>/gi, " ")
        .replace(/<[^>]+>/g, ""),
    ),
  );

/** Les adresses ne sont pas des mots lus : un chemin `/x-qualiopi` n'est pas une mention de Qualiopi. */
const sansAdresses = (s: string): string =>
  s.replace(/https?:\/\/\S+/g, " ").replace(/[\w.+-]+@[\w.-]+/g, " ");

const MOTS: ReadonlyArray<readonly [string, RegExp]> = [
  ["Diagnostic IA", /diagnostics?\s+IA\b/giu],
  ["Aucun gain garanti", /aucun gain garanti/giu],
  ["garanti", /(?<!\p{L})garanti\p{L}*/giu],
  ["offert", /(?<!\p{L})offert(?:e|s|es)?(?!\p{L})/giu],
  ["Qualiopi", /qualiopi/giu],
  ["certifie", /(?<!\p{L})certifi(?:e|é|ée|és|ées|er|ons|ez|ent)(?!\p{L})/giu],
  ["interlocuteur unique", /interlocut(?:eur|rice) unique/giu],
  ["un seul interlocuteur", /(?:un seul interlocuteur|une seule interlocutrice)/giu],
  ["boite 53", /bo[iî]te\s*(?:n°\s*)?53/giu],
  ["ETI", /(?<![\p{L}\p{N}])ETI(?![\p{L}\p{N}])/gu],
  ["grands groupes", /grands? groupes?/giu],
  ["Tour France IA", /tour (?:de )?france (?:de l['’])?IA/giu],
  ["Chiffrer, Essayer, Trancher", /chiffrer,?\s+essayer,?\s+(?:et\s+)?trancher/giu],
  ["Axion-IA sans .com", /axion[- ]IA(?!\.com|\p{L})/giu],
];

const RESTES: ReadonlyArray<readonly [string, RegExp]> = [
  ["undefined", /\bundefined\b/g],
  ["null", /\bnull\b/g],
  ["[object Object]", /\[object \w+\]/g],
  ["NaN", /\bNaN\b/g],
  ["Invalid Date", /Invalid Date/g],
  ["{{ }}", /\{\{[^}]*\}\}|\{\{|\}\}/g],
  ["${ }", /\$\{[^}]*\}?/g],
];

/** Toutes les chaînes d'une valeur, tableaux et objets compris. */
const chaines = (v: unknown): string[] =>
  typeof v === "string"
    ? [lisser(v)]
    : v !== null && typeof v === "object"
      ? Object.values(v).flatMap(chaines)
      : [];

/** Phrases fixes posées par le châssis (pied légal, « répondez à cet e-mail »…), communes à tous. */
const PHRASES_CHASSIS = [
  ...chaines(TEXTES.fr),
  ...chaines(EMAIL_LEGAL),
  `Axion-IA.com \u2014 ${TEXTES.fr.rights}`,
];
const PHRASES_EXEMPLE = chaines(PAYLOAD_EXEMPLE);

/**
 * D'où vient l'occurrence : `chassis` (phrase fixe commune), `exemple` (le jeu de données fictif, donc
 * peut-être rien en réel) ou `gabarit` (le texte écrit de cet e-mail).
 */
type Origine = "chassis" | "exemple" | "gabarit";

function origine(s: string, debut: number, fin: number): Origine {
  const dans = (phrases: readonly string[]): boolean =>
    phrases.some((p) => {
      if (p.length < fin - debut) return false;
      for (let i = s.indexOf(p); i !== -1; i = s.indexOf(p, i + 1)) {
        if (i <= debut && i + p.length >= fin) return true;
      }
      return false;
    });
  if (dans(PHRASES_CHASSIS)) return "chassis";
  return dans(PHRASES_EXEMPLE) ? "exemple" : "gabarit";
}

interface Constat {
  readonly quoi: string;
  readonly ou: "html" | "texte" | "objet";
  readonly origine: Origine;
  readonly fois: number;
  readonly extraits: string[];
}

/** Occurrences d'un motif par origine, avec au plus trois extraits courts et distincts. */
function chercher(quoi: string, motif: RegExp, ou: Constat["ou"], s: string): Constat[] {
  const par = new Map<Origine, { fois: number; extraits: Set<string> }>();
  for (const m of s.matchAll(motif)) {
    const o = origine(s, m.index, m.index + m[0].length);
    const c = par.get(o) ?? { fois: 0, extraits: new Set<string>() };
    par.set(o, c);
    c.fois += 1;
    if (c.extraits.size < 3) {
      c.extraits.add(s.slice(Math.max(0, m.index - 45), m.index + m[0].length + 45).trim());
    }
  }
  return [...par].map(([o, c]) => ({
    quoi,
    ou,
    origine: o,
    fois: c.fois,
    extraits: [...c.extraits],
  }));
}

const EMOJI = /(?![©®™])\p{Extended_Pictographic}/gu;
const TIRET = /\u2014/g;

function mesurer(nom: string, r: { subject: string; html: string; text: string }) {
  const famille = famille2027(nom);
  const { html, text, subject } = r;
  const vu = texteVisible(html);
  const lu = lisser(text);
  const sansCommentaires = html.replace(/<!--[\s\S]*?-->/g, " ");
  const trois = [
    ["html", vu],
    ["texte", lu],
    ["objet", subject],
  ] as const;
  const partout = (quoi: string, motif: RegExp): Constat[] =>
    trois.flatMap(([ou, s]) => chercher(quoi, motif, ou, s));

  const balisesA = [...sansCommentaires.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map((m) => ({
    href: /\bhref="([^"]*)"/i.exec(m[1] ?? "")?.[1],
    bouton: /\bax-cta\b/.test(m[1] ?? ""),
    libelle: lisser(decoder((m[2] ?? "").replace(/<[^>]+>/g, ""))),
    alt: /\balt="([^"]+)"/i.exec(m[2] ?? "")?.[1],
  }));
  const hrefMauvais = (h: string | undefined): boolean =>
    h === undefined ||
    h.trim() === "" ||
    h.trim() === "#" ||
    /undefined|\bnull\b|\[object|%5Bobject|\{\{|\$\{/i.test(h);

  const images = [...sansCommentaires.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);

  // Largeurs FIXES : attribut width, `width:` et `min-width:` en ligne (`max-width` est une borne, pas une largeur).
  const largeurs = [
    ...[...sansCommentaires.matchAll(/\bwidth="(\d+)"/gi)].map((m) => Number(m[1])),
    ...[...sansCommentaires.matchAll(/style="([^"]*)"/gi)].flatMap((m) =>
      [...(m[1] ?? "").matchAll(/(?:^|;)\s*(?:min-)?width:\s*([\d.]+)px/gi)].map((x) =>
        Number(x[1]),
      ),
    ),
  ];

  const preambule = lisser(
    decoder(
      (/<div style="display:none[^"]*"[^>]*>([\s\S]*?)<\/?div/i.exec(html)?.[1] ?? "").replace(
        /<[^>]+>/g,
        "",
      ),
    ),
  );
  const desabonnement = balisesA.some((a) =>
    /\/(?:api\/unsubscribe|desabonnement)\b/.test(a.href ?? ""),
  );

  // Hors liste demandée : cases « libellé | valeur » soudées dans le texte brut (« Heure11:00 »).
  const casesSoudees = [
    ...sansCommentaires.matchAll(
      /<td\b[^>]*>((?:(?!<t[dr]\b)[\s\S])*?)<\/td>(?=\s*<td\b[^>]*>([\s\S]*?)<\/td>)/gi,
    ),
  ]
    .map((m) => [m[1] ?? "", m[2] ?? ""].map((c) => lisser(decoder(c.replace(/<[^>]+>/g, "")))))
    .filter(([a, b]) => a && b && lu.toLowerCase().includes(`${a}${b}`.toLowerCase()))
    .map(([a, b]) => `${a}${b}`.slice(0, 70));

  const familleAncienne = /data-famille="([ABCD])"/.exec(html)?.[1] ?? null;
  const securite = estMessageDeSecurite(nom);

  return {
    nom,
    famille,
    familleAncienne,
    rendu: true as const,
    chassis2027: html.includes(`data-famille-2027="${famille}"`),
    objet: subject,
    poidsKo: Math.round((Buffer.byteLength(html, "utf8") / 1024) * 10) / 10,
    titre: lisser(decoder(/<title>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "")),
    preambule,
    texteCaracteres: lu.length,
    liens: balisesA.length,
    liensCasses: balisesA
      .filter((a) => hrefMauvais(a.href))
      .map((a) => `${a.libelle || a.alt || "(sans libellé)"} -> ${a.href ?? "(pas de href)"}`),
    liensSansLibelle: balisesA.filter((a) => !a.libelle && !a.alt).map((a) => a.href ?? ""),
    restes: RESTES.flatMap(([quoi, motif]) => [
      ...partout(quoi, motif),
      // Le reste du HTML (attributs, styles), que le texte visible ne montre pas.
      ...chercher(
        `${quoi} (dans une balise)`,
        motif,
        "html",
        [...sansCommentaires.matchAll(/<[a-z][^>]*>/gi)].map((m) => m[0]).join("\n"),
      ),
    ]),
    crochetsNonRemplis: [...new Set(`${subject} ${vu}`.match(/\[[^[\]]{2,60}\]/g) ?? [])],
    markdownBrut: chercher("Markdown brut", /\*\*[^*]+\*\*|(?<=\s)#{2,4} /g, "html", vu),
    casesSoudees,
    emojis: partout("emoji", EMOJI),
    tiretsLongs: partout("tiret long", TIRET),
    motsInterdits: MOTS.flatMap(([quoi, motif]) =>
      trois.flatMap(([ou, s]) => chercher(quoi, motif, ou, sansAdresses(s))),
    ),
    images: images.length,
    imagesSansAlt: images.filter((i) => !/\balt="[^"]+"/i.test(i)),
    largeurFixeMax: Math.max(0, ...largeurs),
    boutonPrincipal: balisesA.find((a) => a.bouton)?.libelle ?? null,
    securite,
    desabonnement,
    desabonnementAttendu: !securite && famille !== "facturation",
  };
}

it("rend et mesure tous les noms au châssis 2027", async () => {
  if (SORTIE) mkdirSync(SORTIE, { recursive: true });
  const mesures: unknown[] = [];
  for (const nom of EMAIL_TEMPLATE_NAMES) {
    try {
      const r = await renderEmailTemplate(
        nom,
        "fr",
        { ...PAYLOAD_EXEMPLE },
        { destinataire: "camille.dupont@exemple.invalid", apercu2027: true },
      );
      mesures.push(mesurer(nom, r));
      if (SORTIE) {
        writeFileSync(path.join(SORTIE, `${nom}.html`), r.html);
        writeFileSync(path.join(SORTIE, `${nom}.txt`), r.text);
      }
    } catch (e) {
      mesures.push({
        nom,
        famille: famille2027(nom),
        rendu: false,
        raison: e instanceof Error ? e.message : String(e),
      });
    }
  }
  expect(mesures.length).toBe(EMAIL_TEMPLATE_NAMES.length);
  writeFileSync(path.join(ICI, "mesures.json"), `${JSON.stringify(mesures, null, 2)}\n`);
});

it("témoin : les détecteurs voient bien des fautes fabriquées", () => {
  const m = mesurer("contact-confirmed", {
    subject: "Objet undefined",
    text: "Bonjour null, {{prenom}} ${nom} [object Object]",
    html:
      '<html><head><title></title></head><body><img src="x.png"/><table width="640"></table>' +
      '<a href="#">a</a><a href="">b</a><a href="https://axion-ia.com/undefined">c</a>' +
      "<p>Diagnostic IA offert \u{1F680} \u2014 Axion\u2011IA, certifié Qualiopi, interlocuteur unique, grands groupes et ETI</p></body></html>",
  });
  expect(m.titre).toBe("");
  expect(m.preambule).toBe("");
  expect(m.liensCasses).toHaveLength(3);
  expect(m.imagesSansAlt).toHaveLength(1);
  expect(m.largeurFixeMax).toBe(640);
  expect(m.emojis).toHaveLength(1);
  expect(m.tiretsLongs[0]?.origine).toBe("gabarit");
  expect(m.boutonPrincipal).toBeNull();
  expect(m.desabonnement).toBe(false);
  expect(new Set(m.restes.map((r) => r.quoi))).toEqual(
    new Set([
      "undefined",
      "undefined (dans une balise)",
      "null",
      "[object Object]",
      "{{ }}",
      "${ }",
    ]),
  );
  expect(new Set(m.motsInterdits.map((r) => r.quoi))).toEqual(
    new Set([
      "Diagnostic IA",
      "offert",
      "Qualiopi",
      "certifie",
      "interlocuteur unique",
      "ETI",
      "grands groupes",
      "Axion-IA sans .com",
    ]),
  );
});
