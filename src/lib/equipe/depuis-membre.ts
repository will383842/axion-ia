/**
 * Adaptateur PUR : une ligne publique de `TeamMember` → fiche + contenu du gabarit `ProfilCollaborateur`.
 *
 * Confidentialité, appliquée ICI (et non à l'affichage) pour que ni la page ni le JSON-LD ne puissent
 * l'oublier :
 *  - prénom seul : `nomComplet` n'est jamais posé ;
 *  - photo réelle seulement avec `photoKind = "reelle"` ET consentement photo daté (sinon avatar) ;
 *  - LinkedIn seulement avec consentement LinkedIn daté et URL https ;
 *  - aucun e-mail : la ligne publique n'en porte pas.
 */
import { secteursSupplementaires } from "@/lib/equipe/secteurs-liens";
import { getRegionByDepartement, getVilleCore, isVilleIndexable } from "@/content/villes/core";
import { reponseFaqExemples } from "./exemples-concrets";
import { faqLocalisee, type LieuFaq } from "./faq-locale";
import { CATEGORIES } from "./categories";
import type {
  CleIcone,
  ContenuFiche,
  ContenuV2,
  EnteteSection,
  QuestionFiche,
  SectionFiche,
} from "./contenu";
import { MODELE_NEUTRE, remplirPrenom, type ModeleCategorie } from "./modeles-categorie";
import { accordPourPhoto, adressePhoto } from "./photo-adresse";
import { phraseLieu, villeAffichable } from "./presence";
import { normaliserMarque } from "./normaliser-marque";
import { faqClient } from "./faq-client";
import { secteurDansPhrase } from "./secteurs-phrase";
import { metaBesoinVilleV3, metaSeoV3, titreBesoinVilleV3, titreSeoV3 } from "./titre-meta-v3";
import { arriveeDepuis, roleCollaborateur } from "./depuis-arrivee";
import { nomDepartementSansArticle } from "./departements";
import {
  altPortrait,
  lieuApres,
  lieuApresAvecDepartement,
  reponseCourte,
  titreFiche,
} from "./reponse-courte";
import { jetonDeUrl } from "@/server/equipe/photo-variantes";
import { categorieAUnModele, categoriePublique } from "./depuis-membre-categorie";
import { estLieuPropre, estTextePropre, fichePublique } from "./regles";
import type { Accord, FicheCollaborateur, PhotoCollaborateur } from "./types";
import type { FicheComplete } from "./adaptateurs";

export type { EnteteSection };

/**
 * Champs propres à une fiche de membre, ajoutés par le lot R2c2 ; les autres (entetes, vousEtes,
 * pourQui, chiffresCles, presence) vivent désormais dans `ContenuFiche`.
 */
export interface ExtensionContenuR2c2 {
  /** Phrase de lieu si le lieu est connu. */
  presence: NonNullable<ContenuFiche["presence"]>;
  /** Clé d'icône de chaque ligne d'identité (même ordre que `identite`). */
  iconesIdentite?: ReadonlyArray<string>;
}

const TITRE_MAX = 60;

/** « {prénom}, {fonction} · Axion-IA.com », 60 caractères au plus (fonction tronquée au besoin). */
export function titreCollaborateur(prenom: string, fonction: string): string {
  const suffixe = " · Axion-IA.com";
  if (!fonction) return `${prenom}${suffixe}`;
  const entete = `${prenom}, `;
  const place = Math.max(0, TITRE_MAX - entete.length - suffixe.length);
  const f =
    fonction.length <= place ? fonction : `${fonction.slice(0, Math.max(0, place - 1)).trimEnd()}…`;
  return `${entete}${f}${suffixe}`;
}

const MARQUE = "Axion-IA.com";

/**
 * `<title>` d'une fiche v2 : le H1 (`titreFiche`) ; au-delà de 60 caractères, sans « Axion-IA.com »
 * (« {Prénom}, collaboratrice à {Ville} »). Titre absolu : la route n'ajoute aucun suffixe.
 */
export function titreFicheV2(f: Parameters<typeof titreFiche>[0]): string {
  const sansMarque = (t: string) => t.replace(` ${MARQUE}`, "");
  const simple = titreFiche(f);
  // Avec le département quand il tient (« … à Nantes, Loire-Atlantique »), jamais coupé au milieu d'un mot.
  const enrichi = (() => {
    const lieu = lieuApresAvecDepartement(f);
    const base = lieuApres(f);
    return lieu && base && lieu !== base ? simple.replace(base, lieu) : simple;
  })();
  for (const t of [enrichi, sansMarque(enrichi)]) if (t.length <= TITRE_MAX) return t;
  if (simple.length <= TITRE_MAX) return simple;
  return sansMarque(simple);
}

function nombreDeMots(t: string): number {
  return t.trim().split(/\s+/).filter(Boolean).length;
}

/** Les seuls champs lus en base pour une fiche publique (cf. `SELECT_PUBLIC`). */
export interface MembrePublic {
  slug: string;
  category: string;
  firstName: string;
  organizationName: string | null;
  jobTitle: string;
  headline: string | null;
  bioMd: string | null;
  skills: string[];
  languages: string[];
  categoryAnswers: unknown;
  questionnaireVersion: string | null;
  linkedinUrl: string | null;
  websiteUrl: string | null;
  citySlug: string | null;
  afficherVille: boolean;
  departmentCode: string | null;
  locationLabel: string | null;
  latitude: number | null;
  longitude: number | null;
  showOnMap: boolean;
  photoKind: string;
  photoUrl256: string | null;
  photoUrl1024: string | null;
  photoAlt: string | null;
  photoConsentAt: Date | null;
  linkedinConsentAt: Date | null;
  publishedAt: Date | null;
  updatedAt: Date;
  /** Plus forte ressemblance mesurée avec une autre page (DUP-1b) ; `null` = pas de mesure. */
  similariteMax?: number | null | undefined;
}

function estHttps(valeur: string | null): valeur is string {
  if (valeur === null) return false;
  try {
    const u = new URL(valeur.trim());
    // sameAs : uniquement un profil personnel linkedin.com/in/<identifiant> (jamais une page, société ou autre réseau).
    return (
      u.protocol === "https:" &&
      /^(?:[a-z]{2,3}\.|www\.)?linkedin\.com$/i.test(u.hostname) &&
      /^\/in\/[^/]+\/?$/.test(u.pathname)
    );
  } catch {
    return false;
  }
}

function premierParagraphe(md: string | null): string {
  const p =
    (md ?? "")
      .split(/\n{2,}/)[0]
      ?.replace(/\*\*/g, "")
      .trim() ?? "";
  return p.length > 450 ? `${p.slice(0, 447).trimEnd()}…` : p;
}

/** Sections propres à la catégorie : une section sans contenu n'est jamais produite. */
function sectionsDeCategorie(
  prenom: string,
  competences: ReadonlyArray<string>,
  modele: ModeleCategorie,
): SectionFiche[] {
  const sections: SectionFiche[] = [];
  for (const s of modele.sections) {
    if (s.exigeDonnees === "competences" && competences.length === 0) continue;
    sections.push({
      id: s.id,
      titre: remplirPrenom(s.titre, prenom),
      paragraphes: s.paragraphes.map((p) => remplirPrenom(p, prenom)),
      ...(s.lien ? { lien: s.lien } : {}),
      ...(s.exigeDonnees === "competences" ? { liste: competences } : {}),
    });
  }
  return sections;
}

/**
 * La ville publique d'un collaborateur. Un apporteur ne montre sa ville que s'il l'a choisi
 * (`afficherVille`) ; sinon, ou si la ville n'est pas reconnue, on lit son département.
 * Jamais de « (NN) » dans le libellé.
 */
export function villePublique(
  m: Pick<MembrePublic, "afficherVille" | "citySlug" | "locationLabel" | "category"> &
    Partial<Pick<MembrePublic, "departmentCode">>,
): string | null {
  const apporteur = m.category === "apporteur";
  if (apporteur && !m.afficherVille) return null;
  const nom = m.citySlug ? getVilleCore(m.citySlug)?.nameFr : undefined;
  if (nom) return nom;
  const brut = m.locationLabel ?? "";
  const libelle = brut.replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (libelle === "") return null;
  // Commune de moins de 5 000 habitants (`CommuneGeo`, sans `citySlug`) : sa ville s'affiche quand la personne
  // l'a choisi. Un libellé qui n'est que le NOM du département n'est pas une ville.
  if (apporteur) {
    // Seul un libellé résolu (« Commune (NN) », département de la fiche) est une ville : une saisie libre
    // (« 12 rue des Lilas ») n'est jamais publiée.
    const code = /\(([0-9AB]{2,3})\)\s*$/i.exec(brut)?.[1];
    if (!code || code !== (m.departmentCode ?? null)) return null;
    const dep = nomDepartementSansArticle(m.departmentCode ?? null);
    const norm = (t: string) =>
      t
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
    return dep && norm(dep) === norm(libelle) ? null : libelle;
  }
  return libelle;
}

/**
 * Collaborateur du réseau : adresse lisible (portrait 4:5, 1024 × 1280) et variantes. Les autres catégories,
 * ou un jeton illisible, gardent l'ancien chemin (`/api/equipe/photo/…`, carré).
 */
function photoAdressee(m: MembrePublic, avecLogo: boolean): Partial<PhotoCollaborateur> {
  if (m.category !== "apporteur") return {};
  const jeton = jetonDeUrl(m.photoUrl1024);
  if (!jeton) return {};
  const e = { slug: m.slug, accord: accordPourPhoto(m.categoryAnswers), jeton };
  const srcset = (f: "webp" | "avif") =>
    `${adressePhoto(e, 640, f, avecLogo)} 640w, ${adressePhoto(e, 1024, f, avecLogo)} 1024w`;
  return {
    src: adressePhoto(e, 1024, "webp", avecLogo),
    hauteur: 1280,
    variantes: {
      webp: srcset("webp"),
      avif: srcset("avif"),
      carre256: adressePhoto(e, 256, "webp", avecLogo),
      carre256Avif: adressePhoto(e, 256, "avif", avecLogo),
    },
  };
}

function objet(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

/** Accord de la personne : `commun.presenteeComme` « collaboratrice » → f, « collaborateur » → m, sinon n. */
export function accordDe(m: Pick<MembrePublic, "categoryAnswers">): Accord {
  const p = objet(objet(m.categoryAnswers)["commun"])["presenteeComme"];
  return p === "collaboratrice" ? "f" : p === "collaborateur" ? "m" : "n";
}

export interface OptionsFiche {
  /** Textes en vigueur par identifiant de QUESTION (`lireTextesEnVigueur`, TXT-1). */
  textes?: Readonly<Record<string, string>>;
  /** Contresignature du contrat par Axion-IA.com (`ApporteurReseau.signeParSocieteAt`) ; absente = aucune mention. */
  arriveeLe?: Date;
  /** Information de la personne promise (`promesseInformation`) ; absente = rien promis dans la FAQ. */
  promesse?: boolean;
  /** État de l'interrupteur `equipe.logo_photo`, lu une fois côté serveur ; absent = éteint (adresse d'avant). */
  logoPhoto?: boolean;
}

/** Les réponses v2 : texte en vigueur, sinon réponse brute ; chaque texte passe la règle de la fiche publique. */
function contenuV2(m: MembrePublic, ville: string, options: OptionsFiche): ContenuV2 {
  const arrivee = arriveeDepuis(options.arriveeLe);
  const brutes = objet(objet(m.categoryAnswers)["categorie"]);
  const textes = options.textes ?? {};
  const ficheDeGrenoble = /grenobl/i.test(ville) && estLieuPropre(ville);
  const propre = (t: string): boolean => (ficheDeGrenoble ? estLieuPropre(t) : estTextePropre(t));
  const brut = (id: string): string => {
    const v = brutes[id];
    return typeof v === "string" ? v.trim() : "";
  };
  const colonne = (id: string): string =>
    id === "intitule"
      ? m.jobTitle.trim()
      : id === "presentation"
        ? (m.bioMd ?? "").trim()
        : brut(id);
  /** Texte d'une question améliorable ou modifiable : en vigueur d'abord, sinon réponse brute. */
  const texte = (id: string): string | undefined => {
    const t = (textes[id] ?? "").trim() || colonne(id);
    return t !== "" && propre(t) ? t : undefined;
  };
  /** Réponse lue TOUJOURS brute (périodes, `terrain_*`). */
  const propreBrut = (id: string): string | undefined => {
    const t = brut(id);
    return t !== "" && propre(t) ? t : undefined;
  };

  const etapes: ContenuV2["etapes"] = [];
  for (let n = 1; n <= 4; n++) {
    const periode = propreBrut(`etape_${n}_periode`);
    const t = texte(`etape_${n}_texte`);
    if (!periode || !t) continue;
    const annee = /\d{4}/.exec(periode)?.[0];
    etapes.push({ periode, texte: t, ...(annee ? { annee: Number(annee) } : {}) });
  }
  const secteurs: ContenuV2["secteurs"] = [];
  for (let n = 1; n <= 5; n++) {
    const nom = texte(`secteur_${n}_nom`);
    const phrase = n <= 3 ? texte(`secteur_${n}_phrase`) : undefined;
    if (nom) secteurs.push({ nom, phrase: phrase ?? "" });
  }
  const autresSecteurs = secteursSupplementaires(
    brut("secteurs_choix"),
    brut("secteur_autre"),
    secteurs.map((x) => x.nom),
  ).filter(propre);
  const citations = ["terrain_phrase", "terrain_temps_perdu", "terrain_comprendre"]
    .map(propreBrut)
    .filter((t): t is string => t !== undefined);
  const langues = m.languages.map((l) => l.trim()).filter((l) => l !== "" && propre(l));

  const region = m.departmentCode ? getRegionByDepartement(m.departmentCode) : undefined;
  const villeIndexee =
    m.citySlug && villePublique(m) && isVilleIndexable(m.citySlug) && region
      ? { slug: m.citySlug, regionSlug: region.slug }
      : null;

  const champs: Array<[string, string | undefined]> = [
    ["intitule", texte("intitule")],
    ["presentation", texte("presentation")],
    ["reseaux", texte("reseaux")],
    ["cheminIa", texte("chemin_ia")],
    ["pourquoiAxion", texte("pourquoi_axion")],
    ["zone", texte("zone")],
    ["regionAime", texte("region_aime")],
  ];
  return {
    ...Object.fromEntries(champs.filter(([, v]) => v !== undefined)),
    langues,
    etapes,
    secteurs,
    ...(autresSecteurs.length > 0 ? { autresSecteurs } : {}),
    citations,
    ...(arrivee ? { arrivee } : {}),
    ...(region ? { regionNom: region.nameFr, regionSlug: region.slug } : {}),
    villeIndexee,
  };
}

/** Fin de phrase : un point est ajouté seulement si la réponse n'en porte pas déjà un. */
function avecPoint(t: string): string {
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

const MOTS_MAX_FAQ_SECTEURS = 80;

function motsDe(t: string): number {
  return t.trim() === "" ? 0 : t.trim().split(/\s+/).length;
}

/**
 * Réponse « Quels secteurs … connaît-elle ? » : une ligne par secteur (« La santé : … » quand le secteur
 * est de la liste, sinon le nom tel qu'enregistré), puis la phrase qui dit que ce sont des exemples.
 * Au-delà de 80 mots, les phrases de la personne sont coupées après la 3e ligne (les noms restent).
 */
function reponseSecteurs(v2: ContenuV2): string {
  const fin = "Ce sont des exemples. Axion-IA.com accompagne tous les secteurs.";
  const supplementaires =
    v2.autresSecteurs && v2.autresSecteurs.length > 0
      ? [avecPoint(`Et aussi : ${v2.autresSecteurs.join(", ")}`)]
      : [];
  const ligne = (s: { nom: string; phrase: string }, avecPhrase: boolean): string => {
    const forme = secteurDansPhrase(s.nom);
    const tete = forme ? `${forme.charAt(0).toLocaleUpperCase("fr")}${forme.slice(1)}` : s.nom;
    return avecPhrase ? avecPoint(`${tete} : ${s.phrase}`) : avecPoint(tete);
  };
  const compose = (coupeApres: number): string =>
    [...v2.secteurs.map((s, i) => ligne(s, i < coupeApres)), ...supplementaires, fin].join(" ");
  for (let n = v2.secteurs.length; n >= 3; n--) {
    const t = compose(n);
    if (motsDe(t) <= MOTS_MAX_FAQ_SECTEURS) return t;
  }
  return compose(Math.min(3, v2.secteurs.length));
}

/**
 * FAQ d'une fiche v2 : 4 questions, dont 3 répondues par la personne (réponses de `contenu.v2`) ;
 * une question sans réponse est retirée. La 4e (« Comment joindre ») est un texte commun.
 * Accord « n » : le prénom remplace le pronom (jamais d'accord deviné).
 */
export function faqV2(
  prenom: string,
  accord: Accord,
  v2: ContenuV2,
  slug?: string,
  lieu?: LieuFaq,
): QuestionFiche[] {
  const pronom = accord === "f" ? "elle" : accord === "m" ? "il" : null;
  const venu = accord === "f" ? "venue" : "venu";
  const faq: QuestionFiche[] = [];
  if (v2.pourquoiAxion) {
    faq.push({
      id: "faq-pourquoi-axion",
      question: pronom
        ? `Pourquoi ${prenom} a-t-${pronom} choisi de travailler avec Axion-IA.com ?`
        : `Pourquoi ${prenom} a choisi de travailler avec Axion-IA.com ?`,
      answer: v2.pourquoiAxion,
      origine: "personne",
    });
  }
  if (v2.cheminIa) {
    faq.push({
      id: "faq-chemin-ia",
      question: pronom
        ? `Comment ${prenom} est-${pronom} ${venu} à l'IA ?`
        : `Quel est le chemin de ${prenom} vers l'IA ?`,
      answer: v2.cheminIa,
      origine: "personne",
    });
  }
  if (v2.secteurs.length > 0) {
    faq.push({
      id: "faq-secteurs",
      question: pronom
        ? `Quels secteurs ${prenom} connaît-${pronom} ?`
        : `Quels sont les secteurs que connaît ${prenom} ?`,
      answer: reponseSecteurs(v2),
      origine: "personne",
    });
  }
  if (slug) {
    faq.push({
      id: "faq-exemples",
      question: `Que peut changer concrètement Axion-IA.com dans mon entreprise avec ${prenom} ?`,
      answer: reponseFaqExemples(slug),
      origine: "commun",
    });
    if (lieu) faq.push(...faqLocalisee(prenom, slug, lieu));
  }
  faq.push({
    id: "faq-joindre",
    question: `Comment joindre ${prenom} ?`,
    answer: `Écrivez à ${prenom} depuis cette page : votre message arrive aussi chez Axion-IA.com, qui vous répond.`,
    origine: "commun",
  });
  return faq;
}

export function ficheDepuisMembre(m: MembrePublic, options: OptionsFiche = {}): FicheComplete {
  const v2 = m.category === "apporteur" && m.questionnaireVersion === "v2";
  const photoOk =
    m.photoKind === "reelle" &&
    m.photoConsentAt !== null &&
    (m.photoUrl1024 ?? "").trim() !== "" &&
    (m.photoUrl256 ?? "").trim() !== "";
  // W4 : jamais le LinkedIn d'un collaborateur du réseau (ni lien visible, ni sameAs), quel que soit le consentement enregistré.
  const linkedinOk =
    m.category !== "apporteur" && m.linkedinConsentAt !== null && estHttps(m.linkedinUrl);
  const ville = villePublique(m) ?? "";
  const arrivee = arriveeDepuis(options.arriveeLe);
  const reponse = (m.headline ?? "").trim() || premierParagraphe(m.bioMd);

  const fiche: FicheCollaborateur = {
    slug: m.slug,
    categorie: categoriePublique(m.category),
    prenom: m.firstName,
    estDirigeantPrincipal: false,
    // Le choix vaut quel que soit le questionnaire ; sans réponse, `accordDe` rend « n ».
    accord: m.category === "apporteur" ? accordDe(m) : "n",
    // Un collaborateur (« apporteur ») n'a JAMAIS d'intitulé libre en public : on dit « collaboratrice /
    // collaborateur d'Axion-IA.com » (`libelleRole`, `jobTitleV2`), jamais ce que la personne a saisi.
    fonction:
      m.category === "apporteur" ? "" : m.jobTitle ? normaliserMarque(m.jobTitle) : m.jobTitle,
    reponseQui: reponse,
    afficherSurCarte: m.showOnMap,
    ...(ville ? { ville } : {}),
    ...(m.departmentCode ? { departement: m.departmentCode } : {}),
    ...(photoOk
      ? {
          photo: {
            src: m.photoUrl1024 as string,
            largeur: 1024,
            hauteur: 1024,
            alt: (m.photoAlt ?? "").trim() || `Portrait de ${m.firstName}`,
            consentementLe: (m.photoConsentAt as Date).toISOString(),
            ...photoAdressee(m, options.logoPhoto === true),
          },
        }
      : {}),
  };

  // Tout texte du contenu passe par le même filtre que la fiche publique (formulations interdites,
  // fragments de nom de famille) : jamais une valeur brute de la base.
  const pubBase = fichePublique(fiche);
  const villePropre = villeAffichable(pubBase?.ville) ?? "";
  const v2Contenu = v2 ? contenuV2(m, villePropre, options) : undefined;
  // GAB-2 : la réponse courte et le titre sont assemblés UNE fois, ici ; `photo.alt` est « Portrait de … »
  // (jamais `photoAlt`) ; la fiche publique, la méta description et le JSON-LD héritent de cette phrase.
  let pub = pubBase;
  if (v2Contenu && pubBase) {
    fiche.reponseQui = reponseCourte(pubBase, v2Contenu);
    if (fiche.photo) fiche.photo = { ...fiche.photo, alt: altPortrait(pubBase) };
    pub = fichePublique(fiche);
  }
  const fonctionPropre = normaliserMarque(pub?.fonction ?? "");
  const reponsePropre = pub?.reponseQui ?? "";
  const propre = (t: string): boolean => estTextePropre(t);

  const identite: Array<{ terme: string; valeur: string; icone?: CleIcone }> = [];
  const iconesIdentite: string[] = [];
  const ligne = (terme: string, valeur: string, icone: CleIcone) => {
    identite.push({ terme, valeur, icone });
    iconesIdentite.push(icone);
  };
  if (fonctionPropre) ligne("Fonction", fonctionPropre, "fonction");
  if (villePropre) ligne("Lieu", villePropre, "lieu");
  const langues = m.languages.map((l) => l.trim()).filter((l) => l !== "" && propre(l));
  if (langues.length > 0) ligne("Langues", langues.join(", "), "langues");
  const competences = m.skills.map((s) => s.trim()).filter((c) => c !== "" && propre(c));
  if (competences.length > 0) ligne("Compétences", competences.join(", "), "competences");

  // F2 : un type créé en console n'a pas de modèle du code → modèle neutre (jamais « partenaire »).
  const modele = categorieAUnModele(m.category)
    ? CATEGORIES[fiche.categorie].modele
    : MODELE_NEUTRE;
  const prenomPublic = pub?.nom ?? m.firstName.trim();
  const sectionsCategorie = sectionsDeCategorie(prenomPublic, competences, modele);
  // Réponses propres à la personne d'abord (aucune à ce jour), puis les réponses modèles.
  const faqPersonne: ContenuFiche["faq"] = [];
  // La direction n'a pas de FAQ modèle : la question d'exemples n'y est pas ajoutée.
  const faqExemples =
    m.category === "direction"
      ? []
      : [
          {
            id: "exemples",
            question: `Que peut changer concrètement Axion-IA.com dans mon entreprise avec ${prenomPublic} ?`,
            answer: reponseFaqExemples(m.slug),
          },
        ];
  const regionFaq = m.departmentCode ? getRegionByDepartement(m.departmentCode) : undefined;
  const faqModele: ContenuFiche["faq"] = [...faqExemples, ...modele.faq].map((q) => ({
    id: `modele-${q.id}`,
    question: remplirPrenom(q.question, prenomPublic),
    answer: remplirPrenom(q.answer, prenomPublic),
  }));

  // En-têtes en question : une réponse de la fiche (25 à 80 mots) sous « en bref », jamais une
  // réponse de registre identique d'une fiche à l'autre ; ailleurs, la réponse du registre (30 mots
  // au plus). Sans réponse : H2 seul.
  const entetes: Record<string, EnteteSection> = {
    "en-bref": {
      surTitre: "En bref",
      question: `Qui est ${prenomPublic}, en bref ?`,
      ...(reponsePropre && nombreDeMots(reponsePropre) >= 25 && nombreDeMots(reponsePropre) <= 80
        ? { reponse: reponsePropre }
        : {}),
    },
  };
  for (const s of modele.sections) {
    if (!s.question) continue;
    if (s.exigeDonnees === "competences" && competences.length === 0) continue;
    entetes[s.id] = {
      surTitre: s.surTitre ?? "",
      question: remplirPrenom(s.question, prenomPublic),
      ...(s.reponse ? { reponse: remplirPrenom(s.reponse, prenomPublic) } : {}),
    };
  }

  // Chiffres clés : seulement des champs réellement remplis et autorisés par la catégorie ; moins
  // de deux chiffres : aucun bloc.
  const chiffres: Array<{ valeur: string; libelle: string }> = [];
  if ((modele.chiffresAutorises ?? []).includes("langues") && langues.length >= 2) {
    chiffres.push({ valeur: String(langues.length), libelle: "langues de travail" });
  }

  const lieu = phraseLieu(prenomPublic, { ville: villePropre, departement: pub?.departement });
  const extension: Pick<ContenuFiche, "entetes" | "vousEtes" | "pourQui" | "chiffresCles"> &
    ExtensionContenuR2c2 = {
    entetes,
    ...(modele.vousEtes.length > 0
      ? {
          vousEtes: modele.vousEtes.slice(0, 3).map((c) => ({
            ...c,
            titre: remplirPrenom(c.titre, prenomPublic),
            cout: remplirPrenom(c.cout, prenomPublic),
            action: remplirPrenom(c.action, prenomPublic),
            gain: remplirPrenom(c.gain, prenomPublic),
          })),
        }
      : {}),
    presence: {
      surTitre: "Partout en France",
      question: remplirPrenom(modele.presence.question, prenomPublic),
      reponse: remplirPrenom(modele.presence.reponse, prenomPublic),
      ...(lieu ? { phraseLieu: lieu } : {}),
    },
    ...(modele.pourQui
      ? {
          pourQui: {
            ...modele.pourQui,
            question: remplirPrenom(modele.pourQui.question, prenomPublic),
          },
        }
      : {}),
    ...(chiffres.length >= 2 ? { chiffresCles: chiffres } : {}),
    iconesIdentite,
  };

  const contenu: ContenuFiche & ExtensionContenuR2c2 = {
    ...extension,
    ...(v2Contenu ? { v2: v2Contenu } : {}),
    // P0-2 (G2) : titre et méta d'une fiche publique viennent de `titre-meta-v3` (une seule source, lue
    // aussi par le contrôle seo-local via le dossier d'examen).
    titreSeo: normaliserMarque(
      pub
        ? m.category === "apporteur"
          ? titreBesoinVilleV3({ ...pub, fonction: "" })
          : titreSeoV3(pub)
        : titreCollaborateur(m.firstName.trim(), fonctionPropre),
    ),
    metaDescription: normaliserMarque(
      (pub
        ? m.category === "apporteur"
          ? metaBesoinVilleV3({
              ...pub,
              fonction: "",
              ...(arrivee
                ? {
                    // Minuscule sur la seule initiale : « Axion-IA.com » garde sa casse.
                    depuis: `${roleCollaborateur(pub.accord).charAt(0).toLowerCase()}${roleCollaborateur(pub.accord).slice(1)} depuis ${arrivee.moisAnnee}`,
                  }
                : {}),
            })
          : metaSeoV3(pub)
        : "") ||
        reponsePropre ||
        (fonctionPropre
          ? `${m.firstName}, ${fonctionPropre} chez Axion-IA.com.`
          : `${m.firstName}, de l'équipe Axion-IA.com.`),
    ),
    sousTitre:
      m.category === "apporteur" && pub
        ? arrivee
          ? `Dans l'équipe depuis ${arrivee.moisAnnee}`
          : ""
        : fonctionPropre,
    dateMiseAJour: m.updatedAt.toISOString(),
    publishedAt: m.publishedAt ? m.publishedAt.toISOString() : null,
    pastilles: competences.slice(0, 4),
    identite,
    ...(competences.length > 0 ? { competences } : {}),
    ...(sectionsCategorie.length > 0 ? { sectionsCategorie } : {}),
    faq: (() => {
      const base = v2Contenu
        ? faqV2(prenomPublic, fiche.accord, v2Contenu, m.slug, {
            ...(villePropre ? { ville: villePropre } : {}),
            ...(regionFaq ? { region: regionFaq } : {}),
          })
        : [...faqPersonne, ...faqModele];
      // Les questions d'un dirigeant (besoin + ville), pour un collaborateur seulement ; « Comment joindre » reste en dernier.
      if (m.category !== "apporteur") return base;
      const client = faqClient(
        prenomPublic,
        fiche.accord,
        {
          ...(villePropre ? { ville: villePropre } : {}),
          departement: pub?.departement,
        },
        options.promesse === true,
      );
      // Une seule question par intention : avec une ville, la FAQ localisée pose déjà « Qui peut m'aider… à
      // {ville} ? » (contact + comment démarrer) ; on ne répète ni « Qui contacter » ni « Comment automatiser ».
      // Test sur la ville et non sur l'id : la FAQ localisée n'affiche jamais Grenoble, et la fiche ne doit pas
      // la faire revenir par la FAQ client.
      const clientRetenu = villePropre
        ? client.filter((q) => q.id !== "faq-client-contact" && q.id !== "faq-client-automatiser")
        : client;
      const joindre = base.filter((q) => q.id === "faq-joindre");
      return [...base.filter((q) => q.id !== "faq-joindre"), ...clientRetenu, ...joindre];
    })(),
    appelFinal: {
      titre: "Parlons de votre projet",
      texte:
        "Décrivez votre besoin : l'équipe Axion-IA.com vous répond et organise la suite avec vous.",
      bouton: "Réserver un appel",
      boutonSecondaire: "Nous écrire",
      ...(modele.actions.length > 0 ? { actions: modele.actions } : {}),
    },
    liens: linkedinOk ? { linkedin: (m.linkedinUrl as string).trim() } : {},
  };
  return { fiche, contenu };
}
