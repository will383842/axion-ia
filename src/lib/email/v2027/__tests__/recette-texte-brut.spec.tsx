/**
 * Défauts de la recette du 26/12/2026 (châssis 2027), gardés sur TOUS les gabarits :
 *   1. version texte brut : une information du récapitulatif par ligne, « Libellé : valeur », rien de soudé ;
 *   2. avenant d'appel : l'empreinte de 64 caractères peut se couper (plus de débordement à 375 et 600 px),
 *      et le texte signé est rendu sans une virgule de différence ;
 *   3. aucun tiret long (U+2014) dans l'objet ni dans le texte lu, en français et en anglais, avec
 *      l'habillage 2027 et avec l'habillage actuel.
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

type Rendus = Map<string, RenderedEmail>;

async function toutRendre(locale: "fr" | "en", apercu2027: boolean): Promise<Rendus> {
  const sortie: Rendus = new Map();
  for (const nom of EMAIL_TEMPLATE_NAMES) {
    sortie.set(
      nom,
      await renderEmailTemplate(nom, locale, CHARGE, {
        destinataire: "camille.dupont@exemple.invalid",
        ...(apercu2027 ? { apercu2027: true } : {}),
      }),
    );
  }
  return sortie;
}

let rendus: Rendus = new Map();

beforeAll(async () => {
  rendus = await toutRendre("fr", true);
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
        /<span class="rk ax-muted">([\s\S]*?)<\/span><span class="rv"[^>]*>([\s\S]*?)<\/span>/g,
      )) {
        vues += 1;
        expect(lignes, nom).toContain(`${lire(m[1] ?? "")} ${lire(m[2] ?? "")}`);
      }
    }
    // Témoin : le motif trouve bien les récapitulatifs (26 e-mails, plusieurs lignes chacun).
    expect(vues).toBeGreaterThan(40);
  });

  it("les retours à la ligne du texte brut sont masqués, « Libellé : valeur » se lit à l'écran", () => {
    expect(de("facture-envoi").text).toContain("Numéro : ");
    expect(de("facture-envoi").html.match(MASQUE)?.length).toBeGreaterThan(2);
    expect(lire(de("facture-envoi").html)).toContain("Numéro : F-");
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
  it("chaque paragraphe de la copie peut couper un mot trop long, et tous les mots signés y sont, dans l'ordre", () => {
    const { html } = de("apporteur-avenant-appel-enregistre");
    const copie = [
      ...html.matchAll(/<p style="([^"]*white-space:pre-line[^"]*)">([\s\S]*?)<\/p>/g),
    ];
    const mots = (t: string): string[] => t.match(/[\p{L}\p{N}]+/gu) ?? [];
    const lu = copie.map((m) =>
      decoderEntites((m[2] ?? "").replace(/<wbr\/>|<!-- -->/g, "").replace(/<\/?strong>/g, "")),
    );
    // La case du texte signé (« [x] ») devient une puce : elle n'est pas un mot.
    const signe = copieAvenantAppel(CHARGE.texteAvenant)
      .join("\n")
      .replace(/^- \[[ x]\] /gm, "");
    expect(mots(lu.join("\n"))).toEqual(mots(signe));
    // Aucun signe technique à l'écran.
    expect(lu.join("\n")).not.toMatch(/\*\*|^#|^\||`|^- |\[[ x]\]/m);
    for (const m of copie) {
      expect(m[1]).toContain("overflow-wrap:anywhere");
      expect(m[1]).toContain("word-break:break-word");
    }
  });

  it("l'empreinte a un point de coupure tous les 16 caractères, à l'affichage seulement", async () => {
    const empreinte = "0123456789abcdef".repeat(3) + "fedcba9876543210";
    const texteAvenant = String(CHARGE.texteAvenant).replaceAll("a".repeat(64), empreinte);
    const attendues = texteAvenant.split(empreinte).length - 1;
    expect(attendues).toBeGreaterThan(0);
    // Toutes les empreintes de la copie (contrat signé, texte accepté) : trois coupures chacune.
    const empreintes = texteAvenant.match(/\b[0-9a-f]{64}\b/g)?.length ?? 0;
    for (const apercu2027 of [true, false]) {
      const { html, text } = await renderEmailTemplate(
        "apporteur-avenant-appel-enregistre",
        "fr",
        { ...CHARGE, texteAvenant },
        { destinataire: "camille.dupont@exemple.invalid", ...(apercu2027 ? { apercu2027 } : {}) },
      );
      // React sépare deux textes voisins par un commentaire vide, invisible.
      const lu = html.replaceAll("<!-- -->", "");
      const coupee = (empreinte.match(/.{16}/g) ?? []).join("<wbr/>");
      expect(lu.split(coupee).length - 1).toBe(attendues);
      expect(lu.split("<wbr/>").length - 1).toBe(empreintes * 3);
      expect(text.split(empreinte).length - 1).toBe(attendues);
    }
  });
});

describe.each([
  ["français, habillage 2027", "fr", true],
  ["anglais, habillage 2027", "en", true],
  ["français, habillage actuel", "fr", false],
  ["anglais, habillage actuel", "en", false],
] as const)("tiret long : %s", (_titre, locale, apercu2027) => {
  let rendus: Rendus = new Map();
  beforeAll(async () => {
    rendus = await toutRendre(locale, apercu2027);
  }, 120_000);

  it("absent de l'objet et du texte de tous les e-mails", () => {
    expect(rendus.size).toBe(EMAIL_TEMPLATE_NAMES.length);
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
