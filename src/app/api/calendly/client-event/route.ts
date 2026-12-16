// /api/calendly/client-event — POST endpoint pour capture Embed JS Calendly.
//
// Sprint Notif Infra 2026-05-26 / Chantier 3 — appele par
// `<CalendlyEventCapture />` cote client a chaque `event_scheduled`. Persiste
// dans `CalendlyEvent` + declenche notif Telegram via hub typé (`notify()`).
//
// Garanties :
//   - Rate-limit IP (anti-spam : 5 events/min/IP)
//   - Zod validation stricte (rejette payload anormaux)
//   - Dedup par `invitee.uri` (identite stable de la reservation), avec repli
//     sur l'ancienne heuristique 60s + IP quand l'URI est absente
//   - Soft-fail : 200 deduped silencieux si doublon
//   - 400 sur invalid_json / invalid_payload
//   - 429 sur rate_limited
//
// ⚠️ CE QUE LE PAYLOAD CONTIENT REELLEMENT (corrige 2026-07-29, ADR 0036)
// ----------------------------------------------------------------------
// Le postMessage `calendly.event_scheduled` ne transmet QUE :
//   { event: { uri }, invitee: { uri } }
// Le code d'origine lisait `payload.invitee.name` / `.email` / `event.location`
// — ces champs n'existent PAS dans ce payload (Calendly retient les PII cote
// navigateur). Resultat : toutes les reservations captees depuis la mise en
// service etaient vides de contact et d'horaire, a ressaisir a la main.
// On persiste desormais les deux URI, seules donnees reelles disponibles, puis
// on tente de les resoudre via l'API Calendly (`src/server/calendly/`), ce qui
// n'a lieu que si `CALENDLY_API_TOKEN` est pose. L'extraction best-effort des
// champs PII est conservee : elle ne coute rien et couvrirait un futur payload
// plus riche.

import { nomDeLInvite } from "@/lib/calendly/nom-invite";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSameOrigin } from "@/lib/same-origin";
import { prisma } from "@/lib/prisma";
import { syncCalendlyEventToCrm } from "@/server/crm-sync";
import { notifyApresReponse } from "@/server/notifications/apres-reponse";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { enrichCalendlyEvent } from "@/server/calendly/enrich";
import { reservationBloquee } from "@/server/calendly/emails-bloques";
import { familleHorsClients } from "@/server/calendly/appel-apporteur";
import { isCalendlyApiConfigured } from "@/server/calendly/api";
import {
  canalDuRendezVous,
  COULEUR_GOOGLE_CANAL,
  type CanalRendezVous,
} from "@/server/calendly/canal";
import { colorerReservationCalendly } from "@/server/google-calendar/events";
import { ipDepuisEntetes } from "@/lib/client-ip";
import {
  besoinDuBrut,
  reponsesDuBrut,
  type ReponseCrm,
  classerRendezVous,
  estTypeRendezVous,
  type TypeRendezVous,
} from "@/server/calendly/type-rendez-vous";

const ClientEventSchema = z.object({
  eventName: z.literal("calendly.event_scheduled"),
  // payload Calendly libre (forme varie selon configuration event-type)
  payload: z.unknown(),
  eventTypeSlug: z.string().min(1).max(100),
  utmSource: z.string().max(100).optional(),
  utmCampaign: z.string().max(100).optional(),
  utmMedium: z.string().max(100).optional(),
  // Le type choisi sur /appel (lot L2) — facultatif, ajouté le 2026-10-04.
  utmContent: z.string().max(100).optional(),
  utmTerm: z.string().max(100).optional(),
  referrer: z.string().max(500).optional(),
  pageUrl: z.string().url().max(500),
});

export const runtime = "nodejs"; // Prisma + ioredis requis (pas Edge)

/**
 * Même plafond que le jumeau `api/calendly/webhook` — un évènement pèse quelques
 * kilo-octets.
 *
 * ⚠️ Et comme lui, mesuré DEUX FOIS : l'en-tête déclaré (refus précoce), puis
 * les octets réellement lus. Le premier seul ne borne rien — `content-length`
 * absent (`Transfer-Encoding: chunked`, HTTP/2) ou non numérique le saute, et le
 * corps entier finit dans la colonne `raw_payload`, qui n'est pas bornée.
 */
const MAX_BODY_BYTES = 128 * 1024;

/**
 * Les PII que le payload peut porter — bornées, et JAMAIS bloquantes.
 *
 * 🔴 Elles étaient lues par un simple `typeof === "string"`, sans plafond ni
 * validation, puis écrites telles quelles. Un `invitee.name` de 300 caractères
 * dépassait le `@db.VarChar(255)` : Postgres levait `22001`, que le `catch`
 * n'interceptait pas (seul `P2002` l'était) — la route rendait **500**.
 *
 * ⚠️ MAIS LE REMÈDE NE DOIT PAS COÛTER LA RÉSERVATION. Une première version de
 * ce correctif rendait 400 sur toute valeur hors bornes — y compris sur une
 * chaîne VIDE, que le formulaire Calendly produit quand un champ facultatif
 * n'est pas rempli. Elle perdait donc la ligne, la synchro CRM et l'alerte, sur
 * la seule route qui capte des prospects. C'est plus grave que le 500 qu'elle
 * corrigeait.
 *
 * `.catch(undefined)` par champ : une valeur illisible, vide ou trop longue
 * devient ABSENTE, et la réservation est enregistrée quand même. C'est cohérent
 * avec le contrat de ce fichier — les PII y sont best-effort, l'enrichissement
 * Calendly repose le vrai nom une minute plus tard. Ce qu'on empêche, c'est
 * l'écriture d'une valeur qui fait tomber Postgres ; pas la capture du lead.
 */
const InviteePiiSchema = z.object({
  name: z.string().trim().min(1).max(255).optional().catch(undefined),
  email: z.string().trim().email().max(255).optional().catch(undefined),
});

/**
 * Clé de déduplication d'alerte, dérivée du FAIT et non de la ligne écrite.
 *
 * L'ancienne clé était `event.id` : l'identifiant de la ligne qu'on venait de
 * créer, donc différent à chaque appel. Le dédoublonnage du hub ne pouvait
 * jamais s'appliquer.
 *
 * 🔴 Décision Will 15/10 — SANS `inviteeUri`, PAS DE CLÉ. Le repli
 * « adresse + type + jour » ravalait la réservation d'un SECOND client le même
 * jour : sans adresse (l'embed n'en transmet aucune), la clé se réduisait à
 * « |type|jour », commune à tous les clients du jour. Mieux vaut deux alertes
 * pour un même rendez-vous qu'une réservation jamais annoncée.
 */
function dedupKeyDuFait(inviteeUri: string | undefined): string | undefined {
  return inviteeUri ? `cal-created:${inviteeUri}` : undefined;
}

/** La charge du navigateur sans ses clés privées de premier niveau (`_…`), réservées au serveur. */
function sansClesPrivees(charge: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(charge).filter(([cle]) => !cle.startsWith("_")));
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  // 0. CONTRÔLE D'ORIGINE — ajouté le 2026-08-27.
  //
  // Cette route écrit sans authentification : une requête portant l'adresse d'un
  // tiers crée une ligne `calendly_events`, **une personne dans le CRM** avec un
  // évènement « réservé » dans sa chronologie (écriture asynchrone via l'outbox,
  // donc irréversible), et une alerte sur le téléphone du gérant.
  //
  // 🔴 CE QUE CETTE GARDE FERME, ET CE QU'ELLE NE FERME PAS. À écrire noir sur
  // blanc, parce qu'une première rédaction de ce bloc annonçait « porte fermée »
  // et un contradicteur l'a démentie EN L'EXÉCUTANT :
  //
  //   ✅ elle ferme le CSRF navigateur — une page tierce ne peut pas poser
  //      d'`Origin` mensonger, le navigateur l'impose ;
  //   ✅ elle ferme le balayage automatisé naïf et le `curl` nu ;
  //   ❌ elle NE ferme PAS l'appel scripté informé. `TRUSTED_ORIGINS` contient
  //      `https://axion-ia.com` en dur : `curl -H 'Origin: https://axion-ia.com'`
  //      passe. Le scénario « fabriquer une fiche CRM au nom d'un tiers » reste
  //      donc atteignable par qui prend la peine d'ajouter un en-tête.
  //
  // Fermer vraiment demanderait un jeton court signé, émis par la page `/appel`
  // — le patron existe déjà dans le dépôt, sur les Server Actions du pipeline
  // éditorial. C'est un lot à part, mais il ne fallait PAS laisser croire le
  // sujet clos : une porte qu'on croit fermée cesse d'être surveillée.
  //
  // ⚠️ `allowMissingOrigin: false` est indispensable : le défaut du helper est
  // `true`, et tolère l'absence d'`Origin` ET de `Referer` — avec lui, cette
  // garde n'aurait rien gardé du tout. Un `fetch()` de navigateur en POST envoie
  // toujours `Origin`, même same-origin (spécification Fetch : tout ce qui n'est
  // pas GET/HEAD). Seul appelant légitime : `CalendlyEventCapture.tsx`.
  //
  // Placé AVANT le compteur de débit, à dessein : il est gratuit et sans état,
  // là où le compteur écrit dans Redis.
  try {
    requireSameOrigin(req, { allowMissingOrigin: false });
  } catch {
    return NextResponse.json({ error: "cross_origin_forbidden" }, { status: 403 });
  }

  // 0 bis. Plafond de volume — DEUX mesures, comme le jumeau webhook.
  //
  // ⚠️ LE CONTRÔLE D'EN-TÊTE SEUL NE BORNE RIEN, et une première version de ce
  // correctif ne faisait que ça en annonçant « même plafond que le jumeau ».
  // `content-length` est déclaré par l'appelant : absent (`Transfer-Encoding:
  // chunked`), menteur, ou non numérique, et le contrôle est sauté — après quoi
  // `req.json()` lit le corps entier, qui finit dans la colonne `raw_payload`.
  //
  // Le refus précoce reste utile (il évite de lire 50 Mo quand l'appelant est
  // honnête), mais la mesure qui compte est celle d'APRÈS lecture.
  const declaredLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
  }

  // 1. Rate limit par IP
  const ip = ipDepuisEntetes(req.headers);
  const ipHash = hashIp(ip) ?? "unknown";
  const rl = await checkRateLimit(`calendly-client-event:${ipHash}`, {
    limit: 5,
    windowSec: 60,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  // 2. Parse JSON — après la SECONDE mesure de taille, celle qui borne vraiment.
  let brut: string;
  try {
    brut = await req.text();
  } catch {
    return NextResponse.json({ error: "unreadable_body" }, { status: 400 });
  }
  // `Buffer.byteLength` et non `.length` : une chaîne de 128 000 caractères
  // accentués pèse le double en octets, et c'est en octets que la colonne se
  // remplit.
  if (Buffer.byteLength(brut, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(brut) as unknown;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  // 3. Zod validate
  const parsed = ClientEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  }

  // 4. Extraction des URI — les deux seuls champs reellement transmis.
  const rawPayload = (parsed.data.payload ?? {}) as Record<string, unknown>;
  const invitee = (rawPayload["invitee"] ?? {}) as Record<string, unknown>;
  const eventObj = (rawPayload["event"] ?? {}) as Record<string, unknown>;
  const asUri = (v: unknown): string | undefined =>
    typeof v === "string" && v.startsWith("https://api.calendly.com/")
      ? v.slice(0, 255)
      : undefined;
  const eventUri = asUri(eventObj["uri"]);
  const inviteeUri = asUri(invitee["uri"]);

  // 5. Dedup. `invitee.uri` identifie une reservation de maniere stable : c'est
  //    la cle fiable, et elle est doublee d'une contrainte UNIQUE en base (donc
  //    aucune course entre deux requetes simultanees ne peut creer un doublon).
  //
  //    🔴 Décision Will 15/10 : PLUS de rejet « même IP + même type < 60 s »
  //    pour les payloads sans URI. Il jetait la réservation légitime d'un
  //    second client pris coup sur coup depuis le même poste (un salon, un
  //    accueil). Le débit reste borné par le compteur par IP (étape 1).
  if (inviteeUri) {
    const existing = await prisma.calendlyEvent.findUnique({
      where: { inviteeUri },
      select: { id: true },
    });
    if (existing) return NextResponse.json({ ok: true, deduped: true });
  }

  // 6. Extraction best-effort des PII. Absentes du payload Embed JS actuel
  //    (cf. bandeau en tete de fichier) — conservee au cas ou Calendly
  //    enrichirait le payload, et pour les tests de non-regression.
  // 🔴 VALIDÉES, pas seulement typées (cf. `InviteePiiSchema`). Une valeur
  // présente mais hors bornes est un REFUS explicite : la tronquer écrirait en
  // base une donnée que l'appelant n'a pas envoyée, et la laisser passer rendait
  // 500 sur une contrainte Postgres.
  // `parse` et non `safeParse` : chaque champ porte son `.catch`, le schéma ne
  // peut donc plus lever, et l'entrée est un objet littéral construit ici même.
  // Un `safeParse` ajouterait une branche morte.
  const pii = InviteePiiSchema.parse({
    // Prénom + nom (types à deux champs), sinon `name` (audit PR 3285).
    ...(nomDeLInvite(invitee) !== null ? { name: nomDeLInvite(invitee) } : {}),
    ...(typeof invitee["email"] === "string" ? { email: invitee["email"] } : {}),
  });
  const inviteeName = pii.name;
  const inviteeEmail = pii.email;
  // Sprint Notif Infra 2026-05-26 / fix P1-4 audit 2026-05-27 — location
  // peut être string (URL Meet) ou objet { type, location } selon config Calendly.
  const locationRaw = eventObj["location"];
  const location =
    typeof locationRaw === "string"
      ? locationRaw.slice(0, 500)
      : typeof locationRaw === "object" && locationRaw !== null
        ? JSON.stringify(locationRaw).slice(0, 500)
        : undefined;

  // 7. Persiste. La contrainte UNIQUE sur `invitee_uri` peut lever P2002 si
  //    deux requetes concurrentes portent la meme reservation (double emission
  //    du postMessage) : la verification de l'etape 5 est alors passee deux
  //    fois avant la premiere ecriture. C'est exactement le doublon qu'on veut
  //    eviter → on le traite comme tel, pas comme une erreur 500.
  // Classement provisoire, par le slug : le postMessage ne porte pas l'URI du
  // type. L'enrichissement qui suit le reclasse par l'URI dès qu'il la lit.
  const typeInitial = await classerRendezVous({ eventTypeName: parsed.data.eventTypeSlug });

  let event: { id: string };
  try {
    event = await prisma.calendlyEvent.create({
      data: {
        // Will pourra renommer eventTypeName manuellement via admin
        eventTypeName: parsed.data.eventTypeSlug,
        eventTypeSlug: parsed.data.eventTypeSlug,
        status: "scheduled",
        source: "embed_js",
        typeRendezVous: typeInitial,
        ...(eventUri ? { eventUri } : {}),
        ...(inviteeUri ? { inviteeUri } : {}),
        ...(inviteeName ? { inviteeName } : {}),
        ...(inviteeEmail ? { inviteeEmail } : {}),
        ...(location ? { location } : {}),
        pageUrl: parsed.data.pageUrl,
        ...(parsed.data.utmSource ? { utmSource: parsed.data.utmSource } : {}),
        ...(parsed.data.utmCampaign ? { utmCampaign: parsed.data.utmCampaign } : {}),
        ...(parsed.data.utmMedium ? { utmMedium: parsed.data.utmMedium } : {}),
        ...(parsed.data.utmContent ? { utmContent: parsed.data.utmContent } : {}),
        ...(parsed.data.utmTerm ? { utmTerm: parsed.data.utmTerm } : {}),
        ...(parsed.data.referrer ? { referrer: parsed.data.referrer } : {}),
        // _ipHash : trace de la provenance (le rejet « même IP < 60 s » est
        // retiré le 15/10, la clé reste pour l'audit d'abus).
        // 🔴 Les clés PRIVÉES (`_…`) ne viennent jamais du navigateur (audit PR 3285) : elles portent
        // des marqueurs serveur (`_refreshedAt` = charge confirmée par l'API Calendly, que
        // `assurerFicheApporteur` lit comme preuve d'adresse ; `_detacheALaMain`, `_callBookedServeur`,
        // `_scheduleMeta`…). Recopiées telles quelles, une requête forgée faisait passer une adresse
        // quelconque pour confirmée.
        rawPayload: { ...sansClesPrivees(rawPayload), _ipHash: ipHash } as never,
      },
      select: { id: true },
    });
  } catch (e) {
    const code = (e as { code?: unknown })?.code;
    if (code === "P2002") return NextResponse.json({ ok: true, deduped: true });
    throw e;
  }

  // 8. Enrichissement API — inerte sans `CALENDLY_API_TOKEN` (aucun appel
  //    reseau emis dans ce cas). Jamais bloquant : la capture est deja
  //    persistee, et `enrichCalendlyEvent` ne throw pas. On l'attend (plutot
  //    que de detacher la promesse) parce qu'un runtime serverless peut geler
  //    l'execution des la reponse renvoyee — une promesse orpheline y serait
  //    perdue silencieusement. Le cout est plafonne a 5 s (AbortSignal).
  const enriched = isCalendlyApiConfigured()
    ? await enrichCalendlyEvent(event.id, { notifier: "apres-reponse" })
    : null;

  // Relit les champs que l'enrichissement vient eventuellement de remplir, pour
  // que la notification porte le vrai contact plutot que « (non communique) ».
  let notifyName = inviteeName;
  let notifyEmail = inviteeEmail;
  let notifyStart: string | null = null;
  // Le format n'est connaissable qu'APRÈS l'enrichissement : le postMessage de
  // l'embed ne transmet aucun lieu. Tant qu'on ne l'a pas, il vaut « inconnu »
  // — et l'alerte se tait alors sur le sujet plutôt que d'affirmer.
  let format: CanalRendezVous = "inconnu";
  let debutRdv: Date | null = null;
  // Récupéré par l'enrichissement : l'embed ne transmet aucune coordonnée.
  let notifyPhone: string | null = null;
  // Le lieu — lien de réunion ou numéro — pour que l'alerte porte le moyen et
  // pas seulement le nom du canal.
  let lieuRdv: string | null = null;
  // Le lien d'annulation, pour que l'alerte client le porte (décision Will 15/10).
  let cancelUrl: string | null = null;
  // Contrat CRM (2026-10-04) : le nom lisible, le type et le besoin partent
  // TOUJOURS. Sans enrichissement, le nom reste le slug et le type provisoire.
  let nomType = parsed.data.eventTypeSlug;
  let typeRendezVous: TypeRendezVous = typeInitial;
  let besoin: string | null = null;
  let reponses: ReponseCrm[] = [];
  if (enriched?.ok) {
    const fresh = await prisma.calendlyEvent
      .findUnique({
        where: { id: event.id },
        select: {
          inviteeName: true,
          inviteeEmail: true,
          startTime: true,
          location: true,
          rawPayload: true,
          inviteePhone: true,
          eventTypeName: true,
          typeRendezVous: true,
          cancelUrl: true,
        },
      })
      .catch(() => null);
    if (fresh) {
      nomType = fresh.eventTypeName || nomType;
      // `formateur` (posé en base au schéma n° 1, jamais écrit) n'est pas un type
      // du miroir : on garde alors le classement provisoire, comme pour NULL.
      typeRendezVous = estTypeRendezVous(fresh.typeRendezVous)
        ? fresh.typeRendezVous
        : typeRendezVous;
      besoin = besoinDuBrut(fresh.rawPayload);
      reponses = reponsesDuBrut(fresh.rawPayload);
      notifyName = fresh.inviteeName ?? notifyName;
      notifyEmail = fresh.inviteeEmail ?? notifyEmail;
      notifyStart = fresh.startTime?.toISOString() ?? null;
      format = canalDuRendezVous(fresh.location, fresh.rawPayload);
      debutRdv = fresh.startTime;
      notifyPhone = fresh.inviteePhone;
      lieuRdv = fresh.location;
      cancelUrl = fresh.cancelUrl ?? null;
    }
  }

  // 8 bis. Synchro CRM (lot L2) — APRÈS l'enrichissement, et c'est un
  //        déplacement délibéré (2026-08-31).
  //
  // Cet envoi se faisait avant l'étape 8, en expliquant que « le passage
  // `discover` portera l'événement » si l'adresse manquait. C'est faux pour ce
  // chemin-ci : `discover` commence par `if (known) continue;` — une ligne déjà
  // créée ici ne sera jamais reprise par lui. L'événement émis ici était donc
  // le SEUL, et il partait sans le téléphone (que l'enrichissement venait de
  // récupérer) et sans le format.
  //
  // Émettre une seconde fois n'était pas une option : `dispatch` fabrique un
  // `event_id` neuf à chaque appel, donc deux réservations apparaîtraient au
  // CRM pour un seul rendez-vous. Le déplacer est la seule forme qui enrichisse
  // sans dupliquer.
  //
  // Le risque pris est le même que celui déjà accepté par la notification
  // ci-dessous, qui attend elle aussi l'enrichissement : si celui-ci ne rendait
  // jamais la main, ni l'événement CRM ni l'alerte ne partiraient. Il est borné
  // à 5 secondes et ne lève pas.
  //
  // 🔴 8 ter. UN ÉCHANGE FORMATEUR NE SORT PAS D'ICI (lot F-CAL-1, 2026-10-09)
  //    — MAIS SEULEMENT S'IL EST CONFIRMÉ PAR L'API CALENDLY.
  //
  // Un formateur indépendant n'est pas un prospect : ni CRM des ventes, ni
  // alerte. Mais cette route est PUBLIQUE, et le slug, le nom et les UTM
  // viennent du navigateur. Une première version lisait le slug : un prospect
  // qui en forgeait un contenant « formateur » sortait du CRM et de l'alerte.
  //
  // RÈGLE : seul un nom de type RELU PAR L'API classe « formateur ».
  // L'enrichissement l'écrit à la place du slug et le signale dans
  // `updatedFields` ; sans cela (pas de jeton, échec réseau, nom absent de la
  // réponse), la réservation suit le chemin CLIENT, comme avant le lot. Ce sont
  // l'enrichissement planifié (`refresh.ts`) et le webhook signé qui la
  // reclassent ensuite.
  //
  // Aucun e-mail client ne part d'ici : ils partent des passages planifiés
  // (`rappels-appel.ts`), qui exigent `startTime` et `inviteeEmail` — donc une
  // ligne enrichie, dont le nom est alors celui de l'API.
  //
  // L'apporteur garde son comportement (slug compris, inchangé par ce lot) :
  // il l'emporte, et son alerte part toujours.
  const nomConfirmeParApi =
    enriched?.ok === true && (enriched.updatedFields ?? []).includes("eventTypeName");
  const familleConfirmee = nomConfirmeParApi
    ? familleHorsClients({ typeRendezVous, eventTypeName: nomType })
    : null;
  const apporteur =
    familleConfirmee === "apporteur" ||
    familleHorsClients({ typeRendezVous, eventTypeName: nomType }) === "apporteur" ||
    familleHorsClients({ eventTypeName: parsed.data.eventTypeSlug }) === "apporteur";
  const echangeFormateur = !apporteur && familleConfirmee === "formateur";
  // Réservation bloquée (adresse interdite, postérieure) : annulée ou à réessayer, alerte
  // d'annulation éventuelle déjà émise. Ni CRM « booked », ni alerte « nouvelle réservation ».
  // Enrichissement en échec : l'adresse capturée (non confirmée) ne sert qu'à NE PAS émettre
  // l'alerte ni le CRM ; l'annulation, elle, vient plus tard du rafraîchissement.
  let interdit = enriched?.ok === true && enriched.bloque === true;
  if (enriched?.ok === false && notifyEmail) {
    interdit = await reservationBloquee({ email: notifyEmail, reserveLe: new Date() });
  }
  if (notifyEmail && !echangeFormateur && !interdit) {
    await syncCalendlyEventToCrm({
      kind: "booked",
      subjectRef: `site:calendly_event:${event.id}`,
      sourceSlug: "calendly",
      person: {
        email: notifyEmail,
        fullName: notifyName ?? null,
        ...(notifyPhone ? { phone: notifyPhone } : {}),
      },
      payload: {
        eventTypeSlug: parsed.data.eventTypeSlug,
        eventTypeName: nomType,
        typeRendezVous,
        besoin,
        reponses,
        pageUrl: parsed.data.pageUrl,
        // 🔑 DANS `payload`, jamais à la racine : le validateur du CRM ne filtre
        // que la racine, et une clé inconnue y vaut 422 définitif — c'est-à-dire
        // un lead perdu, sans rattrapage.
        ...(format === "inconnu" ? {} : { format }),
        ...(lieuRdv ? { lieu: lieuRdv } : {}),
        ...(parsed.data.utmSource ? { utmSource: parsed.data.utmSource } : {}),
        ...(parsed.data.utmCampaign ? { utmCampaign: parsed.data.utmCampaign } : {}),
        ...(parsed.data.utmMedium ? { utmMedium: parsed.data.utmMedium } : {}),
        ...(parsed.data.utmContent ? { utmContent: parsed.data.utmContent } : {}),
      },
      // Le nom porté ici peut être le slug du navigateur : la garde centrale ne
      // doit pas y lire « formateur » (8 ter).
      nomDuTypeNonConfirme: !nomConfirmeParApi,
    });
  }

  // 9. Notif Telegram via hub — jamais pour un échange formateur (8 ter).
  //    Décision Will 15/10 : un CLIENT part au salon « Clients », avec tout le
  //    détail ; un échange apporteur reste au salon 📅 Calendly.
  if (!echangeFormateur && !interdit) {
    const cleDuFait = dedupKeyDuFait(inviteeUri);
    // Après la réponse (`after`) : les relances Telegram ne retardent plus
    // le navigateur du visiteur (relecture PR 1553).
    notifyApresReponse(
      {
        category: apporteur ? "CALENDLY_INVITEE_CREATED" : "CLIENT_CALL_BOOKED",
        payload: {
          eventUri: event.id,
          inviteeEmail: notifyEmail ?? "(non communiqué par Calendly Embed)",
          inviteeName: notifyName ?? "(non communiqué)",
          eventStartTime: notifyStart ?? "(voir mail Calendly)",
          eventName: parsed.data.eventTypeSlug,
          // Le titre de l'alerte se tire du type classé (lot L3, 2026-10-04).
          typeRendezVous,
          ...(besoin ? { besoin } : {}),
          // Omis quand il n'est pas établi : l'alerte préfère se taire à affirmer.
          ...(format === "inconnu" ? {} : { format }),
          ...(lieuRdv ? { lieu: lieuRdv } : {}),
          // 🔴 Le téléphone était lu par l'enrichissement et jamais transmis.
          ...(notifyPhone ? { inviteePhone: notifyPhone } : {}),
          ...(cancelUrl ? { cancelUrl } : {}),
          ...(parsed.data.pageUrl ? { pageUrl: parsed.data.pageUrl } : {}),
          ...(parsed.data.utmSource ? { utmSource: parsed.data.utmSource } : {}),
          ...(parsed.data.utmCampaign ? { utmCampaign: parsed.data.utmCampaign } : {}),
          ...(parsed.data.utmMedium ? { utmMedium: parsed.data.utmMedium } : {}),
          ...(enriched?.ok && enriched.answersText ? { answersText: enriched.answersText } : {}),
        },
        // Dérivée du FAIT : l'URI d'invité quand Calendly la fournit, sinon
        // aucune clé (cf. `dedupKeyDuFait`).
        ...(cleDuFait ? { dedupKey: cleDuFait } : {}),
      },
      "calendly-client-event",
    );
  }

  // 10. Couleur du format dans l'agenda Google — best-effort, jamais bloquant.
  //     Même raisonnement qu'en `discover.ts` : Calendly met quelques secondes
  //     à écrire son événement, une couleur manquante n'empêche rien.
  if (debutRdv) {
    try {
      await colorerReservationCalendly(debutRdv, COULEUR_GOOGLE_CANAL[format]);
    } catch {
      // Une coloration ratée n'a jamais empêché un rendez-vous d'avoir lieu.
    }
  }

  return NextResponse.json({ ok: true, eventId: event.id });
}
