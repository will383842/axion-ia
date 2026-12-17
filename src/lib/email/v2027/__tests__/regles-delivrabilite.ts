/**
 * Règles de délivrabilité du châssis 2027 (lot E0 ; plan PLAN-CODE-EMAILS-PDF § 4 et § 6).
 *
 * Chaque règle est une FONCTION PURE du HTML, du texte et de l'objet rendus : `mesurer` rend l'ensemble des
 * règles qu'un rendu viole. `delivrabilite-2027.spec.tsx` compare, par famille, cet ensemble aux dettes
 * figées des cliquets (`cliquets/<famille>.ts`), dans les DEUX sens : une violation nouvelle rougit, et une
 * dette soldée rougit tant qu'elle reste listée (la liste ne fait que diminuer).
 *
 * Une règle « à sens unique » (`SENS_UNIQUE`) ne vérifie que « pas de violation nouvelle » : la dette peut
 * être soldée par un autre lot (EC pour « Diagnostic IA ») sans rougir ce cliquet.
 */
import { corpsParagraphes, texteDe } from "../../templates/__tests__/regles-chassis";
import { estMessageDeSecurite } from "../regles";
import type { FamilleEmail2027 } from "../interrupteur";
import { REGIME_FAMILLE } from "../../templates/_layout";

export const REGLES_V2027 = [
  /** HTML > 40 Ko (budget interne ; l'alarme dure à 90 Ko est une assertion à part). */
  "poids",
  /** Un paragraphe du corps HTML ne se retrouve pas dans le texte brut. */
  "texteBrutInfidele",
  /** Le texte brut ne commence pas par le titre ou le surtitre (le logo ou une adresse passe devant). */
  "texteBrutCommenceParLeLogo",
  /** Autre chose qu'UNE image (le logo) avec `alt`, `width` et `height`, ou un pixel de 1 px. */
  "images",
  /** Une adresse en `http://`. */
  "lienHttp",
  /** Un domaine hors `axion-ia.com` et `www.linkedin.com` (les `.invalid` sont des données d'exemple). */
  "domaineHorsListe",
  /** Une couleur bleue dans le HTML. */
  "bleu",
  /** Un lien Facebook, X ou Twitter. */
  "reseauHorsLinkedin",
  /** `<title>` différent de l'objet, ou `lang` absent. */
  "titreEtLangue",
  /** Lien d'opposition présent là où il est interdit (sécurité, alertes) ou absent de l'informatif (hors famille A). */
  "opposition",
  /** Plus d'adresses distinctes que le budget de la famille d'origine (`REGIME_FAMILLE`). */
  "budgetLiens",
  /** Objet de plus de 60 caractères (alarme D11). */
  "objetTrop60",
  /** Objet qui dit « Diagnostic IA » (corrigé par le lot EC). Sens unique. */
  "objetDiagnosticIA",
] as const;

export type RegleV2027 = (typeof REGLES_V2027)[number];

/** Règles dont la dette peut être soldée par un autre lot sans rougir le cliquet. */
export const SENS_UNIQUE: ReadonlySet<RegleV2027> = new Set<RegleV2027>(["objetDiagnosticIA"]);

export const BUDGET_POIDS_OCTETS = 40 * 1024;
export const ALARME_POIDS_OCTETS = 90 * 1024;
export const DOMAINES_PERMIS: readonly string[] = [
  "axion-ia.com",
  "www.axion-ia.com",
  "www.linkedin.com",
];

export interface RenduMesure {
  readonly nom: string;
  readonly famille2027: FamilleEmail2027;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

const normaliser = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Adresses des attributs `href` (hors `mailto:`, `tel:`) du HTML. */
export function adressesDuHtml(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/\bhref="([^"]*)"/g)) {
    const url = (m[1] ?? "").replace(/&amp;/g, "&");
    if (/^(mailto|tel):/i.test(url) || url === "") continue;
    out.push(url);
  }
  return out;
}

function hoteDe(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/** Couleur « bleue » : le canal bleu domine nettement les deux autres. */
export function couleursBleues(html: string): string[] {
  const trouvees: string[] = [];
  for (const m of html.matchAll(/#([0-9a-f]{6})\b/gi)) {
    const hex = m[1] ?? "";
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    if (b > r + 24 && b > g + 8) trouvees.push(`#${hex}`);
  }
  return trouvees;
}

export function mesurer(r: RenduMesure): Set<RegleV2027> {
  const fautes = new Set<RegleV2027>();
  const { html, text, subject } = r;

  if (Buffer.byteLength(html, "utf8") > BUDGET_POIDS_OCTETS) fautes.add("poids");

  // Texte brut fidèle : chaque paragraphe du corps se retrouve dans le texte.
  // Le texte brut écrit l'adresse d'un lien à côté de son libellé : on la retire avant de comparer.
  const sansAdresses = (x: string): string => x.replace(/https?:\/\/\S+/g, " ");
  const texteNorm = normaliser(sansAdresses(text));
  if (corpsParagraphes(html).some((p) => !texteNorm.includes(normaliser(sansAdresses(p))))) {
    fautes.add("texteBrutInfidele");
  }
  // D17 : le texte brut commence par le surtitre ou le titre, pas par le logo ni une adresse.
  const titre = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1];
  const surtitre = /data-bloc="surtitre"[^>]*>([\s\S]*?)<\/td>/.exec(html)?.[1];
  const premiere = normaliser(text.split("\n").find((l) => l.trim() !== "") ?? "");
  const attendues = [titre, surtitre]
    .filter((x): x is string => x !== undefined)
    .map((x) => normaliser(texteDe(x)));
  if (!attendues.includes(premiere)) fautes.add("texteBrutCommenceParLeLogo");

  // Images : une seule, le logo, avec alt + dimensions ; aucun pixel.
  const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  const imgOk =
    imgs.length === 1 &&
    /\balt="[^"]+"/.test(imgs[0] ?? "") &&
    /\bwidth="\d+"/.test(imgs[0] ?? "") &&
    /\bheight="\d+"/.test(imgs[0] ?? "") &&
    !/\bwidth="1"/.test(imgs[0] ?? "");
  if (!imgOk || /background-image|url\(/i.test(html)) fautes.add("images");

  const adresses = adressesDuHtml(html);
  const sources = [...html.matchAll(/\bsrc="([^"]*)"/g)].map((m) => m[1] ?? "");
  // `localhost` : l'origine du site dans l'environnement de test (la production est en https).
  const sansLocal = [...adresses, ...sources].filter(
    (u) => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(u),
  );
  if (sansLocal.some((u) => /^http:\/\//i.test(u))) fautes.add("lienHttp");
  const hotes = sansLocal.map(hoteDe).filter((h): h is string => h !== null);
  if (hotes.some((h) => !DOMAINES_PERMIS.includes(h) && !h.endsWith(".invalid"))) {
    fautes.add("domaineHorsListe");
  }
  if (couleursBleues(html).length > 0) fautes.add("bleu");
  if (hotes.some((h) => /(^|\.)(facebook\.com|x\.com|twitter\.com)$/.test(h))) {
    fautes.add("reseauHorsLinkedin");
  }
  const titreHtml = /<title>([\s\S]*?)<\/title>/.exec(html)?.[1];
  if (titreHtml === undefined || texteDe(titreHtml) !== texteDe(subject))
    fautes.add("titreEtLangue");
  if (!/<html[^>]*\blang="(fr|en)"/.test(html)) fautes.add("titreEtLangue");

  // Opposition : jamais en sécurité ni en alertes ; en facturation elle suit la règle actuelle ; toujours en informatif (sauf famille A, jamais).
  const aOpposition = /\/api\/unsubscribe\b/.test(html);
  const familleAncienne = /data-famille="([ABCD])"/.exec(html)?.[1];
  // Facturation : le lien suit la règle actuelle (jamais en famille A) ; voir `regles.ts`.
  const interdite = r.famille2027 === "alertes" || estMessageDeSecurite(r.nom);
  const exigee = r.famille2027 === "informatif" && familleAncienne !== "A";
  if ((interdite && aOpposition) || (exigee && !aOpposition)) fautes.add("opposition");
  if (/data-desabonnement="oui"/.test(html) !== aOpposition) fautes.add("opposition");

  if (
    familleAncienne &&
    new Set(adresses).size > REGIME_FAMILLE[familleAncienne as "A"].budgetLiens
  ) {
    fautes.add("budgetLiens");
  }
  if (Array.from(subject).length > 60) fautes.add("objetTrop60");
  if (/diagnostic\s+ia/i.test(subject)) fautes.add("objetDiagnosticIA");
  return fautes;
}
