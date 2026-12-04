/**
 * Contrôle automatique des articles « étude de cas » (ContentType `case_study_local`).
 *
 * Module PUR : aucune base, aucun réseau, aucune horloge. Il lit le HTML d'un article et
 * rend la liste des problèmes d'honnêteté : faux témoignage, chiffre de résultat sans
 * source, cas présenté comme réel alors que la fiche dit « exemple », sources de pied de page
 * jamais citées dans le texte, moins de 4 sources réelles citées, moins de 1 500 mots.
 *
 * Décision de Will : pas de bandeau « exemple fictif » ni de faux client. Le type devient une
 * « démarche concrète » (guide d'expert) : un article est bon s'il n'a aucun faux témoignage,
 * aucun chiffre de résultat sans source dans la même section, aucune contradiction, au moins
 * 4 sources réelles citées dans le texte et 1 500 mots.
 *
 * Les autres types ne sont jamais touchés (liste vide).
 *
 * Usages : (1) `generateMetadata` du blog et le sitemap (noindex TEMPORAIRE, règle de rendu
 * réversible, rien n'est supprimé en base) ; (2) refus de publication automatique dans le
 * worker de publication. Le noindex n'est qu'un filet : dès que le texte est réécrit et
 * passe ce contrôle, l'article redevient indexable tout seul.
 */

export const TYPE_CAS = "case_study_local";

/** Seuils de la démarche concrète. */
export const MIN_SOURCES_CITEES = 4;
export const MIN_MOTS = 1500;

export interface ResultatControleCas {
  readonly problemes: string[];
}

/** Vrai si le type d'article est soumis au contrôle. */
export function typeControleParCas(type: string | null | undefined): boolean {
  return type === TYPE_CAS;
}

const ROLES =
  "directeur|directrice|dirigeant|dirigeante|responsable|client|cliente|pdg|gérant|gérante";
const VERBES_PAROLE = "déclare|explique|témoigne|affirme|confie|précise|raconte|souligne|indique";

const RE_ATTRIBUTION = new RegExp(`\\b(?:${ROLES})\\b`, "i");
// « Responsable du traitement » (RGPD) n'est pas un rôle de témoin.
const RE_RESPONSABLE_TRAITEMENT = /responsables?\s+(?:du|de|des)\s+traitements?/gi;
const RE_CLIENT_REEL_DECLARE =
  /client r[ée]el|avec l['’]accord (?:écrit )?du client|t[ée]moignage (?:authentique|r[ée]el)/i;

// Marques « exemple » : servent seulement à détecter une contradiction avec un cas présenté comme réel.
const RE_DECLARE_EXEMPLE =
  /exemple (?:type|fictif|illustratif)|cas fictif|sc[ée]nario (?:type|illustratif|fictif)|pas un client|n['’]est pas un client/i;
const RE_PRESENTE_REEL =
  /notre client\b|ce client\b|nos clients? (?:a|ont)\b|l['’]entreprise a (?:r[ée]duit|obtenu|gagn[ée]|[ée]conomis[ée]|r[ée]alis[ée]|divis[ée]|augment[ée])|nous avons accompagn[ée]|a [ée]t[ée] accompagn[ée]e?|cas r[ée]el\b|client r[ée]el\b/i;

const RE_RESULTAT_CHIFFRE =
  /(?:\d[\d\s.,  ]*\s?(?:%|pour cent|€|euros?\b)|\ben\s+\d+(?:[.,]\d+)?\s+mois\b)/i;
const RE_VERBE_RESULTAT =
  /(?<![\p{L}\p{N}])(?:r[ée]duit|r[ée]duction|gagn|[ée]conomis|[ée]conomie|augment|am[ée]lior|pass[ée] de|divis|hausse|baisse|diminu|gain|progress|multipli|passe de|a atteint|permis de)/iu;
// Montants de NOS offres (ex. 1 490 euros) : ce ne sont pas des résultats de cas.
const RE_MONTANT_OFFRE = /\b(?:1[\s  ]?490|4[\s  ]?470|1[\s  ]?500)\s?(?:€|euros?\b)/gi;
const RE_SOURCE_SECTION =
  /\bsources?\s*:|d['’]apr[èe]s (?:l['’]|le |la |les |une |un )?(?:[ée]tude|rapport|enqu[êe]te|baromètre|insee|dares|cci|eurostat|data\.gouv|bpifrance|ocde|commission)|selon (?:l['’]|le |la |les |une |un )?(?:[ée]tude|rapport|enqu[êe]te|baromètre|insee|dares|cci|eurostat|data\.gouv|bpifrance|ocde|commission)/i;

const RE_TITRE_SOURCES = /^\s*(?:les\s+)?(?:sources?|r[ée]f[ée]rences?|bibliographie)\b/i;

/** Vrai si le HTML contient au moins un lien http(s) vers un site autre que le nôtre (sous-domaines compris). */
function aLienHorsAxion(html: string): boolean {
  for (const m of html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)) {
    if (!estLienAxion(m[1] ?? "")) return true;
  }
  return false;
}

function enTexte(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|&#xa0;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

interface Section {
  readonly titre: string;
  readonly html: string;
}

/** Coupe le HTML à chaque titre h1 à h4. Le texte avant le premier titre forme une section sans titre. */
function decouperSections(html: string): Section[] {
  const morceaux = html.split(/(?=<h[1-4]\b)/i);
  return morceaux.map((m) => {
    const t = /^<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/i.exec(m);
    return { titre: t ? enTexte(t[1] ?? "") : "", html: m };
  });
}

/** Texte d'attribution d'un blockquote : <cite>, <footer>, ou ce qui suit « — » en fin de bloc. */
function attributionBlockquote(bq: string): string {
  // Un blockquote qui cite un lien https est une citation de source, pas un témoin.
  if (aLienHorsAxion(bq)) return "";
  const parts: string[] = [];
  for (const m of bq.matchAll(/<(cite|footer)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    parts.push(enTexte(m[2] ?? ""));
  }
  const fin = /[—–]\s*([^—–]{1,100})$/.exec(enTexte(bq));
  if (fin) parts.push(fin[1] ?? "");
  return parts.join(" ").replace(RE_RESPONSABLE_TRAITEMENT, " ");
}

function aTemoignageInvente(html: string, texteBrut: string): boolean {
  if (RE_CLIENT_REEL_DECLARE.test(texteBrut)) return false;
  const texte = texteBrut.replace(RE_RESPONSABLE_TRAITEMENT, " ");
  for (const m of html.matchAll(/<blockquote\b[\s\S]*?<\/blockquote>/gi)) {
    if (RE_ATTRIBUTION.test(attributionBlockquote(m[0]))) return true;
  }
  // « citation » suivie, à 40 caractères au plus, d'un tiret ou d'un verbe de parole puis d'un rôle.
  const apres = new RegExp(
    `[«"“][^»"”]{15,}[»"”][\\s,]*(?:[—–-]|\\b(?:dit|${VERBES_PAROLE})\\b)[^.<]{0,40}?\\b(?:${ROLES})\\b`,
    "i",
  );
  if (apres.test(texte)) return true;
  // Rôle puis verbe de parole puis citation.
  const avant = new RegExp(
    `\\b(?:${ROLES})\\b[^.<«"“]{0,80}\\b(?:${VERBES_PAROLE})\\b[^«"“]{0,15}[«"“]`,
    "i",
  );
  return avant.test(texte);
}

function resultatsSansSource(html: string): boolean {
  for (const s of decouperSections(html)) {
    if (RE_TITRE_SOURCES.test(s.titre)) continue;
    const texte = enTexte(s.html);
    const phrases = texte.replace(RE_MONTANT_OFFRE, " ").split(/(?<=[.!?])\s+/);
    const aResultat = phrases.some((p) => RE_RESULTAT_CHIFFRE.test(p) && RE_VERBE_RESULTAT.test(p));
    if (aResultat && !RE_SOURCE_SECTION.test(s.html) && !aLienHorsAxion(s.html)) return true;
  }
  return false;
}

function etiquetteHote(url: string): string {
  const h = /^https?:\/\/(?:www\.)?([^/?#:]+)/i.exec(url);
  const hote = (h?.[1] ?? "").toLowerCase();
  const parties = hote.split(".");
  // *.gouv.fr, *.europa.eu : « gouv » ou « europa » ne désignent aucune source, on prend le sous-domaine.
  if (parties.length >= 3 && /^(?:gouv\.fr|europa\.eu)$/.test(parties.slice(-2).join("."))) {
    return parties[0] ?? hote;
  }
  return parties.length >= 2 ? (parties[parties.length - 2] ?? hote) : hote;
}

/** Noms d'hôte trop courants pour prouver qu'une source est citée par son nom. */
const ETIQUETTES_GENERIQUES = new Set(["data", "economie", "service-public", "entreprendre"]);

/** Cherche `mot` comme mot entier (lettres et chiffres Unicode) dans `texte`. */
function motEntier(texte: string, mot: string): boolean {
  const echappe = mot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${echappe}(?![\\p{L}\\p{N}])`, "iu").test(texte);
}

/** Un lien vers notre propre site ne vaut pas source. */
function estLienAxion(url: string): boolean {
  return /^https?:\/\/(?:[a-z0-9-]+\.)*axion-ia\.com(?:[/?#:]|$)/i.test(url);
}

interface BilanSources {
  readonly aUnePiedDePage: boolean;
  /** Liens du pied de page (avec une cible http). */
  readonly nbLiensPied: number;
  /** URL distinctes réellement citées dans le texte (corps, ou pied de page cité par le corps). */
  readonly urlsCitees: Set<string>;
}

function bilanSources(html: string): BilanSources {
  const sections = decouperSections(html);
  // Toute section « Sources » est un pied de page (le générateur en ajoute une en plus de celle du modèle).
  const pieds = sections.filter((s) => RE_TITRE_SOURCES.test(s.titre));
  const corps = sections
    .filter((s) => !RE_TITRE_SOURCES.test(s.titre))
    .map((s) => s.html)
    .join(" ");
  const corpsTexte = enTexte(corps).toLowerCase();
  const corpsLiens = [...corps.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)].map(
    (m) => m[1] ?? "",
  );
  const urlsCitees = new Set<string>(corpsLiens.filter((u) => !estLienAxion(u)));
  const bloc = pieds.map((s) => s.html).join(" ");
  const liens = [...bloc.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  for (const l of liens) {
    const url = l[1] ?? "";
    const nom = enTexte(l[2] ?? "").toLowerCase();
    const etiquette = etiquetteHote(url);
    const citee =
      corpsLiens.includes(url) ||
      (etiquette.length >= 3 &&
        !ETIQUETTES_GENERIQUES.has(etiquette) &&
        motEntier(corpsTexte, etiquette)) ||
      (nom.length >= 6 && corpsTexte.includes(nom));
    if (citee && /^https?:\/\//i.test(url) && !estLienAxion(url)) urlsCitees.add(url);
  }
  return { aUnePiedDePage: pieds.length > 0, nbLiensPied: liens.length, urlsCitees };
}

/** Vrai si le pied de page liste des sources dont AUCUNE n'est citée dans le texte. */
function sourcesPiedJamaisCitees(b: BilanSources, html: string): boolean {
  if (!b.aUnePiedDePage || b.nbLiensPied === 0) return false;
  const sections = decouperSections(html);
  const bloc = sections
    .filter((s) => RE_TITRE_SOURCES.test(s.titre))
    .map((s) => s.html)
    .join(" ");
  const liensPied = [...bloc.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1] ?? "");
  return !liensPied.some((u) => b.urlsCitees.has(u));
}

function nombreDeMots(texte: string): number {
  return texte.split(/\s+/).filter((m) => /[\p{L}\p{N}]/u.test(m)).length;
}

/** Analyse un article. Hors `case_study_local` : aucune règle appliquée. */
export function analyserArticleCas(
  html: string | null | undefined,
  type: string | null | undefined,
): ResultatControleCas {
  if (!typeControleParCas(type)) return { problemes: [] };
  const corps = html ?? "";
  const texte = enTexte(corps);
  const problemes: string[] = [];

  if (aTemoignageInvente(corps, texte)) {
    problemes.push(
      "Témoignage inventé : citation attribuée à un directeur, dirigeant, client ou responsable sans client réel déclaré.",
    );
  }
  if (resultatsSansSource(corps)) {
    problemes.push(
      "Résultat chiffré (pourcentage, durée en mois ou montant en euros) sans source liée ou citée dans la même section.",
    );
  }
  if (RE_DECLARE_EXEMPLE.test(texte) && RE_PRESENTE_REEL.test(texte)) {
    problemes.push(
      "Contradiction : le texte est présenté comme un cas réel alors que la fiche le déclare « exemple ».",
    );
  }
  const sources = bilanSources(corps);
  if (sourcesPiedJamaisCitees(sources, corps)) {
    problemes.push("Sources de pied de page dont aucune n'est citée dans le texte.");
  }
  if (sources.urlsCitees.size < MIN_SOURCES_CITEES) {
    problemes.push(
      `Moins de ${MIN_SOURCES_CITEES} sources réelles citées dans le texte (${sources.urlsCitees.size}).`,
    );
  }
  const mots = nombreDeMots(texte);
  if (mots < MIN_MOTS) {
    problemes.push(`Texte trop court : ${mots} mots pour ${MIN_MOTS} au moins.`);
  }
  return { problemes };
}
