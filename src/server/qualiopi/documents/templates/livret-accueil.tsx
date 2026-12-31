/**
 * Qualiopi — Livret d'accueil stagiaire.
 *
 * Présentation de l'organisme, contacts, modalités pratiques,
 * évaluation, accessibilité handicap, réclamations, prévention des violences,
 * RGPD.
 * Rendu serveur exclusif — NE PAS "use client".
 */

import React from "react";
import { View, Document, Image } from "@react-pdf/renderer";
import * as V3 from "../charte/v3/formation";
import { CHARTE3_COULEURS as C } from "../charte/v3/couleurs";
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
// Composant — dessin charte v3 (REFONTE-493). Les mots sont ceux de la version précédente.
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

  const copie = data.estCopie ? { estCopie: true as const } : {};

  const contactsCourts = V3.court(
    Object.values(data.contactPedagogique)
      .concat(Object.values(data.contactAdministratif ?? {}))
      .join(" "),
  );
  const colonne = contactsCourts ? { flex: 1 } : {};

  return (
    <Document>
      {V3.PageCouverture({
        titre: { debut: "Livret d'accueil", mot: "stagiaire" },
        sousTitre: `N° ${data.numero} · Version du ${data.dateVersion}`,
        identite,
        numero: data.numero,
        ...copie,
        children: (
          <>
            <V3.T
              style={{
                fontSize: 18,
                fontFamily: "Fraunces",
                fontStyle: "italic",
                color: C.brique,
                marginBottom: 6,
              }}
            >
              Bienvenue
            </V3.T>
            <V3.T>
              Nous sommes heureux de vous accueillir au sein de notre organisme de formation. Ce
              livret a pour objectif de vous présenter notre fonctionnement, nos engagements qualité
              et les informations pratiques dont vous aurez besoin tout au long de votre parcours de
              formation.
            </V3.T>
          </>
        ),
      })}
      {V3.PageSuite({
        docTitle: "Livret d'accueil stagiaire",
        numero: data.numero,
        identite,
        ...copie,
        children: (
          <>
            {/* 1. Présentation de l'organisme */}
            <View wrap={false}>
              <V3.TitreSection pastille="1." debut="Présentation de l'" mot="organisme" />
              <V3.Carte>
                <V3.Grille colonnes={2}>
                  <V3.Champ
                    libelle="Raison sociale"
                    valeur={identite.raisonSociale || "Axion-IA SAS"}
                  />
                  <V3.Champ libelle="SIRET" valeur={identite.siret} obligatoire />
                  {identite.nda.trim() !== "" ? (
                    <V3.Champ libelle="NDA" valeur={identite.nda.trim()} />
                  ) : null}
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
                    <V3.Champ libelle="Certification Qualiopi" valeur={identite.qualiopi} />
                  ) : null}
                  <V3.Champ libelle="Siège social" valeur={identite.adresseSiege} obligatoire />
                  <V3.Champ
                    libelle="Lieu d'exercice"
                    valeur={identite.adresseExercice || identite.adresseSiege || "—"}
                  />
                  <V3.Champ libelle="Site internet" valeur={identite.site || "—"} />
                </V3.Grille>
                {/* 2026-08-02 — la phrase « certifié Qualiopi » était imprimée en dur
              alors que l'organisme ne l'est pas encore : fausse revendication de
              certification sur une pièce remise au stagiaire (et versée aux
              dossiers officiels). La mention ne sort que si le numéro Qualiopi
              est réellement configuré.
              2026-11-18 — sans numéro (cas actuel), le fondateur interdit aussi
              toute mention visible de Qualiopi ou de certification : la phrase
              de repli est neutre. */}
                <V3.T>
                  {identite.qualiopi
                    ? "Notre organisme est certifié Qualiopi, gage de qualité de nos processus de formation. "
                    : "Notre organisme applique une démarche qualité exigeante dans ses processus de formation. "}
                  Nous formons vos équipes dans les domaines de l'intelligence artificielle, du
                  numérique et des technologies émergentes.
                </V3.T>
              </V3.Carte>
            </View>

            {/* Contacts pédagogiques : côte à côte si courts, sinon empilés et coupables. */}
            <View wrap={!contactsCourts}>
              <V3.TitreSection pastille="2." debut="Vos" mot="contacts" fond={C.framboise} />
              <View
                style={{ flexDirection: contactsCourts ? "row" : "column", columnGap: 8 }}
                wrap={!contactsCourts}
              >
                <V3.Carte teinte="peche" titre="Référent pédagogique" style={colonne}>
                  <V3.Champ libelle="Nom / Prénom" valeur={data.contactPedagogique.nomPrenom} />
                  <V3.Champ libelle="E-mail" valeur={data.contactPedagogique.email} />
                  {data.contactPedagogique.telephone ? (
                    <V3.Champ libelle="Téléphone" valeur={data.contactPedagogique.telephone} />
                  ) : null}
                </V3.Carte>
                {data.contactAdministratif ? (
                  <V3.Carte teinte="rose" titre="Contact administratif" style={colonne}>
                    <V3.Champ libelle="Nom / Prénom" valeur={data.contactAdministratif.nomPrenom} />
                    <V3.Champ libelle="E-mail" valeur={data.contactAdministratif.email} />
                    {data.contactAdministratif.telephone ? (
                      <V3.Champ libelle="Téléphone" valeur={data.contactAdministratif.telephone} />
                    ) : null}
                  </V3.Carte>
                ) : null}
              </View>
            </View>

            {/* Modalités pratiques */}
            <View wrap={false}>
              <V3.TitreSection pastille="3." debut="Modalités" mot="pratiques" />
              {v2 ? (
                <V3.T style={[V3.styles.texte, { marginBottom: 8 }]}>
                  {phraseEffectifEtModalite(data.seminaire)} Dans les deux cas, vous signez votre
                  présence pendant chaque demi-journée.
                </V3.T>
              ) : null}
              <V3.Carte teinte="peche" titre="En présentiel">
                <V3.Puces
                  couleur={C.brique}
                  items={[
                    "L'accueil est assuré 15 minutes avant le début de chaque session.",
                    "Merci de vous munir d'une pièce d'identité lors de votre première journée.",
                    "Des pauses sont prévues selon le programme communiqué.",
                    v2
                      ? "L'émargement se signe pendant chaque demi-journée, en salle, avec le lien personnel de signature reçu par courriel."
                      : "L'émargement est obligatoire à chaque demi-journée.",
                    // 🔴 2026-09-30 — santé et sécurité, alignées sur l'article 6 du règlement intérieur.
                    "Il est interdit de fumer et de vapoter dans les locaux de formation (Code de la santé publique).",
                    "Les consignes d'incendie et d'évacuation sont affichées dans les locaux : prenez-en connaissance à votre arrivée et suivez les instructions du formateur en cas d'alerte.",
                    "Si la formation se déroule dans une entreprise dotée d'un règlement intérieur, notamment la vôtre, les mesures de santé et de sécurité applicables aux stagiaires sont celles de ce règlement.",
                  ]}
                />
              </V3.Carte>
            </View>
            <V3.Carte teinte="rose" titre="En distanciel">
              <V3.Puces
                couleur={C.framboise}
                items={[
                  "Le lien de connexion vous est communiqué par e-mail avant la session.",
                  "Merci d'activer votre caméra pendant les séquences synchrones.",
                  v2
                    ? "L'émargement se signe pendant chaque demi-journée, en visioconférence, avec le lien personnel de signature reçu par courriel."
                    : "L'émargement se signe pendant chaque demi-journée ; le relevé de connexion ne le remplace pas.",
                ]}
              />
            </V3.Carte>
            {/* Assistance à distance (D.6313-3-1) — même texte que la convocation. */}
            <V3.Carte titre="Assistance à distance" teinte="anis">
              <V3.Puces couleur={V3.PEP_VERT} items={[...ASSISTANCE_DISTANCE]} />
            </V3.Carte>

            {/* Évaluation et attestation */}
            <View wrap={false}>
              <V3.TitreSection
                pastille="4."
                debut="Évaluation et"
                mot="attestation"
                fond={V3.PEP_VERT}
              />
              <V3.Carte>
                <V3.T>
                  Votre progression est évaluée tout au long de la formation (évaluations
                  formatives) et en fin de parcours (évaluation sommative). Ces évaluations
                  permettent de mesurer l'acquisition des compétences visées.
                </V3.T>
                <V3.T>
                  À l'issue de la formation, vous recevrez une attestation de fin de formation
                  mentionnant les objectifs, la nature et la durée de l'action, les dates, les
                  heures que vous avez effectivement suivies et les résultats de votre évaluation,
                  ou l'absence d'évaluation.
                </V3.T>
              </V3.Carte>
            </View>

            {/* Accessibilité et handicap */}
            {/* La section est déjà haute : seul un nom court permet de la tenir entière. */}
            <View wrap={(identite.referentHandicapNom ?? "").length > 120}>
              <V3.TitreSection
                pastille="5."
                debut="Accessibilité et situation de"
                mot="handicap"
                fond={C.prune}
              />
              <V3.Carte teinte="anis">
                <V3.T>{LEGAL_MENTIONS.referentHandicap}</V3.T>
                <V3.T>
                  Nous nous engageons à rendre nos formations accessibles à toutes et tous. Si vous
                  êtes en situation de handicap ou si vous avez des besoins spécifiques (mobilité
                  réduite, troubles visuels ou auditifs, difficultés d'apprentissage…), notre
                  référent handicap est à votre disposition pour étudier les aménagements
                  nécessaires.
                </V3.T>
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
                <V3.Grille>
                  <V3.Champ
                    libelle="Référent handicap"
                    valeur={identite.referentHandicapNom || ""}
                    obligatoire
                  />
                  <V3.Champ
                    libelle="E-mail"
                    valeur={identite.referentHandicapEmail || identite.email || "—"}
                  />
                  {identite.referentHandicapTelephone ? (
                    <V3.Champ libelle="Téléphone" valeur={identite.referentHandicapTelephone} />
                  ) : null}
                </V3.Grille>
                <V3.T style={[V3.styles.texte, V3.styles.gras]}>
                  Nos partenaires et relais spécialisés
                </V3.T>
                <V3.Puces
                  couleur={V3.PEP_VERT}
                  items={HANDICAP_PARTENAIRES.map((p) => `${p.nom} — ${p.role} (${p.url})`)}
                />
                <V3.T style={V3.styles.note}>
                  Nous vous encourageons à nous contacter avant le début de la formation pour
                  anticiper tout aménagement spécifique.
                </V3.T>
              </V3.Carte>
            </View>

            {/* Réclamations */}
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
            <View wrap={false}>
              <V3.TitreSection pastille="6." debut="Réclamations" fond={C.framboise} />
              <V3.Carte teinte="safranClair" insecable={false}>
                <V3.T>
                  Votre satisfaction est notre priorité. Si vous rencontrez un problème ou si vous
                  souhaitez formuler une réclamation, nous vous invitons à nous contacter :
                </V3.T>
                <V3.Puces
                  items={[
                    "Par écrit (courrier ou e-mail) auprès de votre référent pédagogique.",
                    "Nous vous accuserons réception sous 5 jours ouvrés et vous apporterons une réponse circonstanciée dans un délai maximum de 15 jours ouvrés.",
                  ]}
                />
                <V3.Champ libelle="E-mail réclamations" valeur={identite.email || "—"} />
                {v2 ? (
                  <>
                    {data.formulaireReclamationActif === true ? (
                      <V3.T>
                        Vous pouvez aussi déposer votre réclamation en ligne, à tout moment, depuis
                        la page ci-dessous.
                      </V3.T>
                    ) : (
                      <V3.T>
                        Le formulaire en ligne n'est pas encore ouvert : écrivez-nous par e-mail
                        (adresse ci-dessus) ou par courrier à l'adresse de notre siège
                        {identite.adresseSiege ? ` (${identite.adresseSiege})` : ""}.
                      </V3.T>
                    )}
                    <V3.T style={V3.styles.note}>
                      {siteBase
                        ? `Procédure complète (dépôt, traitement, suivi et voies de recours) : ${siteBase}/reclamations`
                        : "La procédure complète (dépôt, traitement, suivi et voies de recours) est publiée sur notre site, rubrique « Réclamations », et communiquée sur simple demande."}
                    </V3.T>
                    {data.qrReclamationsDataUrl ? (
                      <View style={{ marginTop: 6, alignItems: "flex-start" }} wrap={false}>
                        <Image src={data.qrReclamationsDataUrl} style={{ width: 80, height: 80 }} />
                        <V3.T style={V3.styles.note}>
                          Scannez pour ouvrir la page Réclamations.
                        </V3.T>
                      </View>
                    ) : null}
                  </>
                ) : (
                  <V3.T style={V3.styles.note}>
                    {siteBase
                      ? `Procédure complète (dépôt, traitement, suivi et voies de recours) : ${siteBase}/reclamations`
                      : "La procédure complète (dépôt, traitement, suivi et voies de recours) est publiée sur notre site, rubrique « Réclamations », et communiquée sur simple demande."}
                  </V3.T>
                )}
              </V3.Carte>
            </View>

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
            <View wrap={false}>
              <V3.TitreSection pastille="7." debut={TITRE_ENCART_VIOLENCES} fond={C.framboise} />
              <V3.Carte teinte="rose" insecable={false}>
                {ENCART_VIOLENCES.map((paragraphe) => (
                  <V3.T key={paragraphe.slice(0, 12)}>{paragraphe}</V3.T>
                ))}
                {siteBase ? (
                  <V3.T style={V3.styles.note}>
                    Règlement intérieur publié : {siteBase}/reglement-interieur
                  </V3.T>
                ) : null}
              </V3.Carte>
            </View>

            {/* RGPD */}
            <View wrap={false}>
              <V3.TitreSection
                pastille="8."
                debut="Protection de vos données personnelles (RGPD)"
                fond={C.prune}
              />
              <V3.Carte insecable={false}>
                <V3.T>{LEGAL_MENTIONS.rgpd}</V3.T>
                <V3.T>
                  Vos données personnelles (identité, coordonnées, données de connexion,
                  évaluations) sont collectées aux fins de gestion administrative et pédagogique de
                  votre formation. Elles sont conservées tant que la relation dure, puis le temps
                  des délais légaux de réclamation.
                </V3.T>
                {/* Espace client de l'employeur : texte partagé (`information-espace-client.ts`). */}
                {ESPACE_CLIENT_LIVRET.map((paragraphe) => (
                  <V3.T key={paragraphe.slice(0, 12)}>{paragraphe}</V3.T>
                ))}
                <V3.T>
                  Vous disposez des droits d'accès, de rectification, d'effacement et de limitation,
                  et du droit de vous opposer au traitement de vos données. Vous avez aussi un droit
                  à la portabilité quand le traitement repose sur un contrat ou sur votre accord.
                </V3.T>
                <V3.Champ
                  libelle="Exercice de vos droits (RGPD)"
                  valeur={identite.dpoEmail || identite.email || "—"}
                />
                <V3.T style={V3.styles.note}>
                  Pour toute question relative au traitement de vos données, vous pouvez également
                  contacter la Commission Nationale de l'Informatique et des Libertés (CNIL) :
                  www.cnil.fr.
                </V3.T>
              </V3.Carte>

              {/* Bonne formation */}
              <View style={{ marginTop: 6 }} wrap={false}>
                <V3.T style={[V3.styles.texte, { fontSize: 12 }]}>
                  Nous vous souhaitons une excellente formation et espérons que ce parcours
                  contribuera pleinement à votre développement professionnel.
                </V3.T>
                <V3.T style={[V3.styles.texte, V3.styles.gras]}>
                  L'équipe {identite.raisonSociale || "Axion-IA SAS"}
                </V3.T>
              </View>
            </View>
          </>
        ),
      })}
    </Document>
  );
}
