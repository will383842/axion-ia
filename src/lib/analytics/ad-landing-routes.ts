// Routes d'atterrissage publicitaire — exemptées de Microsoft Clarity, donc
// de la bannière de consentement.
//
// ── Le problème observé ───────────────────────────────────────────────────
// Capture mobile du 2026-08-12 sur `/fr/diagnostic` (iPhone 13, 390 px) : la
// bannière de consentement occupe **48 % du premier écran**. Un visiteur venu
// d'une publicité vidéo voit la marque, trois lignes de preuve, la moitié d'un
// titre — puis un pavé blanc sur les cookies. C'est le premier contact avec
// Axion-IA, payé au clic, et il porte sur Microsoft Clarity.
//
// ── Pourquoi la solution est de ne PAS charger Clarity ────────────────────
// La bannière n'existe que pour Clarity. Plausible est auto-hébergé, anonyme et
// SANS COOKIE : la doctrine du site le déclare explicitement toujours actif,
// sans consentement. Sur ces pages, Clarity n'apporte rien qui vaille la moitié
// du premier écran — les événements de tunnel (`Simulator …`, `Landing …`)
// partent tous par Plausible.
//
// ⚠️ La bonne façon de faire disparaître la bannière est de supprimer la CAUSE,
// pas de masquer l'effet. Cacher la bannière en CSS tout en chargeant Clarity
// déposerait des cookies tiers sans consentement : ce serait un manquement
// caractérisé, pas une optimisation. `Clarity` et `CookieConsent` renvoient donc
// tous deux `null` sur ces routes — aucun script tiers n'est chargé, donc aucun
// consentement n'est requis (position constante de la CNIL).
//
// Ces composants étant déjà clients, le test se fait sur `usePathname()` : aucun
// appel à `headers()`, donc aucune bascule du site en rendu dynamique.

/**
 * Segments de route concernés, sans préfixe de langue.
 *
 * ── `/roi` ajoutée le 2026-08-14, contre l'avis initial ──────────────────
 * Ce commentaire disait auparavant : « `/roi` n'y figure pas : c'est une page
 * publique indexée, où Clarity garde tout son intérêt. » La capture mobile a
 * tranché autrement. Sur `/fr/roi`, la bannière occupait environ 45 % du
 * premier écran d'un visiteur venu de Google — c'est-à-dire de quelqu'un qui
 * n'a jamais vu le site et décide en trois secondes s'il reste.
 *
 * Le calcul est simple : une carte de chaleur sur une page dont le premier
 * écran est couvert par un pavé de consentement n'apprend pas grand-chose,
 * alors que le pavé, lui, coûte des visiteurs à chaque première visite. On
 * garde Plausible (anonyme, sans cookie, toujours actif) et on renonce à
 * Clarity ICI — pas ailleurs.
 *
 * 2026-11-20 — `/diagnostic` n'est plus une page publicitaire : elle porte le Score IA TPE-PME,
 * questionnaire INDEXÉ dont les réponses ne doivent jamais être vues par un outil d'enregistrement
 * de session. On la GARDE donc ici : pas de Clarity (ni de bannière) sur ce parcours.
 *
 * ⚠️ Reste vrai : la bannière disparaît parce qu'AUCUN script tiers n'est
 * chargé, jamais parce qu'on la masque. La distinction est tout.
 */
const AD_LANDING_SEGMENTS = [
  "/diagnostic",
  "/simulateur",
  "/roi",
  // Questionnaire du Baromètre 2027 : réponses libres, aucun outil d'enregistrement de session.
  "/questionnaire-barometre-ia-2027",
] as const;

/**
 * True si le chemin est une page d'atterrissage publicitaire.
 */
export function isAdLandingRoute(pathname: string | null | undefined): boolean {
  return correspond(pathname, AD_LANDING_SEGMENTS);
}

/**
 * Les écrans de FIN du parcours d'appel — confirmation, annulation, report.
 *
 * ── Ajoutés le 2026-09-02, après la passe au téléphone ───────────────────
 * Mesuré sur iPhone 375 px, en prod : la bannière de consentement prenait
 * 40 % de l'écran de `/appel/confirme?incertain=1` et recouvrait exactement
 * les deux phrases qui comptent — « vous recevrez un e-mail » et « merci de ne
 * pas réserver à nouveau ». Rendue compacte, elle en prenait encore 24 % et les
 * recouvrait toujours.
 *
 * Ces pages ont deux particularités qui tranchent :
 * — on y arrive depuis un e-mail, souvent au téléphone, pour UN geste (lire,
 *   annuler, déplacer). Un prospect qui veut se décommander et tombe d'abord
 *   sur un pavé de cookies ne se décommande pas : il ne vient pas.
 * — elles affichent le détail d'un rendez-vous nominatif. Un replay de session
 *   (Clarity) ou un pixel publicitaire (LinkedIn) n'y a rien à faire.
 *
 * Même règle que les pages d'atterrissage : aucun script tiers n'y est chargé,
 * donc aucun consentement n'est requis, donc pas de bannière. Plausible
 * (anonyme, sans cookie) continue de compter la visite.
 *
 * ⚠️ `/appel` et `/appel/reserver` n'y figurent PAS : ce sont les pages
 * d'entrée du seul entonnoir du site, où la carte de chaleur garde son sens.
 */
const FIN_DE_PARCOURS_SEGMENTS = ["/appel/confirme", "/appel/annuler", "/appel/reporter"] as const;

/**
 * True si le chemin est un écran de fin du parcours d'appel.
 */
export function isFinDeParcoursAppel(pathname: string | null | undefined): boolean {
  return correspond(pathname, FIN_DE_PARCOURS_SEGMENTS);
}

/**
 * Le widget des offres d'emploi, affiché dans un cadre (iframe) sur le site d'un tiers.
 *
 * Recette du 2026-12-24 : le bandeau de cookies couvrait le bas du widget, chez l'hôte. Ce visiteur n'est pas sur
 * notre site : ni outil de mesure tiers, ni demande de consentement chez quelqu'un d'autre. L'outil qui fabrique le
 * widget (`/carrieres/widget-builder`) est une page du site : il n'est PAS concerné.
 */
const WIDGETS_EMBARQUES_SEGMENTS = ["/carrieres/widget", "/careers/widget"] as const;

/**
 * True si le chemin est un widget affiché chez un tiers.
 */
export function isWidgetEmbarque(pathname: string | null | undefined): boolean {
  return correspond(pathname, WIDGETS_EMBARQUES_SEGMENTS);
}

/**
 * 🔑 LA question que posent `Clarity`, `LinkedInInsight` et `CookieConsent`.
 *
 * Les trois DOIVENT lire la même fonction : si la bannière disparaissait sur
 * une route où un script tiers se charge encore, on déposerait des cookies
 * tiers sans consentement — un manquement, pas une optimisation. Et si un
 * script se taisait sans que la bannière disparaisse, on demanderait un
 * consentement pour rien.
 */
export function isRouteSansScriptsTiers(pathname: string | null | undefined): boolean {
  return isAdLandingRoute(pathname) || isFinDeParcoursAppel(pathname) || isWidgetEmbarque(pathname);
}

/**
 * Compare le chemin APRÈS retrait du préfixe de langue (`/fr`, `/en`), de façon
 * à couvrir les deux locales sans les énumérer.
 */
function correspond(pathname: string | null | undefined, segments: ReadonlyArray<string>): boolean {
  if (!pathname) return false;
  const withoutLocale = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "");
  return segments.some(
    (segment) => withoutLocale === segment || withoutLocale.startsWith(`${segment}/`),
  );
}
