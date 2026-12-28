#!/usr/bin/env bash
# Un espace de copie est-il lisible ? Aucune écriture. Ce fichier ne fait que définir : il est envoyé au serveur
# devant `controle-production-lecture.sh`, et lu sur le runner par `scripts/ci/espaces-copie-lecture.sh`.
#
# Une seule demande : lister au plus un objet. Son nom n'est jamais affiché. Rien n'est déposé : les espaces sont
# verrouillés, un objet d'essai y resterait. La lecture ne prouve donc pas l'écriture, et la sortie le dit.

# lisible     la liste est rendue
# refusé      l'espace refuse ces clés (401 ou 403, avec le code d'erreur du stockage)
# injoignable pas de réponse, espace introuvable à cette adresse (404), ou panne du stockage (5xx)
# inconnu     contrôle impossible : clé ou adresse absente ou mal formée, réponse d'une autre nature
SONDE_R2='const c=require("node:crypto"),{R2_ENDPOINT:u,R2_ACCESS_KEY_ID:k,R2_SECRET_ACCESS_KEY:s}=process.env;
const dire=(v)=>{console.log(v);process.exit(0);};
if(!u||!s||!/^[\x21-\x7e]+$/.test(k??""))dire("inconnu");
const q="list-type=2&max-keys=1";let url;
try{url=new URL(u.replace(/\/+$/,"")+"/"+process.argv[1]+"?"+q);}catch{dire("inconnu");}
const h=(x)=>c.createHash("sha256").update(x).digest("hex"),m=(cle,x)=>c.createHmac("sha256",cle).update(x).digest();
const d=new Date().toISOString().replace(/[-:]|\.\d{3}/g,""),p=[d.slice(0,8),"auto","s3","aws4_request"],vide=h("");
const noms="host;x-amz-content-sha256;x-amz-date";
const demande=["GET",url.pathname,q,"host:"+url.host,"x-amz-content-sha256:"+vide,"x-amz-date:"+d,"",noms,vide].join("\n");
const cle=p.reduce((a,x)=>m(a,x),"AWS4"+s);
const sig=m(cle,["AWS4-HMAC-SHA256",d,p.join("/"),h(demande)].join("\n")).toString("hex");
const authorization="AWS4-HMAC-SHA256 Credential="+k+"/"+p.join("/")+", SignedHeaders="+noms+", Signature="+sig;
fetch(url,{redirect:"manual",signal:AbortSignal.timeout(15000),
headers:{authorization,"x-amz-content-sha256":vide,"x-amz-date":d}}).then(async(r)=>{const t=await r.text(),n=r.status;
dire(n===200&&t.includes("<ListBucketResult")?"lisible":(n===401||n===403)&&t.includes("<Code>")?"refusé":
n===404||n>=500?"injoignable":"inconnu");}).catch(()=>dire("injoignable"));'

# shellcheck disable=SC2034 # lu par les scripts qui suivent
ESPACE_BASE=axion-ia-backups-base-immutable
# shellcheck disable=SC2034 # idem
NOTE_ESPACES="Espaces de copie : « lisible » ne prouve que la lecture, pas l'écriture. Aucun objet d'essai n'est déposé."

# <espace> [commande qui précède node, par exemple : docker exec <conteneur>]. Réponse vide : contrôle impossible.
r2_lire() {
  local espace="$1"
  shift
  "$@" node -e "$SONDE_R2" "$espace" 2>/dev/null </dev/null | grep -xE 'lisible|refusé|injoignable'
}
