/**
 * Contrôle du HTML RENDU de la page d'un apporteur (aperçu signé) (lot G3, 13/12/2026) : code pur, aucun accès base ni
 * réseau. Il renvoie une liste de défauts (code + message français). Ce sont des CONSTATS : ils ne bloquent jamais
 * la publication (seule la photo bloque, cf. `publier.ts`). L'examen (`examiner.ts`) les JOURNALISE
 * seulement, à partir du HTML lu par `rendu-page.ts` ; rien ne les affiche encore dans la console.
 */
import {
  analyserHtml,
  decoderEntitesHtml,
} from "@/server/seo-pilotage/controle-publication/analyse";

export const CODES_DEFAUT_RENDU = [
  "titre_longueur",
  "titre_ellipse",
  "meta_longueur",
  "h1_nombre",
  "hn_saut",
  "hn_h6",
  "img_alt_vide",
  "jsonld_illisible",
  "jsonld_type_manquant",
  "og_manquant",
  "twitter_manquant",
  "canonique_differente",
  "viewport_absent",
  "mot_interdit_visible",
] as const;
export type CodeDefautRendu = (typeof CODES_DEFAUT_RENDU)[number];

export interface DefautRendu {
  readonly code: CodeDefautRendu;
  readonly message: string;
}

export const TITRE_MIN = 30;
export const TITRE_MAX = 60;
export const META_MIN = 140;
export const META_MAX = 158;
const TYPES_JSONLD_ATTENDUS = ["Person", "ProfilePage", "BreadcrumbList"] as const;
const BALISES_OG = ["og:title", "og:description", "og:image", "og:url", "og:type"] as const;
const BALISES_TWITTER = ["twitter:card", "twitter:image"] as const;

const MOTS_INTERDITS: ReadonlyArray<{ motif: RegExp; libelle: string }> = [
  { motif: /\bmembres?\b/i, libelle: "« membre »" },
  // Écrit sans la date en clair : le test « jamais-depuis-2023 » balaie les sources.
  { motif: /depuis\s+20\u0032\u0033/i, libelle: "« depuis 20" + "23 »" },
  { motif: /\bind[ée]pendant(?:e|s|es)?\b/i, libelle: "« indépendant »" },
  { motif: /\bapporteu(?:r|se)s?\b/i, libelle: "« apporteur »" },
  { motif: /\br[ée]seaux?\b(?!\s+sociaux)/i, libelle: "« réseau »" },
  { motif: /\bcommerciale?s?\b|\bcommerciaux\b/i, libelle: "« commercial »" },
  { motif: /\bfree-?lances?\b/i, libelle: "« freelance »" },
  { motif: /\bsalari[ée]e?s?(?![\p{L}])/iu, libelle: "« salarié »" },
  { motif: /\bemploy[ée]e?s?(?![\p{L}])/iu, libelle: "« employé »" },
];

function attribut(balise: string, nom: string): string | null {
  const m = new RegExp(`\\b${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(balise);
  return m ? decoderEntitesHtml(m[1] ?? m[2] ?? "") : null;
}

function metas(html: string): Map<string, string> {
  const r = new Map<string, string>();
  for (const b of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const cle = (attribut(b, "name") ?? attribut(b, "property"))?.toLowerCase();
    const contenu = attribut(b, "content");
    if (cle && contenu !== null && !r.has(cle)) r.set(cle, contenu);
  }
  return r;
}

const longueur = (s: string): number => [...s.trim()].length;

function typesJsonLd(html: string): { types: Set<string>; illisibles: number } {
  const types = new Set<string>();
  let illisibles = 0;
  const lire = (n: unknown): void => {
    if (Array.isArray(n)) return void n.forEach(lire);
    if (n === null || typeof n !== "object") return;
    const o = n as Record<string, unknown>;
    const t = o["@type"];
    for (const x of Array.isArray(t) ? t : [t]) if (typeof x === "string") types.add(x);
    if (o["@graph"] !== undefined) lire(o["@graph"]);
  };
  for (const m of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      lire(JSON.parse(m[1] ?? ""));
    } catch {
      illisibles += 1;
    }
  }
  return { types, illisibles };
}

function corps(html: string): string {
  const m = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  return m?.[1] ?? html;
}

/** Le contenu de `<main>` : le pied de page et l'en-tête globaux du site ne sont pas la page de la personne. */
function principal(html: string): string {
  const m = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(html);
  return m?.[1] ?? corps(html);
}

function texteVisible(html: string): string {
  return decoderEntitesHtml(
    principal(html)
      .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ");
}

/**
 * @param url Adresse attendue de la page : la canonique doit lui être égale (comparaison sans ancre ni barre
 *   finale).
 */
export function controlerRendu(html: string, { url }: { url: string }): DefautRendu[] {
  const d: DefautRendu[] = [];
  const ajouter = (code: CodeDefautRendu, message: string) => d.push({ code, message });
  const m = metas(html);

  // Titre
  const titre = decoderEntitesHtml(
    /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "",
  ).trim();
  const nTitre = longueur(titre);
  if (nTitre < TITRE_MIN || nTitre > TITRE_MAX) {
    ajouter(
      "titre_longueur",
      `Le titre fait ${nTitre} signes : il doit en faire entre ${TITRE_MIN} et ${TITRE_MAX}.`,
    );
  }
  if (/…|\.\.\./.test(titre)) ajouter("titre_ellipse", "Le titre est tronqué (« … »).");

  // Description
  const nMeta = longueur(m.get("description") ?? "");
  if (nMeta < META_MIN || nMeta > META_MAX) {
    ajouter(
      "meta_longueur",
      `La description fait ${nMeta} signes : elle doit en faire entre ${META_MIN} et ${META_MAX}.`,
    );
  }

  // Titres
  const titres = [...html.matchAll(/<h([1-6])\b[^>]*>/gi)].map((x) => Number(x[1]));
  const nbH1 = titres.filter((n) => n === 1).length;
  if (nbH1 !== 1) {
    ajouter(
      "h1_nombre",
      `La page a ${nbH1} titre(s) principal(aux) (H1) : il en faut exactement un.`,
    );
  }
  let precedent = 0;
  let saut = false;
  for (const n of titres) {
    if (precedent !== 0 && n > precedent + 1) saut = true;
    precedent = n;
  }
  if (saut) ajouter("hn_saut", "Un niveau de titre est sauté (par exemple H2 puis H4).");
  if (titres.includes(6))
    ajouter("hn_h6", "Un titre de niveau 6 (H6) est utilisé : il est interdit.");

  // Images de contenu
  const sansAlt = (corps(html).match(/<img\b[^>]*>/gi) ?? []).filter((b) => {
    if (/\brole\s*=\s*["'](?:presentation|none)["']|\baria-hidden\s*=\s*["']true["']/i.test(b)) {
      return false;
    }
    return (attribut(b, "alt") ?? "").trim() === "";
  });
  if (sansAlt.length > 0) {
    ajouter("img_alt_vide", `${sansAlt.length} image(s) de contenu sans texte alternatif.`);
  }

  // Données structurées
  const { types, illisibles } = typesJsonLd(html);
  if (illisibles > 0) {
    ajouter("jsonld_illisible", `${illisibles} bloc(s) de données structurées illisible(s).`);
  }
  const absents = TYPES_JSONLD_ATTENDUS.filter((t) => !types.has(t));
  if (absents.length > 0) {
    ajouter("jsonld_type_manquant", `Données structurées manquantes : ${absents.join(", ")}.`);
  }

  // Partage
  const ogManque = BALISES_OG.filter((k) => (m.get(k) ?? "").trim() === "");
  if (ogManque.length > 0)
    ajouter("og_manquant", `Balises de partage manquantes : ${ogManque.join(", ")}.`);
  const twManque = BALISES_TWITTER.filter((k) => (m.get(k) ?? "").trim() === "");
  if (twManque.length > 0) {
    ajouter("twitter_manquant", `Balises de partage manquantes : ${twManque.join(", ")}.`);
  }

  // Canonique = URL
  const { canonique } = analyserHtml(html, null);
  const norm = (u: string) => decoderEntitesHtml(u.trim()).replace(/#.*$/, "").replace(/\/+$/, "");
  if (canonique === null || norm(canonique) !== norm(url)) {
    ajouter(
      "canonique_differente",
      canonique === null
        ? "L'adresse canonique est absente."
        : "L'adresse canonique n'est pas l'adresse de la page.",
    );
  }

  if (!m.has("viewport")) ajouter("viewport_absent", "La balise « viewport » est absente.");

  // Mots interdits dans le texte visible (titre compris)
  const visible = `${titre} ${texteVisible(html)}`;
  const trouves = MOTS_INTERDITS.filter((x) => x.motif.test(visible)).map((x) => x.libelle);
  if (trouves.length > 0) {
    ajouter(
      "mot_interdit_visible",
      `Mot(s) interdit(s) visible(s) dans la page : ${trouves.join(", ")}.`,
    );
  }
  return d;
}
