# PLAN D'EXÉCUTION — Kit réseaux des collaborateurs et collaboratrices d'Axion-IA.com

**Rédigé le 09/12/2026 par le concepteur (Opus). Aucun code écrit ici : ce plan se code tel quel.**
Source des exigences : `DECISIONS-FINALES.md`, section « 09/12/2026 midi », et point H de `PASSATION-F8-2026-12-09.md`.
Dépôt de code : `will383842/axion-ia` (lu sur `main` au commit `9b39ba9d`, après #3370).

---

## 0. À lire d'abord : 7 écarts constatés et ce que le plan en fait

| N° | Constat | Décision du plan |
| -- | ------- | ---------------- |
| E1 | **`img/logo-couleur.svg` n'existe pas** dans le dépôt. Le logo officiel couleur vectoriel est `public/images/axion-ia-logo-vectoriel-couleur.svg` (charte § 3 : « référence des maquettes »), viewBox `12 364 1229 521` (ratio 2,359:1), 3 tracés : `#FFFFFF` (pilule, `fill-rule="evenodd"`), `#F03000` (pastille), `#000000` (texte). | On utilise **ce fichier, octet pour octet**. Le lecteur existant `lireLogo` (`carte-visite-logo.ts`) **perd le `fill-rule`** : ne pas le réutiliser ici. |
| E2 | **Instagram et TikTok n'ont pas de bannière de profil** (rien d'officiel, ni sur téléphone ni sur ordinateur ; le « 900 × 300 » de TikTok circule sans source). | On livre l'**équivalent qui joue le rôle de bannière** : publication de présentation **à épingler** (Instagram 1080 × 1440, TikTok 1080 × 1920) + couverture « À la une » (Instagram). Une seule image vaut pour téléphone ET ordinateur (la grille est en 3:4 sur les deux) ; l'espace montre deux aperçus. **À dire à Will.** |
| E3 | Facebook et LinkedIn n'acceptent qu'**une** couverture à la fois, vue différemment sur téléphone et sur ordinateur. | On livre **deux fichiers par réseau** (« Ordinateur », « Téléphone »), chacun valide partout mais composé pour son appareil ; le parcours dit : « posez-en une, celle du téléphone si vous hésitez ». |
| E4 | La page publique affiche le **prénom seul** (jamais le nom de famille, `FichePublique`). | Le kit affiche **exactement ce que montre la page** : `nom` de `fichePublique` (prénom seul). Cohérence page / kit. |
| E5 | La police **Manrope 800** n'est pas dans `public/fonts/` (seulement 400, 500, 700). La charte § 13.5 veut les titres en 800. | Lot S0 ajoute `public/fonts/Manrope-ExtraBold.ttf` (licence OFL, dépôt `google/fonts`). Si impossible : 700, noté dans la PR. |
| E6 | `formulesInterdites` refuse « Grenoble » partout. Une personne peut habiter Grenoble. | Le filtre s'applique aux **textes fixes** du kit, **jamais** aux données de la personne (ville). Signalé à Will, rien d'autre. |
| E7 | Les pages d'aide officielles (`support.google.com`, `facebook.com`) ne sont pas joignables depuis la session cloud du concepteur. Les dimensions ci-dessous viennent de sources secondaires **concordantes** (fin 2026). | Chaque auditeur **vérifie dans l'application** (téléphone + ordinateur) au moment de l'audit et note l'écart ; les chiffres vivent dans `zones.ts` : un seul endroit à corriger. |

---

## 1. Frontière avec la session 59 (contrat d'interface)

| Qui | Quoi |
| --- | ---- |
| **59** | Famille « Mon kit réseaux » dans « Mes supports » ; sous-pages `/supports/reseaux/<réseau>` ; interrupteur `APPORTEUR_KIT_RESEAUX_ENABLED` (`src/env.ts`, `coolify-drapeau.yml`, `coolify-lire-drapeaux.yml`) ; routes de téléchargement signées (garde : lien personnel valide, dossier signé, hors mode restreint, `ID_DOSSIER_EXEMPLE` exclu, 404 neutre, `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`) ; débit (`checkRateLimit`) ; e2e ; mise en ligne. |
| **Nous (ce plan)** | Tout `src/features/apporteurs-reseau/supports/reseaux/**` : données typées, textes, gabarits, rendu SVG → PNG, tests unitaires. **Aucune route, aucun composant de page, aucun interrupteur.** Le dossier réservé `src/app/apporteur/dossier/[id]/[jeton]/supports/reseaux/**` est construit par 59 en appelant notre API ci-dessous. |

**API que 59 appelle (et rien d'autre)** — exportée par `reseaux/index.ts` :

```ts
// Lecture serveur (server-only) : la personne derrière le dossier, prête pour le kit.
export function lirePersonneKit(dossierId: string): Promise<EtatKit>;
// Le catalogue (pur) : réseaux, visuels, textes, parcours, déjà adaptés à la personne.
export function kitDe(p: PersonneKit): KitPersonne;
// Rendu d'un visuel (server-only). `null` = visuel inconnu → la route répond 404.
export function rendreVisuelKit(p: PersonneKit, reseau: CleReseau, visuel: string, opts?: { format?: "png" | "svg" }): Promise<FichierKit | null>;
```

59 n'importe jamais un fichier de réseau directement. Un changement de cette API passe par un message à 59 (journal de coordination).

---

## 2. Arborescence et propriété des fichiers (disjointe)

```
src/features/apporteurs-reseau/supports/reseaux/
  index.ts                     S0 — API publique (ré-exports seulement)
  types.ts                     S0 — types du § 3 (VERBATIM)
  catalogue-reseaux.ts         S0 — ordre du parcours, registre des 5 réseaux
  zones.ts                     S0 — dimensions et zones de sécurité du § 4 (VERBATIM)
  personne.ts                  S0 — lirePersonneKit (server-only)
  rendu/
    rendu.ts                   S0 — moteur SVG → PNG (§ 6)
    polices.ts                 S0 — chargement mémoïsé des TTF
    logo.ts                    S0 — logo officiel en data URL, octet pour octet
    photo.ts                   S0 — photo publique → PNG data URL
    briques.tsx                S0 — briques communes : Marque, LienCourt, Prenom, Mention, Accroche
    photo-profil.tsx           DEV 3 — gabarit photo de profil (servi à tous les réseaux)
  textes/
    vocabulaire.ts             S0 — garde de vocabulaire du kit (§ 9.1)
    descriptif.ts              DEV 4 — LE descriptif unique en 4 longueurs (§ 5)
    commun.ts                  DEV 4 — en-tête « Facultatif », phrases partagées du parcours
  facebook.ts                  DEV 1 (stub créé par S0)
  gabarits/facebook.tsx        DEV 1
  linkedin.ts                  DEV 2 (stub créé par S0)
  gabarits/linkedin.tsx        DEV 2
  instagram.ts                 DEV 3 (stub créé par S0)
  tiktok.ts                    DEV 3 (stub créé par S0)
  gabarits/portrait-34.tsx     DEV 3 — publication Instagram 1080 × 1440
  gabarits/vertical-916.tsx    DEV 3 — story / à la une Instagram, publication TikTok
  google-business.ts           DEV 4 (stub créé par S0)
  gabarits/google-business.tsx DEV 4
  __tests__/
    socle.spec.ts                       S0
    vocabulaire.spec.ts                 S0
    facebook.spec.ts(x)                 DEV 1
    linkedin.spec.ts(x)                 DEV 2
    instagram.spec.ts(x), tiktok.spec.ts(x), photo-profil.spec.ts(x)   DEV 3
    descriptif.spec.ts, google-business.spec.ts(x)                      DEV 4
    __fixtures__/personnes.ts           S0 — Camille (f, Lyon) et Julien (m, département 69), fictifs
    __fixtures__/photo-fictive.png      S0 — dégradé 1024 × 1024, AUCUN visage réel
    __apercus__/                        généré par `pnpm kit:apercus` (non commité, sauf 2 planches pour Will)
scripts/kit-reseaux/apercus.ts          S0 — écrit tous les PNG des 2 fixtures + planche HTML locale
public/fonts/Manrope-ExtraBold.ttf      S0 (E5)
package.json                            S0 — dépendance `satori` (§ 6.1) + script `kit:apercus`
```

**Règle** : après S0, chaque développeur ne modifie **que** ses fichiers. Un besoin dans un fichier S0 = message au pilote, qui fait une micro-PR S0-bis. Personne ne touche `supports/catalogue.ts`, `supports/types.ts` (59, #3368) ni `src/lib/equipe/**`.

---

## 3. Types TypeScript du catalogue (`reseaux/types.ts`, à recopier tel quel)

```ts
import type { PaletteFiche } from "@/lib/equipe/palette";

/** Ordre du parcours voulu par Will : Facebook → Instagram → LinkedIn → TikTok → Google Business. */
export const CLES_RESEAUX = ["facebook", "instagram", "linkedin", "tiktok", "google-business"] as const;
export type CleReseau = (typeof CLES_RESEAUX)[number];

export type Appareil = "telephone" | "ordinateur" | "les-deux";

/** Rectangle en pixels du FICHIER (origine en haut à gauche). */
export interface Rect { x: number; y: number; l: number; h: number }

/** Zone où l'image est vue rognée ou masquée sur un appareil (ce qui est hors de `visible` n'est pas vu). */
export interface Recadrage {
  appareil: Exclude<Appareil, "les-deux">;
  /** Partie du fichier réellement visible sur cet appareil. */
  visible: Rect;
  /** Zones masquées par l'interface (photo de profil, boutons, légende…), à laisser sans texte. */
  masquees: readonly Rect[];
  /** Largeur à laquelle la partie visible s'affiche, en px CSS (sert au contrôle de lisibilité). */
  largeurAffichee: number;
  /** Forme du rognage : la photo de profil et la couverture « À la une » sont rondes. */
  forme: "rectangle" | "cercle";
}

export type NatureVisuel =
  | "photo-profil"        // carré, rogné en cercle
  | "banniere"            // couverture Facebook / LinkedIn
  | "publication-epinglee"// Instagram 3:4, TikTok 9:16 : rôle de bannière (E2)
  | "a-la-une"            // couverture de story à la une Instagram
  | "photo-activite";     // Google Business

export interface SpecVisuel {
  /** Identifiant stable, utilisé dans l'URL de 59 : `<réseau>/<id>`. Ex. « banniere-telephone ». */
  id: string;
  nature: NatureVisuel;
  appareil: Appareil;
  libelle: string;               // « Bannière pour téléphone »
  usage: string;                 // une phrase : où la poser
  largeur: number;
  hauteur: number;
  /** Zone où TOUT texte et le repère Axion-IA.com doivent tenir (intersection de tous les recadrages). */
  zoneUtile: Rect;
  recadrages: readonly Recadrage[];
  /** Le repère Axion-IA.com : logo officiel, texte, ou rien (Facebook : la photo de profil le porte déjà). */
  repere: "logo" | "texte" | "aucun";
  /** Texte en surimpression permis (Google Business : non). */
  texteSurImage: boolean;
  format: "png";
  /** Plafond d'octets du réseau (le plus strict des réseaux qui reçoivent ce fichier). */
  octetsMax: number;
  /** Nom de fichier proposé au téléchargement, sans accent : « axion-ia-com-facebook-banniere-telephone-camille.png ». */
  nomFichier: (slug: string) => string;
  /** Clé du gabarit qui le dessine (registre de `rendu.ts`). */
  gabarit: CleGabarit;
}

export type CleGabarit =
  | "photo-profil-logo" | "photo-profil-texte"
  | "facebook-ordinateur" | "facebook-telephone"
  | "linkedin-ordinateur" | "linkedin-telephone"
  | "instagram-publication" | "instagram-a-la-une"
  | "tiktok-publication"
  | "gbp-logo" | "gbp-couverture" | "gbp-photo";

/** Où va chaque longueur du descriptif dans un réseau. */
export interface ChampTexte {
  /** Nom du champ tel que l'application l'affiche (« Intro », « Bio », « Infos », « Titre »…). */
  champ: string;
  longueur: LongueurDescriptif;
  /** Limite de caractères du réseau pour ce champ. */
  max: number;
  /** Le lien peut-il y figurer ? (Google Business : interdit dans la description.) */
  lienPermis: boolean;
}

export type LongueurDescriptif = "titre" | "court" | "moyen" | "long" | "long-sans-lien";

export interface EtapeParcours {
  numero: number;
  titre: string;          // impératif doux, ≤ 60 caractères : « Posez votre bannière »
  texte: string;          // ≤ 220 caractères, vouvoiement, sans « ! »
  /** Ce que l'étape fait télécharger ou copier. */
  action?:
    | { type: "telecharger"; visuels: readonly string[] }
    | { type: "copier"; longueur: LongueurDescriptif | "lien" };
  /** Repère visuel de l'application, ex. « l'icône appareil photo sur la couverture ». */
  repereEcran?: string;
}

export interface ReseauKit {
  cle: CleReseau;
  nom: string;            // « Facebook »
  ordre: number;          // 1 à 5
  /** Phrase d'en-tête : pourquoi, en une ligne, sans promesse chiffrée. */
  pourquoi: string;
  dureeEstimee: string;   // « 10 minutes »
  visuels: readonly SpecVisuel[];
  champs: readonly ChampTexte[];
  /** Où coller le lien de la page (le nom du champ dans l'application). */
  champLien: string;
  /** Parcours sans la personne (pur) ; les textes sont adaptés par `parcoursPour`. */
  etapes: readonly EtapeParcours[];
  /** Mentions propres au réseau (TikTok : lien cliquable sous condition ; Google : règles de nom). */
  avertissements: readonly string[];
}

/** Ce que le kit sait de la personne. Tout vient de sa page publique EN LIGNE (jamais du dossier brut). */
export interface PersonneKit {
  slug: string;
  /** Nom affiché par la page : prénom seul (FichePublique.nom). */
  nom: string;
  accord: "f" | "m";
  palette: PaletteFiche;
  /** « à Lyon » ou « dans le Rhône » (`lieuApres`), ou null. */
  lieu: string | null;
  /** Ville ou nom du département, nu, pour les visuels (« Lyon », « Rhône »), ou null. */
  lieuCourt: string | null;
  /** Intitulé de la page (`fonction`), nettoyé, ≤ 60 caractères, ou null. */
  intitule: string | null;
  /** Secteurs de la page (`metiers[].nom`), 0 à 5, dans l'ordre de la page. */
  secteurs: readonly string[];
  /** `${SITE_URL}/fr/equipe/${slug}` */
  url: string;
  /** « axion-ia.com/fr/equipe/<slug> » : affiché sur les visuels et dans les bios. */
  urlCourte: string;
  /** Jeton de la photo publique validée, ou null (pas de photo de profil sans photo). */
  jetonPhoto: string | null;
}

export type EtatKit =
  | { etat: "pret"; personne: PersonneKit }
  | { etat: "page-hors-ligne" }      // l'espace dit : « Votre kit s'ouvre quand votre page est en ligne. »
  | { etat: "sans-accord" }          // femme / homme non renseigné : « Indiquez-le dans Ma page. »
  | { etat: "indisponible" };        // erreur de lecture : jamais d'exception vers la route

export interface DescriptifPersonne {
  titre: string;            // ≤ 220 (titre LinkedIn)
  court: string;            // ≤ 80  (TikTok, Intro Facebook)
  moyen: string;            // ≤ 150 (bio Instagram)
  long: string;             // ≤ 1 200, se termine par le lien (Infos LinkedIn)
  longSansLien: string;     // ≤ 750, aucun lien ni téléphone (Google Business)
}

export interface KitPersonne {
  personne: PersonneKit;
  descriptif: DescriptifPersonne;
  reseaux: readonly (ReseauKit & { etapesAdaptees: readonly EtapeParcours[] })[];
}

export interface FichierKit {
  octets: Buffer;
  type: "image/png" | "image/svg+xml";
  nomFichier: string;
  largeur: number;
  hauteur: number;
}
```

---

## 4. Dimensions exactes, par réseau et par appareil (`reseaux/zones.ts`)

Unités : pixels du fichier. « Lisible » = taille du texte × (largeur affichée ÷ largeur du fichier) ≥ **16 px** pour le prénom, ≥ **11 px** pour toute autre ligne (règle de contrôle des auditeurs, § 8). Fichiers en PNG sRGB, sans métadonnées.

### 4.1 Photo de profil (commune aux 5 réseaux) — DEV 3

| Visuel | Fichier | Recadrage | Zone utile | Repère |
| ------ | ------- | --------- | ---------- | ------ |
| `photo-profil-logo` | **1080 × 1080** | cercle inscrit (centre 540,540, rayon 540) partout ; affichée 110 px (Instagram téléphone) à 400 px | tout repère dans le cercle de rayon **500** | logo officiel |
| `photo-profil-texte` | 1080 × 1080 | idem | idem | « Axion-IA.com » écrit |

Minima réseaux couverts : Facebook ≥ 320, Instagram 320, LinkedIn 400 à 7680 (≤ 8 Mo), TikTok ≥ 200, Google 250 (720 conseillé). Plafond retenu : **≤ 5 Mo** (Google).

### 4.2 Facebook (profil personnel) — DEV 1

Affichage constaté : ordinateur ≈ 820 × 312 (2,63:1), téléphone ≈ 640 × 360 (16:9) ; envoi minimal 851 × 315. La photo de profil recouvre le **bas gauche** de la couverture.

| Visuel | Fichier | Ordinateur voit | Téléphone voit | Masqué | Zone utile |
| ------ | ------- | --------------- | -------------- | ------ | ---------- |
| `banniere-ordinateur` | **1640 × 624** (2 × 820 × 312) | tout | centre **1109 × 624** (x 265 → 1374) | photo de profil : x 0 → 420, y 380 → 624 | **x 430, y 72, l 900, h 480** |
| `banniere-telephone` | **1640 × 924** (16:9, 2 × 820) | bande **y 150 → 774** | tout | photo de profil : x 0 → 420, y 640 → 924 (téléphone) et y 560 → 774 (ordinateur) | **x 430, y 190, l 910, h 360** |

`largeurAffichee` : ordinateur 820, téléphone 390. Repère : **« aucun »** sur la bannière (charte § 13.5 : « jamais [le logo] sur la couverture si l'avatar le montre déjà »), « Axion-IA.com » apparaît dans la mention écrite. Plafond **≤ 8 Mo** ; viser < 600 Ko.

### 4.3 LinkedIn (profil personnel) — DEV 2

Fichier unique imposé **1584 × 396** (4:1), JPG ou PNG, ≤ 8 Mo. Ordinateur : photo de profil sur le bas gauche ; application téléphone : bords latéraux rognés (centre ≈ 1128 de large), photo à gauche.

| Visuel | Fichier | Visible | Masqué | Zone utile |
| ------ | ------- | ------- | ------ | ---------- |
| `banniere-ordinateur` | 1584 × 396 | ordinateur : tout ; téléphone : x 228 → 1356 | photo : x 0 → 440, y 170 → 396 | **x 470, y 48, l 1050, h 300** (prénom, mention, intitulé, lien court) |
| `banniere-telephone` | 1584 × 396 | idem | idem | **x 460, y 48, l 880, h 300** (prénom + mention seulement, plus gros) |

`largeurAffichee` : ordinateur 804, téléphone 390. Repère : **logo** en haut à droite de la zone utile (ordinateur) ; « Axion-IA.com » écrit (téléphone, le logo y serait illisible).

### 4.4 Instagram — DEV 3 (pas de bannière : E2)

| Visuel | Fichier | Recadrage | Zone utile | Repère |
| ------ | ------- | --------- | ---------- | ------ |
| `publication-epinglee` | **1080 × 1440** (3:4 : grille téléphone ET ordinateur, aucun rognage) | fil : tout | **x 80, y 96, l 920, h 1248** | logo en haut à gauche |
| `a-la-une` | **1080 × 1920** | cercle central (centre 540,960, diamètre 760) | **cercle rayon 300**, rien d'autre | aucun (pictogramme + 1 mot) |

Photo de profil : § 4.1. Lien : champ « Liens ».

### 4.5 TikTok — DEV 3 (pas de bannière : E2)

| Visuel | Fichier | Recadrage | Zone utile | Repère |
| ------ | ------- | --------- | ---------- | ------ |
| `publication-epinglee` | **1080 × 1920** (9:16, publication en mode photo, à épingler) | grille du profil : centre 3:4 **y 240 → 1680** ; interface : haut 150, bas 400, droite 150 (charte § 13.5) | **x 60, y 250, l 870, h 1270** | logo en haut, « Axion-IA.com » écrit en bas de zone |

Photo de profil : § 4.1. Lien cliquable : champ « Site web », ouvert aux comptes professionnels ou à partir de 1 000 abonnés ; sinon l'adresse courte va en bio (avertissement).

### 4.6 Google Business Profile — DEV 4

Règles constatées : JPG ou PNG, **10 Ko à 5 Mo**, **720 × 720 conseillé, 250 × 250 minimum**, photo nette, bien éclairée, **sans retouche lourde ni texte ajouté**. Couverture : 16:9 (1080 × 608 retenu ; Google la rogne selon l'endroit).

| Visuel | Fichier | Contenu | Texte sur image |
| ------ | ------- | ------- | --------------- |
| `gbp-logo` | **720 × 720** | la photo publique seule, recadrée carré | **non** |
| `gbp-couverture` | **1080 × 608** | photo à droite (x 560 → 1040), aplat de palette à gauche, motif d'arche de la charte, **aucun mot** | **non** |
| `gbp-photo` | **1200 × 900** (4:3) | photo publique sur fond ivoire, marge 60 | **non** |

Zone utile couverture : **x 120, y 60, l 840, h 488** (rognage variable de Google).

---

## 5. Le descriptif unique (`textes/descriptif.ts`, DEV 4)

**Principe de Will : le MÊME descriptif partout, adapté à la personne, TOUJOURS le lien de SA page.** Une seule fonction pure, `descriptifDe(p: PersonneKit): DescriptifPersonne`, sans IA, déterministe. Les 4 longueurs sont **emboîtées** : `moyen` commence par la 1re phrase de `court`, `long` commence par `moyen`. Vouvoiement du lecteur, « je » pour la personne. Aucun « ! », aucune promesse chiffrée hors catalogue.

Variables : `{Mention}` = « Collaboratrice » / « Collaborateur » ; `{lieu}` = « à Lyon » / « dans le Rhône » ; `{secteurs}` = liste française (« la santé, le BTP et le droit ») ; `{intitule}` ; `{urlCourte}`, `{url}`.

| Longueur | Gabarit (valeur pour Camille, f, Lyon, santé + BTP) | Plafond | Repli si trop long |
| -------- | -------------------------------------------------- | ------- | ------------------ |
| `titre` | « {intitule} · {Mention} Axion-IA.com {lieu} » → « Conseillère en organisation · Collaboratrice Axion-IA.com à Lyon » | 220 | sans intitulé |
| `court` | « {Mention} Axion-IA.com {lieu}. L'IA utile aux entreprises. » | **80** | sans `{lieu}`, puis « {Mention} Axion-IA.com. » |
| `moyen` | court + « Je vous présente nos services : audit, formation et mise en place de l'IA. » (≈ 138 caractères pour Camille) | **150** | sans `{lieu}` dans la 1re phrase ; le lien va dans le champ « Liens », jamais dans cette bio |
| `long` | moyen (sans la flèche) + « J'accompagne les entreprises {de la santé et du BTP} {lieu}. » + « Première étape : le Diagnostic IA, gratuit, 45 minutes, en visio ou par téléphone, sans engagement. » + « J'exerce sous mon propre statut professionnel ; Axion-IA.com établit le devis et réalise la mission. » + « Ma page : {url} » | 1 200 | phrase secteurs omise si 0 secteur |
| `longSansLien` | `long` sans la dernière phrase, sans aucune URL ni téléphone | **750** | retirer la phrase de statut en dernier recours (jamais la mention) |

Règles : la phrase « Diagnostic IA » reprend **mot pour mot** `APPEL_DIAGNOSTIC` (`supports/fiches/commun.ts`) ; la phrase de statut reprend `PHRASE_STATUT` / `PHRASE_MISSION` (`supports/mention.ts`) au « je ». L'accroche « L'IA utile aux entreprises » et la phrase de services sont **[À VALIDER par Will]** : elles sont des constantes en tête de `descriptif.ts`, changeables en une ligne.

**Où va chaque longueur** (données `champs` de chaque réseau) :

| Réseau | Champ (nom à l'écran) | Longueur | Max | Lien |
| ------ | --------------------- | -------- | --- | ---- |
| Facebook | Intro → Bio | court | 101 | non (lien → « Liens » de l'Intro) |
| Instagram | Bio | moyen | 150 | non (lien → « Liens ») |
| LinkedIn | Titre | titre | 220 | non |
| LinkedIn | Infos | long | 2 600 | **oui** + Coordonnées → Site web |
| TikTok | Bio | court | 80 | non (lien → « Site web », ou `urlCourte` à la place de la 2e phrase si le champ n'est pas ouvert) |
| Google Business | Description | longSansLien | 750 | **interdit** (lien → champ « Site Web ») |

---

## 6. Algorithme de génération SVG → PNG (`rendu/rendu.ts`, S0)

### 6.1 Choix technique (tranché)

- **SVG par `satori`** (déjà présent en interne dans `@vercel/og`, que le site utilise pour ses images de partage) ajouté en dépendance directe, **version exacte identique à celle embarquée par `@vercel/og@0.11.1`** (lire `node_modules/@vercel/og/package.json`) : JS pur, côté serveur seulement. Satori **convertit les textes en tracés** : le SVG ne dépend d'aucune police installée sur le serveur.
- **PNG par `sharp`** (déjà en dépendance, `^0.35.0`), qui rend le SVG avec librsvg.
- Repli si l'ajout de `satori` est refusé en relecture : `ImageResponse` de `next/og` (PNG direct, comme `src/app/api/og/equipe/[slug]/route.tsx`) ; on perd la sortie SVG et les tests du § 9.3 passent par les pixels seulement.
- Tout le dossier `rendu/` commence par `import "server-only"` : rien n'entre dans un chunk client (cliquets « public 265 KB » et « admin 470 KB » intacts).

### 6.2 Étapes

```
rendreVisuelKit(p, reseau, idVisuel, { format })
 1. spec = specVisuel(reseau, idVisuel)            → null si inconnu (route : 404)
 2. si spec.nature ∈ {photo-profil, publication avec photo, gbp-*} et p.jetonPhoto = null → null
 3. jetons = jetonsFiche(p.palette)                (src/lib/equipe/palette.ts, SEULE source des couleurs)
 4. polices = chargerPolices()                     mémoïsé : Manrope 500/700/800, Fraunces Italic (public/fonts)
 5. logo = logoOfficiel()                          mémoïsé : readFile(public/images/axion-ia-logo-vectoriel-couleur.svg)
                                                    → "data:image/svg+xml;base64," + base64(octets) — AUCUNE transformation
 6. photo = photoPng(p.jetonPhoto)                 variante publique 1024 webp SANS logo (nomDisque(jeton,1024,"webp",false),
                                                    racinePublique()) → sharp → PNG → data URL ; recadrage `position: "attention"`
 7. arbre = GABARITS[spec.gabarit]({ p, spec, jetons, logo, photo, textes })   JSX pur, positions absolues
      - un conteneur racine width×height, fond = jetons["fond-clair"] ou jetons["fond-fort"]
      - UN conteneur enfant `data-zone="utile"` aux coordonnées EXACTES de spec.zoneUtile, overflow hidden :
        tout texte et le repère y vivent ; seuls les aplats, halos et arches débordent
      - tailles de texte : ajusterTaille(texte, largeurMax, base, min) (§ 6.3)
 8. svg = await satori(arbre, { width, height, fonts: polices })
 9. si format = "svg" → renvoyer svg (sert aux tests et aux aperçus)
10. png = sharp(Buffer.from(svg), { density: 72 })
            .resize(width, height, { fit: "fill" })      // garde-fou, aucun effet si déjà juste
            .toColourspace("srgb").png({ compressionLevel: 9, adaptiveFiltering: true })
            .toBuffer()
11. vérifier : metadata.width/height = spec ; octets ≤ spec.octetsMax ; octets ≥ 10 240 (Google) — sinon throw (journal, jamais de fichier faux)
12. renvoyer { octets, type: "image/png", nomFichier: spec.nomFichier(p.slug), largeur, hauteur }
```

Cache : `Map` LRU de 24 entrées, clé = sha256(`VERSION_GABARITS` + idVisuel + JSON trié de `PersonneKit`). `VERSION_GABARITS` (constante de `rendu.ts`) monte à chaque changement visuel. Pas de disque, pas de Redis. Délai cible : < 800 ms par visuel à froid.

### 6.3 Ajustement des textes (pur, testable)

`ajusterTaille(texte, largeurMax, base, min, police)` : largeur estimée = Σ largeur de glyphe (table `LARGEURS_MOYENNES` par police, calculée une fois en S0 depuis les TTF par satori et figée en constante) × taille. Descend de 2 px en 2 px de `base` à `min` ; au-delà, le texte est **coupé au dernier mot entier + « … »** (intitulé seulement ; prénom, mention et lien ne sont jamais coupés : si le prénom ne tient pas à `min`, le gabarit passe sur 2 lignes). Satori garantit le retour à la ligne dans la zone utile ; `ajusterTaille` garantit qu'on ne déborde pas en hauteur.

### 6.4 Contenu des visuels (≤ 25 mots, charte § 13.5)

Briques communes (`briques.tsx`, S0) :
- **Prénom** : Manrope 800, couleur `texte` (fond clair) ou `texte-sur-fort` (fond mocha).
- **Mention** : « Collaboratrice Axion-IA.com » / « Collaborateur Axion-IA.com » (`mentionApporteur`), Manrope 700 ; « Axion-IA.com » jamais coupé.
- **Accroche** : « L'IA *utile* aux entreprises » — « utile » en Fraunces italique couleur `accent` (prune / vert) ; **[À VALIDER]**, même constante que le descriptif.
- **Lieu** : `lieuCourt` en Manrope 500, précédé d'un point de couleur `accent`.
- **Lien court** : `urlCourte`, Manrope 700, sur une pastille `accent-doux`.
- **Marque** : logo officiel (hauteur ≥ 56 px fichier, zone de protection = hauteur de la pastille rouge tout autour, jamais sur un aplat d'appoint : uniquement ivoire, blanc, sable ou mocha) **ou** texte « Axion-IA.com » Manrope 700.
- Décor : **un** aplat d'appoint au plus (palette de la personne), l'arche ou le halo du héros de sa page (`--fiche-halo` = `pep-prune-light` / `pep-vert-light`). Terracotta `signature` en filet fin seulement. **Aucun bleu.**

Composition par gabarit (fond / contenu de la zone utile) :

| Gabarit | Fond | Zone utile (haut → bas) |
| ------- | ---- | ----------------------- |
| photo-profil-logo / -texte | photo plein cadre ; anneau `anneau` de 28 px sur le cercle de rayon 512 → 540 ; segment bas du cercle (y ≥ 800) en `fond-fort` mocha | logo couleur (largeur 400, centré, bas à y 960) **ou** « Axion-IA.com » 76 px `texte-sur-fort` |
| facebook-ordinateur | mocha + halo de palette à droite | Prénom 112 · Mention 52 · Accroche 56 · Lieu 40 · Lien court 40 |
| facebook-telephone | mocha + arche de palette en haut | Prénom 128 · Mention 60 · Accroche 60 · Lien court 44 |
| linkedin-ordinateur | ivoire + aplat `accent-doux` à droite | ligne 1 : Prénom 88 + logo (droite) · Mention 44 · Intitulé 36 · Lien court 34 |
| linkedin-telephone | ivoire + filet de palette | Prénom 96 · Mention 52 · « Axion-IA.com » écrit |
| instagram-publication | ivoire, photo en arche (haut, 920 × 760) | logo · Prénom 104 · Mention 48 · Accroche 56 · Lieu 40 · Lien court 40 |
| instagram-a-la-une | aplat `accent` plein | pictogramme blanc (main tendue, trait 12 px) + « Moi » 72 px ivoire — couverture de la story « Moi » |
| tiktok-publication | mocha + halo | logo · photo ronde 520 · Prénom 112 · Mention 52 · Accroche 60 · Lien court 44 · « Axion-IA.com » |
| gbp-* | voir § 4.6 | aucun texte |

---

## 7. Parcours pas à pas (textes types)

En-tête commun (`textes/commun.ts`) : **« Facultatif. Faites-le si vous le souhaitez, à votre rythme, un réseau à la fois. »** Puis la carte « Votre texte, le même partout » (les 4 longueurs avec un bouton « Copier » chacune, et le lien de la page en premier). Chaque réseau : 4 à 6 étapes, une phrase chacune, une action (télécharger / copier). Les textes ci-dessous sont les **valeurs exactes** à coder ; `{…}` est remplacé par `parcoursPour(reseau, p)`.

### 7.1 Facebook (≈ 10 min) — `pourquoi` : « Vos proches et vos contacts voient tout de suite ce que vous faites. »
1. **Téléchargez vos images** — « Votre bannière (téléphone ou ordinateur) et votre photo de profil sont prêtes, à vos couleurs. » → télécharger `banniere-telephone`, `banniere-ordinateur`, `photo-profil-logo`.
2. **Changez votre photo de profil** — « Sur votre profil, touchez votre photo, puis « Choisir une photo de profil ». Prenez celle que vous venez de télécharger. » Repère : l'icône appareil photo sur votre photo.
3. **Posez votre bannière** — « Touchez « Modifier » sur la photo de couverture, puis « Importer une photo ». Prenez la bannière pour téléphone si vous hésitez. »
4. **Ajoutez votre texte** — « Touchez « Modifier les infos » (ou « Ajouter une bio ») et collez ce texte. » → copier `court`.
5. **Ajoutez le lien de votre page** — « Dans « Liens », ajoutez l'adresse de votre page : {url}. » → copier `lien`.

### 7.2 Instagram (≈ 10 min) — « Une page claire, avec le lien de votre page en un geste. »
1. **Téléchargez vos images** → `photo-profil-texte` (le texte se lit mieux en petit), `publication-epinglee`, `a-la-une`.
2. **Changez votre photo de profil** — « Profil → « Modifier le profil » → « Modifier la photo ». »
3. **Ajoutez votre bio et votre lien** — « Dans « Bio », collez ce texte. Dans « Liens », ajoutez l'adresse de votre page. » → copier `moyen`, puis `lien`.
4. **Publiez votre présentation** — « Publiez l'image de présentation, puis touchez « … » → « Épingler sur votre profil ». Elle sert de bannière. »
5. **(Si vous le souhaitez) Une story à la une** — « Publiez cette image de présentation en story, ajoutez-la « À la une » sous le nom « Moi », avec la couverture fournie. »

### 7.3 LinkedIn (≈ 15 min) — « Les dirigeants vous trouvent et voient votre rôle chez Axion-IA.com. »
1. **Téléchargez vos images** → `banniere-ordinateur`, `banniere-telephone`, `photo-profil-logo`.
2. **Photo de profil** — « Sur votre profil, touchez votre photo → « Ajouter une photo ». »
3. **Bannière** — « Touchez le crayon sur l'image de fond, puis « Changer la photo ». »
4. **Titre** — « Touchez le crayon de votre présentation. Dans « Titre », collez ce texte. » → copier `titre`.
5. **Infos** — « Dans « Infos », collez ce texte : il se termine par le lien de votre page. » → copier `long`.
6. **Lien** — « Dans « Coordonnées », ajoutez votre page dans « Site web » (type : Personnel). » → copier `lien`.

### 7.4 TikTok (≈ 10 min) — « Une présentation simple, pour qui vous découvre en vidéo. »
1. **Téléchargez vos images** → `photo-profil-texte`, `publication-epinglee`.
2. **Photo** — « Profil → « Modifier le profil » → « Changer la photo ». »
3. **Bio** — « Dans « Bio », collez ce texte. » → copier `court`.
4. **Lien** — « Si le champ « Site web » s'affiche, ajoutez-y votre page. Sinon, remplacez la deuxième phrase de votre bio par : {urlCourte}. »
5. **Présentation épinglée** — « Publiez l'image en mode photo, puis épinglez-la sur votre profil. »
Avertissement : « Le lien cliquable de TikTok s'ouvre aux comptes professionnels ou à partir de 1 000 abonnés. »

### 7.5 Google Business (≈ 20 min, puis validation par Google) — « Les entreprises de votre secteur vous trouvent sur Google Maps. »
Avertissements (affichés AVANT l'étape 1) :
- « Cette fiche est celle de **votre activité**, sous votre propre statut professionnel. Le nom de la fiche est **votre nom** ou celui de votre entreprise : n'y ajoutez pas « Axion-IA.com » (Google refuse les noms modifiés). »
- « Google vérifie chaque fiche (souvent par une courte vidéo) : comptez quelques jours. »
1. **Créez votre fiche** — « Ouvrez business.google.com, touchez « Créer un profil », puis indiquez votre nom et votre activité. »
2. **Zone desservie** — « Choisissez « Je me déplace chez mes clients » : votre adresse reste privée. Indiquez votre ville ou votre département. »
3. **Site web** — « Dans « Site Web », collez l'adresse de votre page. » → copier `lien`.
4. **Validez** — « Suivez la vérification que Google propose. »
5. **Photos** — « Ajoutez votre logo (votre photo carrée), la couverture et votre photo. » → `gbp-logo`, `gbp-couverture`, `gbp-photo`.
6. **Description** — « Dans « Description », collez ce texte (sans lien : Google ne les accepte pas ici). » → copier `longSansLien`.

---

## 8. Critères de conformité par réseau (pour les auditeurs)

Chaque auditeur (un par réseau, Sonnet, Opus pour Google Business — règles de fiche) **ouvre les PNG des deux fixtures** (`pnpm kit:apercus`) et, si un compte d'essai existe, les **pose réellement** sur téléphone et ordinateur. Verdict : `conforme` / `écart` (ligne, preuve, correction). Un écart bloquant = un critère marqué ⛔.

### 8.1 Communs à tous les visuels
- ⛔ Dimensions exactes du § 4 (lues par `sharp().metadata()`), PNG sRGB, ≤ plafond d'octets.
- ⛔ Logo : fichier officiel intact (empreinte sha256 du data URL = celle du fichier) ; ratio 2,359:1 ; pastille `#F03000` (± 3 par canal au pixel central de la pastille) ; posé sur ivoire, blanc, sable ou mocha seulement ; zone de protection respectée.
- ⛔ Couleurs : uniquement `jetonsFiche(palette)` + halo `pep-*` ; prune pour une femme, vert pour un homme ; aucun bleu (teinte 170° à 260°, contrôle pixel).
- ⛔ Vocabulaire : « Axion-IA.com » toujours complet ; jamais « indépendant(e) », « apporteur », « apporteuse », « réseau d'apporteurs » ; aucun « ! » ; aucune formule de `formulesInterdites` dans les textes fixes.
- ⛔ Textes dans la zone utile (test du masque, § 9.3) ; lisibilité (§ 4, 16 px / 11 px affichés).
- Contraste ≥ 4,5:1 pour tout texte (≥ 3:1 au-delà de 40 px fichier en 700+).
- ≤ 25 mots par visuel ; un seul mot en Fraunces italique.

### 8.2 Facebook
- ⛔ Bannière ordinateur : texte entre x 430 et 1330 (visible aussi sur téléphone, à l'écart de la photo).
- ⛔ Bannière téléphone : texte entre y 190 et 550 (visible dans la bande de l'ordinateur).
- ⛔ Aucun logo sur la bannière (§ 13.5) ; « Axion-IA.com » écrit dans la mention.
- Intro : `court` ≤ 101 caractères ; lien dans « Liens », jamais dans la bio.

### 8.3 LinkedIn
- ⛔ 1584 × 396 ; rien d'écrit dans x 0 → 440 / y 170 → 396.
- ⛔ Version téléphone : tout le texte entre x 460 et 1340.
- Titre ≤ 220 ; Infos ≤ 2 600 et se termine par l'URL complète `https://axion-ia.com/fr/equipe/<slug>`.

### 8.4 Instagram
- ⛔ Publication 1080 × 1440 sans rognage dans la grille (vérifier sur téléphone ET sur instagram.com).
- ⛔ Couverture « À la une » : tout dans le cercle central de rayon 300.
- Bio `moyen` ≤ 150 ; lien dans « Liens ».

### 8.5 TikTok
- ⛔ Rien d'écrit sous y 1520, au-dessus de y 250, à droite de x 930.
- ⛔ Le prénom et la mention restent visibles dans la vignette 3:4 de la grille.
- Bio `court` ≤ 80 ; repli `urlCourte` prévu et testé.

### 8.6 Google Business
- ⛔ **Aucun texte, aucune URL, aucun logo Axion-IA.com** sur les 3 images (règle « sans texte ajouté » de Google ; une fiche refusée coûte plus qu'une image sobre).
- ⛔ 10 Ko ≤ fichier ≤ 5 Mo ; logo 720 × 720 ; photo nette (la photo publique a déjà passé `SEUIL_NETTETE`).
- ⛔ Description `longSansLien` ≤ 750, sans URL (regex `https?:|www\.|\.com/`), sans téléphone (regex de 10 chiffres).
- ⛔ Le parcours dit de ne **pas** ajouter « Axion-IA.com » au nom de la fiche.

### 8.7 Descriptif et parcours
- ⛔ Le lien de **la personne** (son `slug`) figure dans : `long`, l'étape « lien » de chaque réseau (les 5 réseaux ont un champ lien ; TikTok a en plus le repli `urlCourte` en bio).
- ⛔ Les 4 longueurs sont emboîtées (même 1re phrase partout).
- ⛔ « Facultatif » en tête ; aucune formule de pression (`formulesInterdites`) ; vouvoiement.
- Chaque étape ≤ 220 caractères ; chaque titre ≤ 60.

---

## 9. Tests (Vitest, `__tests__/`)

### 9.1 Socle (S0)
- `vocabulaire.spec.ts` : `garderVocabulaire(texte)` refuse « Axion-IA » non suivi de « .com », « indépendant », « apporteur », « ! », et `formulesInterdites` ; s'applique à **toutes** les chaînes des catalogues (parcours, libellés, avertissements, constantes du descriptif) rendues pour les 2 fixtures — **jamais** aux données de la personne (E6).
- `socle.spec.ts` : `CLES_RESEAUX` dans l'ordre de Will ; chaque `SpecVisuel` a `zoneUtile` incluse dans le fichier et dans chaque `recadrage.visible`, disjointe de chaque `masquees` ; noms de fichier sans accent, préfixés `axion-ia-com-` ; `logoOfficiel()` décode en octets identiques au fichier (sha256) ; `lirePersonneKit` rend `page-hors-ligne` / `sans-accord` / `indisponible` (Prisma simulé) et ne lève jamais ; `PersonneKit.url` = `${SITE_URL}/fr/equipe/${slug}`.

### 9.2 Par réseau (chaque développeur, mêmes 6 tests sur ses visuels)
1. **Dimensions** : PNG rendu pour Camille et Julien → `metadata` = spec, `octets` dans les bornes.
2. **Zone utile dans le SVG** : le conteneur `data-zone="utile"` existe une fois, à `zoneUtile` exacte (satori garde les positions en attributs `x`/`y`/`transform` : parser le SVG avec une expression régulière simple, pas de dépendance).
3. **Masque** (§ 9.3) : aucun pixel de texte hors zone utile.
4. **Couleurs** : pixel d'aplat = `accent` de la palette attendue ; prune pour Camille, vert pour Julien ; aucun pixel bleu (teinte 170-260, saturation > 20 %, luminosité 15-85 %) hors image de photo.
5. **Logo** (si `repere = "logo"`) : pixel central de la pastille `#F03000` ± 3.
6. **Textes** : le SVG rendu en mode `controle` (texte non vectorisé, cf. § 9.3) contient le prénom, la mention accordée et, si prévu, `urlCourte` du bon slug.

### 9.3 Mode contrôle (S0, utilisé par tous)
`rendreVisuelKit(..., { controle: true })` (option interne, non exportée par `index.ts`) rend le même gabarit avec : fond blanc pur, décor et photo masqués, textes et repère en noir. Test : sur le PNG, tout pixel non blanc doit tomber dans `zoneUtile` (tolérance 2 px pour l'anticrénelage). C'est la preuve mécanique des zones de sécurité, indépendante de la mise en page.

### 9.4 Descriptif (DEV 4)
Plafonds de chaque longueur sur une **matrice** : accord f/m × lieu (ville / département / rien) × 0 / 2 / 5 secteurs × prénom court (« Lou ») / long (« Marie-Bérénice ») × intitulé absent / 60 caractères. Emboîtement ; lien du bon slug ; `longSansLien` sans URL ni téléphone ; aucune chaîne `undefined`, `null`, double espace, espace avant point.

### 9.5 Aperçus pour Will
`pnpm kit:apercus` écrit `__apercus__/` (non commité) + une planche HTML locale (chaque visuel dans un cadre « téléphone » et « ordinateur » simulé, recadrages dessinés en pointillés). Deux planches (Camille, Julien) en PNG sont jointes à la PR finale pour validation de Will.

Budget : aucun test E2E ici (59). Durée cible de la suite du kit < 40 s.

---

## 10. Fiches de travail (développeurs Sonnet)

Règles pour toutes les fiches : branche `kit-reseaux/<lot>` depuis `main` (ou depuis `kit-reseaux/s0` tant que S0 n'est pas fusionnée) ; PR **en brouillon** jusqu'à la fin ; **NE FUSIONNE PAS** ; commits terminés par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` ; lire `docs/charte/CHARTE-AXION-IA-COM.md` § 3 (logo), § 13.5 (réseaux) et `AGENTS.md` ; ne toucher **que** les fichiers listés ; `pnpm vitest run src/features/apporteurs-reseau/supports/reseaux` vert, `pnpm typecheck` et `pnpm lint` verts sur les fichiers touchés ; joindre à la PR les PNG des 2 fixtures.

### Lot S0 — Socle (DEV 4, en premier, ≈ 2 h) — relecture **Opus** (dépendance, rendu serveur)
Fichiers : tout ce qui est marqué S0 au § 2, + les 5 fichiers de réseau en **stub** (`export const FACEBOOK: ReseauKit = { cle: "facebook", …, visuels: [], etapes: [] }`) et le gabarit `photo-profil` en stub.
À faire : `types.ts` et `zones.ts` **verbatim** du plan ; `personne.ts` (réutilise `resoudreFicheEquipe`, `ficheDepuisMembre`, `fichePublique`, `accordDe`, `paletteDe`, `lieuApres`, `SITE_URL` ; prénom = `fichePublique.nom` ; **refuse** le dirigeant principal `SLUG_DIRIGEANT_PRINCIPAL`) ; `rendu/*` (§ 6) ; `vocabulaire.ts` ; fixtures ; script d'aperçus ; Manrope 800 ; `satori` exact. Tests § 9.1 et § 9.3.
Fini quand : `rendreVisuelKit` rend un PNG 1080 × 1080 de test (gabarit stub) pour les 2 fixtures, et le test du masque passe sur ce stub.

### DEV 1 — Facebook (≈ 2 h, après S0)
Fichiers possédés : `facebook.ts`, `gabarits/facebook.tsx`, `__tests__/facebook.spec.tsx`.
À faire : `ReseauKit` Facebook complet (§ 4.2, § 5 champs, § 7.1 mot pour mot) ; gabarits `facebook-ordinateur`, `facebook-telephone` (§ 6.4) ; tests § 9.2. Les visuels `photo-profil-*` sont **référencés** (même `SpecVisuel` exporté par `rendu/photo-profil.tsx` via `zones.ts`), jamais redessinés.

### DEV 2 — LinkedIn (≈ 2 h, après S0)
Fichiers possédés : `linkedin.ts`, `gabarits/linkedin.tsx`, `__tests__/linkedin.spec.tsx`.
À faire : § 4.3, § 5, § 7.3 ; gabarits `linkedin-ordinateur`, `linkedin-telephone` ; intitulé coupé proprement (§ 6.3) ; tests § 9.2.

### DEV 3 — Instagram + TikTok + photo de profil (≈ 3 h, après S0)
Fichiers possédés : `instagram.ts`, `tiktok.ts`, `rendu/photo-profil.tsx`, `gabarits/portrait-34.tsx`, `gabarits/vertical-916.tsx`, `__tests__/instagram.spec.tsx`, `__tests__/tiktok.spec.tsx`, `__tests__/photo-profil.spec.tsx`.
À faire : § 4.1, 4.4, 4.5, § 7.2, 7.4 ; la photo de profil en premier (les 5 réseaux en dépendent : PR séparée possible, à pousser vite) ; test supplémentaire : repère entièrement dans le cercle de rayon 500 (masque circulaire) ; pictogramme « à la une » dessiné en SVG inline (pas d'icône externe).

### DEV 4 — Google Business + descriptif (≈ 2 h 30, après S0 ; descriptif possible en parallèle de S0)
Fichiers possédés : `google-business.ts`, `gabarits/google-business.tsx`, `textes/descriptif.ts`, `textes/commun.ts`, `__tests__/descriptif.spec.ts`, `__tests__/google-business.spec.tsx`.
À faire : `descriptifDe` (§ 5) et `parcoursPour` (remplacement des `{…}`, copie du bon texte par étape) ; § 4.6, § 7.5 ; test « aucun texte sur image » : en mode contrôle, l'image GBP rendue est **entièrement blanche** ; tests § 9.4.

### Ordre et parallélisme
```
S0 (DEV 4) ──┬─► DEV 1 Facebook ───────┐
             ├─► DEV 2 LinkedIn ───────┤
             ├─► DEV 3 photo-profil ─► DEV 3 Instagram + TikTok ─┤
             └─► DEV 4 GBP + descriptif ┘
                                         └─► 5 auditeurs (§ 8) ─► relecture Opus de l'ensemble ─► 59 branche ses routes
```
Pendant S0, DEV 4 peut écrire `descriptif.ts` (pur, ne dépend que de `types.ts`).

### Relecture et audit
- Une relecture Sonnet par PR (CI verte), Opus pour S0 et pour Google Business.
- 5 auditeurs de conformité (un par réseau, § 8), lancés quand les 4 PR sont vertes ; ils rendent un tableau critère / verdict / preuve.
- Puis **montrer à Will** les deux planches (Camille, Julien) + les textes du § 5 et § 7 **avant** que 59 allume `APPORTEUR_KIT_RESEAUX_ENABLED`.

---

## 11. Questions à faire trancher par Will (rien ne bloque le code)
1. **Instagram / TikTok sans bannière** (E2) : d'accord pour la publication épinglée comme équivalent ?
2. **Accroche** « L'IA *utile* aux entreprises » et phrase « Je vous présente nos services : audit, formation et mise en place de l'IA. » (constantes, changeables en une ligne).
3. **Google Business** : images **sans texte ni logo** (règle Google), et nom de fiche = le nom de la personne, jamais « Axion-IA.com ».
4. **Lien suivi** : lien nu (choix du plan) ou paramètre de source par réseau (`?src=facebook`) pour mesurer d'où viennent les visites ?

---

## 12. Sources des dimensions (consultées le 09/12/2026, secondaires concordantes ; cf. E7)
- Facebook : socialsizes.io/facebook-cover-photo-size, buffer.com/library/facebook-cover-photo, contentstudio.io/blog/facebook-cover-photo-size (envoi 851 × 315, affichage 820 × 312 ordinateur, 640 × 360 téléphone, photo de profil en bas à gauche).
- LinkedIn : rightblogger.com/blog/linkedin-banner-size, manypixels.co/blog/social-media-design/linkedin-banner-size, poselab.io/blog/linkedin-profile-photo-size (1584 × 396, ≤ 8 Mo, photo 400 à 7680, pas de zone sûre officielle).
- Instagram : buffer.com/resources/instagram-image-size, kapwing.com/resources/instagrams-new-grid-layout-size-and-dimensions-2025 (grille 3:4, 1080 × 1440, profil 320, à la une 1080 × 1920 rognée en cercle).
- TikTok : imresizer.com/blog/tiktok-image-sizes-2026-complete-guide, metricool.com/social-media-image-sizes (profil ≥ 200, 9:16 ; pas de bannière confirmée) ; charte § 13.5 pour les zones d'interface.
- Google Business : support.google.com/business/answer/6103862 (JPG/PNG, net, sans retouche lourde) ; sume.com/blog/google-business-profile-photo-size, biziq.com/blog/google-business-profile-photo-size-guide (10 Ko-5 Mo, 720 × 720, minimum 250).
