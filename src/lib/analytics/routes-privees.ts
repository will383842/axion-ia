/**
 * Routes dont l'URL elle-même est un SECRET — aucune mesure d'audience.
 *
 * ## Le bug que ce module corrige
 *
 * Le portail stagiaire porte son jeton d'authentification DANS LE CHEMIN :
 * `/fr/portail/emarger/<payload>.<signature>`. Or Plausible transmet
 * `location.pathname` à chaque page vue, Clarity enregistre l'URL et le DOM, et
 * `WebVitals` postait `href` complet vers `/api/vitals` — donc en base et sur
 * disque, sans purge RGPD.
 *
 * Un `layout.tsx` propre au portail ne suffit PAS, et c'était l'erreur : dans
 * l'App Router, un layout imbriqué s'AJOUTE à son parent, il ne le remplace
 * jamais. Le portail continuait donc d'hériter des scripts du layout racine,
 * pendant que son docstring affirmait le contraire — le pire des deux mondes,
 * puisque la prochaine revue lit la promesse et passe.
 *
 * ## Pourquoi une garde côté client, et pas côté serveur
 *
 * Le layout racine ne peut pas appeler `headers()` : cela rendrait TOUTES les
 * pages dynamiques (`no-store`) et ferait tomber le BF-cache et les budgets Web
 * Vitals du dépôt. La garde est donc portée par chaque composant qui transmet
 * l'URL — le patron déjà retenu par `WebVitals` et `SpeculationRules` pour la
 * console admin.
 *
 * ⚠️ Tout nouveau script tiers recevant l'URL doit passer par ici. Ce n'est pas
 * une optimisation : le jeton reste valable jusqu'à la fin de session + 48 h et
 * n'est pas à usage unique, donc quiconque le lit peut signer à la place du
 * stagiaire.
 */

/**
 * Chemins publics dont l'URL porte un secret.
 *
 * Le préfixe de locale est optionnel : la garde doit tenir avant comme après la
 * résolution next-intl.
 */
// + liens d'avis à jeton (chantier « Avis », M19) : `/avis/donner/<id>/<jeton>` et
// `/avis/collaborateur/<id>/<jeton>`. Les pages publiques `/avis/**` restent mesurées.
// + liens à jeton de l'équipe : `/equipe/questionnaire/<jeton>` et `/equipe/retrait/<jeton>`. Les pages publiques `/equipe/<slug>` restent mesurées.
// + espace client entreprise (ADR 0086) : `/espace-client/acces/<jeton>`, et tout l'espace comme le portail.
// + aperçu d'un contenu à relire : `/apercu-contenu/<job>?t=<jeton>`.
// + mission et connexion formateur, connexion à l'espace ressources, attestation, document,
//   dossiers apporteur et formateur, questionnaires client. Complétude vérifiée par
//   `routes-privees-arbre.spec.ts`, qui parcourt `src/app`.
const ROUTES_A_SECRET =
  /^\/(?:[a-z]{2}\/)?(?:(?:apercu-contenu|portail|espace-client|avis\/(?:donner|collaborateur)|equipe\/(?:questionnaire|retrait)|(?:apporteur|formateur)\/dossier|questionnaire\/(?:rappels|preaudit))(?:\/|$)|(?:espace-formateur\/(?:mission|connexion)|espace-ressources\/connexion|verifier-attestation|document|questionnaire\/[^/]+)\/[^/])/i;

/**
 * Vrai si l'URL de cette page ne doit être transmise à AUCUN tiers.
 *
 * @param pathname Chemin courant (`usePathname()` ou `location.pathname`).
 */
export function urlPorteUnSecret(pathname: string | null | undefined): boolean {
  if (typeof pathname !== "string" || pathname.length === 0) return false;
  // Une adresse mal recopiée (`/fr/portail%2Fsigner%2F<jeton>`) rend une 404, mesurée elle aussi.
  return ROUTES_A_SECRET.test(pathname.replace(/%(?:25)*2F/gi, "/"));
}

/**
 * Paramètres qui portent un jeton ou une adresse e-mail (lien reçu par e-mail, aperçu signé,
 * réservation préremplie). `t` sert aussi aux vidéos, en secondes : des chiffres seuls sont publics.
 */
const REQUETE_A_SECRET = /[?&](?:(?:token|jeton|apercu|email|j)=[^&]|t=(?!\d+(?:&|$))[^&])/i;

/**
 * Vrai si les paramètres de l'adresse portent un secret. Plausible reçoit une adresse sans
 * paramètres et compte ces pages ; Clarity, Meta et LinkedIn lisent l'adresse entière.
 */
export function requetePorteUnSecret(search: string): boolean {
  return REQUETE_A_SECRET.test(search);
}

/**
 * Le script d'un tiers, inerte sur une adresse à jeton. Contrôle fait dans le script lui-même :
 * pendant le rendu d'une navigation interne, `location` porte encore l'ancienne adresse.
 */
export function siAdresseSansJeton(script: string): string {
  return `if(!${REQUETE_A_SECRET}.test(location.search)){${script}}`;
}

/**
 * Chemin d'une page de la CONSOLE ADMIN, dont l'URL porte le préfixe secret.
 *
 * ## Pourquoi la forme, et pas la valeur
 *
 * Le préfixe réel vit dans `ADMIN_URL_PREFIX`, une variable SERVEUR. Le passer
 * en prop à un composant client depuis le layout racine l'inlinerait dans le
 * HTML de TOUTES les pages publiques — c'est-à-dire publierait exactement le
 * secret que le préfixe rotatif existe pour protéger. La garde travaille donc
 * sur la FORME du chemin, jamais sur la valeur.
 *
 * Le motif est celui que `WebVitals` portait en copie privée depuis le
 * 2026-05-17 ; il est déplacé ici pour qu'il n'existe qu'une source. Deux
 * gardes rédigées séparément pour le même périmètre divergent — c'est
 * précisément ce qui est arrivé : `SpeculationRules` en avait écrit une autre,
 * qui ne pouvait jamais être vraie (voir le docstring de ce composant).
 */
const ROUTES_CONSOLE = /^\/(?:fr|en)?\/?[^/]*admin/i;

/**
 * Vrai si ce chemin est celui de la console admin.
 *
 * ⚠️ Volontairement large : un premier segment public contenant « admin »
 * serait traité comme la console. Le coût d'un faux positif est de renoncer à
 * une mesure ou à un préchargement sur cette page ; le coût d'un faux négatif
 * est de transmettre l'URL secrète à un tiers, ou de précharger la console.
 */
export function urlEstConsoleAdmin(pathname: string | null | undefined): boolean {
  if (typeof pathname !== "string" || pathname.length === 0) return false;
  return ROUTES_CONSOLE.test(pathname);
}

/**
 * Vrai si la page AFFICHÉE est la console admin — chemin OU coquille présente.
 *
 * 🔑 LE DOM EST LE SIGNAL SÛR, LE CHEMIN N'EST QU'UN APPOINT. `urlEstConsoleAdmin`
 * suppose que le préfixe contient « admin » ; rien ne le garantit, puisqu'il est
 * rotatif et qu'un préfixe est justement d'autant meilleur qu'il ne s'annonce
 * pas. La coquille, elle, est posée par le layout admin lui-même
 * (`.admin-layout-v2` pour une session ouverte, `.admin-layout` pour l'écran de
 * connexion) et c'est déjà le sélecteur dont ce layout se sert pour masquer
 * l'en-tête et le pied de page publics.
 *
 * À n'appeler que depuis un effet client — au rendu serveur, `document` n'existe
 * pas et la fonction se rabat sur le seul chemin.
 */
export function pageEstConsoleAdmin(pathname: string | null | undefined): boolean {
  if (urlEstConsoleAdmin(pathname)) return true;
  if (typeof document === "undefined") return false;
  // `.cc-app` : la console contenus, qui a sa propre coquille.
  return document.querySelector(".admin-layout-v2, .admin-layout, .cc-app") !== null;
}

/** Vrai si AUCUNE mesure ne doit partir de la page affichée : jeton dans l'adresse ou console. */
export function pagePrivee(pathname: string | null | undefined): boolean {
  return urlPorteUnSecret(pathname) || pageEstConsoleAdmin(pathname);
}

/**
 * Pages où AUCUNE balise de mesure de performance ne doit partir (Score IA TPE-PME, `/diagnostic`).
 *
 * Le Score promet que « rien ne part » tant que la personne n'a pas coché la case de
 * l'Observatoire et pressé le bouton. Or `WebVitals` poste à chaque page un lot de mesures vers
 * `/api/vitals`, avec l'URL complète et, pour l'INP, le SÉLECTEUR de l'élément touché
 * (position de la ligne cliquée dans la liste de réponses) : une trace qui ressemble à une réponse
 * et que le test T-3 (« aucune requête POST avant la case ») refuse. Ce n'est pas un secret d'URL
 * (Plausible, sans cookie ni propriété, reste actif ici) : c'est une garde propre à la mesure de
 * performance côté serveur. Lighthouse post-déploiement continue de mesurer la page.
 */
const ROUTES_SANS_MESURE_PERF = /^\/(?:[a-z]{2}\/)?diagnostic(?:\/|$)/i;

export function urlSansMesureDePerformance(pathname: string | null | undefined): boolean {
  if (typeof pathname !== "string" || pathname.length === 0) return false;
  return ROUTES_SANS_MESURE_PERF.test(pathname);
}
