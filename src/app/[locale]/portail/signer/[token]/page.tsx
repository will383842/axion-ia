/**
 * Portail — Signature d'une PIÈCE contractuelle par lien public (canal A).
 *
 * URL : /{locale}/portail/signer/{token}
 *
 * Vaut pour les huit circuits du SSOT. Le détail chiffré n'est chargé que pour
 * un devis : c'est la seule pièce dont la substance est un tableau de lignes.
 *
 * ⚠️ Logée sous `portail/` et NON sous `devis/` : `portail/` est whitelisté par
 * `qualiopi:isolation-check`, `devis/` ne l'est pas. Même contrainte que
 * `portail/emarger/[token]`.
 *
 * Accès : public, par jeton. `force-dynamic` + `noindex` — une pièce
 * contractuelle nominative ne doit jamais être mise en cache ni indexée. La
 * route n'est délibérément PAS déclarée dans `pathnames` : `sitemap.ts` l'y
 * pousserait.
 *
 * Server Component. FR en dur, comme le reste du portail.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CGV_VERSION, CGV_VERSION_LIBELLE } from "@/content/cgv-version";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import {
  statutDevisDuLien,
  typePieceDuLien,
  verifierTokenDocument,
} from "@/server/qualiopi/documents/signature/token-document";
import {
  estConvention,
  programmeDeLaConvention,
} from "@/server/qualiopi/documents/signature/annexe-programme";
import { lireDevisASigner } from "@/server/qualiopi/documents/signature/devis-signature-queries";
import { circuitPour } from "@/server/qualiopi/documents/signature/parties-requises";
import {
  MENTION_VERSION_DOCUMENT,
  mentionCompleteDocument,
} from "@/server/qualiopi/documents/signature/mentions-document";
import {
  CONTACT_PAR_DEFAUT,
  MENTION_VERSION_DEVIS,
  estSignatureClientDevis,
  mentionCompleteDevisV1,
} from "@/server/qualiopi/documents/signature/mentions-devis";
import {
  apercuChoixAction,
  demanderCodeDevisAction,
  demanderCodeSignatureAction,
  signerPieceParJetonAction,
} from "@/server/actions/qualiopi/piece-signature";
import { devisSignableParFormules } from "@/server/qualiopi/devis/choix-signature";
import { presenterOffre } from "@/server/qualiopi/devis/choix-affichage";
import { formulesActives } from "@/server/qualiopi/devis/interrupteur-formules";
import { sha256Offre } from "@/server/qualiopi/devis/offre-calculs";
import { offreDevisV1 } from "@/server/qualiopi/devis/offre-devis";
import type { OffreAffichee } from "@/server/qualiopi/devis/choix-affichage";
import { codeRequis } from "@/server/qualiopi/documents/signature/contrat-cadre-signature";
import { numerosInsecables } from "@/components/portail/numeros-insecables";
import { PieceSignatureForm } from "@/components/portail/PieceSignatureForm";
import { lienTelechargement } from "@/lib/content-disposition";
import { prisma } from "@/lib/prisma";
import { estEmailSimple } from "@/lib/email-simple";
import { telephoneAffiche } from "@/lib/telephone-affiche";
import { pageNouvelle } from "@/lib/refonte/choix";
type Ecrans2027 = typeof import("../../_v2027/Ecrans");

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Signature de votre document",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: string; token: string }>;
}

/** Écrans d'un lien révoqué dont le devis est refusé ou expiré (sans successeur). */
const MESSAGES_DEVIS_REFUSE_EXPIRE = {
  refuse: {
    titre: "Ce devis a été refusé",
    detail:
      "Ce devis a été refusé et ne peut plus être signé. Contactez votre interlocuteur pour en recevoir un nouveau.",
  },
  expire: {
    titre: "Ce devis a expiré",
    detail:
      "Ce devis a dépassé sa durée de validité. Contactez votre interlocuteur pour en recevoir un nouveau.",
  },
} as const;

/**
 * Textes d'un lien refusé, accordés au type de la pièce. Type inconnu : « le document ».
 */
function messagesLienRefuse(type: string | null) {
  const circuit = type === null ? null : circuitPour(type);
  const defini = circuit?.libelleDefini ?? "le document";
  const feminin = circuit?.genre === "feminin";
  const duDe = defini.startsWith("le ") ? `du ${defini.slice(3)}` : `de ${defini}`;
  return {
    expire: {
      titre: "Ce lien a expiré",
      detail: `${majusculeInitiale(defini)} n'est peut-être plus valable. Contactez votre interlocuteur pour en recevoir ${feminin ? "une nouvelle" : "un nouveau"}.`,
    },
    revoque: {
      titre: "Ce lien a été désactivé",
      detail: `Une version révisée ${duDe} vous a probablement été adressée. Utilisez le lien le plus récent, ou contactez votre interlocuteur.`,
    },
  };
}

/** « le devis » → « Le devis » (début de phrase). */
function majusculeInitiale(texte: string): string {
  return `${texte.charAt(0).toUpperCase()}${texte.slice(1)}`;
}

interface Contact {
  email: string;
  telephone: string;
}

/** `tel:` n'accepte ni espaces ni ponctuation : on garde les chiffres et un « + » initial. */
function hrefTel(telephone: string): string {
  const t = telephone.trim();
  return `tel:${t.startsWith("+") ? "+" : ""}${t.replace(/\D/g, "")}`;
}

function Message({
  titre,
  detail,
  contact,
  pdfHref,
  nouveau = null,
  devis = true,
}: {
  titre: string;
  detail: string;
  contact?: Contact | undefined;
  /** `false` : la pièce n'est pas un devis (illustration sans le mot « Devis »). */
  devis?: boolean;
  /** Refonte 2027 : présentation du nouvel écran (mêmes textes, mêmes liens). */
  nouveau?: Ecrans2027 | null;
  /** Lien gardé par le jeton vers l'exemplaire de CETTE pièce (écran « déjà signé »). */
  pdfHref?: string | undefined;
}) {
  const emailBrut = contact?.email.trim() ?? "";
  // Pas de lien `mailto:` pour une adresse qui n'a pas une forme simple (injection de paramètres).
  const email = estEmailSimple(emailBrut) ? emailBrut : "";
  const telephone = contact?.telephone.trim() ?? "";
  // Lu « 07 43 61 38 73 » ; le lien `tel:` garde le numéro d'origine.
  const telephoneLu = telephoneAffiche(telephone);
  if (nouveau) {
    return (
      <nouveau.MessageSigner2027
        devis={devis}
        titre={titre}
        detail={detail}
        pdf={
          pdfHref !== undefined ? (
            <a className="btn s" href={pdfHref} target="_blank" rel="noopener noreferrer">
              Revoir le document que vous avez signé (PDF)
            </a>
          ) : undefined
        }
        contact={
          email !== "" || telephone !== "" ? (
            <p className="micro">
              {email !== "" ? <a href={`mailto:${email}`}>{email}</a> : null}
              {email !== "" && telephone !== "" ? " · " : ""}
              {telephone !== "" ? <a href={hrefTel(telephone)}>{telephoneLu}</a> : null}
            </p>
          ) : undefined
        }
      />
    );
  }
  return (
    <div className="mx-auto w-full max-w-md px-4 py-16">
      <h1 className="text-fg text-lg font-semibold">{titre}</h1>
      <p className="text-fg-soft mt-2 text-sm">{numerosInsecables(detail)}</p>
      {pdfHref !== undefined && (
        <p className="mt-4 text-sm">
          <a
            href={pdfHref}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4"
          >
            Revoir le document que vous avez signé (PDF)
          </a>
        </p>
      )}
      {(email !== "" || telephone !== "") && (
        <p className="text-fg-soft mt-4 text-sm">
          {email !== "" && (
            <>
              <a href={`mailto:${email}`} className="underline underline-offset-4">
                {email}
              </a>
              {telephone !== "" ? " · " : ""}
            </>
          )}
          {telephone !== "" && (
            <a href={hrefTel(telephone)} className="underline underline-offset-4">
              {telephoneLu}
            </a>
          )}
        </p>
      )}
    </div>
  );
}

export default async function SignerDevisPage({ params }: PageProps) {
  const { locale, token } = await params;
  // Refonte 2027 : clé « portail » (éteinte = page actuelle, inchangée). Lue une fois, pour tous les écrans.
  const nouveau = (await pageNouvelle("portail", "fr"))
    ? await import("../../_v2027/Ecrans")
    : null;

  // Le stub du build SSG ne couvre pas les chemins DB de cette page : early-exit
  // obligatoire (contrat ADR 0026).
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) notFound();

  const verif = await verifierTokenDocument(token);

  // Contact de l'organisme pour les écrans sans issue, lu APRÈS la vérification du jeton : un
  // lien invalide ne déclenche aucune lecture d'identité. Une identité illisible ne doit jamais
  // empêcher d'afficher l'écran : on se contente alors de ne pas afficher de contact.
  const identiteLue = await getOrganismeIdentite().catch(() => null);
  const contact: Contact | undefined =
    identiteLue != null
      ? { email: identiteLue.email ?? "", telephone: identiteLue.telephone ?? "" }
      : undefined;

  if (!verif.ok) {
    // Motifs différenciés : « votre lien a expiré » est actionnable pour le
    // client et n'apprend rien à un attaquant — ces motifs ne sont atteignables
    // qu'après validation du HMAC.
    // 🔴 Refuser un devis révoque ses liens : le client arrive ici, pas sur l'écran « refusé ».
    // Un lien révoqué ou périmé parce que le devis est REFUSÉ ou expiré ne doit pas dire
    // « une version révisée vous a été adressée » : c'est faux. On rend le message « refusé »
    // ou « expiré ». Les autres cas (remplacement par une version révisée, annulation…) gardent
    // les messages « lien désactivé » / « lien expiré » ci-dessous, sans nommer de motif de refus.
    if (verif.raison === "revoque" || verif.raison === "expire") {
      const statutDevis = await statutDevisDuLien(token);
      if (statutDevis === "refuse" || statutDevis === "expire") {
        const m = MESSAGES_DEVIS_REFUSE_EXPIRE[statutDevis];
        return <Message nouveau={nouveau} titre={m.titre} detail={m.detail} contact={contact} />;
      }
    }
    // Le type n'est lu que pour un lien révoqué ou périmé. Illisible : texte neutre.
    let type: string | null = null;
    if (verif.raison === "revoque" || verif.raison === "expire") {
      try {
        type = await typePieceDuLien(token);
      } catch {
        type = null;
      }
    }
    const messages: Record<string, { titre: string; detail: string }> = messagesLienRefuse(type);
    const m = messages[verif.raison] ?? {
      titre: "Lien invalide",
      detail: "Ce lien ne permet pas d'accéder à un document à signer.",
    };
    return (
      <Message
        nouveau={nouveau}
        titre={m.titre}
        detail={m.detail}
        contact={contact}
        devis={type === "devis"}
      />
    );
  }

  const identite = identiteLue ?? (await getOrganismeIdentite());

  // 🔴 La pièce d'abord, et son CIRCUIT depuis le SSOT. Cette page ne connaît
  // aucune matrice : elle lit ce que `parties-requises.ts` déclare. Une liste
  // écrite ici divergerait un jour de celle du service, en silence.
  const piece = await prisma.documentGenere.findUnique({
    where: { id: verif.documentGenereId },
    // `createdAt` : indispensable à la clé R2 (`documents/<année>/…`). Sans lui
    // on ne peut pas re-signer, et c'est faute de l'avoir sélectionné qu'on
    // passait `pdfUrl` — une URL — là où une clé était attendue.
    //
    // 🔴 2026-08-15 — les quatre rattachements sont sélectionnés pour résoudre
    // le DESTINATAIRE de la pièce. Ils manquaient, et la page retombait sur
    // `identite.raisonSociale` : une convention adressée à INVEST SUN
    // s'affichait « Établie par AXION IA SAS à l'attention de AXION IA SAS ».
    // Constaté par Will sur la pièce réelle AXI-DOC-2026-032.
    select: {
      numero: true,
      type: true,
      pdfUrl: true,
      createdAt: true,
      // Le SORT de la pièce. Sans lui, cette page affichait la pièce et son
      // formulaire de signature comme si de rien n'était : le lien restait
      // valide (il l'est), et rien à l'écran ne disait que l'organisme avait
      // annulé le document que le signataire s'apprêtait à signer.
      annuleeAt: true,
      // Remplacée par une rectification : même sort, sans nommer la pièce neuve.
      remplaceeParNumero: true,
      // Remplacée mais entièrement signée : l'exemplaire promis reste dû.
      statutSignature: true,
      // Annexe « programme » d'une convention : celui de SA session, au nom de SON client.
      sessionId: true,
      clientId: true,
      // Contrat-cadre v3 (lot L7c) : la version du gabarit dit si un code est exigé.
      metadata: true,
      client: { select: { raisonSociale: true } },
      trainee: { select: { prenom: true, nom: true } },
      sousTraitant: { select: { nom: true } },
      session: { select: { clientId: true, client: { select: { raisonSociale: true } } } },
    },
  });
  if (piece === null) notFound();

  const circuit = circuitPour(piece.type);
  if (circuit === null) notFound();

  // Lien de lecture du PDF : une route de l'application gardée par le MÊME jeton, qui signe
  // l'URL de stockage au moment du clic. Rien de signé au rendu : un lecteur lent ne tombe plus
  // sur une URL périmée.
  const pdfHref = `/${locale}/portail/signer/${token}/pdf`;

  // Numéro montré sur les écrans de fin : le client a reçu un devis AXI-DEV-…, pas la référence
  // interne AXI-DOC-…. Lu seulement dans les retours anticipés (aucune lecture sur le chemin normal).
  // Aucun devis lié (ancien devis révisé) : repli sur le numéro de la pièce.
  const numeroAffiche = async (): Promise<string> => {
    if (piece.type !== "devis") return piece.numero;
    const lie = await prisma.devis.findFirst({
      where: { documentGenereId: verif.documentGenereId },
      select: { numero: true },
    });
    return lie?.numero ?? piece.numero;
  };

  // 🔴 Une pièce annulée ne se signe plus — `signerDocument` la refuse. Le dire
  // ICI évite au signataire de lire la pièce puis de tracer sa signature pour
  // rien, et surtout de croire son engagement pris. On NOMME l'annulation
  // plutôt que de rendre un 404 : le lien qu'il a reçu était bien le bon, c'est
  // le document qui a changé de statut, et lui dire le contraire l'enverrait
  // chercher une erreur de son côté.
  if (piece.annuleeAt !== null) {
    return (
      <Message
        nouveau={nouveau}
        contact={contact}
        devis={piece.type === "devis"}
        titre="Cette pièce a été annulée"
        detail={`${majusculeInitiale(circuit.libelleDefini)} ${await numeroAffiche()} ne fait plus foi et ne peut plus être ${circuit.genre === "masculin" ? "signé" : "signée"}. ${identite.raisonSociale} vous adressera la version qui ${circuit.genre === "masculin" ? "le" : "la"} remplace.`}
      />
    );
  }

  // Cette partie a-t-elle DÉJÀ signé ? On le dit ici plutôt que de laisser le
  // signataire tracer une signature pour se voir refuser en `deja_signe` après
  // coup.
  const dejaSignee = await prisma.documentSignature.count({
    where: { documentGenereId: verif.documentGenereId, partie: verif.partie, revokedAt: null },
  });
  if (dejaSignee > 0) {
    // Remplacée avant d'être entièrement signée : elle ne peut plus être contresignée. On ne
    // promet donc aucun exemplaire, et on ne nomme pas la pièce neuve.
    const suite =
      piece.remplaceeParNumero != null && piece.statutSignature !== "signee"
        ? `Ce document a depuis été remplacé par une version plus récente : ${identite.raisonSociale} vous l'adressera pour signature.`
        : `${identite.raisonSociale} vous adressera l'exemplaire contresigné.`;
    return (
      <Message
        nouveau={nouveau}
        contact={contact}
        pdfHref={piece.pdfUrl != null && piece.pdfUrl !== "" ? pdfHref : undefined}
        devis={piece.type === "devis"}
        titre="Vous avez déjà signé cette pièce"
        detail={`Votre signature sur ${circuit.libelleDefini} ${await numeroAffiche()} est enregistrée. ${suite}`}
      />
    );
  }

  // Remplacée : ne se signe plus. APRÈS « déjà signé » : qui a signé garde son écran.
  if (piece.remplaceeParNumero != null) {
    return (
      <Message
        nouveau={nouveau}
        contact={contact}
        devis={piece.type === "devis"}
        titre="Ce document a été remplacé"
        detail={`Ce document a été remplacé par une version plus récente. ${identite.raisonSociale} vous adressera cette version.`}
      />
    );
  }

  // ── Détail chiffré : UNIQUEMENT pour un devis ──
  //
  // 🔴 C'est la raison d'être de la bascule pour le devis — le signataire doit
  // avoir les lignes, les quantités et les totaux SOUS LES YEUX. Une convention
  // ou un contrat n'a pas de lignes : leur substance est dans le PDF, dont le
  // lien est affiché juste en dessous.
  let devis: Awaited<ReturnType<typeof lireDevisASigner>> = null;
  if (piece.type === "devis") {
    devis = await lireDevisASigner(verif.documentGenereId);
    if (devis === null) notFound();

    if (devis.statutBloquant !== null) {
      const messages: Record<string, { titre: string; detail: string }> = {
        deja_accepte: {
          titre: "Ce devis est déjà accepté",
          detail: `Le devis ${devis.numero} a déjà fait l'objet d'un accord. Aucune nouvelle signature n'est nécessaire.`,
        },
        expire: {
          titre: "Ce devis a expiré",
          detail: `Le devis ${devis.numero} a dépassé sa durée de validité. Contactez votre interlocuteur pour en recevoir un nouveau.`,
        },
        refuse: {
          titre: "Ce devis a été refusé",
          detail: `Le devis ${devis.numero} a été refusé et ne peut plus être signé. Contactez votre interlocuteur pour en recevoir un nouveau.`,
        },
        brouillon: {
          titre: "Ce devis n'a pas encore été émis",
          detail: "Contactez votre interlocuteur : ce lien a été ouvert avant l'envoi du devis.",
        },
      };
      const m = messages[devis.statutBloquant]!;
      return <Message nouveau={nouveau} titre={m.titre} detail={m.detail} contact={contact} />;
    }
  }

  // ── Devis À FORMULES (lot 4) : l'offre figée, à choisir avant de signer ──
  //
  // `offre` NULL = devis classique, écran inchangé. Interrupteur éteint, offre illisible ou
  // altérée, date de validité dépassée : on le dit, on ne propose pas de signer.
  let offreAffichee: OffreAffichee | null = null;
  if (piece.type === "devis") {
    const lie = await prisma.devis.findFirst({
      where: { documentGenereId: verif.documentGenereId },
      select: { numero: true, clientId: true, offre: true, offreSha256: true, dateValidite: true },
    });
    if (lie !== null && lie.offre != null && lie.offreSha256 != null) {
      if (!(await formulesActives(undefined, { clientId: lie.clientId }))) {
        return (
          <Message
            nouveau={nouveau}
            contact={contact}
            titre="Ce devis n'est pas disponible pour le moment"
            detail="Contactez votre interlocuteur chez Axion-IA.com : ce devis ne peut pas encore être signé en ligne."
          />
        );
      }
      if (!devisSignableParFormules(lie, new Date())) {
        return (
          <Message
            nouveau={nouveau}
            contact={contact}
            titre="Ce devis a dépassé sa date de validité"
            detail={`Le devis ${lie.numero} ne peut plus être signé. Contactez votre interlocuteur pour en recevoir un nouveau.`}
          />
        );
      }
      const offre = offreDevisV1.safeParse(lie.offre);
      if (!offre.success || sha256Offre(offre.data) !== lie.offreSha256) {
        return (
          <Message
            nouveau={nouveau}
            contact={contact}
            titre="Ce devis ne peut pas être affiché"
            detail="Contactez votre interlocuteur chez Axion-IA.com pour en recevoir une version à jour."
          />
        );
      }
      offreAffichee = presenterOffre(offre.data);
    }
  }

  // 🔴 Devis classique dont la photo de la pièce est absente ou illisible : on ne
  // recalcule PAS (ni la configuration actuelle, ni Devis.lignes), on ne propose pas de signer.
  if (devis !== null && devis.chiffrageIndisponible && offreAffichee === null) {
    return (
      <Message
        nouveau={nouveau}
        contact={contact}
        titre="Ce devis ne peut pas être affiché"
        detail="Contactez votre interlocuteur chez Axion-IA.com pour en recevoir une version à jour."
      />
    );
  }

  // Le PDF EXACT que la signature scellera, via la route gardée par le jeton (`./pdf`).
  const pdfUrl: string | null = piece.pdfUrl != null && piece.pdfUrl !== "" ? pdfHref : null;

  // ── À l'attention de QUI ──
  //
  // 🔴 Se lisait `devis?.clientRaisonSociale ?? identite.raisonSociale`. Sur
  // toute pièce AUTRE qu'un devis — donc sur les cinq pièces contractuelles —
  // `devis` vaut `null`, et le repli désignait l'organisme lui-même : la page
  // affirmait qu'AXION IA établissait une convention à l'attention d'AXION IA.
  // Le signataire lisait le nom de sa propre contrepartie à la place du sien.
  //
  // On résout depuis les rattachements RÉELS de la pièce, du plus spécifique au
  // plus général. `null` quand rien ne se résout : la phrase se tait alors
  // plutôt que de nommer quelqu'un au hasard — un destinataire faux est pire
  // qu'un destinataire absent sur une pièce qu'on s'apprête à signer.
  const destinataire: string | null =
    devis?.clientRaisonSociale ??
    piece.client?.raisonSociale ??
    piece.session?.client?.raisonSociale ??
    piece.sousTraitant?.nom ??
    (piece.trainee !== null ? `${piece.trainee.prenom} ${piece.trainee.nom}`.trim() : null) ??
    null;

  // ── Les annexes d'une convention (programme, règlement intérieur, CGV) ──
  // Sans programme enregistré, pas de lien : jamais de lien mort, et rien n'est produit ici.
  // La ligne reste, pour que la liste ne soit jamais incomplète sans le dire.
  // Une lecture ratée ne doit jamais empêcher de signer : même ligne, sans lien.
  const programme = await programmeDeLaConvention(piece).catch(() => {
    console.error("[signature] programme de la convention illisible");
    return null;
  });
  const annexes = estConvention(piece.type)
    ? {
        programmeHref: programme !== null ? `/${locale}/portail/signer/${token}/programme` : null,
        accordOpco: piece.type === "convention_tripartite",
      }
    : null;

  const avecCode = codeRequis(piece.type, piece.metadata, verif.partie);
  // Devis À FORMULES : signature « simple renforcée » (lot 4 bis) — code reçu par e-mail + déclaration.
  const renforcee = offreAffichee !== null && verif.partie === "client";

  // Signature du CLIENT sur un DEVIS : mentions propres au devis (`devis-v1`). Toute autre pièce
  // garde les mentions `MENTION_VERSION_DOCUMENT`, inchangées.
  const clientDevis = estSignatureClientDevis(piece.type, verif.partie);
  const emailContact = (identite.email ?? "").trim();
  const mentions = clientDevis
    ? mentionCompleteDevisV1(
        {
          numeroDevis: devis?.numero ?? piece.numero,
          prestataire: identite.raisonSociale,
          contact: estEmailSimple(emailContact) ? emailContact : CONTACT_PAR_DEFAUT,
        },
        avecCode || renforcee,
      )
    : mentionCompleteDocument(
        verif.partie,
        {
          pieceLibelle: circuit.libelle,
          // Un devis se désigne par SON numéro (AXI-DEV), celui que le client connaît ; le n° de
          // pièce (AXI-DOC) reste affiché à part par le formulaire.
          pieceNumero: devis?.numero ?? piece.numero,
          organisme: identite.raisonSociale,
        },
        circuit.canal === "maison",
        avecCode || renforcee,
        MENTION_VERSION_DOCUMENT,
      );

  const formulaire = (
    <PieceSignatureForm
      token={token}
      numero={piece.numero}
      {...(devis !== null ? { numeroDevis: devis.numero } : {})}
      pieceLibelle={circuit.libelle}
      pieceLibelleDefini={circuit.libelleDefini}
      dateValiditeLisible={devis?.dateValiditeLisible ?? null}
      dateValiditeImprimee={devis?.dateValiditeImprimee ?? null}
      organismeNom={identite.raisonSociale}
      organismeEmail={identite.email ?? ""}
      clientRaisonSociale={destinataire}
      signataireNom={verif.signataireNom}
      signataireQualite={verif.signataireQualite}
      {...(devis !== null
        ? {
            lignes: devis.lignes,
            totalHtLisible: devis.totalHtLisible,
            totalTtcLisible: devis.totalTtcLisible,
            mentionTva: devis.mentionTva,
            conditionsParticulieres: devis.conditionsParticulieres,
            // Lue dans la PHOTO de la pièce, jamais une constante.
            phrasePrimaute: devis.phrasePrimaute,
          }
        : {})}
      pdfUrl={pdfUrl}
      {...(annexes !== null ? { annexes } : {})}
      // 🔴 Lot 3quater — c'était `mentions.join(" ")`. La structure existait
      // dans la donnée (`mentionCompleteDocument` rend un TABLEAU) et se
      // perdait ici, en un pavé compact au-dessus du bouton de signature.
      // Le formulaire reçoit désormais le tableau et le rend structuré ; aucun
      // texte ne change, donc aucune version de mention à incrémenter.
      mentions={mentions}
      // Version de la mention AFFICHÉE : le formulaire la poste, le serveur refuse si elle a changé.
      mentionVersion={clientDevis ? MENTION_VERSION_DEVIS : MENTION_VERSION_DOCUMENT}
      // CGV à lire et accepter avant de signer un DEVIS (case séparée, version scellée).
      {...(piece.type === "devis"
        ? {
            cgv: {
              version: CGV_VERSION,
              libelle: CGV_VERSION_LIBELLE,
              href: "/fr/conditions-generales",
              pdfHref: lienTelechargement("/api/cgv"),
            },
          }
        : {})}
      {...(offreAffichee !== null
        ? { formules: { offre: offreAffichee, apercuAction: apercuChoixAction } }
        : {})}
      signerAction={signerPieceParJetonAction}
      {...(avecCode ? { demanderCodeAction: demanderCodeSignatureAction } : {})}
      {...(renforcee
        ? { demanderCodeAction: demanderCodeDevisAction, declaration: true as const }
        : {})}
    />
  );
  return nouveau ? (
    <nouveau.PieceASigner2027 devis={piece.type === "devis"}>{formulaire}</nouveau.PieceASigner2027>
  ) : (
    formulaire
  );
}
