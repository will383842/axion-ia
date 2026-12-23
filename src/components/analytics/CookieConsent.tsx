"use client";
// use-client: lit/écrit localStorage + state UI banner, intrinsèquement client.
//
// CookieConsent — Banner CMP minimaliste RGPD-compliant.
//
// Méta-cert 2026-05-15 AGENT 21 P0-C — gate Microsoft Clarity sur consent
// explicite (cookies `_clck` / `_clsk` + transfert UE→US).
//
// Architecture :
//  - Plausible self-hosted EU (sans cookie) reste TOUJOURS actif — pas de
//    consent requis (avis CNIL 2022 sur les analytics anonymisés).
//  - Microsoft Clarity (US, cookies persistants) est GATÉ sur consent :
//    le composant `Clarity` ne charge le script qu'après `accepted`.
//  - Stockage : `localStorage.axion-cookie-consent-v2` = "accepted" | "declined"
//    + timestamp pour expiration CNIL 13 mois, avec repli cookie first-party.
//
// Hook `useAnalyticsConsent()` implémenté via `useSyncExternalStore` (pattern
// canonique React 19 — SSR-safe + subscribe-only, pas de setState dans
// useEffect).
//
// UX :
//  - Banner sticky bottom, terracotta border, fond cream backdrop-blur.
//  - 2 boutons explicites (refus = même hierarchy que accept, doctrine CNIL).
//  - Aucun cookie déposé tant que pas de clic visiteur.
//  - 📱 COMPACT AU TÉLÉPHONE. Mesuré le 2026-09-02 sur iPhone 375 px : le
//    bandeau prenait 249 px sur 629, soit 40 % de l'écran, et recouvrait sur
//    la page « nous vérifions votre réservation » exactement les deux phrases
//    qui comptent (« vous recevrez un e-mail », « ne réservez pas à nouveau »).
//    Sous `sm` : titre réservé aux lecteurs d'écran, texte 13 px raccourci,
//    deux boutons de 44 px côte à côte sur toute la largeur. L'information
//    reste complète : la finalité, le transfert, et le lien vers le détail.
//
// ⚠️ Le banner n'est JAMAIS rendu côté serveur (cf. `useIsHydrated`). Le HTML
// des 17k routes SSG est servi par Cloudflare (`cf-cache-status: HIT`) donc
// peint en ~100 ms, alors que les `onClick` React n'existent qu'une fois le
// bundle du layout hydraté (~284 KB gz / 22 chunks). Rendre le banner au SSR
// ouvrait une fenêtre de plusieurs centaines de ms (desktop) à quelques
// secondes (mobile 4G) pendant laquelle il était visible mais MORT au clic —
// c'était la cause du bug « le bandeau ne se ferme pas, parfois ».

import * as React from "react";
import { useLocale } from "next-intl";
import { usePathname } from "next/navigation";
// 🔑 Contexte qui porte le nonce de la requête au rendu serveur (SSR). Le chemin est écrit
// avec `/../` À DESSEIN : webpack, pour la compilation serveur seulement, réécrit toute
// requête qui contient `./` et finit par `.shared-runtime` vers l'instance VENDORISÉE de
// Next (celle que `App` de `app-render` fournit) ; `next/script` s'y prend de même, avec un
// import relatif. Avec le chemin direct `next/dist/shared/lib/…`, la couche SSR obtient une
// AUTRE instance du contexte, dont `nonce` reste vide (mesuré : le script sortait sans
// attribut sur la console). Côté navigateur le module est le vrai, sans effet utile.
import { HeadManagerContext } from "next/dist/client/../shared/lib/head-manager-context.shared-runtime";
import { isRouteSansScriptsTiers } from "@/lib/analytics/ad-landing-routes";
import { isRouteTunnelFacebook } from "@/lib/analytics/tunnel-facebook-routes";
import { ID_BANNIERE_CONSENTEMENT } from "@/lib/analytics/surface-console";
import { Link } from "@/i18n/navigation";
import { trackFunnel } from "@/lib/tracking";
import { UTM_KEYS } from "@/lib/utm";
import { COOKIE_PROVENANCE_REFUSEE } from "@/lib/arrivee-accord-cookies";
import { BANNIERE_SANS_META_EN, BANNIERE_SANS_META_FR } from "@/content/arrivee-notice";
import { CHEMIN_PRIVE_SOURCE, SEGMENT_JETON_SOURCE, cheminArriveeEstPublic } from "@/lib/arrivee";

// 🔴 v2 (2026-10-10, RGPD). La v1 a été posée par un bandeau qui ne nommait QUE
// Microsoft Clarity ; le pixel Meta est arrivé le 2026-09-03 (PR 963) sans changer
// la clé, si bien qu'un « accepté » donné pour Clarity valait consentement Meta.
// Un consentement ne vaut que pour ce qui était annoncé : la v1 n'est plus JAMAIS
// lue (ni « accepté » ni « refusé »), tout le monde revoit le bandeau une fois.
// Toute nouvelle finalité ajoutée au bandeau impose de passer en v3.
export const ANALYTICS_CONSENT_KEY = "axion-cookie-consent-v2";
const ANALYTICS_CONSENT_TS_KEY = "axion-cookie-consent-v2:ts";
const ANALYTICS_CONSENT_EXPIRY_MS = 13 * 30 * 24 * 60 * 60 * 1000; // 13 mois CNIL
const CONSENT_CHANGE_EVENT = "axion-consent-changed";
// Choix par finalité (« Personnaliser ») : refus de la seule mesure de provenance, les autres finalités acceptées.
// Absent = provenance suit « Accepter ». Effacé par tout refus global et par le retrait du consentement.
const PROVENANCE_REFUSEE_KEY = COOKIE_PROVENANCE_REFUSEE;

function provenanceRefusee(): boolean {
  try {
    return window.localStorage.getItem(PROVENANCE_REFUSEE_KEY) === "1";
  } catch {
    return false;
  }
}

function memoriserRefusProvenance(refusee: boolean): void {
  try {
    if (refusee) window.localStorage.setItem(PROVENANCE_REFUSEE_KEY, "1");
    else window.localStorage.removeItem(PROVENANCE_REFUSEE_KEY);
  } catch {
    // Stockage indisponible : le cookie ci-dessous (lu par le serveur) porte le refus.
  }
  try {
    // Miroir lisible par le serveur : la page de rendez-vous n'envoie la provenance à Calendly qu'avec l'accord.
    document.cookie = refusee
      ? `${COOKIE_PROVENANCE_REFUSEE}=1; path=/; max-age=${13 * 30 * 24 * 3600}; SameSite=Lax`
      : `${COOKIE_PROVENANCE_REFUSEE}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // Stockage indisponible : le refus tient pour cette page seulement (aucun envoi n'a lieu).
  }
}

export type ConsentValue = "accepted" | "declined" | "unknown";
export type ConsentChoice = "accepted" | "declined";

/**
 * Snapshot mémoire = SOURCE DE VÉRITÉ UNIQUE du consent.
 *
 * Auparavant le composant maintenait deux états concurrents (`dismissed` en
 * state React + la valeur localStorage), qui pouvaient diverger : si
 * `setItem` throw (iOS « Bloquer tous les cookies », quota, navigation
 * privée), le banner était masqué par `dismissed` mais rien n'était persisté
 * → au rechargement suivant il revenait, indéfiniment.
 *
 * Désormais le choix vit d'abord ici (module-level : survit aux remounts et
 * aux navigations client), et la persistance est best-effort par-dessus.
 * `null` = pas encore lu depuis le stockage.
 */
let snapshot: ConsentValue | null = null;

/** Réinitialise le cache mémoire — réservé aux tests. */
export function __resetConsentSnapshotForTests(): void {
  snapshot = null;
}

function isFresh(ts: number): boolean {
  // ts absent (0) = ancienne écriture sans timestamp → considérée valide.
  return !ts || Date.now() - ts <= ANALYTICS_CONSENT_EXPIRY_MS;
}

function normalize(raw: string | null | undefined): ConsentChoice | null {
  if (raw === "accepted") return "accepted";
  if (raw === "declined") return "declined";
  return null;
}

function readLocalStorage(): ConsentValue | null {
  try {
    const stored = normalize(window.localStorage.getItem(ANALYTICS_CONSENT_KEY));
    if (!stored) return null;
    const ts = Number(window.localStorage.getItem(ANALYTICS_CONSENT_TS_KEY) ?? "0");
    return isFresh(ts) ? stored : "unknown"; // expiré CNIL → re-demander
  } catch {
    // Sprint A11y 2026-05-17 — localStorage peut throw en mode privé
    // Safari historique ou si quota dépassé. Fail-soft = on tente le cookie.
    return null;
  }
}

/**
 * Repli cookie first-party. Couvre les cas où `localStorage` est indisponible
 * mais les cookies passent, et l'éviction ITP de Safari (qui purge
 * localStorage après 7 jours sans interaction, mais pas ce cookie).
 *
 * Stocker le choix de consentement est lui-même exempté de consentement
 * (ePrivacy — strictement nécessaire ; la CNIL l'admet explicitement).
 * Format : `accepted|1720000000`.
 */
function readCookie(): ConsentValue | null {
  try {
    const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${ANALYTICS_CONSENT_KEY}=([^;]*)`));
    const raw = match?.[1];
    if (!raw) return null;
    const [rawValue, rawTs] = decodeURIComponent(raw).split("|");
    const stored = normalize(rawValue);
    if (!stored) return null;
    return isFresh(Number(rawTs ?? "0")) ? stored : "unknown";
  } catch {
    return null;
  }
}

function readPersisted(): ConsentValue {
  return readLocalStorage() ?? readCookie() ?? "unknown";
}

export function readAnalyticsConsent(): ConsentValue {
  if (typeof window === "undefined") return "unknown";
  snapshot ??= readPersisted();
  return snapshot;
}

function persist(value: ConsentChoice, ts: number): void {
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, value);
    window.localStorage.setItem(ANALYTICS_CONSENT_TS_KEY, String(ts));
  } catch {
    // Fail-soft — le cookie ci-dessous prend le relais.
  }
  try {
    const maxAge = Math.floor(ANALYTICS_CONSENT_EXPIRY_MS / 1000);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${ANALYTICS_CONSENT_KEY}=${encodeURIComponent(`${value}|${ts}`)}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
  } catch {
    // Fail-soft — le snapshot mémoire garde le choix pour cet onglet.
  }
}

function clearPersisted(): void {
  try {
    window.localStorage.removeItem(ANALYTICS_CONSENT_KEY);
    window.localStorage.removeItem(ANALYTICS_CONSENT_TS_KEY);
  } catch {
    // Fail-soft.
  }
  try {
    document.cookie = `${ANALYTICS_CONSENT_KEY}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // Fail-soft.
  }
}

function emit(): void {
  // Le `storage` natif ne fire que sur les AUTRES onglets — il faut un custom
  // event sur l'onglet courant pour que `useSyncExternalStore` re-render.
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGE_EVENT));
}

/**
 * Enregistre le choix visiteur.
 *
 * Le snapshot mémoire est mis à jour AVANT la persistance et l'event est émis
 * dans tous les cas : même si localStorage ET le cookie échouent, le banner se
 * ferme et le choix tient pour la session — on ne bloque jamais l'UI sur le
 * stockage.
 */
export function writeAnalyticsConsent(value: ConsentChoice): void {
  if (typeof window === "undefined") return;
  snapshot = value;
  persist(value, Date.now());
  // Un refus (bandeau ou « Préférences cookies ») efface aussi le cookie de
  // provenance qu'un « Accepter » antérieur aurait posé.
  if (value === "declined") {
    memoriserRefusProvenance(false);
    effacerProvenance();
  }
  emit();
}

/** Retrait du consentement (RGPD art. 7.3) — ré-affiche le banner. */
export function resetAnalyticsConsent(): void {
  if (typeof window === "undefined") return;
  snapshot = "unknown";
  clearPersisted();
  memoriserRefusProvenance(false);
  effacerProvenance();
  emit();
}

function subscribeConsent(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onSameTab = () => onChange();
  const onOtherTab = () => {
    // Un autre onglet a écrit : invalider le cache pour relire le stockage.
    snapshot = null;
    onChange();
  };
  window.addEventListener(CONSENT_CHANGE_EVENT, onSameTab);
  // Cross-tab : un autre onglet qui set localStorage déclenche `storage`.
  window.addEventListener("storage", onOtherTab);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, onSameTab);
    window.removeEventListener("storage", onOtherTab);
  };
}

function getServerSnapshot(): ConsentValue {
  return "unknown";
}

/**
 * Hook canonique React 19 pour lire l'état du consent analytics.
 *
 * Implémenté via `useSyncExternalStore` (SSR-safe + subscribe-only). Pas
 * de setState dans useEffect, conforme `react-hooks/set-state-in-effect`.
 */
export function useAnalyticsConsent(): ConsentValue {
  return React.useSyncExternalStore(subscribeConsent, readAnalyticsConsent, getServerSnapshot);
}

const subscribeNoop = () => () => {};
const snapshotTrue = () => true;
const snapshotFalse = () => false;

/**
 * `false` au SSR et pendant le rendu d'hydratation, `true` ensuite.
 *
 * Même pattern `useSyncExternalStore` que ci-dessus (donc pas de setState dans
 * un effect, conforme `react-hooks/set-state-in-effect`) : React utilise
 * `getServerSnapshot` pour le rendu d'hydratation — qui matche donc le HTML —
 * puis re-render avec `true` une fois hydraté.
 */
export function useIsHydrated(): boolean {
  return React.useSyncExternalStore(subscribeNoop, snapshotTrue, snapshotFalse);
}

/**
 * 🔴 Lot LCP (2026-09-02) — le bandeau est rendu CÔTÉ SERVEUR, et ses boutons
 * marchent AVANT l'hydratation.
 *
 * Historique, pour ne pas y retomber :
 *   1. Le bandeau était dans le HTML statique, mais ses `onClick` n'existaient
 *      qu'après hydratation (~284 KB gz) : boutons morts pendant des secondes
 *      sur mobile — « le bandeau ne se ferme pas, parfois ».
 *   2. Correctif : ne rien rendre avant l'hydratation (`useIsHydrated`). Les
 *      boutons ne sont plus jamais morts… et le bandeau devient l'ÉLÉMENT LCP
 *      de /contact et /appel : le plus grand bloc de texte peint, peint au
 *      moment de l'hydratation. Runner 2026-09-02 : LCP mobile 4,2–4,5 s sur
 *      /contact, 6,8–9,7 s sur /appel — le temps que le JS arrive.
 *   3. Ici : le HTML statique porte le bandeau (peint avec la page, donc au
 *      FCP) ET un script en ligne de quelques lignes, exécuté à l'analyse du
 *      document, qui (a) cache le bandeau si un choix frais est déjà enregistré
 *      et (b) rend les deux boutons opérationnels tout de suite, avec EXACTEMENT
 *      la même persistance que `writeAnalyticsConsent` (mêmes clés, même
 *      format de cookie, même événement). Quand React hydrate, il relit le
 *      stockage et retire le bandeau si un choix a été fait entre-temps.
 *
 * Le script est DÉRIVÉ des constantes du module (clés, durée, nom
 * d'événement) : une seule source. La CSP publique (« soft ») autorise l'inline.
 *
 * ⚠️ 2026-09-02 — cette phrase affirmait « en mode strict (admin) ce composant
 * n'est pas monté ». C'était FAUX, et mesuré : le bandeau s'affichait sur la
 * console, y compris sur l'écran « Conformité & mode auditeur », et son script
 * en ligne y était refusé par la CSP stricte à chaque page. Le composant EST
 * monté sur la console — le layout racine enveloppe tout, un layout imbriqué
 * s'ajoute à son parent sans jamais le remplacer. Il y est désormais neutralisé
 * en deux temps : le garde `estSurfaceConsole()` ci-dessous côté client, et une
 * règle CSS du layout admin pour le rendu SERVEUR, que le client ne répare pas.
 */
// L'identifiant vit dans `lib/analytics/surface-console.ts` : le layout admin
// (Server Component) doit pouvoir le lire pour masquer le bandeau sur la
// console, et il ne peut pas importer un module « use client » pour cela.
const BANNER_ID = ID_BANNIERE_CONSENTEMENT;

// Cookie de provenance après « Accepter » : cf. `envoyerProvenanceApresAccord`.
const ROUTE_PROVENANCE = "/api/utm-consent";
const DRAPEAU_PROVENANCE = "__axionProvenanceEnvoyee";

export const SCRIPT_AVANT_HYDRATATION = [
  "(function(){",
  `var K=${JSON.stringify(ANALYTICS_CONSENT_KEY)},T=${JSON.stringify(ANALYTICS_CONSENT_TS_KEY)},E=${ANALYTICS_CONSENT_EXPIRY_MS},V=${JSON.stringify(CONSENT_CHANGE_EVENT)};`,
  `var el=document.getElementById(${JSON.stringify(BANNER_ID)});if(!el)return;`,
  "function frais(ts){return !ts||Date.now()-ts<=E}",
  "function lu(){",
  'try{var v=localStorage.getItem(K);if(v==="accepted"||v==="declined"){return frais(Number(localStorage.getItem(T)||"0"))?v:"unknown"}}catch(e){}',
  'try{var m=document.cookie.match(new RegExp("(?:^|;\\s*)"+K+"=([^;]*)"));if(m&&m[1]){var p=decodeURIComponent(m[1]).split("|");if(p[0]==="accepted"||p[0]==="declined"){return frais(Number(p[1]||"0"))?p[0]:"unknown"}}}catch(e){}',
  'return "unknown"}',
  'if(lu()!=="unknown"){el.hidden=true;return}',
  "function poser(v){var ts=Date.now();",
  "try{localStorage.setItem(K,v);localStorage.setItem(T,String(ts))}catch(e){}",
  'try{document.cookie=K+"="+encodeURIComponent(v+"|"+ts)+"; path=/; max-age="+Math.floor(E/1000)+"; SameSite=Lax"+(location.protocol==="https:"?"; Secure":"")}catch(e){}',
  "el.hidden=true;try{window.dispatchEvent(new CustomEvent(V))}catch(e){}",
  'if(v==="accepted")prov();else del()}',
  // Même effacement que `effacerProvenance`.
  `function del(){try{delete window[${JSON.stringify(DRAPEAU_PROVENANCE)}];fetch(${JSON.stringify(ROUTE_PROVENANCE)},{method:"DELETE",credentials:"same-origin",keepalive:true}).catch(function(){})}catch(e){}}`,
  // Même envoi que `envoyerProvenanceApresAccord`, même drapeau, mêmes clés.
  `function prov(){try{if(window[${JSON.stringify(DRAPEAU_PROVENANCE)}])return;try{if(localStorage.getItem(${JSON.stringify(PROVENANCE_REFUSEE_KEY)})==="1")return}catch(e){}var q=new URLSearchParams(location.search),o={},n=0,C=${JSON.stringify(UTM_KEYS)};`,
  "for(var j=0;j<C.length;j++){var x=q.get(C[j]);if(x){o[C[j]]=x;n++}}",
  // C7a : page d'arrivée (chemin seul) et HÔTE du référent seul ; jamais la requête ni l'adresse entière.
  `var pa=location.pathname;if(pa&&pa.length<=300&&!new RegExp(${JSON.stringify(CHEMIN_PRIVE_SOURCE)},"i").test(pa)&&!new RegExp(${JSON.stringify(SEGMENT_JETON_SOURCE)}).test(pa)){o.pa=pa;n++;try{if(document.referrer){var rh=new URL(document.referrer).hostname;if(rh)o.rh=rh}}catch(e){}}`,
  `if(!n)return;window[${JSON.stringify(DRAPEAU_PROVENANCE)}]=true;fetch(${JSON.stringify(ROUTE_PROVENANCE)},{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(o),credentials:"same-origin",keepalive:true}).catch(function(){})}catch(e){}}`,
  'var bs=el.querySelectorAll("[data-consent]");',
  'for(var i=0;i<bs.length;i++){(function(b){b.addEventListener("click",function(){poser(b.getAttribute("data-consent"))})})(bs[i])}',
  "})();",
].join("");

/**
 * 🔴 Cookie de provenance `axion_utm` APRÈS consentement (décision de Will,
 * 2026-10-26). Le proxy ne le pose plus à l'arrivée : c'est la bannière qui,
 * après « Accepter » — et seulement là —, envoie les `utm_*` de l'adresse
 * COURANTE à `POST /api/utm-consent`, qui filtre et pose le cookie HttpOnly.
 * Rien n'est gardé avant le clic (ni stockage de session, ni mémoire) : si
 * l'adresse n'a plus d'`utm_*` au moment du clic, rien n'est déposé.
 *
 * Le drapeau `window` évite le double envoi quand le bandeau rendu au serveur
 * est hydraté : le clic déclenche alors l'écouteur du script en ligne ET le
 * `onClick` React, dans cet ordre.
 */
export function envoyerProvenanceApresAccord(): void {
  try {
    const w = window as unknown as Record<string, unknown>;
    if (w[DRAPEAU_PROVENANCE]) return;
    if (provenanceRefusee()) return;
    const q = new URLSearchParams(window.location.search);
    const utm: Record<string, string> = {};
    for (const cle of UTM_KEYS) {
      const v = q.get(cle);
      if (v) utm[cle] = v;
    }
    // C7a — page d'arrivée (chemin seul, sans requête) et HÔTE du référent seul. Le serveur les
    // ignore tant que `PROSPECTS_ARRIVEE_ENABLED` est éteint.
    // Page privée ou porteuse d'un jeton (portail, espace-formateur…) : ni `pa` ni `rh`.
    const pa = window.location.pathname;
    if (pa && pa.length <= 300 && cheminArriveeEstPublic(pa, null)) {
      utm["pa"] = pa;
      try {
        const rh = document.referrer ? new URL(document.referrer).hostname : "";
        if (rh) utm["rh"] = rh;
      } catch {
        // Référent illisible : pas de `rh`.
      }
    }
    if (Object.keys(utm).length === 0) return;
    w[DRAPEAU_PROVENANCE] = true;
    void fetch(ROUTE_PROVENANCE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(utm),
      credentials: "same-origin",
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Fail-soft — une mesure perdue, jamais un bandeau bloqué.
  }
}

/**
 * Retrait du consentement → `DELETE /api/utm-consent`. Le cookie `axion_utm`
 * est HttpOnly : seul le serveur peut l'effacer. Appelé par « Refuser » (via
 * `writeAnalyticsConsent("declined")`) et par `resetAnalyticsConsent`, en
 * React comme dans le script en ligne. Le drapeau d'envoi est levé : un
 * « Accepter » ultérieur sur la même page renvoie la provenance.
 * Sans effet nuisible si aucun cookie n'existe : la réponse l'expire.
 */
export function effacerProvenance(): void {
  try {
    delete (window as unknown as Record<string, unknown>)[DRAPEAU_PROVENANCE];
    void fetch(ROUTE_PROVENANCE, {
      method: "DELETE",
      credentials: "same-origin",
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Fail-soft — jamais un bandeau bloqué.
  }
}

/**
 * Réponse donnée AU BANDEAU (et non dans « Préférences cookies »). Émet
 * l'événement anonyme « Consent Banner Answered » : sans ce taux d'acceptation,
 * on ne saurait pas quelle part des visiteurs d'une publicité le pixel peut
 * voir. La balise en base ne part que sur les pages des tunnels (`funnelKeyFromPath`),
 * jamais sous le Tour France IA (seule « Call Booking Viewed » y est journalisée) ; Plausible, lui, est sans cookie. ⚠️ Un clic donné
 * AVANT l'hydratation est traité par le script en ligne, pas par React : il
 * n'est pas compté (rare, et sans effet sur la décision).
 */
function repondreAuBandeau(choix: ConsentChoice): void {
  // « Accepter » global : le choix affiché = le choix appliqué, un refus de provenance mémorisé tombe.
  if (choix === "accepted") memoriserRefusProvenance(false);
  writeAnalyticsConsent(choix);
  if (choix === "accepted") envoyerProvenanceApresAccord();
  trackFunnel("Consent Banner Answered", { step: choix });
}

/**
 * « Personnaliser » : choix par finalité. `mesure` = Microsoft Clarity (et Meta sur le tunnel Facebook) ;
 * `provenance` = page, canal et campagne d'arrivée. Sans `mesure`, tout est refusé (la provenance n'est
 * jamais envoyée seule). Avec `mesure` sans `provenance`, le consentement est « accepté » et la provenance
 * reste refusée : rien n'est envoyé ni déposé.
 */
function repondreParFinalite(mesure: boolean, provenance: boolean): void {
  if (!mesure) {
    writeAnalyticsConsent("declined");
    trackFunnel("Consent Banner Answered", { step: "declined" });
    return;
  }
  memoriserRefusProvenance(!provenance);
  writeAnalyticsConsent("accepted");
  if (provenance) envoyerProvenanceApresAccord();
  else effacerProvenance();
  trackFunnel("Consent Banner Answered", { step: "accepted" });
}

/**
 * `refonte` : vrai seulement quand l'en-tête v2027 est affiché. Pose `data-cookies-2027` : la feuille
 * `nav-2027.css` (chargée avec l'en-tête 2027 seulement) compacte alors le bandeau au téléphone.
 * Sans la prop, rien ne change pour le public.
 */
export function CookieConsent({ refonte = false }: { refonte?: boolean } = {}) {
  const locale = useLocale();
  const isFr = locale === "fr";
  const consent = useAnalyticsConsent();
  const pathname = usePathname();
  const [perso, setPerso] = React.useState(false);
  // Décochées par défaut : aucune case précochée (CJUE, Planet49).
  const [choixMesure, setChoixMesure] = React.useState(false);
  const [choixProvenance, setChoixProvenance] = React.useState(false);
  // 🔴 2026-12-05 — LE NONCE DU SCRIPT EN LIGNE. Sur la console (CSP stricte :
  // `nonce` + `strict-dynamic`, sans `unsafe-inline`), ce `<script>` n'en portait
  // pas : Chromium le refusait à CHAQUE page (« Executing inline script violates
  // the following Content Security Policy directive », hachage sha256-F7uCrh…),
  // et la spéc 17 des apporteurs, qui exige une console propre, rougissait sur
  // `17.liste` (premier cas d'une suite en série : les 64 suivants sautaient).
  // Le nonce de la requête est celui que Next range dans `HeadManagerContext` (instance vendorisée, cf. l'import)
  // pour ses propres scripts ; il n'existe qu'au rendu d'une requête (console,
  // dynamique). Sur les pages publiques prérendues il est absent : aucun attribut,
  // et la CSP souple (`unsafe-inline`) laisse passer, comme avant. On ne lit PAS
  // `headers()` ici : le layout racine resterait statique pour les pages publiques.
  const nonce = React.useContext(HeadManagerContext)?.nonce;

  // Pages d'atterrissage publicitaire et écrans de fin du parcours d'appel :
  // aucun script tiers n'y est chargé (`Clarity` et `LinkedInInsight` s'y
  // abstiennent), donc aucun consentement n'est requis et la bannière n'a pas
  // lieu d'être. Elle occupait 48 % du premier écran d'une page payée au clic,
  // et 40 % de l'écran « nous vérifions votre réservation » — en recouvrant
  // les deux phrases qui comptaient.
  // ⚠️ Ce retrait n'est légitime QUE parce qu'aucun script tiers ne se charge
  // sur ces routes. Masquer la bannière sans supprimer le dépôt de cookies
  // serait un manquement. Les trois composants lisent la MÊME fonction, pour
  // qu'on ne puisse pas en modifier un sans voir les autres.
  if (isRouteSansScriptsTiers(pathname)) return null;
  // 🔴 2026-09-02 — LA CONSOLE : le masquage est CÔTÉ LAYOUT ADMIN, en CSS, et
  // surtout PAS ici.
  //
  // La bannière s'affichait sur la console, par-dessus l'écran « Conformité &
  // mode auditeur » que lit l'auditrice. Le premier correctif a été un garde
  // `if (estSurfaceConsole()) return null` posé ICI — et il ne marchait pas.
  // Mesuré : le bandeau restait à l'écran, et le navigateur disait pourquoi —
  // « A tree hydrated but some attributes of the server rendered HTML didn't
  // match the client properties. **This won't be patched up.** » Depuis le
  // correctif de CLS, cette bannière est rendue au SERVEUR ; React 19 ne
  // supprime pas une branche que le serveur a écrite, et le garde ne faisait
  // donc qu'ajouter une divergence d'hydratation à chaque page de la console.
  //
  // 🔑 Un garde qui ne s'exécute qu'au client ne peut pas dé-rendre ce que le
  // serveur a déjà rendu. Le masquage vit là où il peut agir dès le premier
  // rendu : dans la feuille de style injectée par le layout admin, exactement
  // comme l'en-tête et le pied de page publics, et pour la même raison.
  // Cf. `lib/analytics/surface-console.ts`.

  // Pendant l'hydratation, `useSyncExternalStore` rend le cliché serveur
  // (« unknown ») : le premier rendu client reproduit le HTML statique, puis
  // relit le stockage et retire le bandeau si un choix existe. Les boutons,
  // eux, vivent déjà : le script en ligne ci-dessous les a branchés.
  if (consent !== "unknown") return null;

  // Tunnel Facebook (2026-09-03) : le pixel Meta s'y charge après acceptation,
  // en plus de Clarity. La bannière DOIT le nommer là où il se charge : un
  // consentement donné à « Clarity » ne couvre pas Meta. Même fonction que
  // `MetaPixel` : on ne peut pas déplacer le pixel sans déplacer le texte.
  const avecMeta = isRouteTunnelFacebook(pathname);

  return (
    <>
      <div
        id={BANNER_ID}
        // Le script en ligne (l. ~340) retire la bannière AVANT l'hydratation quand un choix existe :
        // le DOM diffère alors volontairement du HTML serveur, sur cet élément seulement.
        suppressHydrationWarning
        data-cookies-2027={refonte ? "" : undefined}
        role="dialog"
        aria-labelledby="cookie-consent-title"
        aria-describedby="cookie-consent-body"
        // 🔴 Police SYSTÈME, délibérément (2026-09-02, mesure mobile du runner).
        // Depuis que le bandeau est rendu côté serveur, il est peint AVANT
        // l'arrivée de Manrope : le swap de police change sa hauteur et décale la
        // page — 0,052 sur /fr, 0,062 sur /contact, 0,049 sur /appel, cause
        // « Web font loaded » vérifiée dans `layout-shifts`. Avant le rendu
        // serveur, le bandeau apparaissait APRÈS les polices et le problème
        // n'existait pas : c'est une régression introduite avec le gain de LCP
        // (/appel 9 690 → 1 268 ms), pas un défaut préexistant.
        //
        // Le bandeau est une pièce d'INTERFACE, pas du contenu éditorial : lui
        // retirer la police de marque ne coûte rien de visible et supprime le
        // swap, donc le décalage. Les autres décalages « Web font loaded » (titres
        // et paragraphes éditoriaux) relèvent d'un lot police à part.
        style={{
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, Roboto, Helvetica, Arial, sans-serif',
        }}
        className="bg-bg/95 border-terracotta-deep fixed right-0 bottom-0 left-0 z-50 border-t shadow-lg backdrop-blur"
      >
        <div className="cc-in mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-4">
          <div className="flex flex-col gap-1">
            <p
              id="cookie-consent-title"
              className="text-fg sr-only text-base font-semibold tracking-tight sm:not-sr-only"
            >
              {isFr ? "Cookies de mesure" : "Measurement cookies"}
            </p>
            <p
              id="cookie-consent-body"
              className="text-fg-soft max-w-2xl text-[13px] leading-snug sm:text-sm"
            >
              {avecMeta
                ? isFr
                  ? "Plausible (anonyme, UE, sans cookie) est toujours actif. Acceptez-vous en plus le pixel Meta (mesure de la campagne Facebook et reciblage, cookies _fbp et _fbc, transfert UE vers les USA sous clauses types), Microsoft Clarity (heatmaps et replay anonymisés) et la mesure de votre provenance (page d'arrivée, type de site d'origine, campagne), rattachée à votre demande si vous nous contactez ? "
                  : "Plausible (anonymous, EU, cookie-less) is always active. Do you also accept the Meta pixel (Facebook campaign measurement and retargeting, _fbp and _fbc cookies, EU to US transfer under SCC), Microsoft Clarity (anonymized heatmaps and replay) and measurement of your origin (arrival page, type of referring site, campaign), attached to your request if you contact us? "
                : isFr
                  ? BANNIERE_SANS_META_FR
                  : BANNIERE_SANS_META_EN}
              <Link
                href="/cookies"
                className="text-terracotta-deep hover:text-terracotta underline"
              >
                {isFr ? "Détails Cookies" : "Cookie details"}
              </Link>
              {" · "}
              <Link
                href="/sous-processeurs"
                className="text-terracotta-deep hover:text-terracotta underline"
              >
                {isFr ? "Sous-processeurs" : "Sub-processors"}
              </Link>
            </p>
            <button
              type="button"
              aria-expanded={perso}
              aria-controls="cookie-consent-perso"
              onClick={() => setPerso((v) => !v)}
              className="text-terracotta-deep hover:text-terracotta w-fit text-[13px] underline sm:text-sm"
            >
              {isFr ? "Personnaliser" : "Customize"}
            </button>
            {perso ? (
              <fieldset
                id="cookie-consent-perso"
                className="text-fg-soft flex flex-col gap-1 text-[13px] sm:text-sm"
              >
                <legend className="sr-only">
                  {isFr ? "Choix par finalité" : "Choice by purpose"}
                </legend>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={choixMesure}
                    onChange={(e) => {
                      setChoixMesure(e.target.checked);
                      if (!e.target.checked) setChoixProvenance(false);
                    }}
                  />
                  {isFr
                    ? avecMeta
                      ? "Mesure : Meta, Microsoft Clarity"
                      : "Mesure : Microsoft Clarity"
                    : avecMeta
                      ? "Measurement: Meta, Microsoft Clarity"
                      : "Measurement: Microsoft Clarity"}
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={choixProvenance}
                    disabled={!choixMesure}
                    onChange={(e) => setChoixProvenance(e.target.checked)}
                  />
                  {isFr ? "Provenance (page, canal, campagne)" : "Origin (page, channel, campaign)"}
                </label>
                <button
                  type="button"
                  onClick={() => repondreParFinalite(choixMesure, choixProvenance)}
                  className="border-border text-fg hover:bg-bg-soft mt-1 h-9 w-fit rounded-md border px-3 text-sm font-medium"
                >
                  {isFr ? "Valider mes choix" : "Save my choices"}
                </button>
              </fieldset>
            ) : null}
          </div>
          <div className="cc-btns grid w-full shrink-0 grid-cols-2 gap-2 sm:flex sm:w-auto">
            <button
              type="button"
              data-consent="declined"
              onClick={() => repondreAuBandeau("declined")}
              className="border-border text-fg hover:bg-bg-soft focus-visible:ring-terracotta h-11 rounded-md border px-4 text-sm font-medium transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none sm:h-auto sm:py-2"
            >
              {isFr ? "Refuser" : "Decline"}
            </button>
            <button
              type="button"
              data-consent="accepted"
              onClick={() => repondreAuBandeau("accepted")}
              className="bg-terracotta-deep hover:bg-terracotta focus-visible:ring-terracotta h-11 rounded-md px-4 text-sm font-medium text-white transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none sm:h-auto sm:py-2"
            >
              {isFr ? "Accepter" : "Accept"}
            </button>
          </div>
        </div>
      </div>
      {/* `suppressHydrationWarning` : le navigateur vide l'attribut `nonce` du DOM
          après l'analyse, et le rendu client ne reçoit pas le nonce du serveur. */}
      <script
        nonce={nonce}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: SCRIPT_AVANT_HYDRATATION }}
      />
    </>
  );
}
