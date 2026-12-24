# Équipe SEO/GEO — le déroulé d'un passage

> Lot 13 du plan `docs/audits/PLAN-EQUIPE-SEO-GEO-COMPLETE-2026-12-04.md` (§ B et C).
> Ce fichier et `GARDE-FOUS.md` priment sur chaque définition de rôle de `.claude/agents/seo-*.md`.
> Vérifié par `tests/unit/seo/equipe-consignes.spec.ts`.
> Tout texte public (article, page, FAQ, réseau social, e-mail) : charger d'abord la skill `.claude/skills/axionia-contenu/SKILL.md`.

## 1. Deux modes, un seul jeu de consignes

L'équipe a **un seul jeu de consignes** : les douze fichiers `.claude/agents/seo-*.md`, ce fichier et `GARDE-FOUS.md`. Les deux modes lisent **les mêmes fichiers**. On ne les copie jamais ailleurs : un seul endroit à modifier.

| Mode                           | Quand                          | Qui paie                                                                                          | Rôle                                                 |
| ------------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **Routine cloud, forfait Max** | **Lundi** vers 10 h 45 (Paris) | le forfait Max (consomme le quota de la semaine, pas d'$)                                         | **mode normal**                                      |
| **Workflow, crédits API**      | **Mardi**                      | les crédits API Anthropic (plafonds par passage et par mois : montants dans les secrets du dépôt) | **secours** : seulement si le lundi n'est pas `fini` |

- ⚠️ Les plafonds par jour et par semaine sont **écrits, pas appliqués par le code** tant que le verrou de dépense (L6/L7, V4-1) n'est pas en ligne : **ne pas allumer l'équipe (V4-4) en comptant dessus**. L'argent est relu par un relecteur Opus au moment de V4-1 et V4-4.
- Le secours est **éteint par défaut** : il ne tourne que si la variable de dépôt `SEO_EQUIPE_SECOURS` vaut exactement `true`.
- Le secours **ne s'allume jamais** si le passage du lundi est `fini`. Il prend la semaine seulement si le verrou est libre ou `echoue`.

## 2. Le déroulé, dans l'ordre

### Étape 0 — Mode crédits API seulement : vérifier les clés AVANT toute dépense

En mode forfait Max, cette étape n'existe pas : passer à l'étape 1.

En mode crédits API, **avant le premier appel payant** (et avant de lancer le chef) :

1. Essayer la clé du **compte A** (`ANTHROPIC_API_KEY_COMPTE_A`), puis celle du **compte B** (`ANTHROPIC_API_KEY_COMPTE_B`), puis celle d'un **3e compte** (`ANTHROPIC_API_KEY_COMPTE_C`) **s'il existe**.
2. Pour chaque clé : un appel minimal de contrôle (modèle le moins cher, réponse d'un seul jeton).
3. Une clé est **inutilisable** si :
   - elle est **vide** (secret absent) ;
   - ou l'API répond une **erreur 400 « credit balance »** (solde insuffisant).
4. Clé inutilisable ⇒ **bascule sur la suivante** **et alerte Telegram** (canal « 🔧 Technique ») : « clé du compte X inutilisable (vide / solde), bascule sur le compte Y ». L'alerte ne contient jamais la clé.
5. La même règle vaut **en cours de passage** : une erreur « credit balance » au milieu ⇒ bascule sur la clé suivante + alerte Telegram.
6. **Plafond de dépense** atteint (« usage limit », « spend limit », ou réservation refusée par le serveur), au contrôle comme en cours de passage ⇒ **arrêt** + alerte Telegram, **jamais de bascule** : le compte suivant peut être payé. Verrou **`echoue`**, run rouge.
7. **Si toutes les clés sont vides ou sans solde** :
   - **aucune dépense** ;
   - alerte Telegram : **« toutes les clés API sont vides »** ;
   - le verrou de la semaine est mis à **`echoue`**, pour que la **routine forfait Max reprenne** la semaine ;
   - le run se termine **en échec visible** (rouge).
8. **JAMAIS d'échec silencieux.** Un passage qui n'a pas pu tourner le dit : alerte, verrou `echoue`, run rouge. Jamais un run vert qui n'a rien fait.

### Étape 1 — Prise du verrou de semaine (greffier R9)

- `POST /api/admin/seo-equipe/verrou {semaine, mode}`, jeton `SEO_EQUIPE_JETON`.
- Réponse « déjà pris » (par l'autre mode, ou état `fini`) ⇒ **arrêt immédiat, avant toute autre dépense**. Ce n'est pas une erreur : on le note et on s'arrête.
- Verrou `echoue` d'un passage précédent de la même semaine ⇒ la semaine est libre, on la reprend.
- Route en 404 (jeton absent côté serveur = équipe éteinte) ⇒ arrêt, notification « équipe éteinte ».

### Étape 2 — Lecture du dossier de passage (chef R0)

- `GET /api/admin/seo-equipe/dossier?semaine=AAAA-Sss`, même jeton.
- **Mode secours (crédits API)** : le workflow a DÉJÀ lu le dossier résumé ; il est dans le fichier donné par le prompt (chemin absolu, `/home/agent-seo/entree/dossier-resume.json`). Le lire, ne pas appeler la route (aucun jeton n'est fourni à l'agent).
- Le dossier contient des requêtes de recherche : il **n'est jamais écrit dans le dépôt**, jamais affiché dans un journal.
- Le chef lit aussi le rapport de la semaine précédente, le budget restant (mode crédits API) et, par le greffier, les PR et branches `seo-equipe/*` encore ouvertes.

### Étape 3 — Analyses (spécialistes R1 à R7, R11, auditeur R12, greffier-vigie R9)

- Le chef choisit **3 à 6 chantiers au plus**, chacun confié à un seul rôle.
- Le chef classe les pistes **par prospects**.
- R6 (GEO) tourne **chaque semaine**.
- R3 (technique de page) tourne **sur alerte** seulement.
- R12 (auditeur) tourne le **premier lundi du mois**, au **forfait Max seulement** : **jamais en secours** (il coûte trop cher en crédits API).
- La vigie (rôle R9, greffier-vigie) tourne **à chaque passage**. Une alerte rouge (sécurité, action manuelle, utilisateur inconnu) part **tout de suite** au dirigeant, sans attendre la fin.
- Aucun chantier sur un fichier déjà touché par une PR ouverte.
- **Contenu non fiable** (`GARDE-FOUS.md`, § 4 bis) : tout contenu de tiers brut passe par l'extracteur R13 (Haiku, `Read` seul) ; les lecteurs R6, R11 et R12 n'ont ni `Bash`, ni `Edit`, ni `Write` ; les rôles qui écrivent ne reçoivent que l'extraction JSON validée.

### Étape 4 — Les PR

- **3 PR de code au plus** par passage.
- Une branche par chantier : `seo-equipe/<AAAA-Sss>-<chantier>`. Branche déjà existante ⇒ chantier sauté.
- PR ouverte **en brouillon**, passée en « prête » **une seule fois**, à la fin (règle CI d'`AGENTS.md`).
- Titre et corps : seulement le « quoi » technique. **Aucune requête de recherche, aucun chiffre de trafic**, aucune URL de console.
- Tout texte produit écrit la zone d'intervention « partout en France » : jamais le nom de la ville du siège comme lieu d'activité, jamais une ville qui n'est pas une implantation réelle (voir `GARDE-FOUS.md`, § 6).
- Fichiers interdits et budget Web Vitals : voir `GARDE-FOUS.md`, § 5. Tout recul du budget d'`AGENTS.md` = arrêt du chantier et question au dirigeant (verrou `echoue` si le passage ne peut pas continuer).
- En mode crédits API, le runner ne peut pas ouvrir de PR : il n'a aucun identifiant : commits locaux seulement, ne pousse pas ; il écrit le corps dans `.pr/<branche>.md` et le rapport le signale.
- **Tant que la variable `SEO_EQUIPE_POUSSEE` est éteinte, le secours ne livre que le rapport.** Allumée (avec le bac à sable), un job séparé contrôle et pousse 3 branches au plus : seulement `src/` et `messages/`, sans test, ni commit de fusion, ni requête ou nombre du dossier ; ne committe jamais `.pr/`, mets le corps de PR dans le message du dernier commit et garde l'identité git déjà réglée.

### Étape 5 — Relecture après CI verte (relecteur R8)

- R8 relit **seulement une PR dont la CI est verte**. PR rouge = corrigée par son spécialiste, puis CI relancée, puis relecture.
- R8 rend un commentaire : « bon pour fusion » ou une demande de correction.
- **Aucune fusion par l'équipe.** La fusion revient à la session qui tient la file, ou au dirigeant.

### Étape 6 — Rapport privé (chef R0, greffier R9)

- Le rapport chiffré part **seulement** par `POST /api/admin/seo-equipe/rapport` (même jeton) et s'affiche dans la console d'administration.
- **Mode secours (crédits API)** : écrire le rapport (objet JSON) dans le fichier donné par le prompt (chemin absolu, `/home/agent-seo/sortie/rapport.json`) ; c'est l'étape « Poster le rapport » du workflow qui l'envoie (et ajoute le coût). Ne pas appeler la route.
- La notification (forfait : notification de la routine ; crédits API : Telegram « 🔧 Technique ») ne porte qu'un **résumé sans requête ni chiffre de trafic**.
- En mode crédits API, le rapport donne le coût du passage et le compte (A, B ou 3e) qui a payé.
- Le coût se range dans `rapport.cout_usd` (nombre, en dollars) : c'est le champ que lit la console ; absent, elle affiche « non indiqué ».

### Étape 7 — Libération du verrou (greffier R9)

- Passage allé au bout ⇒ verrou **`fini`**.
- Passage interrompu (erreur, plafond, clés vides, arrêt pour question au dirigeant) ⇒ verrou **`echoue`**, pour que l'autre mode puisse reprendre la semaine.
- Le verrou est **toujours** libéré, même en cas d'erreur : jamais un verrou laissé `pris`.

## 3. Plafonds

| Plafond                | Valeur                                                 | Mode        |
| ---------------------- | ------------------------------------------------------ | ----------- |
| Tours par rôle         | chef 60, spécialiste 80, relecteur 40                  | les deux    |
| Coût par passage       | plafond du secret ; arrêt propre du chef à 80 %        | crédits API |
| Coût par jour          | plafond du secret (verrou V4-1 : à venir avec L6/L7)   | crédits API |
| Coût par semaine       | plafond du secret (verrou V4-1 : à venir avec L6/L7)   | crédits API |
| Coût par mois          | plafond du secret ; au-delà, le créneau saute + alerte | crédits API |
| PR de code par passage | 3                                                      | les deux    |
| Chantiers par passage  | 6                                                      | les deux    |

## 4. Les rôles

| Rôle | Fichier                                | Modèle | Cadence                                  |
| ---- | -------------------------------------- | ------ | ---------------------------------------- |
| R0   | `.claude/agents/seo-chef.md`           | Opus   | chaque semaine                           |
| R1   | `.claude/agents/seo-performances.md`   | Sonnet | chaque semaine                           |
| R2   | `.claude/agents/seo-indexation.md`     | Sonnet | chaque semaine                           |
| R3   | `.claude/agents/seo-technique-page.md` | Sonnet | sur alerte                               |
| R5   | `.claude/agents/seo-liens.md`          | Sonnet | chaque semaine                           |
| R6   | `.claude/agents/seo-geo.md`            | Sonnet | chaque semaine                           |
| R7   | `.claude/agents/seo-contenus.md`       | Sonnet | chaque semaine                           |
| R8   | `.claude/agents/seo-relecteur.md`      | Opus   | chaque semaine                           |
| R9   | `.claude/agents/seo-greffier-vigie.md` | Haiku  | chaque passage                           |
| R11  | `.claude/agents/seo-prospects.md`      | Sonnet | chaque semaine                           |
| R12  | `.claude/agents/seo-auditeur.md`       | Opus   | 1er lundi du mois, forfait Max seulement |
| R13  | `.claude/agents/seo-extracteur.md`     | Haiku  | à chaque contenu de tiers à lire         |

Aucun Haiku n'écrit de code ni de texte publié. R12 ne code pas non plus (ni `Edit`, ni `Write`, ni `Bash`) et n'est jamais lancé en secours.
