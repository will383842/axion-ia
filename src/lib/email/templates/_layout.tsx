// Layout commun à TOUS les templates e-mail.
//
// Refonte 2026-08-31 — alignement sur le « Référentiel e-mail AXION IA v1.0 ».
// Modifier CE fichier modernise les 44 templates d'un coup.
//
// ┌──────────────────────────────────────────────────────────────────────────┐
// │ CE QUI A CHANGÉ, ET POURQUOI                                             │
// └──────────────────────────────────────────────────────────────────────────┘
//
// 1. 🔑 LA FAMILLE EST DÉSORMAIS OBLIGATOIRE ET EXPLICITE.
//
//    Le référentiel §2 ouvre par : « C'est la section la plus importante du
//    document. La quasi-totalité des erreurs graves vient de la confusion entre
//    ces familles. » Chaque famille a un régime juridique, un flux d'envoi et
//    des règles de contenu DIFFÉRENTS :
//
//      A — sécurité / contrat  : lien magique, facture, reçu, export RGPD.
//          Aucune promotion, aucun partage, aucun réseau social, 2 liens max.
//          Sa sobriété est une FONCTION DE SÉCURITÉ : c'est le message que le
//          hameçonnage imite le plus, et on apprend aux gens qu'un vrai e-mail
//          de sécurité est sobre. Un bandeau social dedans détruit ce repère.
//      B — cycle de vie        : bienvenue, confirmation, livraison, devis.
//          Promotion ≤ 20 %, sous l'action principale. Partage autorisé. 8 liens.
//      C — notification        : rappel, digest, alerte. Pas de partage.
//      D — marketing           : désabonnement obligatoire, 10 liens.
//
//    `famille` est une prop REQUISE, sans défaut. Un défaut la rendrait
//    silencieuse — or c'est exactement la confusion que le référentiel désigne
//    comme la cause des erreurs graves. Le compilateur force chaque gabarit à
//    la déclarer, et `familles-email.spec.tsx` vérifie ce que chacune rend.
//
// 2. 🔑 LARGEUR 1000 px → 600 px (arbitrage Will, 2026-08-31).
//
//    Le wrapper était passé à `maxWidth: 1000px`. C'est au-delà de ce que les
//    clients lourds savent rendre : Outlook desktop (moteur Word) et les volets
//    de lecture compriment ou coupent. Référentiel §8 : 600 px, une colonne.
//
// 3. 🔑 LE CTA EST DOUBLÉ D'UN LIEN EN TEXTE BRUT.
//
//    Référentiel §3.8. Beaucoup d'environnements professionnels réécrivent ou
//    cassent les boutons (passerelles de réécriture d'URL, Outlook en mode
//    texte). Le bouton seul est un point de rupture unique ; le lien recopié
//    dessous en fait un point de rupture nul. C'est fait ICI, une fois, pour
//    tous les gabarits — chacun n'a plus à y penser. Exception explicite quand
//    l'URL est elle-même un secret : voir `ctaSecret`.
//
// 4. 🔑 LA SOUPAPE DE RÉPONSE (familles B et C).
//
//    Référentiel §4.3. Une ligne : « Une question ? Répondez à cet e-mail. »
//    Ce qu'elle produit, dans l'ordre : elle évite qu'un destinataire bloqué
//    clique « signaler comme spam » faute d'issue ; elle signale aux
//    fournisseurs que le domaine attend de vraies réponses (bénéfice DIRECT de
//    délivrabilité) ; elle génère des conversations à coût nul.
//    ⛔ JAMAIS en famille A — un e-mail de sécurité a un lien et zéro distraction.
//
// 5. 🔑 LE PRÉ-EN-TÊTE NE PEUT PLUS RÉPÉTER LE TITRE.
//
//    24 des 44 gabarits passaient `preview={t.title}`. Le pré-en-tête est le
//    2ᵉ élément d'accroche après l'objet (§3.5) : le répéter revient à n'en
//    avoir aucun. `assertPreEnTeteDistinct` le refuse hors production.
//
// ┌──────────────────────────────────────────────────────────────────────────┐
// │ CE QUI EST CONSERVÉ                                                      │
// └──────────────────────────────────────────────────────────────────────────┘
// Bouton bulletproof Outlook (<Button> React Email), `color-scheme: light dark`
// + bloc dark-mode, texte alternatif sur chaque image, `List-Unsubscribe`
// (posé par `client.ts`), lockup Qualiopi conditionné au drapeau de
// certification, note d'avis réelle lue en base.

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import { AsyncLocalStorage } from "node:async_hooks";
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import type { ReviewStats } from "../review-stats";
import { AGGREGATE_MIN_COUNT } from "@/lib/reviews/config";
// SSOT du pied de page légal — module PUR, valeurs figées au Kbis. Remplace les
// `process.env.COMPANY_*` dont le repli était la chaîne vide (donc un e-mail
// sans adresse ni SIREN, en silence). Voir l'en-tête de `legal-footer.ts`.
import { EMAIL_LEGAL, EMAIL_SIGNATURE } from "../legal-footer";
// Module PUR (jetons du châssis 2027) : aucun cycle.
import { POLICE_TEXTE } from "../v2027/jetons";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { SLOGAN_AXION_COURT, SLOGAN_AXION_COURT_EN } from "@/lib/marque/slogan";

/**
 * Stats avis injectées par `renderEmailTemplate` juste avant le rendu (valeurs
 * réelles depuis la DB). Défaut neutre = pas d'avis (build/stub) → le bandeau
 * masque la ligne avis.
 *
 * Volontairement un porteur au niveau module et NON un React Context :
 * `createContext` est une API Client-only, interdite dans un module importé
 * côté serveur (RSC) → cassait le build. Sûr contre les rendus concurrents :
 * `renderEmailTemplate` fait `setReviewStats(...)` puis `render(element)`, et le
 * parcours React (`renderToStaticMarkup`) est SYNCHRONE — il lit la valeur avant
 * que la boucle d'événements ne rende la main, donc aucune interleave possible.
 */
let CURRENT_REVIEW_STATS: ReviewStats = { count: 0, avg: 0 };
export function setReviewStats(stats: ReviewStats): void {
  CURRENT_REVIEW_STATS = stats;
}
/** Les mêmes stats, lues par le châssis alternatif (lot E0, `v2027/`). */
export const lireReviewStats = (): ReviewStats => CURRENT_REVIEW_STATS;

/**
 * Données PROPRES À UN RENDU — le lien « Ne plus recevoir de sollicitations commerciales »
 * du destinataire courant (audit e-mails 2026-09-02, lot 1b).
 *
 * 🔴 2026-10-09 (relecture sécurité, a1) : ce lien vivait dans une variable de MODULE posée
 * par `renderEmailTemplate` avant plusieurs `await` (statistiques d'avis, rendu HTML, rendu
 * texte). Le worker rend deux e-mails à la fois (`concurrency: 2`) : l'e-mail de A pouvait
 * partir avec le lien de B, dont le jeton porte l'ADRESSE en clair (base64url) — fuite de
 * l'adresse, et opposition possible au nom de B. Désormais un `AsyncLocalStorage` : chaque
 * rendu porte SES données (`avecDonneesRendu`, posé par `renderEmailTemplate` autour des deux
 * `render`), lues ici par `getStore()` — le contexte asynchrone suit chaque rendu à travers
 * ses `await`, aucun rendu ne voit celui d'un autre. Pas un React Context : `createContext`
 * est interdit dans le graphe RSC (cf. `CURRENT_REVIEW_STATS` ci-dessus — build cassé).
 * ⛔ Ne jamais remettre une donnée propre au destinataire dans une variable de module.
 * Hors rendu (aperçus, tests de gabarit seul) : aucun lien.
 */
export interface DonneesRenduEmail {
  readonly oppositionHref: string | null;
  /**
   * « Ouvrir mon espace » sous un e-mail adressé à un APPORTEUR (décision de Will, 2026-10-09) :
   * son lien personnel (`payload.lienEspace`, posé par `envoyer()` des apporteurs). Il porte le
   * jeton : jamais recopié en clair, et jamais dans une variable de module (même raison que
   * le lien d'opposition).
   */
  readonly lienEspace: string | null;
  /**
   * « Lien perdu ? » dans le pied (2026-11-25) : vrai seulement pour un e-mail adressé à un
   * APPORTEUR dont l'espace est ouvert (gabarit `apporteur-*` qui porte son `lienEspace`).
   * Absent = faux : les aperçus et les tests de gabarit seul n'ont pas la ligne.
   */
  readonly espaceApporteur?: boolean;
  /**
   * Habillage COMMUN de la famille apporteur (2026-12) : salutation seule sur sa ligne,
   * signature unique (bloc court), mention « Ce lien vous est personnel… » sous chaque bouton à
   * lien personnel. Posé par `renderEmailTemplate` d'après `habillageApporteur()` — le gabarit
   * n'a rien à passer. Absent = faux : aperçus de gabarit seul et tests directs inchangés.
   */
  readonly habillageApporteur?: boolean;
  /**
   * Reconstitution d'une invitation partie AVANT l'ajout de la signature (`payload.sansSignature`,
   * `reconstitution-invitation.ts`) : l'aperçu doit montrer ce qui est réellement parti.
   */
  readonly sansSignature?: boolean;
  /** Châssis 2027 (lot E0), posé par `renderEmailTemplate` seulement si l'interrupteur ou l'aperçu l'allume. */
  readonly chassisAlternatif?: (props: EmailLayoutProps) => ReactElement;
}

/** Mention posée sous chaque bouton dont le lien est personnel (famille apporteur). */
export const MENTION_LIEN_PERSONNEL = "Ce lien vous est personnel : ne le transférez pas.";

const RE_SALUTATION = /^\s*((?:Bonjour|Hello)(?:\s[^,\n]{1,70})?,)(?:\s+|$)/;

function majusculeInitiale(s: string): string {
  const [premier = "", ...reste] = Array.from(s);
  return premier.toUpperCase() + reste.join("");
}

/**
 * Sépare « Bonjour Prénom, » du reste de la PREMIÈRE phrase du corps : la salutation devient son
 * propre paragraphe, et la phrase qui suivait garde une majuscule (« Merci… », « Votre… »).
 * Rend null si le premier contenu du corps n'est pas une salutation (rien n'est alors modifié).
 * Parcourt les enfants en profondeur jusqu'au premier texte, sans rien lire au-delà.
 */
export function extraireSalutation(node: ReactNode): { salut: string; reste: ReactNode[] } | null {
  const enfants = Children.toArray(node);
  const i = enfants.findIndex((e) => !(typeof e === "string" && e.trim() === ""));
  if (i === -1) return null;
  const premier = enfants[i];
  if (typeof premier === "string" || typeof premier === "number") {
    let j = i;
    let tete = "";
    while (
      j < enfants.length &&
      (typeof enfants[j] === "string" || typeof enfants[j] === "number")
    ) {
      tete += String(enfants[j]);
      j += 1;
    }
    const m = RE_SALUTATION.exec(tete);
    if (!m || !m[1]) return null;
    const suite = majusculeInitiale(tete.slice(m[0].length));
    const reste: ReactNode[] = [...enfants.slice(0, i)];
    if (suite !== "") reste.push(suite);
    else if (isValidElement(enfants[j]) && (enfants[j] as ReactElement).type === "br") j += 1;
    reste.push(...enfants.slice(j));
    return { salut: m[1], reste };
  }
  if (isValidElement(premier)) {
    const el = premier as ReactElement<{ children?: ReactNode }>;
    if (el.props.children === undefined) return null;
    const r = extraireSalutation(el.props.children);
    if (!r) return null;
    const vide = r.reste.every((e) => typeof e === "string" && e.trim() === "");
    const nouveau = vide ? [] : [cloneElement(el, undefined, ...r.reste)];
    return { salut: r.salut, reste: [...enfants.slice(0, i), ...nouveau, ...enfants.slice(i + 1)] };
  }
  return null;
}

const RENDU_EN_COURS = new AsyncLocalStorage<DonneesRenduEmail>();
export function avecDonneesRendu<T>(
  donnees: DonneesRenduEmail,
  rendu: () => Promise<T>,
): Promise<T> {
  return RENDU_EN_COURS.run(donnees, rendu);
}

const BRAND = "Axion-IA.com";
export const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
/** La page publique « Retrouver mon espace » des apporteurs (aucun jeton dans cette adresse). */
export const URL_RETROUVER_ESPACE_APPORTEUR = `${BASE_URL}/apporteur/dossier/retrouver`;
const LOGO_PILL = `${BASE_URL}/email/axion-ia-logo-pill.png`;
const CONTACT_EMAIL = EMAIL_LEGAL.contactEmail;

/**
 * Réseaux sociaux du pied de page.
 *
 * Liens TEXTE et non icônes-images : bulletproof (beaucoup de lecteurs
 * professionnels bloquent les images par défaut), accessibles, et le libellé
 * porte le nom — une icône muette ne dit pas QUI.
 *
 * ⛔ Rendus UNIQUEMENT en familles B et D — et, dans ces deux familles, un
 * gabarit peut encore les retirer par `sansReseauxSociaux`. Référentiel §5.2 ⑤ :
 * les liens sociaux valent pour la crédibilité, pas pour l'acquisition (0,1 à
 * 0,4 % de clic) — ils ne méritent pas de faire sauter le budget de liens, et
 * ils sont proscrits en familles A et C.
 */
const SOCIALS = {
  /**
   * Source unique : `COORDONNEES_PUBLIQUES.linkedinEntreprise` (module pur, pas
   * de `@/env` dans le worker), la même que `CONTACT_PUBLIC.linkedinEntreprise`
   * des données structurées. `COMPANY_LINKEDIN` reste une SURCHARGE d'exploitation
   * (variable préexistante) ; absente, c'est la constante qui fait foi.
   */
  linkedinCompany: process.env.COMPANY_LINKEDIN || COORDONNEES_PUBLIQUES.linkedinEntreprise,
  facebookCompany: "https://www.facebook.com/axioniacom",
  /**
   * §5.3 : « Faible impact B2B France, mais gratuit et cohérent. » Manquait.
   */
  x: "https://x.com/AxionIAFrance",
  /**
   * LinkedIn PERSONNEL — §5.3 le veut « oui, en priorité » : « pour une société
   * jeune fondée par une personne identifiable, le profil personnel génère 5 à 10
   * fois plus d'engagement que la page entreprise. Les gens suivent des
   * personnes. » Il vit désormais AUSSI dans le bloc signature (§6.1), qui est
   * l'emplacement que le référentiel lui assigne.
   */
  linkedinWilliams: EMAIL_SIGNATURE.linkedin,
} as const;

/*
 * 🔴 Le profil FACEBOOK PERSONNEL a été RETIRÉ le 2026-09-01.
 *
 * Le §5.3 le refuse nommément, seul lien de sa table à porter un « Non » :
 * « Ne jamais mêler profil personnel non professionnel et communication
 * d'entreprise. Risque d'image sans contrepartie. »
 *
 * Il partait dans les 26 gabarits de famille B depuis la demande du
 * 2026-08-04 (« les 4 liens sociaux partout »), écrite avant le référentiel.
 * Arbitrage Will du 2026-09-01 : « enlève mon facebook mais laisse mon
 * linkedin » — ce qui est exactement la ligne du §5.3.
 */
/**
 * Traçage des liens de partage — §5.5, qui ne souffre pas d'exception :
 * « Chaque lien de partage porte des paramètres UTM, sans exception. Sans ça,
 * l'effet boule de neige existe peut-être, mais tu ne pourras jamais savoir
 * lequel de tes leviers l'a produit — donc jamais l'amplifier. »
 *
 * Le §10.3 enfonce le clou : mesurer le trafic portant `utm_medium=transfert`
 * ou `utm_medium=partage` est « le point que la plupart des entreprises ne
 * mesurent jamais, et donc n'amplifient jamais ».
 *
 * `medium` dérive de la FAMILLE (§5.5 : transac | cycle | notif | campagne), ce
 * qui évite d'avoir à le passer à la main dans 42 fichiers.
 */
const MEDIUM_PAR_FAMILLE = {
  A: "transac",
  B: "cycle",
  C: "notif",
  D: "campagne",
} as const satisfies Record<FamilleEmail, string>;

function avecUtm(url: string, famille: FamilleEmail, content: string, campagne?: string): string {
  const sep = url.includes("?") ? "&" : "?";
  const params = [
    "utm_source=email",
    `utm_medium=${MEDIUM_PAR_FAMILLE[famille]}`,
    campagne ? `utm_campaign=${encodeURIComponent(campagne)}` : "",
    `utm_content=${content}`,
  ].filter(Boolean);
  return `${url}${sep}${params.join("&")}`;
}

// Le bloc « Déposer un avis » mène au FORMULAIRE, toujours ouvert — jamais au hub
// /avis, qui rend 404 tant qu'aucun avis n'est publié (règle automatique).
const REVIEW_URL = `${BASE_URL}/fr/avis/deposer`;
const APPEL_URL = `${BASE_URL}/fr/appel?depuis=email`;
const SITE_URL_PARTAGE = `${BASE_URL}/fr`;

// ─────────────────────────────────────────────────────────────────────────────
// Les quatre familles
// ─────────────────────────────────────────────────────────────────────────────

/** Famille d'e-mail au sens du référentiel §2. Détermine tout le reste. */
export type FamilleEmail = "A" | "B" | "C" | "D";

/**
 * Ce que chaque famille a le droit de rendre. Table de vérité DÉCLARATIVE :
 * elle transcrit le tableau de synthèse du référentiel §2.5 et le budget de
 * liens du §5.4, et rien d'autre ne décide de ces questions dans le fichier.
 *
 * `budgetLiens` compte les URL DISTINCTES du message rendu (une même adresse
 * citée deux fois — le bouton et son repli en texte brut — ne dilue pas
 * l'attention et ne pèse pas sur le ratio liens/texte des filtres anti-spam).
 * `familles-email.spec.tsx` compte pour de vrai dans le HTML rendu.
 */
export const REGIME_FAMILLE = {
  A: {
    /** Pied de page réduit : raison sociale, adresse, SIREN, contact. Rien d'autre. */
    footerComplet: false,
    reseauxSociaux: "aucun",
    /** Bandeau Qualiopi + note d'avis : une facture n'est pas un support de preuve sociale. */
    bandeauConfiance: false,
    /** Partage / parrainage / demande d'avis. §5.1 règle 3 : interdit en famille A. */
    partage: false,
    /** Soupape « répondez à cet e-mail ». §4.3 exception : jamais en famille A. */
    soupapeReponse: false,
    /** Logo cliquable. Non en A : c'est un lien de plus dans un budget de 2. */
    logoCliquable: false,
    budgetLiens: 2,
  },
  B: {
    footerComplet: true,
    reseauxSociaux: "complet",
    bandeauConfiance: true,
    partage: true,
    soupapeReponse: true,
    logoCliquable: true,
    /** 8 liens + 1 : le lien d'opposition, obligatoire hors famille A (lot 1b). */
    budgetLiens: 9,
  },
  C: {
    footerComplet: true,
    /**
     * AUCUN réseau social, et c'est la MESURE qui l'a tranché.
     *
     * Le §2.5 dit « discret » pour la famille C, le §5.4 lui donne 3 liens. Une
     * première version en gardait un — la page entreprise — et portait le
     * budget à 5 pour l'accueillir. `familles-email.spec.tsx` a montré ce que
     * cette marge coûtait : `qualiopi-rappel-j7` porte DEUX liens d'action tous
     * deux porteurs (l'espace stagiaire pour la convocation, le lien
     * d'émargement pour le jour J) plus l'adresse de contact. Avec le lien
     * social, il passait à 4.
     *
     * On ne sacrifie pas un lien d'ACTION à un lien de notoriété dont le §5.2 ⑤
     * mesure lui-même le rendement entre 0,1 et 0,4 % de clic. La forme la plus
     * discrète est l'absence, et le budget revient à la valeur exacte du
     * référentiel — sans marge de confort, qu'aucune mesure ne justifiait.
     */
    reseauxSociaux: "aucun",
    bandeauConfiance: false,
    partage: false,
    soupapeReponse: true,
    logoCliquable: false,
    /** 3 liens + 1 : le lien d'opposition (lot 1b). */
    budgetLiens: 4,
  },
  D: {
    footerComplet: true,
    reseauxSociaux: "complet",
    bandeauConfiance: true,
    partage: true,
    /** En famille D, la réponse EST souvent le geste attendu — portée par le corps, pas par une soupape. */
    soupapeReponse: false,
    logoCliquable: true,
    /** 10 liens + 1 : le lien d'opposition (lot 1b). */
    budgetLiens: 11,
  },
} as const satisfies Record<
  FamilleEmail,
  {
    footerComplet: boolean;
    /**
     * La variante « entreprise » (un seul lien, la page société) a existé pour
     * la famille C, puis a été retirée : la mesure a montré qu'elle coûtait un
     * lien d'ACTION à `qualiopi-rappel-j7`. On ne garde pas dans le type une
     * option qu'aucune famille ne sélectionne — c'est du code mort qui se
     * présente comme un choix disponible.
     */
    reseauxSociaux: "aucun" | "complet";
    bandeauConfiance: boolean;
    partage: boolean;
    soupapeReponse: boolean;
    logoCliquable: boolean;
    budgetLiens: number;
  }
>;

/**
 * Refuse un pré-en-tête qui répète l'objet ou le titre.
 *
 * Le pré-en-tête est le 2ᵉ élément d'accroche après l'objet (référentiel §3.5) :
 * il PROLONGE l'objet, il ne le répète pas. 24 des 44 gabarits passaient
 * `preview={t.title}` — c'est-à-dire n'avaient, en pratique, aucun pré-en-tête.
 *
 * 🔑 La garde ne LÈVE PAS en production. Un pré-en-tête maladroit ne vaut pas
 * qu'une facture ne parte jamais : la préséance du référentiel §0 place
 * l'expérience du destinataire APRÈS la délivrabilité, et un envoi qui échoue
 * est le pire des deux. Elle crie en développement et en test, là où quelqu'un
 * lit — et `familles-email.spec.tsx` la fait rougir pour de bon en CI.
 */
export function assertPreEnTeteDistinct(preview: string, title: string, ou: string): void {
  if (process.env.NODE_ENV === "production") return;
  const norm = (s: string): string =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  if (norm(preview) === norm(title)) {
    console.error(
      `[email/${ou}] pré-en-tête identique au titre (« ${title} »). Le pré-en-tête ` +
        `PROLONGE l'objet, il ne le répète pas — sinon Gmail affiche deux fois la ` +
        `même phrase et gaspille le 2ᵉ élément d'accroche (référentiel §3.5).`,
    );
  }
}

// Palette — charte Axion-IA.com § 13.2 (texte, ivoire, terracotta `#b23f16`, plus aucun lien bleu).
// Valeurs gardées par `couleurs-charte.spec.tsx` contre `COULEURS_MARQUE` (miroir de globals.css).
const C = {
  text: "#1a1815", // charte § 13.2 : texte
  muted: "#524b41", // charte § 13.2 : texte secondaire (≥ 4,5:1 sur ivoire, pied de page compris)
  heading: "#1a1815", // charte § 13.2 : titres dans la couleur du texte
  orange: "#b23f16", // terracotta de la charte — bouton + lien + accents
  orangeDeep: "#8c3010", // terracotta foncé — hover / glow
  orangeSoft: "#f7ebe2", // halo terracotta doux (bandeau confiance)
  orangeTint: "#ecd9c9",
  lien: "#b23f16", // liens du corps : terracotta de la charte (jamais de bleu, § 13.2)
  border: "#eee2d2",
  bgEmail: "#faf8f3", // ivoire de la charte (§ 13.2)
  card: "#ffffff",
  white: "#ffffff",
} as const;

const SERIF = "Georgia, 'Times New Roman', Times, serif";
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const main: React.CSSProperties = {
  backgroundColor: C.bgEmail,
  fontFamily: SANS,
  color: C.text,
  padding: "0 0 40px",
  margin: 0,
};
const topbar: React.CSSProperties = {
  height: "6px",
  lineHeight: "6px",
  fontSize: "1px",
  backgroundColor: C.orange,
  backgroundImage: `linear-gradient(90deg, ${C.orange} 0%, ${C.orangeDeep} 100%)`,
};
/**
 * 600 px — référentiel §8, et arbitrage Will du 2026-08-31.
 *
 * Le wrapper valait `maxWidth: 1000px`. Au-delà d'environ 640 px, Outlook
 * desktop (moteur Word) et les volets de lecture compriment ou coupent : la
 * largeur supplémentaire n'était pas lue, elle était subie. 600 px est la seule
 * valeur que TOUS les clients rendent identiquement depuis vingt ans.
 */
const wrapper: React.CSSProperties = { margin: "0 auto", maxWidth: "600px", width: "100%" };
const header: React.CSSProperties = { padding: "26px 0 20px", textAlign: "center" };
const taglineStyle: React.CSSProperties = {
  fontSize: "11px",
  letterSpacing: "0.18em",
  textTransform: "uppercase",
  color: C.muted,
  fontWeight: 700,
  margin: "12px 0 0 0",
};
const card: React.CSSProperties = {
  // maxWidth:100% OBLIGATOIRE — sinon le <Container> React Email impose son
  // défaut caché max-width:37.5em et plafonne le bloc, quelle que soit la
  // largeur du wrapper.
  maxWidth: "100%",
  backgroundColor: C.card,
  borderRadius: "20px",
  border: `1px solid ${C.border}`,
  // Marges internes resserrées avec la largeur : 40 px de padding sur 600 px de
  // carte ne laisseraient que 520 px de texte, et sur mobile la ligne devient
  // trop étroite pour un corps à 16 px.
  padding: "32px 28px",
  boxShadow: "0 12px 34px -16px rgba(234,78,27,0.20), 0 2px 6px -2px rgba(36,29,21,0.06)",
};
const eyebrowStyle: React.CSSProperties = {
  fontSize: "12px",
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  fontWeight: 800,
  color: C.orange,
  margin: "0 0 12px 0",
};
const headingStyle: React.CSSProperties = {
  fontFamily: SERIF,
  // 29 → 26 px : le titre doit tenir sur deux lignes dans 544 px de colonne.
  fontSize: "26px",
  fontWeight: 700,
  margin: "0 0 18px 0",
  color: C.heading,
  lineHeight: 1.2,
};
const paragraphStyle: React.CSSProperties = {
  fontSize: "16px", // §8 : 16 px minimum, interlignage 1,5
  lineHeight: 1.7,
  color: C.text,
  margin: "14px 0",
};
// CTA pill orange + glow (bulletproof via <Button> React Email).
const ctaStyle: React.CSSProperties = {
  backgroundColor: C.orange,
  color: C.white,
  // 16 px de padding vertical + la hauteur de ligne ≈ 48 px de haut : au-dessus
  // des 44 × 44 px de zone tactile exigés au §3.8.
  padding: "16px 34px",
  borderRadius: "999px",
  textDecoration: "none",
  fontSize: "16px",
  fontWeight: 700,
  fontFamily: SANS,
  boxShadow: "0 10px 22px -8px rgba(178,63,22,0.5)",
};
/** Repli du CTA en texte brut — §3.8. Petit, discret, mais copiable. */
const ctaFallbackStyle: React.CSSProperties = {
  fontSize: "12px",
  lineHeight: 1.5,
  color: C.muted,
  margin: "12px 0 0 0",
  textAlign: "center",
  // Une URL longue ne doit pas élargir la colonne sur mobile.
  wordBreak: "break-all",
};
const trustBand: React.CSSProperties = {
  backgroundColor: C.orangeSoft,
  border: `1px solid ${C.orangeTint}`,
  borderRadius: "16px",
  padding: "18px 20px 14px",
  margin: "16px 0 0 0",
  textAlign: "center",
};
const starsStyle: React.CSSProperties = {
  fontSize: "15px",
  fontWeight: 800,
  color: C.orangeDeep,
  letterSpacing: "0.02em",
  margin: "12px 0 0 0",
};
/** Soupape de réponse — §4.3. Discrète, en fin de corps, familles B et C. */
const soupapeStyle: React.CSSProperties = {
  fontSize: "14px",
  lineHeight: 1.6,
  color: C.muted,
  margin: "22px 0 0 0",
  paddingTop: "16px",
  borderTop: `1px solid ${C.border}`,
};
/**
 * Bloc signature — §6.1. Pas de bannière image, pas de citation, pas de logo.
 *
 * Même dessin que les signatures Zoho Mail des boîtes humaines (refaites le
 * 2026-09-23) : filet terracotta à gauche, nom en serif, rôle en gris chaud.
 * Un client qui reçoit un e-mail automatique puis une réponse écrite à la main
 * doit reconnaître la même signature — c'est la même personne.
 */
const signatureStyle: React.CSSProperties = {
  fontSize: "14px",
  lineHeight: 1.7,
  color: C.text,
  margin: "24px 0 0 0",
  borderLeft: `3px solid ${C.orange}`,
  paddingLeft: "14px",
};
const signatureNameStyle: React.CSSProperties = {
  fontFamily: SERIF,
  fontSize: "16px",
  fontWeight: 700,
  color: C.heading,
};
const footerStyle: React.CSSProperties = {
  // 12 px est le plancher du §6.2 pour rester lisible ; le gris a été assombri
  // pour tenir le contraste 4,5:1 que le §8 exige « y compris pour le pied ».
  fontSize: "12px",
  color: C.muted,
  lineHeight: 1.6,
  margin: 0,
  textAlign: "center",
};
const socialRowStyle: React.CSSProperties = {
  fontSize: "13px",
  color: C.muted,
  lineHeight: 1.6,
  margin: "0 0 10px 0",
  textAlign: "center",
};
const socialLinkStyle: React.CSSProperties = {
  color: C.orangeDeep,
  fontWeight: 700,
  textDecoration: "none",
};
// Blocs « boule de neige » (parrainage / demande d'avis) — familles B et D.
const snowballCard: React.CSSProperties = {
  backgroundColor: C.bgEmail,
  border: `1px dashed ${C.orangeTint}`,
  borderRadius: "14px",
  padding: "16px 20px",
  margin: "14px 0 0 0",
  textAlign: "center",
};
const snowballTitle: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: 700,
  color: C.heading,
  margin: "0 0 4px 0",
};
const snowballText: React.CSSProperties = {
  fontSize: "13px",
  lineHeight: 1.55,
  color: C.muted,
  margin: "0 0 8px 0",
};
const snowballLink: React.CSSProperties = {
  fontSize: "13px",
  fontWeight: 700,
  color: C.orangeDeep,
  textDecoration: "none",
};

const DARK_MODE_STYLE = `
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  @media (prefers-color-scheme: dark) {
    .ax-body { background-color: #15110c !important; }
    .ax-card { background-color: #221b13 !important; border-color: #3a3025 !important; }
    .ax-text { color: #f6efe3 !important; }
    .ax-heading { color: #fdf7ec !important; }
    .ax-muted { color: #b8ac99 !important; }
    .ax-trust { background-color: #2c1c12 !important; border-color: #5a3620 !important; }
    /* Lot 4 (2026-09-02) — le CORPS des gabarits. Les classes ci-dessus ne
       vivaient que dans le châssis ; les 42 gabarits posent des styles en
       ligne (encre #1a1815) et aucune classe. En mode sombre, la carte passait
       à #221b13 et chaque paragraphe restait presque noir : noir sur noir. On
       cible les descendants de la carte, en !important, ce qui prime sur un
       style en ligne — sans toucher à un seul gabarit. Le bouton, blanc sur
       terracotta, est remis à part par sa classe. */
    .ax-card p, .ax-card li, .ax-card td, .ax-card span, .ax-card strong, .ax-card em { color: #f6efe3 !important; }
    .ax-card h1, .ax-card h2, .ax-card h3 { color: #fdf7ec !important; }
    .ax-card a { color: #f0a070 !important; }
    .ax-card a.ax-cta, .ax-card a.ax-cta span { color: #ffffff !important; }
    .ax-card hr { border-color: #3a3025 !important; }
    /* Blocs à fond ivoire POSÉ EN LIGNE (récapitulatif « Votre rendez-vous », bloc de
       partage) : le texte de la carte passe en clair en mode
       sombre, le fond ivoire restait ivoire — crème sur crème, illisible. Le fond bascule
       avec le texte. Sélecteur à deux classes + !important : il prime sur le style en ligne. */
    .ax-card .ax-recap { background-color: #2c241a !important; border-color: #4a3d2e !important; }
    .ax-card .ax-recap p, .ax-card .ax-recap span { color: #f6efe3 !important; }
    .ax-card .ax-recap .ax-recap-muted { color: #c9bda9 !important; }
    /* Pied de page : HORS de la carte, donc hors des règles ci-dessus. Les liens gardaient
       leur terracotta foncé (#8c3010) sur le fond #15110c, et le gris de pied était trop
       sombre : on les éclaircit au même niveau que ceux de la carte. */
    .ax-pied p, .ax-pied span { color: #cfc3af !important; }
    .ax-pied a { color: #f0a070 !important; }
  }
  /* Lot 4 — sous 600 px : 28 px de marge de chaque côté et un titre de 26 px
     ne laissaient qu'une colonne de 264 px sur un écran de 320. */
  @media only screen and (max-width: 600px) {
    .ax-card { padding: 24px 18px !important; border-radius: 14px !important; }
    .ax-title { font-size: 22px !important; }
  }
`;

export interface EmailLayoutProps {
  /**
   * 🔑 Famille au sens du référentiel §2 — REQUISE, sans défaut.
   *
   * Elle décide du pied de page, des réseaux sociaux, du bandeau de confiance,
   * du partage, de la soupape de réponse et du budget de liens. Un défaut la
   * rendrait silencieuse, et c'est précisément la confusion entre familles que
   * le référentiel désigne comme la cause de la quasi-totalité des erreurs
   * graves. Dans le doute : A pour tout ce qui touche à la sécurité, à un
   * paiement ou à une pièce comptable.
   */
  famille: FamilleEmail;
  /**
   * Pré-en-tête — 40 à 90 caractères, JAMAIS vide, et il ne répète PAS l'objet
   * ni le titre (§3.5). Il les prolonge : l'objet dit quoi, le pré-en-tête dit
   * l'échéance, le montant, le délai — l'information qui décide d'ouvrir.
   */
  preview: string;
  title: string;
  /**
   * Salutation ET première phrase, sur la même ligne (« Bonjour Camille, merci… »), posées
   * après le titre et AVANT le corps. Jamais une salutation seule. Absente : rien n'est rendu.
   */
  ouverture?: ReactNode;
  children: ReactNode;
  cta?: { label: string; href: string };
  /**
   * L'URL du CTA est un SECRET (jeton de signature, lien d'émargement
   * nominatif, accès personnel) : le repli en texte brut est alors supprimé.
   *
   * 🔴 Ce drapeau existe parce qu'une première version ne l'avait pas, et que
   * `convention-envoi.spec.tsx` l'a attrapée : le repli automatique imprimait
   * l'URL `/portail/signer/<jeton>` en clair dans le corps. Or ce lien VAUT
   * SIGNATURE. L'afficher en toutes lettres le rend copiable, transférable, et
   * donne un message qu'un client ne distingue pas d'un hameçonnage — exactement
   * ce que l'en-tête de ce gabarit interdisait.
   *
   * La tension avec le §3.8 (« toujours doublé d'un lien en texte brut ») est
   * tranchée par l'ordre de préséance du §0 : la conformité et la sécurité
   * priment sur le confort de lecture. Le bouton reste bulletproof ; ce qu'on
   * perd, c'est le repli dans un environnement qui casserait les boutons — et
   * dans ce cas rare, le destinataire dispose du contact du pied de page.
   */
  ctaSecret?: boolean;
  /**
   * Pied famille A NEUTRE : l'envoi ne suit aucune action du destinataire (accès ouvert par
   * l'organisme). Le pied ne dit alors ni « suite à une action sur votre compte » ni « vous
   * n'êtes pas à l'origine de cette demande ? ».
   */
  piedNeutre?: boolean;
  /** Surtitre (terracotta) au-dessus du titre. */
  eyebrow?: string;
  /** Bandeau confiance (Qualiopi + avis). Ignoré hors familles B et D. */
  trust?: boolean;
  /** Bloc « boule de neige ». Ignoré hors familles B et D. */
  snowball?: "referral" | "review" | "both";
  /**
   * Bloc signature (§6.1). Familles B et D uniquement.
   * À réserver aux messages qui ouvrent réellement un dialogue — l'apposer
   * partout le vide de son sens.
   *
   * - `true` / `"fondateur"` : Williams Jullin — quand c'est lui qui suit le
   *   client (audit, implémentation, suivi J+30) ;
   * - `"equipe"` : « L'équipe Axion-IA » — accusés de réception, où la
   *   personne qui répondra n'est pas encore désignée.
   *
   * - `"fondateur-court"` : nom, rôle et LinkedIn SEULEMENT (2026-09-27) —
   *   pour les candidats apporteurs, qu'on tutoie : la phrase de
   *   positionnement (vouvoiement, discours client) et « Prendre rendez-vous »
   *   (l'agenda CLIENT) n'ont rien à faire dans un message qui les invite à
   *   leur propre échange.
   *
   * ⛔ Aucun numéro de téléphone dans ce bloc (Will, 2026-09-23 : son numéro
   * ne figure que dans la signature Presse de Zoho).
   */
  signature?: boolean | "fondateur" | "fondateur-court" | "equipe";
  /**
   * Nom de campagne pour le `utm_campaign` des liens de partage (§5.5).
   * À renseigner sur les gabarits qui portent un bloc de partage — sans lui, le
   * traçage dit d'où vient le clic (famille, emplacement) mais pas de QUEL
   * message. Les autres gabarits n'en ont pas besoin.
   */
  campagne?: string;
  /**
   * Retire la RANGÉE DE RÉSEAUX SOCIAUX du pied de page, pour un gabarit dont le
   * corps porte déjà plus de liens d'ACTION que le budget de sa famille n'en
   * laisse (§5.4).
   *
   * 🔑 C'est l'arbitrage déjà écrit plus haut pour la famille C, appliqué à un
   * gabarit et non à une famille : le §5.2 ⑤ mesure le rendement d'un lien
   * social entre 0,1 et 0,4 % de clic, et on ne sacrifie pas un lien d'action —
   * ni une mention exigée par la loi — à un lien de notoriété. Quatre liens
   * sociaux valent ici quatre liens d'action en moins.
   *
   * Les quatre e-mails du réseau d'apporteurs s'en servent : ils portent le kit
   * (document + catalogue, décision Will 2026-09-19), le dossier, le créneau,
   * et pour une adresse venue d'un tiers l'information de l'art. 14 RGPD. Sans
   * cette prise, l'invitation la plus complète rendait 12 URL distinctes pour un
   * budget de 9 — et deux d'entre elles ne se coupent pas (la loi, et une
   * décision de Will).
   *
   * ⛔ Ne PAS s'en servir pour faire tenir un gabarit dont le corps a simplement
   * trop de liens de confort : c'est le corps qu'il faut alléger.
   */
  sansReseauxSociaux?: boolean;
  /**
   * Force l'habillage commun de la famille apporteur pour un gabarit rendu HORS du registre
   * (`renderEmailTemplate` le pose pour tous les gabarits enregistrés : ne pas le passer
   * dans ce cas). Un gabarit pas encore branché passe ainsi par le même châssis, avec la même
   * salutation, la même signature et la même mention sous ses boutons.
   */
  habillageApporteur?: boolean;
  unsubscribeHref?: string;
  /**
   * Alerte INTERNE (destinataire : l'équipe) : ni ligne « répondez à cet e-mail », ni lien
   * d'opposition ou de désabonnement. Le châssis 2027 lit la même propriété.
   */
  interne?: boolean;
  /**
   * Libellé du lien `unsubscribeHref` quand il ne s'agit pas d'un désabonnement de liste
   * (2026-10-26 : « Ne plus recevoir de rappel » des relances du questionnaire avant audit).
   */
  unsubscribeLabel?: string;
  /** Une phrase courte SOUS le bouton (ex. « Ce lien vous est personnel… »). Texte, pas un lien. */
  ctaNote?: string;
  /**
   * Contenu rendu APRÈS le bouton (2026-10-26) : la formule de fin d'un message signé dans le
   * corps (famille C, sans bloc signature) doit venir après l'action, pas avant.
   */
  apresCta?: ReactNode;
  locale: "fr" | "en";
}

const TXT = {
  fr: {
    /*
     * Registre revu le 2026-09-01. L'ancienne ligne énumérait cinq prestations
     * à plat — un menu de prestataire, pas le positionnement d'un cabinet. Face
     * à un dirigeant de PME, une liste de services suggère
     * qu'on prend ce qui passe. La ligne dit désormais CE QU'EST la structure.
     */
    tagline: SLOGAN_AXION_COURT,
    reviewsWord: "avis clients",
    ctaFallback: "Le bouton ne fonctionne pas ? Copiez cette adresse :",
    soupape:
      "Une question ? Répondez simplement à cet e-mail : il arrive directement chez nous, et c'est un humain qui lit.",
    /*
     * 🔴 Registre revu le 2026-09-01. Les formulations précédentes
     * quémandaient : « nous aide énormément 🙏 », et surtout « le bouche-à-oreille
     * reste notre meilleure croissance » — une phrase qui avoue au client que
     * la croissance de son prestataire dépend de lui. Devant un acheteur de
     * grand groupe, c'est un signal de fragilité, pas de proximité.
     *
     * Le §5.1 règle 4 donne la bonne forme : « On partage une chose PRÉCISE, pas
     * une entreprise. « Partagez AXION IA » ne fonctionne pas. » On demande donc
     * le transfert d'un DOCUMENT, sans parler de soi.
     */
    reviewTitle: "Votre retour d'expérience",
    reviewText:
      "Deux minutes pour décrire ce que l'intervention a changé chez vous. C'est ce que lisent les dirigeants qui évaluent la même démarche.",
    reviewCta: "Déposer un avis",
    referralTitle: "À transmettre en interne",
    referralText:
      "Si ce document éclaire une décision qui ne vous appartient pas seul, transférez cet e-mail : il se lit aussi bien sans contexte. En B2B, la décision est collective.",
    referralCta: "Partager sur LinkedIn",
    signatureRole: EMAIL_SIGNATURE.roleFr,
    signatureEquipe: "L'équipe Axion-IA.com",
    /** Positionnement (Will, 2026-09-23) — même phrase que les signatures Zoho. */
    signaturePositionnement:
      "Vous entendez parler d’IA partout et ne savez plus par où commencer ? On fait le tri, et on s’en occupe pour vous, de bout en bout.",
    signatureServices:
      "Audit IA · Implémentation de systèmes automatisés · Formation · Coaching 1-to-1",
    signatureRdv: "Prendre rendez-vous",
    signatureLinkedin: "LinkedIn",
    legalForm: EMAIL_LEGAL.legalFormFr,
    siren: "SIREN",
    vat: "TVA",
    nda: "NDA",
    contact: "Contact :",
    /* « Suivez l'aventure » — registre startup, retiré le 2026-09-01. */
    followBrand: "Axion-IA.com",
    followFounder: "Williams Jullin",
    rights: "Tous droits réservés.",
    unsubscribe: "Se désabonner",
    opposition: "Ne plus recevoir de sollicitations commerciales d'Axion-IA.com",
    /** Pied de page réduit famille A — §6.3. Remplace tout le reste. */
    autoNotice: "Cet e-mail vous a été envoyé automatiquement suite à une action sur votre compte.",
    autoNoticeAsk: "Vous n'êtes pas à l'origine de cette demande ? Écrivez-nous :",
    autoNoticeNeutre: "Cet e-mail vous a été envoyé automatiquement.",
    autoNoticeAskNeutre: "Une question ? Écrivez-nous :",
  },
  en: {
    tagline: SLOGAN_AXION_COURT_EN,
    reviewsWord: "client reviews",
    ctaFallback: "Button not working? Copy this address:",
    soupape: "A question? Just reply to this email: it reaches us directly, and a human reads it.",
    reviewTitle: "Your feedback",
    reviewText:
      "Two minutes to describe what the engagement changed for you. It is what other leaders read when weighing the same decision.",
    reviewCta: "Leave a review",
    referralTitle: "Worth passing on internally",
    referralText:
      "If this document informs a decision that is not yours alone, forward this email: it reads just as well without context. In B2B, the decision is collective.",
    referralCta: "Share on LinkedIn",
    signatureRole: EMAIL_SIGNATURE.roleEn,
    signatureEquipe: "The Axion-IA.com team",
    signaturePositionnement:
      "Hearing about AI everywhere and no longer sure where to start? We cut through the noise, and handle it for you, end to end.",
    signatureServices: "AI audit · Automated systems implementation · Training · 1-to-1 coaching",
    signatureRdv: "Book a call",
    signatureLinkedin: "LinkedIn",
    legalForm: EMAIL_LEGAL.legalFormEn,
    siren: "Reg. no.",
    vat: "VAT",
    nda: "Training provider reg. no.",
    contact: "Contact:",
    followBrand: "Axion-IA.com",
    followFounder: "Williams Jullin",
    rights: "All rights reserved.",
    unsubscribe: "Unsubscribe",
    opposition: "Stop receiving commercial messages from Axion-IA.com",
    autoNotice: "This email was sent automatically following an action on your account.",
    autoNoticeAsk: "Didn't request this? Write to us:",
    autoNoticeNeutre: "This email was sent automatically.",
    autoNoticeAskNeutre: "Any question? Write to us:",
  },
} as const;

export function EmailLayout(props: EmailLayoutProps) {
  const alt = RENDU_EN_COURS.getStore()?.chassisAlternatif;
  return alt ? alt(props) : EmailLayoutActuel(props);
}

function EmailLayoutActuel({
  famille,
  preview,
  title,
  ouverture,
  children,
  cta,
  ctaSecret,
  piedNeutre,
  eyebrow,
  trust,
  snowball,
  signature,
  campagne,
  sansReseauxSociaux,
  habillageApporteur: habillageForce,
  unsubscribeHref,
  unsubscribeLabel,
  interne,
  ctaNote,
  apresCta,
  locale,
}: EmailLayoutProps) {
  const t: { readonly [K in keyof (typeof TXT)["fr"]]: string } = TXT[locale];
  // Espace avant les deux-points en français seulement.
  const deuxPoints = locale === "fr" ? " :" : ":";
  const donneesRendu = RENDU_EN_COURS.getStore();
  const oppositionHref = donneesRendu?.oppositionHref ?? null;
  const lienEspace = donneesRendu?.lienEspace ?? null;
  const espaceApporteur = donneesRendu?.espaceApporteur === true;
  const regime = REGIME_FAMILLE[famille];
  // Le pied porte un lien de sortie : jamais en famille A ni sur une alerte interne.
  const lienAutorise = famille !== "A" && interne !== true;
  assertPreEnTeteDistinct(preview, title, famille);

  const rs = CURRENT_REVIEW_STATS;
  // Ligne avis RÉELLE (masquée sous 5 avis — même seuil que l'AggregateRating du site).
  const showReviews = rs.count >= AGGREGATE_MIN_COUNT && rs.avg > 0;
  // 2026-11-17 — le bandeau ne porte plus que la note d'avis (vraie et
  // vérifiable) : l'image de certification est retirée, l'entreprise n'a pas
  // cette certification.
  // 🔑 Le régime de famille PRIME sur la demande du gabarit. Un gabarit de
  // famille A qui passerait `trust` ou `snowball` par mégarde ne les obtient
  // pas : la règle est portée ici, une fois, et non par la discipline de 44
  // fichiers. (Référentiel §5.1 règle 3 et §2.5.)
  const bandeau = regime.bandeauConfiance && trust === true;
  const partage = regime.partage && snowball !== undefined;
  const habillage = habillageForce === true || donneesRendu?.habillageApporteur === true;
  // 🔑 Famille apporteur : UNE règle de signature, quelle que soit la famille d'e-mail du gabarit
  // (A, B ou C) et ce que le gabarit demande : Williams Jullin, nom et rôle (bloc court).
  const signatureVisible = habillage
    ? donneesRendu?.sansSignature !== true
    : (signature === true ||
        signature === "fondateur" ||
        signature === "fondateur-court" ||
        signature === "equipe") &&
      (famille === "B" || famille === "D");
  const signatureEquipe = !habillage && signature === "equipe";
  const signatureCourte = habillage || signature === "fondateur-court";
  const corps = habillage ? extraireSalutation(children) : null;
  const noteSousBouton =
    ctaNote ?? (habillage && ctaSecret === true ? MENTION_LIEN_PERSONNEL : undefined);

  const avgFr = rs.avg.toFixed(1).replace(".", locale === "fr" ? "," : ".");
  // Étoiles = moyenne RÉELLE arrondie (jamais cinq étoiles posées d'office).
  const pleines = Math.min(5, Math.max(0, Math.round(rs.avg)));
  const etoiles = "★".repeat(pleines) + "☆".repeat(5 - pleines);
  const reviewLine = `${etoiles}  ${avgFr}/5 (${rs.count} ${t.reviewsWord})`;

  return (
    <Html lang={locale}>
      <Head>
        {/* Lot 4 (2026-09-02) : le <Head> de React Email ne pose pas de
            viewport ; sans lui, Android et Outlook mobile choisissent l'échelle. */}
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style dangerouslySetInnerHTML={{ __html: DARK_MODE_STYLE }} />
      </Head>
      <Preview>{preview}</Preview>
      <Body style={main} className="ax-body" data-famille={famille}>
        {/* Bandeau accent haut — énergie de marque */}
        <Section style={topbar}>&nbsp;</Section>

        <Container style={wrapper}>
          {/* En-tête : logo pill de marque. Non cliquable en familles A et C —
              le budget de liens y est de 2 et 5, et un logo qui renvoie à
              l'accueil n'aide personne à faire ce qu'on lui demande. */}
          <Section style={header}>
            {regime.logoCliquable ? (
              <Link href={BASE_URL}>
                <Img
                  src={LOGO_PILL}
                  width="210"
                  height="89"
                  alt={BRAND}
                  style={{ margin: "0 auto", display: "block", border: "0" }}
                />
              </Link>
            ) : (
              <Img
                src={LOGO_PILL}
                width="210"
                height="89"
                alt={BRAND}
                style={{ margin: "0 auto", display: "block", border: "0" }}
              />
            )}
            <Text style={taglineStyle} className="ax-muted">
              {t.tagline}
            </Text>
          </Section>

          {/* Carte de contenu */}
          <Container style={card} className="ax-card">
            {eyebrow && (
              <Text style={eyebrowStyle} data-bloc="surtitre">
                {eyebrow}
              </Text>
            )}
            <Heading style={headingStyle} className="ax-heading ax-title" data-bloc="titre">
              {title}
            </Heading>
            {ouverture ? (
              <Text style={paragraphStyle} data-bloc="ouverture">
                {ouverture}
              </Text>
            ) : null}
            {/* Marqueurs de mesure (lot S1) : vides et sautés du rendu texte. Les gardes
                de `__tests__/` lisent la tranche du corps entre ces deux repères. */}
            <span data-bloc="debut-corps" data-skip-in-text="true" />
            {corps && (
              <Text style={paragraphStyle} data-ax="salutation">
                {corps.salut}
              </Text>
            )}
            {corps ? corps.reste : children}
            <span data-bloc="fin-corps" data-skip-in-text="true" />
            {cta && (
              <Section style={{ textAlign: "center", margin: "30px 0 8px 0" }} data-bloc="action">
                <Button href={cta.href} style={ctaStyle} className="ax-cta">
                  {cta.label} &nbsp;→
                </Button>
                {noteSousBouton && (
                  <Text
                    style={{ margin: "8px 0 0 0", fontSize: "13px", color: C.muted }}
                    data-ax="note-bouton"
                  >
                    {noteSousBouton}
                  </Text>
                )}
                {/*
                  Repli en texte brut — §3.8, rendu ICI pour les 44 gabarits.

                  Les passerelles de sécurité d'entreprise réécrivent les href,
                  Outlook en mode texte perd le bouton, et certains clients
                  n'affichent pas un <a> stylé en bloc. L'adresse recopiée en
                  clair est la seule forme qu'aucun environnement ne casse. Elle
                  n'est PAS un lien : c'est du texte, copiable, qui ne pèse pas
                  sur le budget de liens ni sur le ratio liens/texte des filtres.

                  ⛔ Sauf quand l'URL est elle-même le secret : voir `ctaSecret`.
                */}
                {ctaSecret !== true && (
                  <Text style={ctaFallbackStyle} className="ax-muted">
                    {t.ctaFallback}
                    <br />
                    {cta.href}
                  </Text>
                )}
              </Section>
            )}
            {apresCta}
            {lienEspace && cta?.href !== lienEspace && (
              <Section
                style={{ textAlign: "center", margin: "22px 0 4px 0" }}
                data-bloc="lienEspace"
              >
                <Link
                  href={lienEspace}
                  style={{
                    display: "inline-block",
                    border: `2px solid ${C.orange}`,
                    borderRadius: "10px",
                    padding: "10px 18px",
                    color: C.orangeDeep,
                    fontWeight: 700,
                    textDecoration: "none",
                  }}
                >
                  Ouvrir mon espace d&apos;apporteur
                </Link>
                <Text style={{ margin: "8px 0 0 0", fontSize: "13px", color: C.muted }}>
                  {MENTION_LIEN_PERSONNEL}
                </Text>
              </Section>
            )}
            {bandeau && showReviews && (
              <Section style={trustBand} className="ax-trust" data-bloc="bandeau">
                {showReviews && <Text style={starsStyle}>{reviewLine}</Text>}
              </Section>
            )}
            {partage && (snowball === "review" || snowball === "both") && (
              <Section style={snowballCard} className="ax-recap" data-bloc="partage">
                <Text style={snowballTitle} className="ax-heading">
                  {t.reviewTitle}
                </Text>
                <Text style={snowballText} className="ax-muted">
                  {t.reviewText}
                </Text>
                <Link
                  href={avecUtm(REVIEW_URL, famille, "bloc-avis", campagne)}
                  style={snowballLink}
                >
                  {t.reviewCta} →
                </Link>
              </Section>
            )}
            {partage && (snowball === "referral" || snowball === "both") && (
              <Section style={snowballCard} className="ax-recap" data-bloc="partage">
                <Text style={snowballTitle} className="ax-heading">
                  {t.referralTitle}
                </Text>
                <Text style={snowballText} className="ax-muted">
                  {t.referralText}
                </Text>
                <Link
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
                    avecUtm(SITE_URL_PARTAGE, famille, "partage-linkedin", campagne),
                  )}`}
                  style={snowballLink}
                >
                  {t.referralCta} →
                </Link>
              </Section>
            )}
            {/*
              Soupape de réponse — §4.3, familles B et C uniquement.
              ⛔ Jamais en A : un e-mail de sécurité doit avoir exactement un
              lien et zéro distraction, parce qu'on apprend aux gens à s'en
              méfier autrement (formation anti-hameçonnage).
            */}
            {regime.soupapeReponse && interne !== true && (
              <Text style={soupapeStyle} className="ax-muted" data-bloc="soupape">
                {t.soupape}
              </Text>
            )}
            {signatureVisible && (
              <Text style={signatureStyle} className="ax-text" data-bloc="signature">
                <span style={signatureNameStyle}>
                  {signatureEquipe ? t.signatureEquipe : EMAIL_SIGNATURE.fullName}
                </span>
                <br />
                {!signatureEquipe && (
                  <>
                    <span style={{ color: C.muted }}>{t.signatureRole}</span>
                    <br />
                  </>
                )}
                {!signatureCourte && (
                  <>
                    <span style={{ color: C.muted, fontStyle: "italic" }}>
                      {t.signaturePositionnement}
                    </span>
                    <br />
                    <span style={{ color: C.muted, fontSize: "13px" }}>{t.signatureServices}</span>
                    <br />
                    <Link
                      href={avecUtm(APPEL_URL, famille, "signature", campagne)}
                      style={{ color: C.orangeDeep, fontWeight: 600 }}
                    >
                      {t.signatureRdv}
                    </Link>
                    {" · "}
                  </>
                )}
                {/* Famille A (lien d'accès, sécurité) : budget de 2 liens, le LinkedIn cède. */}
                {habillage && famille === "A" ? null : (
                  <Link
                    href={signatureEquipe ? SOCIALS.linkedinCompany : SOCIALS.linkedinWilliams}
                    style={{ color: C.orangeDeep, fontWeight: 600 }}
                  >
                    {t.signatureLinkedin}
                  </Link>
                )}
              </Text>
            )}
          </Container>

          {/* ───────────────────────────────────────────────────────────────
              Pied de page.

              Famille A → forme RÉDUITE du §6.3 : raison sociale, adresse,
              SIREN, et la phrase qui donne une issue (« vous n'êtes pas à
              l'origine de cette demande ? »). Aucun réseau social, aucun
              partage, aucun désabonnement — on ne se désabonne pas d'une
              facture ni d'une alerte de sécurité.

              Familles B, C, D → forme COMPLÈTE du §6.2.
             ─────────────────────────────────────────────────────────────── */}
          <Section style={{ padding: "26px 12px 0 12px" }} className="ax-pied" data-bloc="pied">
            {regime.reseauxSociaux === "complet" && sansReseauxSociaux !== true && (
              <Text style={socialRowStyle} className="ax-muted">
                {t.followBrand}
                {deuxPoints}{" "}
                <Link href={SOCIALS.linkedinCompany} style={socialLinkStyle}>
                  LinkedIn
                </Link>
                {" · "}
                <Link href={SOCIALS.facebookCompany} style={socialLinkStyle}>
                  Facebook
                </Link>
                {" · "}
                <Link href={SOCIALS.x} style={socialLinkStyle}>
                  X
                </Link>
                {" · "}
                {t.followFounder}
                {deuxPoints}{" "}
                <Link href={SOCIALS.linkedinWilliams} style={socialLinkStyle}>
                  LinkedIn
                </Link>
              </Text>
            )}

            <Text style={footerStyle} className="ax-muted">
              {/* Raison sociale + forme + adresse — LCEN art. 1-1. Valeurs figées
                  dans `legal-footer.ts`, plus jamais un `process.env` dont le
                  repli est la chaîne vide. */}
              {EMAIL_LEGAL.legalName} · {t.legalForm}
              <br />
              {EMAIL_LEGAL.address}
              <br />
              {t.siren} {EMAIL_LEGAL.siren} · {t.vat} {EMAIL_LEGAL.vat}
              {regime.footerComplet && (
                <>
                  {" · "}
                  {t.nda} {EMAIL_LEGAL.nda}
                  <br />
                  {/* 🔴 Soudée au numéro : l'art. L.6352-12 C. trav. interdit de
                      faire état de l'enregistrement sans cette précision. */}
                  {EMAIL_LEGAL.mentionNonAgrement}
                </>
              )}
              <br />
              {famille === "A" ? (
                <>
                  {piedNeutre === true ? t.autoNoticeNeutre : t.autoNotice}
                  <br />
                  {piedNeutre === true ? t.autoNoticeAskNeutre : t.autoNoticeAsk}{" "}
                  <Link
                    href={`mailto:${CONTACT_EMAIL}`}
                    style={{ color: C.orangeDeep, fontWeight: 600 }}
                  >
                    {CONTACT_EMAIL}
                  </Link>
                </>
              ) : (
                <>
                  {t.contact}{" "}
                  <Link
                    href={`mailto:${CONTACT_EMAIL}`}
                    style={{ color: C.orangeDeep, fontWeight: 600 }}
                  >
                    {CONTACT_EMAIL}
                  </Link>
                </>
              )}
              <br />© {new Date().getFullYear()} {BRAND}. {t.rights}
              {/* Désabonnement : jamais en famille A (§2.5). Ailleurs, dès qu'un
                  jeton est fourni — et LISIBLE, pas caché : un désabonnement
                  facile vaut infiniment mieux qu'une plainte, qui elle abîme le
                  domaine pour tout le monde (§6.2). */}
              {lienAutorise && unsubscribeHref && (
                <>
                  <br />
                  <Link
                    href={unsubscribeHref}
                    // Lien d'arrêt à libellé propre (adresse quelconque) : le worker ne le
                    // reconnaît qu'à cette marque. Absente ailleurs : HTML inchangé.
                    {...(unsubscribeLabel !== undefined ? { "data-desabonnement": "oui" } : {})}
                    style={{ color: C.muted, textDecoration: "underline" }}
                  >
                    {unsubscribeLabel ?? t.unsubscribe}
                  </Link>
                </>
              )}
              {/* Opposition à la prospection — lot 1b (2026-09-02). Sur TOUTE
                  famille hors A, sans que le gabarit ait rien à passer : le
                  destinataire est connu du rendu, pas du gabarit. Portée écrite
                  dans le libellé : les sollicitations COMMERCIALES. Un stagiaire
                  qui clique garde sa convocation, un client garde sa facture. */}
              {lienAutorise && !unsubscribeHref && oppositionHref && (
                <>
                  <br />
                  <Link
                    href={oppositionHref}
                    style={{ color: C.muted, textDecoration: "underline" }}
                  >
                    {t.opposition}
                  </Link>
                </>
              )}
              {/* « Lien perdu ? » (2026-11-25) : sous tout e-mail adressé à un APPORTEUR,
                  l'adresse où retrouver son espace. Elle est publique et sans jeton, donc
                  écrite en clair ; en TEXTE et non en lien, pour ne rien prendre au budget
                  de liens des familles (§5.4 — 2 en famille A). */}
              {espaceApporteur && (
                <>
                  <br />
                  Lien perdu ? Retrouvez votre espace : {URL_RETROUVER_ESPACE_APPORTEUR}
                </>
              )}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export const emailStyles = {
  paragraphStyle,
  /** Intertitre écrit dans le corps d'un gabarit : police des titres du châssis 2027 (REFONTE-450). */
  headingStyle: { ...headingStyle, fontFamily: POLICE_TEXTE },
  ctaStyle,
  signatureStyle,
  COLORS: {
    text: C.text,
    textMuted: C.muted,
    accent: C.lien,
    terracotta: C.orange,
    border: C.border,
  },
  /** Police des titres, montants et signatures du châssis 2027 (REFONTE-450). */
  POLICE_TEXTE,
  SANS,
};
