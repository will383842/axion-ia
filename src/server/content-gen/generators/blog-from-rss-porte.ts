/**
 * Actualités RSS : retouches PURES pour que le texte généré passe la porte qualité à la source.
 * Aucun seuil n'est défini ici : les bornes viennent de `META_LENGTH` et de `REGLAGES_PAR_DEFAUT`.
 * Les apports ne sont PAS marqués (`<!--apport:X-->` est retiré par la sanitisation et deviendrait
 * faux à la première relecture) : la porte détecte les apports sur le texte final, on écrit donc des
 * paragraphes détectables et on le vérifie avec la même fonction.
 */

import { META_LENGTH } from "../shared/meta-length";
import { compterMots, nettoyer, texteDe, titres } from "../porte-qualite/html";
import { detecterApports } from "../porte-qualite/preparer-sortie";
import { REGLAGES_PAR_DEFAUT } from "../porte-qualite/reglages";

/** Drapeau de la porte qualité : éteint, le générateur d'actualités reste ce qu'il était. */
export function porteQualiteActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env.CONTENT_PORTE_QUALITE === "true";
}

const MARQUE_FINALE = /\s*[|–—-]\s*Axion[\s-]?IA(?:\.com)?\s*$/i;

/** Retire le Markdown d'un titre ; espaces normalisés ; marque finale retirée. */
export function retirerMarkdownTitre(t: string): string {
  return t
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/^\s*#{1,6}\s+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(MARQUE_FINALE, "")
    .trim();
}

const MOTS_OUTILS: ReadonlySet<string> = new Set([
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "l'",
  "l’",
  "d'",
  "d’",
  "et",
  "ou",
  "à",
  "au",
  "aux",
  "pour",
  "en",
  "sur",
  "avec",
  "par",
  "un",
  "une",
]);

/** Coupe au dernier espace ≤ max, retire mots-outils et ponctuation finaux. Jamais d'ellipse. */
function ajusterTitre(brut: string): string {
  const t = retirerMarkdownTitre(brut);
  const max = META_LENGTH.metaTitle.max;
  if (t.length <= max) return t;
  const fenetre = t.slice(0, max + 1);
  const coupe = fenetre.lastIndexOf(" ");
  let r = coupe > 0 ? fenetre.slice(0, coupe) : t.slice(0, max);
  for (;;) {
    const sansPonct = r.replace(/[\s,;:–—\-.]+$/u, "");
    const mots = sansPonct.split(" ");
    const dernier = mots[mots.length - 1]?.toLowerCase() ?? "";
    const suivant =
      MOTS_OUTILS.has(dernier) && mots.length > 1 ? mots.slice(0, -1).join(" ") : sansPonct;
    if (suivant === r) return r;
    r = suivant;
  }
}

const dansLesBornes = (t: string): boolean =>
  t.length >= META_LENGTH.metaTitle.min && t.length <= META_LENGTH.metaTitle.max;

/**
 * metaTitle 40-49 (`META_LENGTH.metaTitle`) : Markdown retiré, coupe sur une frontière de mot. Hors
 * bornes : même traitement sur `repli` (le H1). Sinon : texte sans Markdown, tel quel (le contrôle
 * final le signalera). Déterministe.
 */
export function normaliserMetaTitreActualite(brut: string, repli: string): string {
  const propre = ajusterTitre(brut);
  if (dansLesBornes(propre)) return propre;
  const depuisRepli = ajusterTitre(repli);
  return dansLesBornes(depuisRepli) ? depuisRepli : propre;
}

/** `**x**`/`__x__` → <strong>x</strong> ; `# ` en début de bloc retiré ; hors <pre>/<code>, jamais dans une balise. */
export function retirerResidusMarkdownCorps(html: string): string {
  return html
    .split(/(<pre\b[\s\S]*?<\/pre\s*>|<code\b[\s\S]*?<\/code\s*>)/i)
    .map((morceau, i) => (i % 2 === 1 ? morceau : nettoyerMorceau(morceau)))
    .join("");
}

function nettoyerMorceau(morceau: string): string {
  // Les balises sont mises à l'abri : un « __ » dans une URL ne doit jamais être touché.
  const balises: string[] = [];
  const abrite = morceau.replace(/<[^>]*>/g, (b) => {
    balises.push(b);
    return `\u0001${balises.length - 1}\u0002`;
  });
  const traite = abrite
    .replace(/\*\*([^*\s\u0001][^*\u0001]*)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_\s\u0001][^_\u0001]*)__/g, "<strong>$1</strong>")
    .replace(/(\u0001\d+\u0002)(\s*)#{1,6}[ \t]+(?=\S)/g, (m, b: string, esp: string) =>
      /^<(?:p|li|blockquote|td|th|div)\b/i.test(balises[Number(b.slice(1, -1))] ?? "")
        ? b + esp
        : m,
    )
    .replace(/^(\s*)#{1,6}[ \t]+(?=\S)/, "$1");
  return traite.replace(/\u0001(\d+)\u0002/g, (_m, n: string) => balises[Number(n)] ?? "");
}

const echapper = (t: string): string =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const BLOC = /<(p|ul|ol|dl|table|blockquote|pre)\b/i;

/** Vrai si le premier bloc avant tout titre est déjà un <p> assez long, fini dans la fenêtre (même règle que B11c). */
function reponseSousH1Presente(bodyHtml: string): boolean {
  const html = nettoyer(bodyHtml);
  const premierTitre = titres(html)[0];
  const segment = html.slice(0, premierTitre ? premierTitre.debut : html.length);
  const premier = BLOC.exec(segment);
  if (!premier || premier[1]!.toLowerCase() !== "p") return false;
  const p = /<p\b[^>]*>([\s\S]*?)<\/p\s*>/i.exec(segment.slice(premier.index));
  if (!p) return false;
  const n = compterMots(texteDe(p[1] ?? ""));
  if (n < REGLAGES_PAR_DEFAUT.motsMinReponseSousH1) return false;
  const fin = premier.index + p.index! + p[0].length;
  return compterMots(texteDe(html.slice(0, fin))) <= REGLAGES_PAR_DEFAUT.fenetreReponseMots;
}

/**
 * B11c à la source : si le premier bloc du corps n'est pas un <p> d'au moins `motsMinReponseSousH1`
 * mots, insère en TÊTE `<p>réponse</p>`. Réponse vide ou trop courte : HTML inchangé.
 */
export function garantirReponseSousH1(bodyHtml: string, reponse: string): string {
  const texte = texteDe(retirerMarkdownTitre(reponse));
  const n = compterMots(texte);
  if (n < REGLAGES_PAR_DEFAUT.motsMinReponseSousH1 || n > REGLAGES_PAR_DEFAUT.fenetreReponseMots) {
    return bodyHtml;
  }
  if (reponseSousH1Presente(bodyHtml)) return bodyHtml;
  return `<p>${echapper(texte)}</p>${bodyHtml}`;
}

/** Apports détectables (même fonction que la porte) : types trouvés et conformité à B07. */
export function bilanApports(bodyHtml: string): {
  readonly types: ReadonlyArray<"A" | "B" | "C">;
  readonly conforme: boolean;
} {
  const types = detecterApports(bodyHtml).map((a) => a.type as "A" | "B" | "C");
  return {
    types,
    conforme:
      types.length >= REGLAGES_PAR_DEFAUT.apportsMin &&
      (types.includes("B") || types.includes("C")),
  };
}

/** Consigne d'apports pour le prompt UTILISATEUR (jamais système : un gabarit en base peut le remplacer). */
export const CONSIGNE_APPORTS_ACTUALITE = `## Apports originaux (obligatoires, 2 au moins)
Écris dans le corps au moins DEUX paragraphes <p> distincts, chacun d'un seul type :
- un **exemple type** étiqueté : commence par « Exemple type : » et nomme une entreprise par son effectif (« une PME de 30 salariés »), puis ce qu'elle ferait concrètement ; aucun nom réel, aucun chiffre inventé ;
- un **angle propre au contexte français**, d'au moins 30 mots, qui cite explicitement l'une de ces expressions : « AI Act », « règlement européen », « obligations de l'employeur », « droit du travail », « CSE », « code du travail », « fiscalité » ; il explique ce que cela change pour l'organisation (place idéale : sous « Ce que ça change pour vous ») ;
- facultatif : un **chiffre sourcé** pris UNIQUEMENT dans la liste des chiffres vérifiés ou des sources d'autorité fournies, dans le même paragraphe que son lien externe <a href> et avec l'année de la source.
Ces paragraphes sont du texte normal (pas d'encadré, pas de liste).
`;
