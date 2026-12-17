/**
 * Qualiopi — Autofacture d'honoraires (facture établie par MANDAT, et avoir) en charte v2
 * (refonte 2027, lot P2).
 *
 * Même gabarit que `../autofacture-honoraires.tsx` (voir son en-tête : le vendeur est le
 * FORMATEUR, l'acheteur est l'organisme, les quatre éléments de régularité de l'autofacturation, les
 * mentions de retard qui visent l'organisme), mêmes données (`AutofactureData`), mêmes intitulés,
 * mêmes montants, même TVA, mêmes mentions : SEULE la charte change. Le cadre de page passe par
 * `cadre-v2-facture.tsx` (copie de l'adaptateur de P6a sous un nom distinct) ; le bloc de totaux
 * utilise `CarteTotaux` de la charte v2. Aucun texte légal ni montant n'est réécrit : le texte du
 * corps est vérifié identique par `__tests__/autofacture-2027.spec.tsx`.
 *
 * ⛔ NON ÉMISE : l'interrupteur `PDF_V2027` reste « ancienne ». Le gabarit n'est pas versionné dans
 * `GABARIT_VERSIONS` : sa bascule (PB) est un simple échange de fichier.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document, Text, StyleSheet } from "@react-pdf/renderer";

import {
  QualiopiPage,
  DocSection,
  FieldRow,
  DataTable,
  LegalCallout,
  formatEurosFromCents,
} from "./cadre-v2-facture";
import {
  CarteTotaux,
  CHARTE2_COULEURS as C,
  CHARTE2_TYPO as T,
  type LigneTotal,
} from "../../charte/v2";
import type { AutofactureData } from "../autofacture-honoraires";
import { LEGAL_MENTIONS } from "@/server/qualiopi/legal/legal-mentions";
import { computeTotauxFacture, mentionTva, TAUX_TVA_STANDARD } from "@/server/qualiopi/legal/tva";
import {
  lignesFacture,
  mentionsAutofacture,
  regimeFactureDepuisHonoraires,
} from "@/server/qualiopi/remuneration/autofacture-pieces";
import { DELAI_CONTESTATION_JOURS } from "@/server/qualiopi/remuneration/autofacturation";

const styles = StyleSheet.create({
  legalLine: {
    fontSize: T.libelle.taille,
    color: C.texte,
    lineHeight: T.corps.interligne,
    marginBottom: 4,
  },
});

/** Les types de données sont ceux du gabarit actuel : un seul modèle, jamais deux. */
export type { AutofactureData } from "../autofacture-honoraires";

export function AutofactureHonorairesPdf({ data }: { data: AutofactureData }): React.ReactElement {
  const { identite, sousTraitant } = data;
  const regimeTva = regimeFactureDepuisHonoraires(data.regimeHonoraires);
  const lignes = lignesFacture(data.lignes);
  const totaux = computeTotauxFacture(lignes, regimeTva, TAUX_TVA_STANDARD);
  const mentionRegimeTva = mentionTva(regimeTva);
  const mentions = mentionsAutofacture(sousTraitant.nom);
  const delaiJours = data.delaiContestationJours ?? DELAI_CONTESTATION_JOURS;
  const avoir = data.avoir;
  const piece = avoir ? "Cet avoir" : "Cette facture";
  const apporteur = data.presentation === "apporteur";
  const sansTva = apporteur && data.regimeHonoraires === "franchise_293b";
  const qualiteFournisseur = apporteur ? "L'apporteur" : "Le sous-traitant";

  // 🔑 Totaux : UNE liste, dans l'ordre du gabarit actuel (Total HT, TVA par taux, total final).
  // La dernière ligne est mise en grand par `CarteTotaux` ; aucun calcul n'est refait ici.
  const lignesTotaux: LigneTotal[] = [
    {
      libelle: avoir ? "Total HT de l'avoir" : "Total HT",
      montant: formatEurosFromCents(totaux.totalHtCents),
    },
    ...(sansTva ? [] : totaux.ventilation).map((v) => ({
      libelle: `TVA (${v.tauxPercent} %)`,
      montant: formatEurosFromCents(v.montantTvaCents),
    })),
    {
      libelle: sansTva
        ? avoir
          ? "Total de l'avoir"
          : "Total à payer"
        : avoir
          ? "Avoir TTC"
          : "Total TTC",
      montant: formatEurosFromCents(totaux.totalTtcCents),
    },
  ];

  return (
    <Document>
      <QualiopiPage
        docTitle={avoir ? `Avoir — ${mentions.titre}` : mentions.titre}
        // Le cadre v2 imprime « <titre> N° <numéro> » : le numéro est passé SEUL (sinon « N° N° »).
        docNumber={data.numero}
        identite={identite}
        eyebrow={
          avoir
            ? "Avoir établi par mandat de facturation"
            : "Facture établie par mandat de facturation"
        }
        {...(data.estCopie === true ? { estCopie: true } : {})}
        {...(data.estSpecimen ? { estSpecimen: true as const } : {})}
        {...(data.specimenMotif ? { specimenMotif: data.specimenMotif } : {})}
      >
        {/*
          L'encart de mandat vient EN PREMIER, avant même les identifiants. Un
          lecteur qui ne lirait que le haut de la page doit déjà savoir que cette
          pièce n'a pas été écrite par celui qui la facture.
        */}
        <LegalCallout variant="legal" title={mentions.titre}>
          <Text style={styles.legalLine}>
            {avoir
              ? mentions.pourLeCompte.replace(/^Facture établie/, "Avoir établi")
              : mentions.pourLeCompte}
          </Text>
          {data.mandatReference ? (
            <Text style={styles.legalLine}>{data.mandatReference}</Text>
          ) : null}
          <Text style={styles.legalLine}>
            {`${qualiteFournisseur} conserve la qualité de fournisseur et demeure seul redevable, le cas échéant, de la TVA mentionnée sur ${avoir ? "le présent avoir" : "la présente facture"}.`}
          </Text>
          <Text style={styles.legalLine}>
            {`${piece} lui est ${avoir ? "transmis" : "transmise"} dès son émission. Il dispose de ${delaiJours} jours pour en contester le contenu, soit jusqu'au ${data.contestationAvant} inclus ; à défaut, ${avoir ? "il est réputé accepté" : "elle est réputée acceptée"}. ${data.mandatFin ?? "Le mandat de facturation est révocable à tout moment par écrit, sans effet rétroactif sur les factures déjà émises."} Catégorie de l'opération : prestation de services.`}
          </Text>
        </LegalCallout>

        <DocSection title="Informations de facturation">
          <FieldRow label={avoir ? "N° d'avoir" : "N° de facture"} value={data.numero} required />
          <FieldRow label="Date d'émission" value={data.dateEmission} required />
          {avoir ? (
            <FieldRow
              label="Facture rectifiée"
              value={`N° ${avoir.factureInitiale}${avoir.dateFactureInitiale ? ` du ${avoir.dateFactureInitiale}` : ""}`}
              required
            />
          ) : null}
          {data.datePrestation && !avoir ? (
            <FieldRow label="Date de la prestation" value={data.datePrestation} required />
          ) : null}
          <FieldRow label="Période des prestations" value={data.periodeLabel} required />
          {avoir ? (
            <FieldRow label="Imputation" value={avoir.imputation} required />
          ) : (
            <FieldRow label="Date d'échéance" value={data.dateEcheance} required />
          )}
        </DocSection>

        {/*
          🔴 LE VENDEUR EST LE FORMATEUR. Toutes ses lignes sont `required` :
          ce sont les mentions obligatoires de SA facture (art. R123-238 C. com.,
          242 nonies A ann. II CGI), et une mention absente d'une facture n'est
          pas une donnée manquante, c'est une IRRÉGULARITÉ. Affichée
          « Non renseigné », elle se corrige avant l'envoi ; omise, personne ne
          la voit — la doctrine de `documents/conformite.ts`, appliquée ici à
          l'identité d'un tiers.
        */}
        <DocSection title="Fournisseur (vendeur)">
          <FieldRow label="Nom" value={sousTraitant.nom} required />
          <FieldRow
            label="Adresse professionnelle"
            value={sousTraitant.adresseProfessionnelle}
            required
          />
          <FieldRow
            label={data.libelleIdentifiantFournisseur ?? "SIRET"}
            value={sousTraitant.siret}
            required
          />
          {/*
            ⚠️ Le n° de TVA n'est exigé QUE de l'assujetti. Le réclamer en
            franchise 293 B ou en exonération formation afficherait
            « Non renseigné » sur une facture parfaitement régulière — une fausse
            alerte sur une pièce comptable, ce qui apprend à ignorer les vraies.
          */}
          {data.regimeHonoraires === "assujetti_20" ? (
            <FieldRow
              label="N° TVA intracommunautaire"
              value={sousTraitant.numeroTvaIntracom ?? ""}
              required
            />
          ) : null}
          {sousTraitant.email ? <FieldRow label="Email" value={sousTraitant.email} /> : null}
        </DocSection>

        <DocSection title="Client (acheteur)">
          <FieldRow label="Raison sociale" value={identite.raisonSociale} required />
          <FieldRow label="Adresse" value={identite.adresseSiege} required />
          <FieldRow label="SIRET" value={identite.siret} required />
          {identite.tvaIntracom ? (
            <FieldRow label="N° TVA intracommunautaire" value={identite.tvaIntracom} />
          ) : null}
        </DocSection>

        <DocSection title={avoir ? "Détail de l'avoir" : "Détail des honoraires"}>
          <DataTable
            columns={[
              { key: "designation", header: "Désignation", flex: 4 },
              { key: "total", header: "Montant HT", flex: 1.6, align: "right" },
            ]}
            rows={lignes.map((l) => ({
              designation: l.designation,
              total: formatEurosFromCents(l.prixUnitaireHtCents),
            }))}
          />
        </DocSection>

        <CarteTotaux lignes={lignesTotaux} />

        <LegalCallout
          variant="legal"
          title={avoir ? "Mentions légales" : "Conditions de règlement et mentions légales"}
        >
          {mentionRegimeTva ? <Text style={styles.legalLine}>{mentionRegimeTva}</Text> : null}
          {/*
            ⚠️ Ces trois mentions visent l'ACHETEUR — c'est-à-dire nous. Elles
            restent obligatoires (art. L.441-9, L.441-10, D.441-5 C. com.) et
            elles disent ce que NOTRE retard coûterait. Les omettre parce
            qu'elles nous sont défavorables aurait été un choix intéressé, et
            aurait rendu la pièce non conforme.
          */}
          {avoir ? (
            <Text style={styles.legalLine}>
              {`Le présent avoir ne donne lieu à aucun paiement : son montant est déduit du virement de l'autofacture qui l'accompagne (${avoir.imputation.replace(/^déduit du virement de l'autofacture /, "")}).`}
            </Text>
          ) : (
            <>
              <Text style={styles.legalLine}>{LEGAL_MENTIONS.facturePenalitesRetard}</Text>
              <Text style={styles.legalLine}>{LEGAL_MENTIONS.factureIndemniteRecouvrement}</Text>
              <Text style={styles.legalLine}>{LEGAL_MENTIONS.factureEscompte}</Text>
            </>
          )}
        </LegalCallout>
      </QualiopiPage>
    </Document>
  );
}
