#!/usr/bin/env bash
# Contrôle de la production, STRICTEMENT EN LECTURE. Envoyé au serveur derrière `traefik-lecture.sh` et
# `r2-lecture.sh` par `.github/workflows/controle-production-lecture.yml`. Journal PUBLIC : des lignes prévues et une note.
# « illisible » ou « inconnu » veut dire « pas de réponse » : jamais « non », « éteint » ni 0. Le script sort alors en
# échec, après avoir joué tous les contrôles.
# Arguments : <uuid du site> <uuid du worker> puis, par script de sauvegarde, <nom.sh>:<sha256 de celui de main>.
set -uo pipefail

SITE="${1:?}"
WORKER="${2:?}"
JOURNAL_MIROIR="${RACINE_ESSAI:-}/var/log/documents-mirror.log"
DOSSIER_SCRIPTS="${RACINE_ESSAI:-}/opt/axion-ia"
CIBLE=coolify.axion-ia.com
ORIGINE="${ORIGINE_ESSAI:-127.0.0.1:443}" # le proxy, joint depuis le serveur lui-même
ILLISIBLES=0

dire() { # <libellé> <réponse, vide = pas de réponse> [mot affiché dans ce cas]
  if [ -n "$2" ]; then
    echo "$1 : $2"
  else
    echo "$1 : ${3:-illisible}"
    ILLISIBLES=$((ILLISIBLES + 1))
  fi
}

# Conteneur en service d'une application (le plus récent d'abord).
conteneur() {
  docker ps --filter status=running --filter "name=^$1-" --format '{{.Names}}' 2>/dev/null </dev/null | head -n 1
}

# Même hôte et même port que src/server/careers/clamav.ts. `zPING` ne transmet aucun fichier.
PING='const s=require("node:net").connect({host:process.env.CLAMAV_HOST??"axion-clamav",port:Number(process.env.CLAMAV_PORT??3310)});
let r="",f=0;const fin=(v)=>{if(!f){f=1;console.log(v);s.destroy();}};
s.setTimeout(8000,()=>fin("non"));s.on("error",()=>fin("non"));s.on("connect",()=>s.write("zPING\0"));
s.on("data",(d)=>{r+=d;if(r.includes("\0"))fin(r==="PONG\0"?"oui":"non");});s.on("end",()=>fin("non"));'

antivirus() {
  [ -n "$1" ] || return 0
  docker exec "$1" node -e "$PING" 2>/dev/null </dev/null | grep -xE 'oui|non'
}

# Règle du code (qualiopi-formation-crons-worker.ts) : allumé si la valeur vaut exactement « true ».
interrupteur() {
  [ -n "$1" ] || return 0
  # shellcheck disable=SC2016 # la variable se lit dans le conteneur, pas ici
  docker exec "$1" sh -c 'if [ "$CANDIDATS_REPONSES_RECUES_ENABLED" = "true" ]; then echo allumé; else echo éteint; fi' \
    2>/dev/null </dev/null | grep -xE 'allumé|éteint'
}

# Fin de la dernière écriture du journal, qui n'est écrit que par le miroir. Un journal tourné laisse un fichier vide.
miroir() {
  local f
  for f in "$JOURNAL_MIROIR" "$JOURNAL_MIROIR.1"; do
    if [ -s "$f" ]; then
      date -u -r "$f" +%Y-%m-%dT%H:%MZ 2>/dev/null
      return 0
    fi
  done
}

# Les clés que la sauvegarde quotidienne utilise : `run-r2-backup.sh` les lit dans le conteneur du site. On les y
# laisse : la demande part de ce conteneur, avec ses propres variables.
espace_base() {
  [ -n "$1" ] || return 0
  r2_lire "$ESPACE_BASE" docker exec "$1"
}

# Deux nombres et sept oui ou non, dans une seule transaction en lecture seule. Le premier oui ou non : la version suivante du
# contrat apporteur (2.13) a-t-elle déjà laissé une trace ? On la cherche partout où la base garde une version : avenant,
# quel que soit son statut (cible ou départ), signature de l'apporteur, commission. La signature est un JSON libre : on y
# cherche « version … 2.13 » dans tout le texte, pour ne pas manquer une forme inattendue. Jamais de nombre ni de nom :
# le journal est public. Les doubles dollars sont les guillemets de PostgreSQL, permis entre apostrophes. Même client que les autres workflows : l'adresse de la base
# reste dans le conteneur, et tout message d'erreur est jeté (il pourrait la contenir).
#
# « encaissement » : avant d'allumer APPORTEUR_ENCAISSEMENT_REJETE_ENABLED, une commission à verser serait-elle
# bloquée ? Même règle que `facturesDerriere`, `facturesNonEncaissees` et `etatEncaissement`
# (features/apporteurs-reseau/facturation.ts) : facture de la ligne (et celle de la ligne d'origine pour un
# complément), factures de la même commande hors avoirs, brouillons et annulées ignorés ; « au moins une » si une
# facture payée ou avec un paiement en échec n'est pas couverte (paiements réussis contre TTC net des avoirs), ou si
# la commande n'a rien encaissé. Écarts, TOUS du côté « au moins une » : le code ne regarde que les lignes « due » au
# moment du virement, on regarde aussi « a_qualifier » et « en_attente_vigilance » (pas encore versées) ; on
# n'écarte ni les lignes suspendues, ni celles en examen, ni celles sans montant ou d'un apporteur sans SIREN.
#
# « sans_contrat » : apporteur signé, dossier non effacé, sans clé de contrat signé.
#
# Avant d'allumer APPORTEUR_VERSEMENT_MENSUEL_ENABLED : le premier passage du worker établirait-il tout seul un avoir,
# ou enverrait-il des alertes ?
# « attente » : reprise ou avoir partiel de client en attente sur une commission facturée (« due » avec autofacture,
# donc non virée). Deux voies, celles qui ne jouent qu'une fois le réglage allumé :
#  1. `imputerReprisesSurPiecesEmises` (facturation.ts) : reprise libre (REPRISE_LIBRE : sans versement, mois de relevé
#     ni autofacture, avec un montant) d'une personne qui a une ligne due facturée, hors contestation, hors facture
#     reçue (AXI-FRA-) et hors pièce établie sous l'accord d'une prime.
#  2. `reprendreApresAvoirsClients` (avoir-client.ts, `reduireAvantVirement`) : avoir de client (ni brouillon, ni
#     annulé, ni geste commercial) sur la commande d'une telle ligne (hors prime, montant positif, hors facture reçue),
#     émis après la ligne, depuis moins de 24 mois.
# Écarts, TOUS du côté « au moins un » (le SQL ne refait pas les calculs) : voie 1, on ne regarde ni l'examen d'un
# appel, ni les factures client non couvertes, ni le total de la pièce, ni la compensation impossible ; voie 2, ni la
# cible recalculée (un avoir déjà pris en compte compte encore), ni la facture payée, ni la suspension, ni la
# contestation, ni l'examen ; 24 mois pris avec trois jours de marge.
# « a_virer » : autofacture émise et pas virée (ligne « due » avec numéro), suspendue ou en examen comprise.
# « annonce » : un challenge porte une décision d'annonce, quelle qu'elle soit. « prime » : prime « a_valider », ou
# complément « a_valider » d'une prime validée (compté même si les niveaux sont éteints : côté « au moins une »).
# shellcheck disable=SC2016 # du JavaScript : rien à développer ici
SONDE_BASE='const {PrismaClient}=require("/app/prisma/generated/client");setTimeout(()=>process.exit(1),25000);
new PrismaClient({log:[]}).$transaction(async(t)=>{await t.$executeRawUnsafe("SET TRANSACTION READ ONLY");
await t.$executeRawUnsafe("SET LOCAL statement_timeout = 5000");
return t.$queryRawUnsafe("SELECT (SELECT count(*)::int FROM training_sessions WHERE est_test_interne) AS sessions, "+
"(SELECT count(*)::int FROM enrollments i JOIN training_sessions s ON s.id = i.session_id "+
"WHERE i.est_test_interne AND NOT s.est_test_interne) AS inscriptions, "+
"(EXISTS (SELECT 1 FROM apporteur_avenants WHERE version_cible ~ $$(^|[^0-9.])2[.]13($|[^0-9])$$ "+
"OR version_depart ~ $$(^|[^0-9.])2[.]13($|[^0-9])$$) "+
"OR EXISTS (SELECT 1 FROM apporteurs_reseau WHERE signature_apporteur::text ~* $$version[^0-9]{1,12}2[.]13($|[^0-9])$$) "+
"OR EXISTS (SELECT 1 FROM commissions_apporteur WHERE version_contrat ~ $$(^|[^0-9.])2[.]13($|[^0-9])$$)) AS suivante, "+
"EXISTS (WITH lignes AS (SELECT facture_id, palier FROM commissions_apporteur "+
"WHERE statut IN ($$a_qualifier$$, $$due$$, $$en_attente_vigilance$$)), "+
"derriere AS (SELECT facture_id AS id FROM lignes UNION SELECT o.facture_id FROM lignes l JOIN commissions_apporteur o "+
"ON starts_with(l.palier, $$complement-de:$$) AND o.id::text = substr(l.palier, length($$complement-de:$$) + 1)), "+
"cles AS (SELECT f.id, f.devis_id FROM derriere d JOIN factures_formation f ON f.id = d.id), "+
"membres AS (SELECT id FROM cles UNION SELECT f.id FROM cles c JOIN factures_formation f "+
"ON f.devis_id = c.devis_id AND f.avoir_de_id IS NULL), "+
"etats AS (SELECT COALESCE(f.devis_id, f.id) AS commande, f.statut, "+
"p.encaisse, p.rejet, "+
"f.montant_ht_cents + a.ht AS ht_net, "+
"COALESCE(f.montant_ttc_cents, f.montant_ht_cents + f.montant_tva_cents) + a.ttc AS du_net "+
"FROM membres m JOIN factures_formation f ON f.id = m.id "+
"CROSS JOIN LATERAL (SELECT COALESCE(sum(amount_cents) FILTER (WHERE status = $$succeeded$$), 0) AS encaisse, "+
"COALESCE(bool_or(status = $$failed$$), false) AS rejet FROM payments WHERE facture_formation_id = f.id) p "+
"CROSS JOIN LATERAL (SELECT COALESCE(sum(montant_ht_cents), 0) AS ht, "+
"COALESCE(sum(COALESCE(montant_ttc_cents, montant_ht_cents + montant_tva_cents)), 0) AS ttc "+
"FROM factures_formation WHERE avoir_de_id = f.id AND statut <> $$annulee$$) a "+
"WHERE f.statut NOT IN ($$brouillon$$, $$annulee$$)) "+
"SELECT 1 FROM etats GROUP BY commande HAVING sum(encaisse) <= 0 "+
"OR bool_or(ht_net > 0 AND encaisse < du_net AND (statut = $$payee$$ OR rejet))) AS encaissement, "+
"EXISTS (SELECT 1 FROM apporteurs_reseau WHERE statut = $$signe$$ AND efface_le IS NULL "+
"AND COALESCE(contrat_signe_cle, $$$$) = $$$$) AS sans_contrat, "+
"(EXISTS (SELECT 1 FROM commissions_apporteur r JOIN commissions_apporteur d ON d.apporteur_id = r.apporteur_id "+
"WHERE r.statut = $$reprise$$ AND r.versee_at IS NULL AND r.releve_mois IS NULL AND r.autofacture_numero IS NULL "+
"AND r.montant_cents IS NOT NULL AND d.statut = $$due$$ AND d.montant_cents IS NOT NULL AND d.litige_depuis IS NULL "+
"AND d.autofacture_numero IS NOT NULL AND NOT starts_with(d.autofacture_numero, $$AXI-FRA-$$) "+
"AND NOT EXISTS (SELECT 1 FROM pieces_autofacture_apporteur p WHERE p.numero = d.autofacture_numero "+
"AND p.origine = $$accord_prime$$)) "+
"OR EXISTS (SELECT 1 FROM commissions_apporteur c JOIN factures_formation f ON f.id = c.facture_id "+
"JOIN factures_formation m ON m.id = f.id OR (m.devis_id = f.devis_id AND m.avoir_de_id IS NULL) "+
"JOIN factures_formation a ON a.avoir_de_id = m.id "+
"WHERE c.statut = $$due$$ AND c.montant_cents > 0 AND c.activite <> $$prime_challenge$$ "+
"AND c.autofacture_numero IS NOT NULL AND NOT starts_with(c.autofacture_numero, $$AXI-FRA-$$) "+
"AND a.statut NOT IN ($$brouillon$$, $$annulee$$) AND NOT a.geste_commercial "+
"AND COALESCE(a.emise_at, a.created_at) > c.cree_at AT TIME ZONE $$UTC$$ "+
"AND COALESCE(a.emise_at, a.created_at) >= (now() AT TIME ZONE $$UTC$$) - interval $$24 months 3 days$$)) AS attente, "+
"EXISTS (SELECT 1 FROM commissions_apporteur WHERE statut = $$due$$ AND autofacture_numero IS NOT NULL "+
"AND montant_cents IS NOT NULL) AS a_virer, "+
"EXISTS (SELECT 1 FROM challenges_apporteur WHERE annonce_decision IS NOT NULL) AS annonce, "+
"(EXISTS (SELECT 1 FROM challenges_primes WHERE statut = $$a_valider$$) "+
"OR EXISTS (SELECT 1 FROM challenges_primes_versements v JOIN challenges_primes p ON p.id = v.prime_id "+
"WHERE v.statut = $$a_valider$$ AND p.statut = $$validee$$)) AS prime");},{maxWait:5000,timeout:15000})
.then(([r])=>{console.log([r.sessions,r.inscriptions,r.suivante,r.encaissement,r.sans_contrat,r.attente,r.a_virer,r.annonce,r.prime].join(" "));process.exit(0);},()=>process.exit(1));'

lire_base() {
  [ -n "$1" ] || return 0
  docker exec "$1" node -e "$SONDE_BASE" 2>/dev/null </dev/null | grep -xE '[0-9]+ [0-9]+( (true|false)){7}'
}

# Un script de sauvegarde du serveur est-il celui de main ? Comparaison d'empreintes, le fichier n'est pas montré.
# « absent » : le dossier se lit et le fichier n'y est pas. Tout autre empêchement : pas de réponse.
identique() { # <nom> <sha256 attendu>
  local f="$DOSSIER_SCRIPTS/$1" lue
  [ -d "$DOSSIER_SCRIPTS" ] && [ -r "$DOSSIER_SCRIPTS" ] && [ -x "$DOSSIER_SCRIPTS" ] || return 0
  if [ ! -e "$f" ] && [ ! -L "$f" ]; then
    echo absent
    return 0
  fi
  [ -f "$f" ] && [ -r "$f" ] || return 0
  lue="$(sha256sum <"$f" 2>/dev/null)" || return 0
  if [ "${lue%% *}" = "$2" ]; then echo oui; else echo non; fi
}

comparer_scripts() { # <nom:sha256>...
  local paire nom
  for paire in "$@"; do
    [[ "$paire" =~ ^[a-z0-9-]+\.sh:[0-9a-f]{64}$ ]] || {
      dire "Scripts de sauvegarde du serveur" ""
      return 0
    }
  done
  [ "$#" -gt 0 ] || dire "Scripts de sauvegarde du serveur" ""
  for paire in "$@"; do
    nom="${paire%%:*}"
    dire "Script du serveur $nom, identique à celui de main" "$(identique "$nom" "${paire#*:}")"
  done
}

# Le certificat que le proxy sert pour ce nom, lu par une poignée de main TLS. Vide s'il ne le couvre pas : le
# certificat par défaut du proxy donnerait un nombre de jours rassurant et faux.
certificat_servi() {
  local pem
  pem="$(timeout 10 openssl s_client -connect "$ORIGINE" -servername "$CIBLE" 2>/dev/null </dev/null |
    openssl x509 2>/dev/null)"
  [ -n "$pem" ] || return 0
  openssl x509 -noout -checkhost "$CIBLE" 2>/dev/null <<<"$pem" | grep ' does match ' >/dev/null || return 0
  printf '%s\n' "$pem"
}

jours_restants() { # <certificat PEM>
  local fin maintenant
  [ -n "$1" ] || return 0
  fin="$(openssl x509 -noout -enddate 2>/dev/null <<<"$1")"
  fin="$(date -u -d "${fin#notAfter=}" +%s 2>/dev/null)" || return 0
  maintenant="$(date -u +%s)"
  if [ "$fin" -le "$maintenant" ]; then echo "0 (expiré)"; else echo $(((fin - maintenant) / 86400)); fi
}

# Quels émetteurs du proxy gardent EXACTEMENT ce certificat ? Ce fichier contient aussi des clés privées : il passe
# d'une commande à l'autre sans être copié, et seul le nom de l'émetteur en sort.
# shellcheck disable=SC2016 # du Python : rien à développer ici
SONDE_CERT='import base64,hashlib,json,re,sys
for nom,bloc in json.load(sys.stdin).items():
    for c in (bloc or {}).get("Certificates") or []:
        pem=base64.b64decode(c["certificate"]).decode()
        der=base64.b64decode("".join(re.search("-----BEGIN CERTIFICATE-----([^-]+)-----END",pem).group(1).split()))
        if hashlib.sha256(der).hexdigest()==sys.argv[1] and re.fullmatch("[A-Za-z0-9_-]+",nom):
            print(nom)'

# http | dns | tls | (vide : émetteur introuvable, ambigu, ou défi non déclaré)
renouvellement() { # <certificat PEM>
  local marque fichier nom defis=""
  [ -n "$1" ] || return 0
  marque="$(openssl x509 -outform DER 2>/dev/null <<<"$1" | sha256sum)"
  while read -r fichier; do
    [ -n "$fichier" ] || continue
    while read -r nom; do
      [ -n "$nom" ] || continue
      defis+="$(traefik_defis "$nom")"$'\n'
    done < <(docker exec "$PROXY" cat "$fichier" 2>/dev/null </dev/null |
      python3 -I -c "$SONDE_CERT" "${marque%% *}" 2>/dev/null)
  done < <(traefik_certificats)
  sort -u <<<"$defis" | grep . | paste -sd ' ' - | grep -xE 'http|dns|tls'
}

# La liste « ne pas démarcher » (SIREN des apporteurs) est-elle reçue par le CRM ? La preuve est durable : l'état que
# `src/server/crm-sync/reseau-abstention.ts` garde dans Redis (GET seulement), comparé à la liste recalculée depuis la
# base (transaction en lecture seule), dans le conteneur du worker. Mêmes règles que `lireSirensApporteurs`,
# `idsDossiersEssai` et `corpsAbstention` (un essai compare les deux empreintes). Déchiffrement : `src/lib/pii-crypto.ts`.
# Rend « <verdict>|<sans SIREN> », des mots seulement. Lecture en échec : verdict vide, ou rien du tout. Aucun message
# d'erreur affiché.
# shellcheck disable=SC2016 # du JavaScript : rien à développer ici
SONDE_LISTE='const {PrismaClient}=require("/app/prisma/generated/client");const c=require("node:crypto");
setTimeout(()=>process.exit(1),25000);
const E=process.env,CLE="crm-sync:reseau-abstention:etat",oui=(n)=>E[n]==="true";
const cles=(E.PII_ENCRYPTION_KEY+","+(E.PII_ENCRYPTION_KEYS_LECTURE||"")).split(",").map((k)=>k.trim());
const clair=(v)=>{const m=/^enc:v([12]):(.*)$/s.exec(v);if(!m)return v;
if(!/^[0-9a-f]{64}$/i.test(E.PII_ENCRYPTION_KEY||""))return null;
const p=m[2].split(":").map((x)=>Buffer.from(x,"hex"));if(p.length!==3||p[0].length!==12||p[2].length!==16)return null;
for(const k of cles){if(!/^[0-9a-f]{64}$/i.test(k))continue;
try{const d=c.createDecipheriv("aes-256-gcm",Buffer.from(k,"hex"),p[0]);d.setAuthTag(p[2]);
if(m[1]==="2")d.setAAD(Buffer.alloc(0));return Buffer.concat([d.update(p[1]),d.final()]).toString("utf8");}catch{}}
return null;};
const essai=(a)=>(a.siren!==null&&a.siren.replace(/\s+/g,"")==="108018631")||
(a.noteInterne!==null&&a.noteInterne.startsWith("ESSAI recette "))||
(clair(a.nom)==="ESSAI"&&/\+essai@/i.test(clair(a.email)||""));
const verdict=async(sirens)=>{
if(!oui("CRM_SYNC_ENABLED")||!oui("CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED"))return "réglage éteint";
if(oui("CRM_SYNC_RESEAU_ENABLED")&&oui("CRM_SYNC_RESEAU_ABSTENTION_ENABLED"))return "non comparable";
const liste=[...new Set(sirens)].sort().map((siren)=>({siren}));
if(!liste.length)return "aucun apporteur à transmettre";
if(!E.REDIS_URL)return "";
const Redis=require("/app/node_modules/ioredis");
const r=new Redis(E.REDIS_URL,{lazyConnect:true,enableReadyCheck:false,maxRetriesPerRequest:0,connectTimeout:5000,
commandTimeout:5000,retryStrategy:()=>null});r.on("error",()=>{});
try{const lu=await r.get(CLE);if(lu===null)return "aucun envoi";const e=JSON.parse(lu);
if(!e||!(e.empreinte===null||typeof e.empreinte==="string")||typeof e.envoyeLe!=="number"||!Array.isArray(e.refuses))return "";
if(e.empreinte===null)return "aucun envoi";
if(e.empreinte!==c.createHash("sha256").update(JSON.stringify(liste),"utf8").digest("hex"))return "liste changée depuis le dernier envoi";
if(e.refuses.length)return "refusée en partie";
return Date.now()-e.envoyeLe<172800000?"reçue en entier":"envoi trop ancien";}catch{return "";}finally{r.disconnect();}};
new PrismaClient({log:[]}).$transaction(async(t)=>{await t.$executeRawUnsafe("SET TRANSACTION READ ONLY");
await t.$executeRawUnsafe("SET LOCAL statement_timeout = 5000");
return t.apporteurReseau.findMany({select:{id:true,siren:true,nom:true,email:true,noteInterne:true,effaceLe:true}});},
{maxWait:5000,timeout:15000}).then(async(lignes)=>{const sirens=[];let sans=false;
for(const a of lignes){if(a.effaceLe||essai(a))continue;
if(a.siren===null||!/^\d{9}$/.test(a.siren))sans=true;else sirens.push(a.siren);}
console.log((await verdict(sirens))+"|"+(sans?"au moins un":"aucun"));process.exit(0);}).catch(()=>process.exit(1));'

liste_crm() {
  [ -n "$1" ] || return 0
  docker exec "$1" node -e "$SONDE_LISTE" 2>/dev/null </dev/null |
    grep -xE '(reçue en entier|aucun apporteur à transmettre|liste changée depuis le dernier envoi|refusée en partie|envoi trop ancien|aucun envoi|réglage éteint|non comparable)?\|(au moins un|aucun)'
}

CT_SITE="$(conteneur "$SITE")"
CT_WORKER="$(conteneur "$WORKER")"

dire "Antivirus, depuis le site" "$(antivirus "$CT_SITE")"
dire "Antivirus, depuis le worker" "$(antivirus "$CT_WORKER")"
dire "CANDIDATS_REPONSES_RECUES_ENABLED (worker)" "$(interrupteur "$CT_WORKER")"
dire "Traefik, version" "$(traefik_version | sed 's/\..*/.x/')"
dire "Traefik, dossier dynamique surveillé" "$(traefik_surveille)"
dire "Traefik, points d'entrée" "$(traefik_points_entree)"
dire "Miroir des documents, dernier passage" "$(miroir)"
dire "Espace $ESPACE_BASE, depuis le serveur (clés de la sauvegarde quotidienne)" "$(espace_base "$CT_SITE")" inconnu
read -r SESSIONS INSCRIPTIONS SUIVANTE ENCAISSEMENT SANS_CONTRAT ATTENTE A_VIRER ANNONCE PRIME <<<"$(lire_base "$CT_SITE")"
oui_non() { # <true|false> <mot pour true> <mot pour false> ; autre chose : pas de réponse
  case "$1" in true) echo "$2" ;; false) echo "$3" ;; esac
}
SUIVANTE="$(oui_non "$SUIVANTE" "au moins une" aucune)"
dire "Sessions de test interne" "$SESSIONS" inconnu
dire "Inscriptions de test interne dont la session ne l'est pas" "$INSCRIPTIONS" inconnu
dire "Contrat apporteur, version suivante déjà signée ou proposée" "$SUIVANTE" inconnu
dire "Commission à verser dont la facture payée n'a pas ses encaissements" \
  "$(oui_non "$ENCAISSEMENT" "au moins une" aucune)" inconnu
dire "Apporteur signé sans fichier de contrat" "$(oui_non "$SANS_CONTRAT" "au moins un" aucun)" inconnu
comparer_scripts "${@:3}"
CERTIFICAT="$(certificat_servi)"
dire "Certificat de l'origine pour coolify, jours restants" "$(jours_restants "$CERTIFICAT")"
dire "Certificat de l'origine pour coolify, renouvellement prévu" "$(renouvellement "$CERTIFICAT")"
dire "Reprise ou avoir partiel de client en attente sur une commission facturée et non virée" \
  "$(oui_non "$ATTENTE" "au moins un" aucun)" inconnu
dire "Facture d'apporteur émise et non virée" "$(oui_non "$A_VIRER" "au moins une" aucune)" inconnu
dire "Challenge portant une décision d'annonce" "$(oui_non "$ANNONCE" "au moins un" aucun)" inconnu
dire "Prime en attente de validation" "$(oui_non "$PRIME" "au moins une" aucune)" inconnu
LISTE_CRM="$(liste_crm "$CT_WORKER")"
dire "Apporteurs à ne pas démarcher, liste du CRM" "${LISTE_CRM%%|*}"
dire "Apporteur sans SIREN, hors de cette liste" "${LISTE_CRM##*|}"
echo "$NOTE_ESPACES"

[ "$ILLISIBLES" -eq 0 ]
