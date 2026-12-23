/**
 * AUD-L3 (audit GEO, P0-1) : affirmations qui invoquent une autorité SANS chiffre
 * (« selon une étude récente de chercheurs européens… »). Liste unique des motifs, en français.
 *
 * Module pur : aucun appel à un modèle ni au web. Trois familles :
 *  - `generique` : autorité non nommée (étude, chercheurs, « la loi »…) ; seule une source liée
 *    dans le même paragraphe la couvre ;
 *  - `organisme` / `texte` : référence nommée (INSEE) ou texte de droit (RGPD, loi, décret) ; une
 *    source de l'article sur l'un des `domaines` la couvre aussi.
 *
 * AUD-L3b : seul le fond grave retient. Un organisme ou un texte seulement MENTIONNÉ (« conforme
 * au RGPD », « contactez Bpifrance ») ne déclenche rien : il faut un verbe d'affirmation dans la
 * phrase (liste `AFFIRMATION`). Limite connue : « doit » n'en fait pas partie.
 */

export interface MotifAutorite {
  readonly nom: string;
  readonly famille: "generique" | "organisme" | "texte";
  readonly re: RegExp;
  /** Domaines qui valent source pour cette référence nommée. */
  readonly domaines?: ReadonlyArray<string>;
}

/** Début et fin de mot Unicode (`\b` ne connaît pas les accents). */
const D = String.raw`(?<![\p{L}\p{N}_])`;
const F = String.raw`(?![\p{L}\p{N}_-])`;
const mot = (source: string, drapeaux = "iu"): RegExp =>
  new RegExp(`${D}(?:${source})${F}`, drapeaux);

const PERSONNES = "chercheurs|chercheuses|experts|analystes|spécialistes|scientifiques";
const ETUDES = "[ée]tudes?|enquêtes?|sondages?|baromètres?";
/** « étude de cas », « enquête de satisfaction » : des prestations, pas des autorités. */
const PAS_UN_SERVICE = String.raw`(?!\s+de\s+(?:cas|faisabilité|satisfaction))`;
/** « vos dernières enquêtes » : les documents du lecteur, pas une autorité. */
const PAS_LES_VOTRES = String.raw`(?<!(?:votre|vos|notre|nos)\s+(?:(?:récente?s?|dernière?s?|nouvelle?s?|nouveaux?)\s+)?)`;
const DETERMINANT = String.raw`(?:(?:une?|des|les|le|la|cette|ces|certaine?s|plusieurs|différente?s|de\s+nombreux|de\s+nombreuses)\s+|l['’]\s*)`;
const RECENT = "(?:récente?s?|dernière?s?|derniers?|nouvelle?s?)";
const VERBE =
  "(?:montr|révèl|indiqu|estim|conclu|soulign|confirm|démontr|affirm|constat|observ|prouv|prévoi|prédi|prédis|préviennent|recommand|pensent|s['’]accordent|sont unanimes|mett?(?:ent)? en évidence)";

/** Verbes en -er (radical), aux formes d'une affirmation ; ni l'infinitif ni le nom. */
const RADICAUX_ER =
  "impos|oblig|estim|montr|recommand|encadr|exig|confirm|soulign|indiqu|rappell|affirm|annonc|considèr|constat|observ|démontr|prouv|encourag|préconis|conseill|autoris|sanctionn|publi|chiffr|alert|stipul|précis|chang|s['’]appliqu|garant";
const AFFIRMATION = mot(
  [
    `(?:${RADICAUX_ER})(?:e|es|ent|a|ait|aient|era|eront|é|ée|és|ées)`,
    "interdit(?:e|s|es)?|interdisent|obligatoires?",
    "révèle(?:nt)?|révélé",
    "prévoit|prévoient|prévu(?:e|s|es)?|préviennent|prévient",
    "requiert|requièrent|définit|définissent|garantit|garantissent|dit|disent|conclut|concluent",
    "(?:a|ont)\\s+pris\\s+position|prend(?:s|ent)?\\s+position",
    "(?:selon|d['’]après)(?!\\s+(?:vos|votre|nos|notre))",
  ].join("|"),
);

const EUROPE = ["europa.eu"];
const DROIT_DONNEES = ["cnil.fr", "europa.eu", "legifrance.gouv.fr"];
/** Sources qui valent pour un texte de droit (loi, décret, règlement, RGPD). */
const DROIT = [...DROIT_DONNEES, "service-public.fr", "travail-emploi.gouv.fr"];

export const MOTIFS_AUTORITE: ReadonlyArray<MotifAutorite> = [
  {
    nom: "selon-autorite",
    famille: "generique",
    re: mot(
      `(?:selon|d['’]après)\\s+${DETERMINANT}?(?:${RECENT}\\s+)?(?:(?:${ETUDES})${PAS_UN_SERVICE}|rapports?(?!\\s+qualité)|${PERSONNES})`,
    ),
  },
  {
    // « selon McKinsey » : nom propre (majuscule exigée, d'où l'absence du drapeau i).
    nom: "selon-nom-propre",
    famille: "generique",
    re: mot(
      String.raw`(?:[Ss]elon|[Dd]['’]après)\s+(?:(?:la|le|les)\s+|l['’]\s*)?(?!Axion|Williams|RGPD|Code|Loi|Règlement|Décret|(?:AI|IA)\s+Act)\p{Lu}[\p{L}&.-]+`,
      "u",
    ),
  },
  {
    nom: "etude-recente",
    famille: "generique",
    re: mot(
      `${PAS_LES_VOTRES}(?:${RECENT}\\s+(?:${ETUDES})${PAS_UN_SERVICE}|(?:${ETUDES}|rapports?)${PAS_UN_SERVICE}\\s+(?:récente?s?|publiée?s?))`,
    ),
  },
  {
    nom: "etude-qui-affirme",
    famille: "generique",
    re: new RegExp(
      `${D}(?:(?:une|des|les|la|le|plusieurs|certaines|cette|ces|de\\s+nombreuses|un|ce)\\s+|l['’]\\s*)(?:${ETUDES})${F}${PAS_UN_SERVICE}[^.!?]{0,100}?${D}${VERBE}`,
      "iu",
    ),
  },
  {
    nom: "experts-qui-affirment",
    famille: "generique",
    re: new RegExp(
      `${D}(?:des|les|plusieurs|certains|de\\s+nombreux)\\s+(?:${PERSONNES})${F}[^.!?]{0,80}?${D}${VERBE}`,
      "iu",
    ),
  },
  {
    nom: "il-est-prouve",
    famille: "generique",
    re: mot(String.raw`il\s+est\s+(?:prouvé|démontré|établi)\s+qu(?:e|['’]\p{L}+)`),
  },
  {
    nom: "loi",
    famille: "texte",
    domaines: DROIT,
    re: mot(
      String.raw`(?:la|une|cette|les|des)\s+(?:nouvelles?\s+)?lois?(?!\s+(?:de\s+(?:pareto|moore)|des\s+séries|du\s+(?:marché|plus\s+fort)))|lois?\s+n°`,
    ),
  },
  {
    nom: "decret",
    famille: "texte",
    domaines: DROIT,
    re: mot(String.raw`décrets?|arrêté\s+du\s+\d`),
  },
  {
    nom: "reglement",
    famille: "texte",
    domaines: DROIT,
    re: mot(
      String.raw`règlements?\s+(?:européens?|\(UE\)|général|sur\s+l)\p{L}*|directives?\s+(?:européennes?|\(UE\)|NIS\s?2?|n°)|ordonnance\s+(?:n°|du\s+\d)|code\s+du\s+travail`,
    ),
  },
  { nom: "rgpd", famille: "texte", re: mot("RGPD"), domaines: DROIT },
  {
    nom: "ai-act",
    famille: "texte",
    re: mot(String.raw`(?:AI|IA)\s+Act`),
    domaines: [...DROIT, "artificialintelligenceact.eu"],
  },
  { nom: "cnil", famille: "organisme", re: mot("CNIL"), domaines: ["cnil.fr"] },
  { nom: "insee", famille: "organisme", re: mot("INSEE"), domaines: ["insee.fr"] },
  {
    nom: "institutions-europeennes",
    famille: "organisme",
    re: mot(String.raw`(?:Commission|Parlement)\s+européen(?:ne)?|Eurostat`),
    domaines: EUROPE,
  },
  { nom: "bpifrance", famille: "organisme", re: mot("Bpifrance"), domaines: ["bpifrance.fr"] },
  {
    nom: "france-num",
    famille: "organisme",
    re: mot(String.raw`France\s+Num`),
    domaines: ["francenum.gouv.fr"],
  },
  {
    nom: "dares",
    famille: "organisme",
    re: mot("DARES", "u"),
    domaines: ["travail-emploi.gouv.fr"],
  },
  { nom: "ocde", famille: "organisme", re: mot("OCDE"), domaines: ["oecd.org"] },
  {
    nom: "anssi",
    famille: "organisme",
    re: mot("ANSSI"),
    domaines: ["cyber.gouv.fr", "ssi.gouv.fr"],
  },
];

/** Motifs présents dans une phrase. Une question n'affirme rien. */
export function motifsAutorite(phrase: string): ReadonlyArray<MotifAutorite> {
  if (phrase.trim().endsWith("?")) return [];
  const affirme = AFFIRMATION.test(phrase);
  return MOTIFS_AUTORITE.filter((m) => (m.famille === "generique" || affirme) && m.re.test(phrase));
}

const hoteDe = (url: string): string => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
};

/**
 * Vrai si les sources de l'article couvrent la phrase : chaque référence nommée a une source sur
 * son domaine, et une autorité générique (« une étude ») n'est couverte que si la phrase nomme un
 * organisme couvert (« une étude de l'INSEE »). Un texte cité (RGPD) ne couvre pas « une étude ».
 */
export function couverteParLesSources(
  motifs: ReadonlyArray<MotifAutorite>,
  urls: ReadonlyArray<string>,
): boolean {
  const hotes = urls.map(hoteDe);
  const nommes = motifs.filter((m) => m.famille !== "generique");
  const tousCouverts = nommes.every((m) =>
    (m.domaines ?? []).some((d) => hotes.some((h) => h === d || h.endsWith(`.${d}`))),
  );
  if (nommes.length === 0 || !tousCouverts) return false;
  const aUnGenerique = motifs.some((m) => m.famille === "generique");
  return !aUnGenerique || nommes.some((m) => m.famille === "organisme");
}
