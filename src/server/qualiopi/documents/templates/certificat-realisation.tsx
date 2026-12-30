/**
 * Qualiopi — Certificat de réalisation.
 *
 * Mention légale EXACTE : LEGAL_MENTIONS.certificatRealisation
 * Bases juridiques : R.6332-26 (contrôle de service fait) + arrêté du
 * 21/12/2018 relatif aux pièces nécessaires à ce contrôle. Formule et engagement
 * de conservation repris du modèle publié par le ministère du Travail.
 *
 * ⚠️ DURÉE EN CENTIÈMES OBLIGATOIRE : utiliser formatHeuresCentiemes(dureeHeures).
 *    Ex : 7 → "7,00", 1.5 → "1,50". JAMAIS le format "7h00".
 *    Obligatoire pour OPCO Atlas.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document, Text, View } from "@react-pdf/renderer";
import {
  AvisEtat,
  BandeauCertificat,
  CartePrestige,
  Champ,
  GrandTitre,
  hauteurPied,
  LogoPrestige,
  NomEnVedette,
  PagePrestige,
  PiedPrestige,
  Signature,
  Verification,
} from "../charte/v3/prestige";
import { CHARTE3_COULEURS as C } from "../charte/v3/couleurs";
import { mm } from "../charte/v3/typo";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { LEGAL_MENTIONS, formatHeuresCentiemes } from "@/server/qualiopi/legal/legal-mentions";
import { heuresMinutesFr } from "@/server/qualiopi/evaluations/heures-suivies";
import {
  identificationSignataire,
  signataireOrganisme,
} from "@/server/qualiopi/documents/representant-legal";

/**
 * Engagement de conservation — VERBATIM du modèle de certificat de réalisation
 * publié par le ministère du Travail. Le modèle le fait porter par le signataire
 * (« je m'engage ») ; il n'est pas une clause maison.
 */
export const ENGAGEMENT_CONSERVATION_CERTIFICAT =
  "Sans préjudice des délais imposés par les règles fiscales, comptables ou commerciales, je m'engage à conserver l'ensemble des pièces justificatives qui ont permis d'établir le présent certificat pendant une durée de 3 ans à compter de la fin de l'année du dernier paiement. En cas de cofinancement des fonds européens la durée de conservation est étendue conformément aux obligations conventionnelles spécifiques.";

// ============================================================
// Types de données
// ============================================================

export interface StagiaireData {
  nom: string;
  prenom: string;
  fonction?: string;
}

export interface EntrepriseClientData {
  raisonSociale: string;
  siret?: string;
  adresse?: string;
}

export interface CertificatRealisationData {
  numero: string;
  dateEmission: string;
  identite: OrganismeIdentite;
  /** Nom du dirigeant/représentant légal signataire. Fallback sur raisonSociale si absent. */
  dirigeant?: string;
  entreprise: EntrepriseClientData;
  stagiaire: StagiaireData;
  intituleAction: string;
  dateDebut: string;
  dateFin: string;
  /** Durée réalisée en heures décimales. Sera affichée en centièmes (ex. 7 → "7,00"). */
  dureeHeures: number;
  /**
   * Nature de l'action, parmi les catégories de l'article L6313-1 du code du
   * travail.
   *
   * 🔴 Audit certification 2026-07-26 (F30). Le modèle de certificat annexé à
   * l'arrêté du 21 décembre 2018 impose de qualifier l'action : le document
   * n'en portait aucune trace. Un OPCO qui reçoit un certificat sans nature
   * d'action ne sait pas au titre de quel dispositif il rembourse.
   *
   * Axion-IA ne dispense que des actions de formation — d'où le défaut. Le champ
   * existe pour que le jour où un bilan de compétences ou une VAE serait
   * proposé, la pièce ne mente pas par omission.
   */
  natureAction?: "action_formation" | "bilan_competences" | "vae" | "apprentissage";
  /**
   * Modalité d'exécution. Le modèle réglementaire distingue le présentiel du
   * distanciel — un contrôle de service fait porte précisément sur ce point.
   */
  modalite?: "presentiel" | "distanciel" | "hybride";
  qrToken?: string;
  qrDataUrl?: string;
  estCopie?: boolean;
  /** Posés par `documents-service` (identité d'organisme incomplète). */
  estSpecimen?: boolean;
  specimenMotif?: string;
}

/**
 * Libellés réglementaires — article L6313-1 du code du travail.
 *
 * Exporté : les attestations de fin de formation (complète et partielle)
 * impriment la nature de l'action avec CE libellé et ce même défaut, pour que
 * les pièces d'un même dossier ne qualifient pas l'action différemment.
 */
export const NATURE_ACTION_LABELS: Record<
  NonNullable<CertificatRealisationData["natureAction"]>,
  string
> = {
  action_formation: "Action de formation",
  bilan_competences: "Bilan de compétences",
  vae: "Action permettant de faire valider les acquis de l'expérience",
  apprentissage: "Action de formation par apprentissage",
};

const MODALITE_LABELS: Record<NonNullable<CertificatRealisationData["modalite"]>, string> = {
  presentiel: "Présentiel",
  distanciel: "À distance",
  hybride: "Mixte (présentiel et à distance)",
};

// ============================================================
// Composant principal
// ============================================================

export function CertificatRealisationPdf({
  data,
}: {
  data: CertificatRealisationData;
}): React.ReactElement {
  const { identite } = data;
  const signataire = signataireOrganisme(identite, data.dirigeant);
  const prenomNom = `${data.stagiaire.prenom} ${data.stagiaire.nom}`.trim();
  // 🔴 Audit des pièces réelles 2026-09-30 — la formule du MODÈLE du ministère :
  // une personne physique, représentant légal du dispensateur, atteste. La pièce
  // n'imprimait jusqu'ici que des champs, et « Le représentant légal : AXION IA
  // SAS » en signature. « salarié(e) de l'entreprise » n'est écrit que si
  // l'entreprise n'est pas l'organisme lui-même (repli du producteur).
  const dispensateur = `représentant légal du dispensateur de l'action concourant au développement des compétences ${signataire.organisme}`;
  const sujet =
    signataire.nom !== null
      ? `Je soussigné(e) ${signataire.nom}, ${dispensateur},`
      : `Le ${dispensateur}`;
  const entrepriseSalarie =
    data.entreprise.raisonSociale.trim() !== "" &&
    data.entreprise.raisonSociale.trim() !== signataire.organisme
      ? `, salarié(e) de l'entreprise ${data.entreprise.raisonSociale.trim()},`
      : "";
  // La formule du modèle, coupée autour du nom pour le mettre en vedette.
  const phraseAvant = `${sujet} atteste que`;
  // La virgule du modèle reste après le nom, mis en vedette sur sa ligne.
  const nomEnPhrase = entrepriseSalarie === "" ? prenomNom : `${prenomNom},`;
  const phraseApres =
    `${entrepriseSalarie.replace(/^, /, "")} a suivi l'action « ${data.intituleAction} », dont la nature, les dates et la durée réalisée figurent ci-dessous.`.trim();

  // ⚠️ Format réglementaire en centièmes — JAMAIS "7h00"
  const dureeFormatee = formatHeuresCentiemes(data.dureeHeures);

  const verifyUrl =
    data.qrToken && identite.site
      ? `${identite.site}/fr/verifier-attestation/${data.qrToken}`
      : null;

  const etat = {
    docNumber: data.numero,
    ...(data.estCopie === true ? { estCopie: true } : {}),
    ...(data.estSpecimen === true ? { estSpecimen: true } : {}),
    ...(data.specimenMotif !== undefined ? { specimenMotif: data.specimenMotif } : {}),
  };
  // Le certificat vise UNE page : on resserre quand le contenu est long. Au-delà, le contenu pousse
  // la signature, et le bloc de signature passe ENTIER en page 2 (jamais de recouvrement).
  const volume =
    data.intituleAction.length +
    data.entreprise.raisonSociale.length +
    prenomNom.length +
    (data.entreprise.adresse?.length ?? 0) +
    identite.adresseSiege.length;
  // La ligne « Certification Qualiopi » et le bloc de vérification (jeton et adresse sur plusieurs
  // lignes, REFONTE-501) prennent eux aussi de la hauteur : ils comptent.
  const serre =
    volume > 210 ||
    data.estSpecimen === true ||
    data.numero.includes("-ESSAI-") ||
    Boolean(identite.qualiopi) ||
    verifyUrl !== null;
  const corps = 10.5;
  const interligne = serre ? 1.25 : 1.4;
  // Sous un bandeau SPÉCIMEN ou ESSAI, 2 mm de décor en moins gardent la signature en page 1.
  const avecBandeauEtat = data.estSpecimen === true || data.numero.includes("-ESSAI-");
  const bandeau = avecBandeauEtat ? 42 : serre ? 44 : 58;
  const mention = serre ? 8 : 8.5;
  const espace = mm(serre ? 1.6 : 4);
  const phrase = { fontSize: corps, lineHeight: interligne, color: C.doux };
  // Marges intérieures des cartes resserrées quand le contenu est long.
  const bords = serre ? { paddingVertical: mm(1.6) } : {};
  const nda = typeof identite.nda === "string" ? identite.nda.trim() : "";
  // Marge haute (page 2) ; la page 1 la reprend, son bandeau et son titre sont posés en absolu.
  const marge = mm(10);
  // Le bas est réservé au pied, dont les lignes d'identification peuvent passer à la ligne.
  const reserve = Math.max(mm(24), mm(6) + hauteurPied(identite, 210 - 28) + mm(1.5));

  return (
    <Document>
      <PagePrestige etat={etat} style={{ paddingTop: marge, paddingBottom: reserve }}>
        {/* Pages suivantes seulement : la feuille détachée reste rattachée à son certificat. */}
        <Text
          style={{
            position: "absolute",
            left: mm(14),
            top: mm(4),
            fontSize: 8,
            lineHeight: 0,
            color: C.doux,
          }}
          render={({ pageNumber }) =>
            pageNumber > 1 ? `Certificat de réalisation · N° ${data.numero}` : ""
          }
          fixed
        />
        <BandeauCertificat hauteur={bandeau} />
        <View
          style={{ position: "absolute", left: mm(14), top: mm(serre ? 5 : 9), width: mm(130) }}
        >
          <LogoPrestige largeur={serre ? 26 : 30} />
          <View style={{ marginTop: mm(serre ? 1.5 : 4) }}>
            <GrandTitre
              docTitle="Certificat de réalisation"
              mot="réalisation"
              corps={serre ? 23 : 26}
              clair
            />
          </View>
          <Text style={{ fontSize: 9.5, lineHeight: 1.4, color: C.clair }}>
            {`Organisme de formation · N° ${data.numero}`}
          </Text>
        </View>

        <View
          style={{
            marginTop: mm(bandeau + (serre ? 2.5 : 4)) - marge,
            paddingHorizontal: mm(14),
          }}
        >
          <AvisEtat {...etat} />
          <Text style={phrase}>{phraseAvant}</Text>
          <NomEnVedette nom={nomEnPhrase} corps={serre ? 24 : 32} largeurMax={mm(182)} />
          <Text style={[phrase, { marginTop: mm(1), marginBottom: espace }]}>{phraseApres}</Text>

          <View style={{ flexDirection: "row", marginBottom: espace }} wrap={false}>
            {/*
              F30 — la nature de l'action et sa modalité figurent au modèle annexé à l'arrêté du
              21 décembre 2018 : un certificat muet oblige le financeur à le supposer.
            */}
            <CartePrestige titre="Action de formation réalisée" style={{ flex: 1, ...bords }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                <Champ
                  libelle="Nature de l'action"
                  valeur={NATURE_ACTION_LABELS[data.natureAction ?? "action_formation"]}
                  largeur={data.modalite ? "50%" : "100%"}
                  corps={corps}
                />
                {data.modalite ? (
                  <Champ
                    libelle="Modalité d'exécution"
                    valeur={MODALITE_LABELS[data.modalite]}
                    largeur="50%"
                    corps={corps}
                  />
                ) : null}
                <Champ libelle="Intitulé de l'action" valeur={data.intituleAction} corps={corps} />
                <Champ
                  libelle="Date de début"
                  valeur={data.dateDebut}
                  largeur="50%"
                  corps={corps}
                />
                <Champ libelle="Date de fin" valeur={data.dateFin} largeur="50%" corps={corps} />
              </View>
            </CartePrestige>
            {/* 🔴 3e relecture A09 : centièmes (R.6313-3) ET heures-minutes. */}
            <CartePrestige
              teinte="safran"
              style={{ width: mm(serre ? 54 : 62), marginLeft: mm(4), ...bords }}
            >
              <Text style={{ fontSize: 9, fontWeight: 700, lineHeight: 1.3 }}>
                Durée réalisée (format réglementaire en centièmes)
              </Text>
              <Text
                style={{
                  fontSize: serre ? 21 : 24,
                  fontWeight: 800,
                  letterSpacing: -0.8,
                  lineHeight: 1.2,
                }}
              >
                {`${dureeFormatee} heures`}
              </Text>
              <Text style={{ fontSize: 10.5, fontWeight: 800, lineHeight: 1.3 }}>
                {`(${heuresMinutesFr(data.dureeHeures)})`}
              </Text>
              <Text style={{ fontSize: 8, lineHeight: 1.35, marginTop: mm(1.5) }}>
                Conformément à l&apos;arrêté du 21 décembre 2018 — format centièmes obligatoire
                (OPCO Atlas).
              </Text>
            </CartePrestige>
          </View>

          {/* Identifiants jamais masqués (pièce d'audit). F29 : ligne absente sans numéro. */}
          <View style={{ flexDirection: "row", marginBottom: espace }} wrap={false}>
            <CartePrestige
              titre="Organisme de formation"
              teinte="peche"
              style={{ flex: 1, ...bords }}
            >
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                <Champ libelle="Raison sociale" valeur={identite.raisonSociale} corps={corps} />
                <Champ
                  libelle="SIRET"
                  valeur={identite.siret || "Non renseigné"}
                  largeur={nda !== "" ? "50%" : "100%"}
                  corps={corps}
                />
                {nda !== "" ? (
                  <Champ
                    libelle="N° déclaration activité (NDA)"
                    valeur={nda}
                    largeur="50%"
                    corps={corps}
                  />
                ) : null}
                {identite.qualiopi ? (
                  <Champ
                    libelle="Certification Qualiopi"
                    valeur={identite.qualiopi}
                    corps={corps}
                  />
                ) : null}
                <Champ
                  libelle="Adresse"
                  valeur={identite.adresseSiege || "Non renseigné"}
                  corps={corps}
                />
              </View>
            </CartePrestige>
            <CartePrestige
              titre="Entreprise / Client"
              teinte="rose"
              style={{ flex: serre ? 1.35 : 1, marginLeft: mm(4), ...bords }}
            >
              <Champ
                libelle="Raison sociale"
                valeur={data.entreprise.raisonSociale}
                corps={corps}
              />
              {data.entreprise.siret ? (
                <Champ libelle="SIRET" valeur={data.entreprise.siret} corps={corps} />
              ) : null}
              {data.entreprise.adresse ? (
                <Champ libelle="Adresse" valeur={data.entreprise.adresse} corps={corps} />
              ) : null}
            </CartePrestige>
          </View>
          <View wrap={false}>
            <CartePrestige style={{ marginBottom: espace, ...bords }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={{ width: mm(32), fontSize: 13, fontWeight: 800, lineHeight: 1.25 }}>
                  Stagiaire
                </Text>
                <Champ libelle="Nom / Prénom" valeur={prenomNom} largeur="42%" corps={corps} />
                {data.stagiaire.fonction ? (
                  <Champ
                    libelle="Fonction"
                    valeur={data.stagiaire.fonction}
                    largeur="40%"
                    corps={corps}
                  />
                ) : null}
              </View>
            </CartePrestige>
          </View>
        </View>

        {/* Le vide éventuel pousse la signature en bas ; il ne passe jamais sous le contenu. */}
        <View style={{ flexGrow: 1 }} />
        <View style={{ paddingHorizontal: mm(14) }} wrap={false}>
          {/* Engagement de conservation — verbatim du modèle du ministère. */}
          <Text style={{ fontSize: mention, lineHeight: 1.3, color: C.doux }}>
            {ENGAGEMENT_CONSERVATION_CERTIFICAT}
          </Text>
          <View
            style={{
              marginTop: mm(1.5),
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-end",
              marginBottom: mm(0.7),
            }}
          >
            <Signature
              faitA={`Fait à ${identite.rcsVille || identite.adresseSiege || "—"}, le ${data.dateEmission}`}
              signataire={`Cachet et signature du responsable du dispensateur de formation : ${identificationSignataire(signataire)}`}
              largeurSignature={72}
              largeurCachet={26}
              serre={serre}
            />
            {verifyUrl && data.qrToken ? (
              <Verification
                qrDataUrl={data.qrDataUrl}
                qrToken={data.qrToken}
                url={verifyUrl}
                explication="Scannez le QR code ou saisissez l'URL ci-dessus pour vérifier l'authenticité de ce certificat."
                largeur={78}
              />
            ) : null}
          </View>
          <Text style={{ fontSize: 8, lineHeight: 1.3, color: C.doux }}>
            {LEGAL_MENTIONS.certificatRealisation}
          </Text>
        </View>
        <PiedPrestige identite={identite} gauche={14} droite={14} bas={6} />
      </PagePrestige>
    </Document>
  );
}
