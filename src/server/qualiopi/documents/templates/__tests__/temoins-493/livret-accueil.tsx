/**
 * Témoin de test : copie de `templates/livret-accueil.tsx` avant le dessin charte v3 (REFONTE-493). Sert à comparer le texte des brouillons v2027. Aucune production.
 */
/**
 * Qualiopi — Livret d'accueil stagiaire.
 *
 * Présentation de l'organisme, contacts, modalités pratiques,
 * évaluation, accessibilité handicap, réclamations, prévention des violences,
 * RGPD.
 * Rendu serveur exclusif — NE PAS "use client".
 */

import React from "react";
import { View, Document, Text, StyleSheet, Image } from "@react-pdf/renderer";
import {
  QualiopiPage,
  DocSection,
  FieldRow,
  NdaFieldRow,
  BulletList,
  pdfStyles,
} from "@/server/qualiopi/documents/base-layout";
import { LEGAL_MENTIONS, HANDICAP_PARTENAIRES } from "@/server/qualiopi/legal/legal-mentions";
import { ASSISTANCE_DISTANCE } from "@/server/qualiopi/legal/assistance-distance";
import { ESPACE_CLIENT_LIVRET } from "@/content/information-espace-client";
import { ENCART_VIOLENCES, TITRE_ENCART_VIOLENCES } from "@/content/prevention-violences";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { phraseEffectifEtModalite } from "@/server/qualiopi/convocation-v2/decision";

// ============================================================
// Types
// ============================================================

export interface LivretAccueilData {
  numero: string;
  estCopie?: boolean;
  // Contacts pédago
  contactPedagogique: {
    nomPrenom: string;
    email: string;
    telephone?: string;
  };
  contactAdministratif?: {
    nomPrenom: string;
    email: string;
    telephone?: string;
  };
  // Version du livret
  dateVersion: string;
  /**
   * Chantier QNC, L05 — version du TEXTE. Absent ou 1 : le livret actuel, mot
   * pour mot. 2 : émargement signé pendant chaque demi-journée, effectif,
   * « présentiel ou distanciel », lien et QR code vers /reclamations.
   * Pas dans `GABARIT_VERSIONS` : le livret n'est pas une pièce signable.
   */
  versionTexte?: 1 | 2;
  /** v2 : la session est un séminaire (effectif « jusqu'à 50 », présentiel seul). */
  seminaire?: boolean;
  /** v2 : QR code (data URL PNG) vers `/reclamations`. Absent : le lien seul. */
  qrReclamationsDataUrl?: string;
  /**
   * v2 : le formulaire de réclamation en ligne est-il ouvert ? Faux (défaut) :
   * le livret donne le repli — e-mail et courrier — au lieu d'annoncer un
   * formulaire qui n'existe pas encore.
   */
  formulaireReclamationActif?: boolean;
}

// ============================================================
// Styles locaux
// ============================================================

const local = StyleSheet.create({
  welcomeText: {
    fontSize: 11,
    lineHeight: 1.6,
    marginBottom: 8,
  },
  bodyText: {
    fontSize: 10,
    lineHeight: 1.5,
    marginBottom: 4,
  },
  contactBlock: {
    marginBottom: 6,
  },
});

// ============================================================
// Composant
// ============================================================

export function LivretAccueilPdf({
  data,
  identite,
}: {
  data: LivretAccueilData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  // Renvoi vers la procédure de réclamation publiée (cf. section 6). Même
  // traitement que le renvoi aux CGV du devis : `identite.site` peut être vide
  // (config Qualiopi non renseignée), auquel cas on énonce l'existence de la
  // procédure plutôt que d'imprimer une URL tronquée du type « /reclamations »,
  // inexploitable pour le stagiaire.
  const siteBase = identite.site.replace(/\/+$/, "");
  const v2 = data.versionTexte === 2;

  return (
    <Document>
      <QualiopiPage
        docTitle="Livret d'accueil stagiaire"
        docNumber={data.numero}
        identite={identite}
        {...(data.estCopie ? { estCopie: true as const } : {})}
      >
        {/* Bienvenue */}
        <DocSection title="Bienvenue">
          <Text style={local.welcomeText}>
            Nous sommes heureux de vous accueillir au sein de notre organisme de formation. Ce
            livret a pour objectif de vous présenter notre fonctionnement, nos engagements qualité
            et les informations pratiques dont vous aurez besoin tout au long de votre parcours de
            formation.
          </Text>
          <Text style={pdfStyles.legalNote}>Version du {data.dateVersion}</Text>
        </DocSection>

        {/* Présentation de l'organisme */}
        <DocSection title="1. Présentation de l'organisme">
          <FieldRow label="Raison sociale" value={identite.raisonSociale || "Axion-IA SAS"} />
          <FieldRow label="SIRET" value={identite.siret} required />
          <NdaFieldRow nda={identite.nda} />
          {/*
            🔴 F29 — la ligne n'apparaît QUE si le numéro existe.
            Marquée `required`, elle imprimait « Non renseigné » dans le style
            des champs manquants sur chaque convention, contrat et certificat —
            c'est-à-dire précisément les pièces qui partent chez le client, chez
            l'OPCO et chez le certificateur. Attirer l'œil en rouge sur une
            absence est pire que l'omettre : un organisme non encore certifié
            n'a simplement pas de numéro Qualiopi à porter, et la ligne n'a
            aucune raison d'exister. Même traitement que la facture et le devis.
          */}
          {identite.qualiopi ? (
            <FieldRow label="Certification Qualiopi" value={identite.qualiopi} />
          ) : null}
          <FieldRow label="Siège social" value={identite.adresseSiege} required />
          <FieldRow
            label="Lieu d'exercice"
            value={identite.adresseExercice || identite.adresseSiege || "—"}
          />
          <FieldRow label="Site internet" value={identite.site || "—"} />
          {/* 2026-08-02 — la phrase « certifié Qualiopi » était imprimée en dur
              alors que l'organisme ne l'est pas encore : fausse revendication de
              certification sur une pièce remise au stagiaire (et versée aux
              dossiers officiels). La mention ne sort que si le numéro Qualiopi
              est réellement configuré.
              2026-11-18 — sans numéro (cas actuel), le fondateur interdit aussi
              toute mention visible de Qualiopi ou de certification : la phrase
              de repli est neutre. */}
          <Text style={[local.bodyText, { marginTop: 6 }]}>
            {identite.qualiopi
              ? "Notre organisme est certifié Qualiopi, gage de qualité de nos processus de formation. "
              : "Notre organisme applique une démarche qualité exigeante dans ses processus de formation. "}
            Nous dispensons des formations professionnelles dans les domaines de l'intelligence
            artificielle, du numérique et des technologies émergentes.
          </Text>
        </DocSection>

        {/* Contacts pédagogiques */}
        <DocSection title="2. Vos contacts">
          <Text style={[local.bodyText, { fontWeight: "bold" }]}>Référent pédagogique</Text>
          <View style={local.contactBlock}>
            <FieldRow label="Nom / Prénom" value={data.contactPedagogique.nomPrenom} />
            <FieldRow label="Email" value={data.contactPedagogique.email} />
            {data.contactPedagogique.telephone ? (
              <FieldRow label="Téléphone" value={data.contactPedagogique.telephone} />
            ) : null}
          </View>

          {data.contactAdministratif ? (
            <>
              <Text style={[local.bodyText, { fontWeight: "bold", marginTop: 4 }]}>
                Contact administratif
              </Text>
              <View style={local.contactBlock}>
                <FieldRow label="Nom / Prénom" value={data.contactAdministratif.nomPrenom} />
                <FieldRow label="Email" value={data.contactAdministratif.email} />
                {data.contactAdministratif.telephone ? (
                  <FieldRow label="Téléphone" value={data.contactAdministratif.telephone} />
                ) : null}
              </View>
            </>
          ) : null}
        </DocSection>

        {/* Modalités pratiques */}
        <DocSection title="3. Modalités pratiques">
          {v2 ? (
            <Text style={local.bodyText}>
              {phraseEffectifEtModalite(data.seminaire)} Dans les deux cas, vous signez votre
              présence pendant chaque demi-journée.
            </Text>
          ) : null}
          <Text style={[local.bodyText, { fontWeight: "bold" }]}>En présentiel</Text>
          <BulletList
            items={[
              "L'accueil est assuré 15 minutes avant le début de chaque session.",
              "Merci de vous munir d'une pièce d'identité lors de votre première journée.",
              "Des pauses sont prévues selon le programme communiqué.",
              v2
                ? "L'émargement se signe pendant chaque demi-journée, en salle, avec le lien personnel de signature reçu par courriel."
                : "L'émargement est obligatoire à chaque demi-journée.",
              // 🔴 2026-09-30 — santé et sécurité, alignées sur l'article 6 du
              // règlement intérieur (PDF et page publique).
              "Il est interdit de fumer et de vapoter dans les locaux de formation (Code de la santé publique).",
              "Les consignes d'incendie et d'évacuation sont affichées dans les locaux : prenez-en connaissance à votre arrivée et suivez les instructions du formateur en cas d'alerte.",
              "Si la formation se déroule dans une entreprise dotée d'un règlement intérieur, notamment la vôtre, les mesures de santé et de sécurité applicables aux stagiaires sont celles de ce règlement.",
            ]}
          />

          <Text style={[local.bodyText, { fontWeight: "bold", marginTop: 6 }]}>En distanciel</Text>
          <BulletList
            items={[
              "Le lien de connexion vous est communiqué par email avant la session.",
              "Merci d'activer votre caméra pendant les séquences synchrones.",
              v2
                ? "L'émargement se signe pendant chaque demi-journée, en visioconférence, avec le lien personnel de signature reçu par courriel."
                : "L'émargement se signe pendant chaque demi-journée ; le relevé de connexion ne le remplace pas.",
            ]}
          />
          {/* Assistance technique et pédagogique à distance (D.6313-3-1) — même
              texte que la convocation : `legal/assistance-distance.ts`. Il
              remplace « contactez immédiatement votre référent pédagogique »,
              qui ne disait ni le canal, ni le délai, ni quoi faire si la visio
              tombe. */}
          <Text style={[local.bodyText, { fontWeight: "bold", marginTop: 4 }]}>
            Assistance à distance
          </Text>
          <BulletList items={[...ASSISTANCE_DISTANCE]} />
        </DocSection>

        {/* Évaluation et attestation */}
        <DocSection title="4. Évaluation et attestation">
          <Text style={local.bodyText}>
            Votre progression est évaluée tout au long de la formation (évaluations formatives) et
            en fin de parcours (évaluation sommative). Ces évaluations permettent de mesurer
            l'acquisition des compétences visées.
          </Text>
          <Text style={local.bodyText}>
            À l'issue de la formation, vous recevrez une attestation de fin de formation mentionnant
            les objectifs, la nature et la durée de l'action, les dates, les heures que vous avez
            effectivement suivies et les résultats de votre évaluation, ou l'absence d'évaluation.
          </Text>
        </DocSection>

        {/* Accessibilité et handicap */}
        <DocSection title="5. Accessibilité et situation de handicap">
          <Text style={local.bodyText}>{LEGAL_MENTIONS.referentHandicap}</Text>
          <Text style={local.bodyText}>
            Nous nous engageons à rendre nos formations accessibles à toutes et tous. Si vous êtes
            en situation de handicap ou si vous avez des besoins spécifiques (mobilité réduite,
            troubles visuels ou auditifs, difficultés d'apprentissage…), notre référent handicap est
            à votre disposition pour étudier les aménagements nécessaires.
          </Text>
          {/*
            🔴 Audit pré-visite 2026-08-03. Cette ligne affichait la RAISON SOCIALE
            (« AXION IA SAS ») en guise de référent handicap, et l'unique contact
            était l'e-mail général de l'organisme. Le stagiaire lisait donc
            « Référent handicap : AXION IA SAS — contact@axion-ia.com » : une
            société et une adresse générique, qui n'identifient personne.

            L'indicateur 26 demande un référent IDENTIFIÉ et joignable — une
            désignation nomme une personne. Le nom et le téléphone sont en configuration depuis toujours
            (`referent_handicap_nom`, `referent_handicap_telephone`).

            `fiche-adaptation.tsx` faisait déjà correctement les trois lignes ;
            c'est ce modèle qu'on applique ici.

            🔴 Audit blanc 2026-08-15 — complément. Le correctif du 03/08 avait
            bien mis `referentHandicapNom` EN TÊTE, mais laissé derrière lui la
            chaîne de repli `|| identite.raisonSociale || "Axion-IA SAS"`. Si
            `referent_handicap_nom` est vidé en configuration, le livret réimprime
            donc « Référent handicap : AXION IA SAS » — exactement le défaut que
            la correction prétendait avoir supprimé, en silence et sans rien qui
            alerte. Un repli qui restaure la non-conformité annule la garde.

            Le champ est désormais `required` : à défaut de nom, la ligne sort en
            rouge (« Non renseigné »). C'est délibérément l'inverse du traitement
            réservé au numéro Qualiopi (F29, plus haut) — un organisme peut
            légitimement ne pas encore être certifié, alors que TOUT organisme de
            formation doit avoir désigné une personne physique comme référent
            handicap (indicateur 26 du Référentiel national qualité). Ici l'absence n'est pas un
            état normal : c'est une non-conformité, et elle doit sauter aux yeux
            de celui qui relit la pièce avant remise.
          */}
          <FieldRow label="Référent handicap" value={identite.referentHandicapNom || ""} required />
          <FieldRow label="Email" value={identite.referentHandicapEmail || identite.email || "—"} />
          {identite.referentHandicapTelephone ? (
            <FieldRow label="Téléphone" value={identite.referentHandicapTelephone} />
          ) : null}
          <Text style={[local.bodyText, { marginTop: 6, fontWeight: "bold" }]}>
            Nos partenaires et relais spécialisés
          </Text>
          <BulletList items={HANDICAP_PARTENAIRES.map((p) => `${p.nom} — ${p.role} (${p.url})`)} />
          <Text style={pdfStyles.legalNote}>
            Nous vous encourageons à nous contacter avant le début de la formation pour anticiper
            tout aménagement spécifique.
          </Text>
        </DocSection>

        {/* Réclamations */}
        {/*
          🔴 Audit blanc 2026-08-15. Cette section imposait au stagiaire de
          réclamer « dans un délai de 10 jours ouvrés suivant la situation
          litigieuse ». Ce délai ne figure NI dans la procédure publiée sur
          /reclamations, NI dans le règlement intérieur publié : le stagiaire
          recevait donc deux règles différentes sur le même droit, et celle qui
          éteignait son droit de réclamer au bout de dix jours était précisément
          celle qui n'était pas publiée.

          Une clause qui abrège le délai pour agir relève en outre de la liste
          grise de l'article R.212-2 10° du Code de la consommation (présomption
          simple d'abus) — un risque inutile pour une règle qui n'apportait rien
          à l'organisme.

          Ce qui RESTE est ce qui engage l'organisme et profite au stagiaire :
          l'écrit auprès du référent, l'accusé de réception sous 5 jours ouvrés
          et la réponse circonstanciée sous 15 jours ouvrés — les trois délais
          de la procédure publiée, à l'identique.

          Le renvoi qui suit est la garantie STRUCTURELLE contre une nouvelle
          divergence : la pièce remise ne redit plus la procédure, elle désigne
          sa source de vérité (`src/content/legal.ts`, entrée « reclamations »).
        */}
        <DocSection title="6. Réclamations">
          <Text style={local.bodyText}>
            Votre satisfaction est notre priorité. Si vous rencontrez un problème ou si vous
            souhaitez formuler une réclamation, nous vous invitons à nous contacter :
          </Text>
          <BulletList
            items={[
              "Par écrit (courrier ou email) auprès de votre référent pédagogique.",
              "Nous vous accuserons réception sous 5 jours ouvrés et vous apporterons une réponse circonstanciée dans un délai maximum de 15 jours ouvrés.",
            ]}
          />
          <FieldRow label="Email réclamations" value={identite.email || "—"} />
          {v2 ? (
            <>
              {data.formulaireReclamationActif === true ? (
                <Text style={local.bodyText}>
                  Vous pouvez aussi déposer votre réclamation en ligne, à tout moment, depuis la
                  page ci-dessous.
                </Text>
              ) : (
                <Text style={local.bodyText}>
                  Le formulaire en ligne n'est pas encore ouvert : écrivez-nous par e-mail (adresse
                  ci-dessus) ou par courrier à l'adresse de notre siège
                  {identite.adresseSiege ? ` (${identite.adresseSiege})` : ""}.
                </Text>
              )}
              <Text style={pdfStyles.legalNote}>
                {siteBase
                  ? `Procédure complète (dépôt, traitement, suivi et voies de recours) : ${siteBase}/reclamations`
                  : "La procédure complète (dépôt, traitement, suivi et voies de recours) est publiée sur notre site, rubrique « Réclamations », et communiquée sur simple demande."}
              </Text>
              {data.qrReclamationsDataUrl ? (
                <View style={{ marginTop: 6, alignItems: "flex-start" }}>
                  <Image src={data.qrReclamationsDataUrl} style={{ width: 80, height: 80 }} />
                  <Text style={pdfStyles.legalNote}>Scannez pour ouvrir la page Réclamations.</Text>
                </View>
              ) : null}
            </>
          ) : (
            <>
              <Text style={pdfStyles.legalNote}>
                {siteBase
                  ? `Procédure complète (dépôt, traitement, suivi et voies de recours) : ${siteBase}/reclamations`
                  : "La procédure complète (dépôt, traitement, suivi et voies de recours) est publiée sur notre site, rubrique « Réclamations », et communiquée sur simple demande."}
              </Text>
            </>
          )}
        </DocSection>

        {/* Prévention des violences (indicateur 12, décret n° 2026-728) */}
        {/*
          🔴 2026-10-02 — le livret ne disait RIEN des violences, du harcèlement
          ni des discriminations : le stagiaire n'en était informé que par renvoi
          au règlement intérieur. L'indicateur 12 renforcé (en vigueur le
          1er novembre 2026, hors régime « nouvel entrant ») exige la prévention
          ET le traitement : le stagiaire doit savoir, avant d'entrer, à qui le
          signaler et ce qui se passe ensuite. Texte commun à la convocation :
          `src/content/prevention-violences.ts`.
        */}
        <DocSection title={`7. ${TITRE_ENCART_VIOLENCES}`}>
          {ENCART_VIOLENCES.map((paragraphe) => (
            <Text key={paragraphe.slice(0, 12)} style={local.bodyText}>
              {paragraphe}
            </Text>
          ))}
          {siteBase ? (
            <Text style={pdfStyles.legalNote}>
              Règlement intérieur publié : {siteBase}/reglement-interieur
            </Text>
          ) : null}
        </DocSection>

        {/* RGPD */}
        <DocSection title="8. Protection de vos données personnelles (RGPD)">
          <Text style={local.bodyText}>{LEGAL_MENTIONS.rgpd}</Text>
          <Text style={local.bodyText}>
            Vos données personnelles (identité, coordonnées, données de connexion, évaluations) sont
            collectées aux fins de gestion administrative et pédagogique de votre formation. Elles
            sont conservées tant que la relation dure, puis le temps des délais légaux de
            réclamation.
          </Text>
          {/* Espace client de l'employeur : texte partagé (`information-espace-client.ts`). */}
          {ESPACE_CLIENT_LIVRET.map((paragraphe) => (
            <Text key={paragraphe.slice(0, 12)} style={local.bodyText}>
              {paragraphe}
            </Text>
          ))}
          <Text style={local.bodyText}>
            Vous disposez des droits d'accès, de rectification, d'effacement et de limitation, et du
            droit de vous opposer au traitement de vos données. Vous avez aussi un droit à la
            portabilité quand le traitement repose sur un contrat ou sur votre accord.
          </Text>
          <FieldRow
            label="Exercice de vos droits (RGPD)"
            value={identite.dpoEmail || identite.email || "—"}
          />
          <Text style={pdfStyles.legalNote}>
            Pour toute question relative au traitement de vos données, vous pouvez également
            contacter la Commission Nationale de l'Informatique et des Libertés (CNIL) :
            www.cnil.fr.
          </Text>
        </DocSection>

        {/* Bonne formation */}
        <View style={{ marginTop: 12 }}>
          <Text style={local.welcomeText}>
            Nous vous souhaitons une excellente formation et espérons que ce parcours contribuera
            pleinement à votre développement professionnel.
          </Text>
          <Text style={[local.bodyText, { fontWeight: "bold" }]}>
            L'équipe {identite.raisonSociale || "Axion-IA SAS"}
          </Text>
        </View>
      </QualiopiPage>
    </Document>
  );
}
