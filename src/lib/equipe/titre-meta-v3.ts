/**
 * Titre et méta description SEO d'une fiche /fr/equipe/<slug> (lot P0-2, G2, décisions de Will).
 * Fonctions PURES : la page publique (via `ficheDepuisMembre` → `contenu.titreSeo` / `metaDescription`)
 * et le contrôle `seo-local` (qui lit ces mêmes champs dans le dossier d'examen) n'ont qu'une source.
 *
 * Titre : « {Prénom}, {métier} à {Ville} · Axion-IA.com », 60 caractères au plus ; le métier est tronqué
 * proprement (au dernier mot entier) si besoin ; jamais de liste de villes. Ville masquée : sans lieu.
 * Méta : 140 à 155 caractères, ville + région, un bénéfice concret choisi par le slug, une invitation à
 * contacter. Ville masquée : la région seule. Aucune formule interdite (prix, durée, « gratuit », etc.).
 */
import { localiserDansDepartement, nomRegionDuDepartement } from "./departements";
import { normaliserMarque } from "./normaliser-marque";

export const TITRE_V3_MAX = 60;
export const META_V3_MIN = 140;
export const META_V3_MAX = 155;

const SUFFIXE = " · Axion-IA.com";

/** Formules qu'aucun titre ni aucune méta ne doit porter (testées sur le texte normalisé). */
export const INTERDITS_TITRE_META_V3: ReadonlyArray<RegExp> = [
  /\bprix\b|\btarifs?\b|€|\beuros?\b/,
  /\bheures?\b|\b\d+\s?h\b/,
  /\bgratuit/,
  /\bmembres?\b/,
  /\bindependant/,
  /apporteu/,
  /\bcommercia/,
  /\breseau/,
  /freelance/,
  /\bsalarie/,
  /\bemploye/,
  /\bdepuis 20\d\d\b/,
  /genere par (l )?ia/,
  // Grenoble (siège) sans « partout en France » (texte normalisé : minuscules, sans accent).
  /^(?!.*(?:partout en france|toute la france)).*grenobl/,
  /chiffre d affaires/,
];

/** Texte sans accent, minuscule, ponctuation → espaces (pour tester les interdits). */
export function normaliserV3(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’.\-–·:,;()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Vrai si le texte contient une formule interdite (« Axion-IA » sans « .com » est corrigé, pas bloqué). */
export function contientInterditV3(texte: string): boolean {
  const n = normaliserV3(texte).replace(/axion ia com/g, "axion ia com");
  return INTERDITS_TITRE_META_V3.some((re) => re.test(n));
}

export interface EntreeTitreMetaV3 {
  slug: string;
  /** Prénom affiché. */
  nom: string;
  /** Métier tel que dans la fiche. */
  fonction?: string | undefined;
  /** Ville affichable ; absente ou vide = ville masquée. */
  ville?: string | null | undefined;
  /** Code de département (donne la région). */
  departement?: string | null | undefined;
  /**
   * Mention d'arrivée toute faite (« collaboratrice d'Axion-IA.com depuis décembre 2026 »), posée à la
   * place du métier dans la méta seulement (jamais dans le titre). Toujours le MOIS : « depuis 2026 » seul est interdit.
   */
  depuis?: string | undefined;
}

/** Empreinte stable du slug (FNV-1a 32 bits) : même fiche, même texte, à chaque rendu. */
export function indiceSlugV3(slug: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const PETITS_MOTS = new Set([
  "de",
  "du",
  "des",
  "d",
  "la",
  "le",
  "les",
  "l",
  "et",
  "en",
  "au",
  "aux",
  "à",
  "pour",
  "sur",
  "dans",
  "chez",
  "avec",
  "par",
  "ou",
  "sans",
  "sous",
  "vers",
  "entre",
  "un",
  "une",
  "&",
  "-",
]);

/** Coupe `texte` à `max` caractères au dernier mot entier, sans mot de liaison ni ponctuation finale. */
function tronquerMetier(texte: string, max: number): string {
  const t = texte.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  const mots = t.split(" ");
  let sortie = "";
  for (const m of mots) {
    const essai = sortie ? `${sortie} ${m}` : m;
    if (essai.length > max) break;
    sortie = essai;
  }
  const garde = sortie.split(" ");
  while (garde.length > 0) {
    const dernier = garde[garde.length - 1]!.replace(/[,;:.\-–/]+$/, "");
    const bare = dernier.toLowerCase().replace(/['’]$/, "");
    if (PETITS_MOTS.has(bare) || /^[dl]['’]$/i.test(dernier)) garde.pop();
    else {
      garde[garde.length - 1] = dernier;
      break;
    }
  }
  return garde.join(" ");
}

const LIEU_SIEGE = "à Grenoble et partout en France";

/** La personne est à Grenoble : le lieu d'une méta, jamais seul. */
function lieuSiege(e: EntreeTitreMetaV3): string | null {
  return /^grenoble\b/i.test((e.ville ?? "").trim()) ? LIEU_SIEGE : null;
}

function lieuDe(e: EntreeTitreMetaV3): { ville: string; region: string } {
  const brute = (e.ville ?? "").trim();
  // Ville masquée : la région seule. Grenoble (siège) n'est jamais écrite seule : les titres, trop courts
  // pour « partout en France », s'en passent ; les métas la disent avec (`lieuSiege`).
  const ville = brute !== "" && !/grenobl/i.test(brute) ? brute : "";
  const region = nomRegionDuDepartement(e.departement) ?? "";
  return { ville, region };
}

/** Métier utilisable : non vide et sans formule interdite. */
function metierDe(e: EntreeTitreMetaV3): string {
  const m = normaliserMarque((e.fonction ?? "").trim().replace(/\s+/g, " "));
  return m !== "" && !contientInterditV3(m) ? m : "";
}

/**
 * `<title>` : « {Prénom}, {métier} à {Ville} · Axion-IA.com » (≤ 60). Ville masquée : « {Prénom},
 * {métier} · Axion-IA.com ». Métier tronqué au mot entier ; sans place pour lui, il tombe.
 */
export function titreSeoV3(e: EntreeTitreMetaV3): string {
  const { ville } = lieuDe(e);
  const prenom = e.nom.trim();
  const lieu = ville ? ` à ${ville}` : "";
  const metier = metierDe(e);
  if (metier) {
    const place = TITRE_V3_MAX - SUFFIXE.length - lieu.length - `${prenom}, `.length;
    const m = place >= 8 ? tronquerMetier(metier, place) : "";
    if (m) return `${prenom}, ${m}${lieu}${SUFFIXE}`;
  }
  const sansMetier = `${prenom}${lieu}${SUFFIXE}`;
  if (sansMetier.length <= TITRE_V3_MAX) return sansMetier;
  return `${prenom}${SUFFIXE}`;
}

const BENEFICES: ReadonlyArray<ReadonlyArray<string>> = [
  // service client disponible en continu
  [
    "un service client disponible en continu pour votre entreprise",
    "un service client disponible en continu, sans effort pour vos équipes",
    "un service client disponible en continu, même quand vos équipes sont occupées",
  ],
  // appels d'offres
  [
    "des appels d'offres préparés plus vite pour votre entreprise",
    "des réponses aux appels d'offres plus rapides et mieux construites",
    "des appels d'offres traités avec méthode, sans que vos équipes s'épuisent",
  ],
  // fin des tableaux Excel
  [
    "la fin des tableaux Excel dans votre entreprise",
    "la fin des tableaux Excel et des saisies à la main pour vos équipes",
    "la fin des tableaux Excel qui s'empilent, remplacés par des outils simples",
  ],
];

const INVITATIONS = (prenom: string): ReadonlyArray<string> => [
  `Contactez ${prenom} sur Axion-IA.com pour en parler.`,
  `Contactez ${prenom} sur Axion-IA.com.`,
  `Écrivez à ${prenom} via Axion-IA.com.`,
  `Contactez-nous sur Axion-IA.com.`,
];

/**
 * Méta description : 140 à 155 caractères, unique par fiche (prénom, métier, lieu, bénéfice et tournure
 * pris du slug). On prend le lieu et le métier les plus complets qui font entrer le texte dans la fenêtre.
 */
export function metaSeoV3(e: EntreeTitreMetaV3): string {
  const { ville, region } = lieuDe(e);
  const prenom = e.nom.trim();
  const h = indiceSlugV3(e.slug);
  const depuis = (e.depuis ?? "").trim();
  const metierComplet = depuis || metierDe(e);

  const lieux: string[] = [];
  const siege = lieuSiege(e);
  if (siege) lieux.push(siege);
  if (ville && region) lieux.push(`à ${ville}, en région ${region}`);
  if (ville && region) lieux.push(`à ${ville} (${region})`);
  if (ville) lieux.push(`à ${ville}`);
  if (region) lieux.push(`en région ${region}`);
  lieux.push("");

  const metiers = metierComplet
    ? (depuis
        ? [metierComplet, ""]
        : [metierComplet, tronquerMetier(metierComplet, 28), ""]
      ).filter((m, i, t) => t.indexOf(m) === i)
    : [""];

  const benefice = h % BENEFICES.length;
  const choix: Array<{ rang: number; texte: string; ordre: number }> = [];
  for (let li = 0; li < lieux.length; li++) {
    for (let mi = 0; mi < metiers.length; mi++) {
      const tete = [prenom, metiers[mi] ? `, ${metiers[mi]}` : "", lieux[li] ? ` ${lieux[li]}` : ""]
        .join("")
        .trim();
      for (let bi = 0; bi < BENEFICES.length; bi++) {
        const b = (bi + benefice) % BENEFICES.length;
        for (let ti = 0; ti < BENEFICES[b]!.length; ti++) {
          for (const inv of INVITATIONS(prenom)) {
            const texte = `${tete} : ${BENEFICES[b]![ti]}. ${inv}`.replace(/\s+/g, " ");
            if (texte.length < META_V3_MIN || texte.length > META_V3_MAX) continue;
            if (contientInterditV3(texte)) continue;
            // Rang : on perd d'abord le lieu complet, puis le métier ; le bénéfice du slug passe en premier.
            // Avec la mention d'arrivée, on la garde de préférence au lieu le plus complet.
            choix.push({ rang: depuis ? mi * 10 + li : li * 10 + mi, texte, ordre: bi });
          }
        }
      }
    }
  }
  if (choix.length > 0) {
    const meilleur = Math.min(...choix.map((c) => c.rang));
    const duRang = choix.filter((c) => c.rang === meilleur);
    // Dans ce rang, le bénéfice choisi par le slug d'abord, sinon le suivant.
    const premier = Math.min(...duRang.map((c) => c.ordre));
    const groupe = duRang.filter((c) => c.ordre === premier);
    return groupe[h % groupe.length]!.texte;
  }
  return repliMeta(prenom, lieux[0] ?? "", benefice, h);
}

/** Repli (prénom ou lieu hors normes) : bénéfice du slug, complété à 140, borné à 155 sans couper un mot. */
function repliMeta(prenom: string, lieu: string, benefice: number, h: number): string {
  const b = BENEFICES[benefice]![h % 3]!;
  const base = `${prenom}${lieu ? ` ${lieu}` : ""} : ${b}.`;
  const fin = " Contactez-nous sur Axion-IA.com pour en parler.";
  const rallonges = [
    " Un échange rapide suffit pour voir ce qui est possible dans votre entreprise.",
    " Chaque projet commence par une écoute attentive de votre besoin.",
  ];
  let corps = base;
  for (const r of rallonges) {
    if (corps.length + fin.length >= META_V3_MIN) break;
    corps += r;
  }
  let t = `${corps}${fin}`;
  if (t.length > META_V3_MAX) {
    const place = META_V3_MAX - fin.length - 1;
    const coupe = corps.slice(0, place);
    const mot = coupe.lastIndexOf(" ");
    t = `${coupe.slice(0, mot > 0 ? mot : place).replace(/[\s,;:.\-–]+$/, "")}.${fin}`;
  }
  return t;
}

/* ───────────────────────── Titre et méta « besoin + ville » (collaborateur) ─────────────────────────
 * Les dirigeants ne cherchent jamais « apporteur » : ils cherchent leur besoin et leur ville. Le titre et la
 * méta d'une fiche de collaborateur parlent donc du besoin (former ses équipes à l'IA, automatiser des tâches)
 * et du lieu. La personne présente Axion-IA.com et met en relation : elle ne réalise jamais la prestation.
 */

export interface EntreeBesoinVilleV3 extends EntreeTitreMetaV3 {
  /** Pays hors de France (fiche à l'étranger) : remplace le lieu. Absent pour la France et l'outre-mer. */
  pays?: string | null | undefined;
}

/** « à Nantes », « au Havre », « aux Mureaux ». */
function aVilleV3(nom: string): string {
  if (nom.startsWith("Le ")) return `au ${nom.slice(3)}`;
  if (nom.startsWith("Les ")) return `aux ${nom.slice(4)}`;
  return `à ${nom}`;
}

/**
 * Lieu du besoin : la ville affichée ; ville masquée : le département (« dans le Rhône », « à Paris »,
 * « en Guyane ») ; hors de France : le pays. `null` sans lieu connu. Jamais de rue.
 */
export function lieuBesoinV3(e: EntreeBesoinVilleV3): string | null {
  const pays = (e.pays ?? "").trim();
  if (pays) return `(${pays})`;
  const { ville } = lieuDe(e);
  if (ville) return aVilleV3(ville);
  return localiserDansDepartement(e.departement);
}

/**
 * `<title>` d'une fiche de collaborateur : « {Prénom}, votre contact IA pour les entreprises à {Ville} ·
 * Axion-IA.com » (≤ 60) ; trop long : « {Prénom}, votre contact IA à {Ville} · Axion-IA.com » ; sans place
 * pour le lieu : « {Prénom}, votre contact IA · Axion-IA.com ». « contact » est invariable.
 */
export function titreBesoinVilleV3(e: EntreeBesoinVilleV3): string {
  const prenom = e.nom.trim();
  const lieu = lieuBesoinV3(e);
  const sep = (l: string | null) => (l ? ` ${l}` : "");
  const candidats = [
    `${prenom}, votre contact IA pour les entreprises${sep(lieu)}${SUFFIXE}`,
    `${prenom}, votre contact IA${sep(lieu)}${SUFFIXE}`,
    `${prenom}, votre contact IA${SUFFIXE}`,
  ];
  return candidats.find((t) => t.length <= TITRE_V3_MAX) ?? `${prenom}${SUFFIXE}`;
}

/**
 * Fenêtre de la méta d'une fiche de collaborateur : 140 à 158 caractères (dans les 140 à 160 demandés ; 158 =
 * `META_DESCRIPTION_MAX`, au-delà `buildProductMetadata` tronquerait le texte avec « … »).
 */
export const META_BESOIN_MIN = 140;
export const META_BESOIN_MAX = 158;

/**
 * Méta d'une fiche de collaborateur (140 à 158) : le prénom n'y figure QU'UNE fois ; elle cite la Journée IA,
 * la formation et l'intégration, et toutes les tailles d'organisations (« À Nantes, Gaëlle vous met en
 * relation avec Axion-IA.com pour la Journée IA, la formation et l'intégration… »). La mention `depuis`
 * (« Collaboratrice d'Axion-IA.com depuis décembre 2026. ») est ajoutée quand elle tient.
 */
export function metaBesoinVilleV3(e: EntreeBesoinVilleV3): string {
  const prenom = e.nom.trim();
  const lieu = lieuSiege(e) ?? lieuBesoinV3(e);
  const h = indiceSlugV3(e.slug);
  const depuis = (e.depuis ?? "").trim();
  const majuscule = (t: string) => t.charAt(0).toLocaleUpperCase("fr") + t.slice(1);
  const tete = !lieu
    ? `${prenom} vous met en relation avec Axion-IA.com`
    : lieu.startsWith("(")
      ? `${prenom} ${lieu} vous met en relation avec Axion-IA.com`
      : `${majuscule(lieu)}, ${prenom} vous met en relation avec Axion-IA.com`;
  const besoins = [
    "pour la Journée IA, la formation et l'intégration, dans les TPE, PME, associations, collectivités et fédérations.",
    "pour la Journée IA, la formation et l'intégration, toutes tailles d'organisations.",
    "pour la Journée IA, la formation et l'intégration, toutes organisations.",
    // Forme la plus courte : laisse la place à la mention d'arrivée (« Collaboratrice depuis décembre 2026. »).
    "pour la Journée IA, la formation et l'intégration, toutes tailles.",
  ];
  const fins = ["Écrivez depuis cette page.", "Écrivez ici.", ""];
  // « collaboratrice d'Axion-IA.com depuis décembre 2026 » → « Collaboratrice depuis décembre 2026 » (forme courte).
  const depuisCourt = depuis.replace(/^(\S+)\s.*?(depuis\s.+)$/, "$1 $2");
  const valides: Array<{ texte: string; rang: number }> = [];
  for (let bi = 0; bi < besoins.length; bi++) {
    for (let fi = 0; fi < fins.length; fi++) {
      const base = `${tete} ${besoins[bi]}${fins[fi] ? ` ${fins[fi]}` : ""}`;
      const avec = depuis ? `${base} ${majuscule(depuis)}.` : "";
      const avecCourt =
        depuis && depuisCourt !== depuis ? `${base} ${majuscule(depuisCourt)}.` : "";
      for (const [texte, r] of [
        [avec, 0],
        [avecCourt, 0],
        [base, 1],
      ] as const) {
        if (!texte || texte.length < META_BESOIN_MIN || texte.length > META_BESOIN_MAX) continue;
        if (contientInterditV3(texte)) continue;
        valides.push({ texte, rang: r * 10 + bi });
      }
    }
  }
  if (valides.length > 0) {
    const meilleur = Math.min(...valides.map((v) => v.rang));
    const groupe = valides.filter((v) => v.rang === meilleur);
    return groupe[h % groupe.length]!.texte;
  }
  // Prénom trop long pour le siège et « partout en France » : le département, sans Grenoble.
  if (lieuSiege(e)) return metaBesoinVilleV3({ ...e, ville: null });
  // Repli (prénom ou lieu hors normes) : texte complété à 140 et borné à 158 sans couper un mot.
  let t = `${tete} ${besoins[2]} ${fins[0]}`;
  const rallonge = " Un échange rapide suffit pour voir ce qui est possible dans votre entreprise.";
  if (t.length < META_BESOIN_MIN) t = `${t}${rallonge}`;
  if (t.length > META_BESOIN_MAX) {
    const coupe = t.slice(0, META_BESOIN_MAX - 1);
    const mot = coupe.lastIndexOf(" ");
    t = `${coupe.slice(0, mot > 0 ? mot : coupe.length).replace(/[\s,;:.\-–]+$/, "")}.`;
  }
  return t;
}
