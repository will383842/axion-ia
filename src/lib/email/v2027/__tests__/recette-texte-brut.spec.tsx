/**
 * Défauts de la recette du 26/12/2026 (châssis 2027), gardés sur TOUS les gabarits :
 *   1. version texte brut : une information du récapitulatif par ligne, « Libellé : valeur », rien de soudé ;
 *   2. avenant d'appel : l'empreinte de 64 caractères peut se couper (plus de débordement à 375 et 600 px),
 *      et le texte signé est rendu sans une virgule de différence ;
 *   3. aucun tiret long (U+2014) dans l'objet ni dans le texte lu.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate, type RenderedEmail } from "../../templates";
import { copieAvenantAppel } from "../../templates/apporteur-avenant";
import { decoderEntites } from "../../templates/__tests__/regles-chassis";

const TIRET = "\u2014";

/** Les données d'exemple portent elles-mêmes des tirets longs : retirés, il ne reste que nos textes. */
function sansTiret(v: unknown): unknown {
  if (typeof v === "string") return v.replaceAll(TIRET, "-");
  if (Array.isArray(v)) return v.map(sansTiret);
  if (v !== null && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sansTiret(x)]));
  }
  return v;
}
const CHARGE = sansTiret({ ...PAYLOAD_EXEMPLE }) as Record<string, unknown>;

const rendus = new Map<string, RenderedEmail>();

beforeAll(async () => {
  for (const nom of EMAIL_TEMPLATE_NAMES) {
    rendus.set(
      nom,
      await renderEmailTemplate(nom, "fr", CHARGE, {
        destinataire: "camille.dupont@exemple.invalid",
        apercu2027: true,
      }),
    );
  }
}, 120_000);

const de = (nom: string): RenderedEmail => {
  const r = rendus.get(nom);
  if (r === undefined) throw new Error(`gabarit non rendu : ${nom}`);
  return r;
};

const MASQUE = /<span aria-hidden="true" style="display:none;mso-hide:all">[\s\S]*?<\/span>/g;
const lire = (html: string): string =>
  decoderEntites(html.replace(MASQUE, "").replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();

describe("version texte brut", () => {
  it("chaque ligne de récapitulatif se lit « Libellé : valeur », seule sur sa ligne", () => {
    let vues = 0;
    for (const [nom, { html, text }] of rendus) {
      const lignes = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim());
      for (const m of html.matchAll(
        /<td class="rk ax-muted"[^>]*>([\s\S]*?)<\/td><td class="rv"[^>]*>([\s\S]*?)<\/td>/g,
      )) {
        vues += 1;
        expect(lignes, nom).toContain(`${lire(m[1] ?? "")} : ${lire(m[2] ?? "")}`);
      }
    }
    // Témoin : le motif trouve bien les récapitulatifs (26 e-mails, plusieurs lignes chacun).
    expect(vues).toBeGreaterThan(40);
  });

  it("les séparateurs sont masqués dans la version HTML", () => {
    expect(de("facture-envoi").text).toContain("Numéro : ");
    expect(de("facture-envoi").html.match(MASQUE)?.length).toBeGreaterThan(2);
    expect(lire(de("facture-envoi").html)).not.toContain("Numéro :");
  });

  it("les deux liens de « documents-nouvelle-version » sont sur deux lignes", () => {
    const { text } = de("documents-nouvelle-version");
    expect(text).toMatch(/Télécharger la source[^\n]*https:\/\/\S+\nTélécharger le PDF https:/);
  });

  it("les coches de la Journée IA sont détachées de leur texte, une par ligne", () => {
    const { text } = de("questionnaire-avant-audit");
    expect(text).not.toMatch(/✓\S/);
    expect(text.match(/^✓ /gm)?.length).toBeGreaterThan(1);
  });
});

describe("avenant d'appel enregistré", () => {
  it("chaque paragraphe de la copie peut couper un mot trop long, et le texte signé est intact", () => {
    const { html } = de("apporteur-avenant-appel-enregistre");
    const copie = [
      ...html.matchAll(/<p style="([^"]*white-space:pre-line[^"]*)">([\s\S]*?)<\/p>/g),
    ];
    expect(copie.map((m) => decoderEntites(m[2] ?? ""))).toEqual(
      copieAvenantAppel(CHARGE.texteAvenant),
    );
    for (const m of copie) {
      expect(m[1]).toContain("overflow-wrap:anywhere");
      expect(m[1]).toContain("word-break:break-word");
    }
  });
});

describe("tiret long", () => {
  it("absent de l'objet et du texte de tous les e-mails", () => {
    const fautifs = [...rendus].filter(([, r]) => `${r.subject}\n${r.text}`.includes(TIRET));
    expect(fautifs.map(([nom]) => nom)).toEqual([]);
  });

  it("absent du préambule et du corps HTML (hors feuille de style)", () => {
    const fautifs = [...rendus].filter(([, r]) =>
      decoderEntites(r.html.replace(/<style[\s\S]*?<\/style>/g, "")).includes(TIRET),
    );
    expect(fautifs.map(([nom]) => nom)).toEqual([]);
  });
});
