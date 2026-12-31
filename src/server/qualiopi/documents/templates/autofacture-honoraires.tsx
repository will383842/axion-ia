/**
 * Qualiopi — Facture d'honoraires établie par MANDAT (autofacturation).
 *
 * 🔴 CE GABARIT N'EST PAS UNE VARIANTE DE `facture.tsx`, ET LE CONFONDRE COÛTE.
 *
 * Sur une facture de formation, le vendeur est l'organisme. Ici le vendeur est
 * le FORMATEUR : nous établissons SA facture, en son nom et pour son compte,
 * sous mandat. L'acheteur, c'est nous. Réutiliser l'autre gabarit aurait imprimé
 * notre SIRET et notre numéro de TVA à la place des siens — une pièce impeccable
 * et irrégulière, dont la TVA n'aurait pas été déductible.
 *
 * ── Les quatre éléments de régularité, et où ils sont dans la pièce ─────────
 *
 *   1. mandat écrit et PRÉALABLE → vérifié en amont
 *      (`verifierEligibiliteAutofacture`), rappelé dans l'encart de mandat ;
 *   2. mention « Autofacturation » → titre du document ET encart, la constante
 *      `MENTION_AUTOFACTURATION` étant la source des deux ;
 *   3. émission au nom et pour le compte du sous-traitant → encart de mandat +
 *      section « Fournisseur », qui porte SON identité fiscale complète ;
 *   4. droit de contestation → encart, avec la date limite CALCULÉE, jamais un
 *      « sous huitaine » que le lecteur devrait convertir lui-même.
 *
 * ── Qui est en tête, qui est au pied ────────────────────────────────────────
 *
 * Le bandeau porte le NOM et les coordonnées du fournisseur : c'est lui qui émet la facture
 * (REFONTE-505). Notre logo n'apparaît qu'en petit, à côté de la mention de mandat. Le PIED reste
 * celui de l'organisme : y mettre une identité de synthèse du fournisseur ferait affirmer, à son
 * sujet, « Déclaration d'activité non encore enregistrée ». Son identité complète est dans le corps,
 * en `required`, là où un manque se voit.
 *
 * ── Les mentions de retard sont contre NOUS ─────────────────────────────────
 *
 * ⚠️ Elles ne changent pas de texte, elles changent de sens : sur cette pièce,
 * le débiteur est l'organisme. Les imprimer n'est pas une formalité recopiée,
 * c'est écrire noir sur blanc ce que notre propre retard coûterait. Les omettre
 * « parce qu'elles nous visent » aurait rendu la facture non conforme à
 * l'art. L.441-9 — et aurait été un choix intéressé.
 *
 * ── Dessin (REFONTE-484, 30/12/2026) ────────────────────────────────────────
 *
 * Charte v3, comme le devis et la facture. Seul le DESSIN a changé : mêmes textes, montants, TVA,
 * mentions et numéros. La page (`charte/v3/autofacture.tsx`) n'imprime pas le slogan, qui parlerait à
 * la place du vendeur. Pas de version archivée : une pièce dont le fichier est absent du stockage
 * (avoir repris par `regenererAvoirsSansPiece`, `apporteurs-reseau/manquement.ts`) est redessinée avec
 * le gabarit en vigueur.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document, View, Text, StyleSheet } from "@react-pdf/renderer";

import { formatEurosFromCents } from "@/server/qualiopi/documents/base-layout";
import {
  Carte,
  Cartouches,
  CHARTE3_COULEURS as C,
  mm,
  Tableau,
  TitreSection,
  Totaux,
  type LigneTotal,
} from "@/server/qualiopi/documents/charte/v3";
import {
  LigneChamp,
  MentionMandataire,
  ouNonRenseigne,
  PageAutofacture,
  stylesAutofacture,
} from "@/server/qualiopi/documents/charte/v3/autofacture";
import { composerPiece } from "./v2027/composition-pieces";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { LEGAL_MENTIONS } from "@/server/qualiopi/legal/legal-mentions";
import { computeTotauxFacture, mentionTva, TAUX_TVA_STANDARD } from "@/server/qualiopi/legal/tva";
import {
  lignesFacture,
  mentionsAutofacture,
  regimeFactureDepuisHonoraires,
  type IdentiteSousTraitant,
  type LigneHonoraires,
} from "@/server/qualiopi/remuneration/autofacture-pieces";
import { DELAI_CONTESTATION_JOURS } from "@/server/qualiopi/remuneration/autofacturation";
import type { TvaRegimeHonoraires } from "@/server/qualiopi/remuneration/calcul";

const styles = StyleSheet.create({
  rangee: { flexDirection: "row" },
  separateur: { width: mm(3.5) },
  colonne: { flex: 1 },
  mention: { fontSize: 8.5, color: C.texte, lineHeight: 1.22, marginBottom: 0.8 },
});

/**
 * Totaux et mentions forment un bloc : les mentions ne partent jamais seules en page 2. Moins de lignes
 * que ceci : titre, tableau, totaux et mentions restent ensemble. À partir de là, le tableau peut se
 * couper, et le bloc garde les dernières lignes avec lui.
 */
const LIGNES_SECABLES = 3;

export interface AutofactureData {
  /** Numéro de la pièce, série `AXI-AUTOF` (jamais la série des ventes). */
  numero: string;
  dateEmission: string;
  dateEcheance: string;
  /** Date de la prestation (encaissement du client retenu), si elle diffère de la date d'émission. */
  datePrestation?: string;
  /** Date limite de contestation, déjà calculée (jamais « sous 8 jours » brut). */
  contestationAvant: string;
  /** Période des honoraires — la prestation que la facture rémunère. */
  periodeLabel: string;
  sousTraitant: IdentiteSousTraitant;
  /** L'acheteur : nous. */
  identite: OrganismeIdentite;
  lignes: readonly LigneHonoraires[];
  regimeHonoraires: TvaRegimeHonoraires;
  /** Délai de contestation en jours (défaut : celui des formateurs, 8 jours). */
  delaiContestationJours?: number;
  /** Libellé de l'identifiant du fournisseur (défaut « SIRET »). */
  libelleIdentifiantFournisseur?: string;
  /** Référence du mandat de facturation, citée dans l'encart (ex. annexe 2 du contrat). */
  mandatReference?: string;
  /**
   * Comment le mandat prend fin, tel que le dit le contrat (défaut : « révocable à tout moment »).
   * Réseau d'apporteurs : préavis de trente jours (annexe 2.5) — le PDF ne doit pas le contredire.
   */
  mandatFin?: string;
  /**
   * AVOIR d'autofacture (réseau d'apporteurs, art. 4.5) : même série de numéros, montants
   * positifs, renvoi à la facture rectifiée. Sans échéance ni mentions de retard : un avoir
   * ne se paie pas, il vient en déduction (`imputation`).
   */
  avoir?: { factureInitiale: string; dateFactureInitiale: string | null; imputation: string };
  /**
   * `"apporteur"` : présentation propre au réseau d'apporteurs. Absent = rendu des formateurs,
   * inchangé. En franchise 293 B, la pièce n'imprime alors ni « TVA (0 %) » ni « Total TTC » (il n'y
   * a pas de TVA, donc pas de TTC) et dit « L'apporteur » là où le gabarit dit « Le sous-traitant ».
   */
  presentation?: "apporteur";
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
}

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
  const eyebrow = avoir
    ? "Avoir établi par mandat de facturation"
    : "Facture établie par mandat de facturation";
  const docTitle = avoir ? `Avoir — ${mentions.titre}` : mentions.titre;
  const secable = lignes.length >= LIGNES_SECABLES;

  // Totaux : UNE liste, la dernière ligne est posée en grand. Aucun calcul ici.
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

  const mentionsLegales = (
    <Carte
      titre={avoir ? "Mentions légales" : "Conditions de règlement et mentions légales"}
      teinte="peche"
      insecable
      serre
    >
      <View>
        {mentionRegimeTva ? <Text style={styles.mention}>{mentionRegimeTva}</Text> : null}
        {/*
          ⚠️ Ces trois mentions visent l'ACHETEUR — c'est-à-dire nous. Elles
          restent obligatoires (art. L.441-9, L.441-10, D.441-5 C. com.) et
          elles disent ce que NOTRE retard coûterait. Les omettre parce
          qu'elles nous sont défavorables aurait été un choix intéressé, et
          aurait rendu la pièce non conforme.
        */}
        {avoir ? (
          <Text style={styles.mention}>
            {`Le présent avoir ne donne lieu à aucun paiement : son montant est déduit du virement de l'autofacture qui l'accompagne (${avoir.imputation.replace(/^déduit du virement de l'autofacture /, "")}).`}
          </Text>
        ) : (
          <>
            <Text style={styles.mention}>{LEGAL_MENTIONS.facturePenalitesRetard}</Text>
            <Text style={styles.mention}>{LEGAL_MENTIONS.factureIndemniteRecouvrement}</Text>
            <Text style={styles.mention}>{LEGAL_MENTIONS.factureEscompte}</Text>
          </>
        )}
      </View>
    </Carte>
  );

  // REFONTE-505 : en tête, l'émetteur de la facture (le fournisseur). Seulement des données que la
  // pièce affiche déjà ; une donnée vide est omise ici et dite « Non renseigné » dans sa carte.
  const emetteur = {
    nom: sousTraitant.nom,
    coordonnees: [
      sousTraitant.adresseProfessionnelle.replace(/\s*\n\s*/g, ", ").trim(),
      sousTraitant.siret.trim()
        ? `${data.libelleIdentifiantFournisseur ?? "SIRET"} ${sousTraitant.siret}`
        : "",
    ].filter((l) => l !== ""),
  };

  return composerPiece(
    <Document>
      <PageAutofacture
        bandeau={{
          // La mention d'autofacturation EST le titre ; « Avoir — » le précède sur un avoir.
          titre: avoir ? "Avoir —" : mentions.titre,
          mot: avoir ? mentions.titre : "",
          sousTitre: `${eyebrow} · N° ${data.numero}`,
          emetteur,
        }}
        reference={`${docTitle} · N° ${data.numero}`}
        docNumber={data.numero}
        identite={identite}
        {...(data.estCopie === true ? { estCopie: true } : {})}
        {...(data.estSpecimen ? { estSpecimen: true as const } : {})}
        {...(data.specimenMotif ? { specimenMotif: data.specimenMotif } : {})}
      >
        {/*
          L'encart de mandat vient EN PREMIER, avant même les identifiants. Un
          lecteur qui ne lirait que le haut de la page doit déjà savoir que cette
          pièce n'a pas été écrite par celui qui la facture.
        */}
        <Carte titre={mentions.titre} teinte="peche" insecable serre>
          <View>
            <MentionMandataire
              mention={
                avoir
                  ? mentions.pourLeCompte.replace(/^Facture établie/, "Avoir établi")
                  : mentions.pourLeCompte
              }
            />
            {data.mandatReference ? (
              <Text style={stylesAutofacture.encartTexte}>{data.mandatReference}</Text>
            ) : null}
            <Text style={stylesAutofacture.encartTexte}>
              {`${qualiteFournisseur} conserve la qualité de fournisseur et demeure seul redevable, le cas échéant, de la TVA mentionnée sur ${avoir ? "le présent avoir" : "la présente facture"}.`}
            </Text>
            <Text style={stylesAutofacture.encartTexte}>
              {`${piece} lui est ${avoir ? "transmis" : "transmise"} dès son émission. Il dispose de ${delaiJours} jours pour en contester le contenu, soit jusqu'au ${data.contestationAvant} inclus ; à défaut, ${avoir ? "il est réputé accepté" : "elle est réputée acceptée"}. ${data.mandatFin ?? "Le mandat de facturation est révocable à tout moment par écrit, sans effet rétroactif sur les factures déjà émises."} Catégorie de l'opération : prestation de services.`}
            </Text>
          </View>
        </Carte>

        <Cartouches
          items={[
            {
              libelle: avoir ? "N° d'avoir" : "N° de facture",
              valeur: ouNonRenseigne(data.numero),
            },
            { libelle: "Date d'émission", valeur: ouNonRenseigne(data.dateEmission) },
            // Un avoir ne se paie pas : pas d'échéance.
            ...(avoir
              ? []
              : [
                  {
                    libelle: "Date d'échéance",
                    valeur: ouNonRenseigne(data.dateEcheance),
                    fort: true,
                  },
                ]),
          ]}
        />

        <Carte titre="Informations de facturation" insecable serre>
          <View>
            {avoir ? (
              <LigneChamp
                label="Facture rectifiée"
                value={`N° ${avoir.factureInitiale}${avoir.dateFactureInitiale ? ` du ${avoir.dateFactureInitiale}` : ""}`}
                required
              />
            ) : null}
            {data.datePrestation && !avoir ? (
              <LigneChamp label="Date de la prestation" value={data.datePrestation} required />
            ) : null}
            <LigneChamp label="Période des prestations" value={data.periodeLabel} required />
            {avoir ? <LigneChamp label="Imputation" value={avoir.imputation} required /> : null}
          </View>
        </Carte>

        {/*
          🔴 LE VENDEUR EST LE FORMATEUR (ou l'apporteur), et sa carte vient EN PREMIER, à gauche.
          Toutes ses lignes sont `required` : ce sont les mentions obligatoires de SA facture
          (art. R123-238 C. com., 242 nonies A ann. II CGI), et une mention absente d'une facture
          n'est pas une donnée manquante, c'est une IRRÉGULARITÉ. Affichée « Non renseigné », elle
          se corrige avant l'envoi ; omise, personne ne la voit.
        */}
        <View style={styles.rangee}>
          <View style={styles.colonne}>
            <Carte titre="Fournisseur (vendeur)" insecable serre>
              <View>
                <LigneChamp label="Nom" value={sousTraitant.nom} required />
                <LigneChamp
                  label="Adresse professionnelle"
                  value={sousTraitant.adresseProfessionnelle}
                  required
                />
                <LigneChamp
                  label={data.libelleIdentifiantFournisseur ?? "SIRET"}
                  value={sousTraitant.siret}
                  required
                />
                {/*
                  ⚠️ Le n° de TVA n'est exigé QUE de l'assujetti. Le réclamer en franchise 293 B ou
                  en exonération formation afficherait « Non renseigné » sur une facture
                  parfaitement régulière — une fausse alerte, qui apprend à ignorer les vraies.
                */}
                {data.regimeHonoraires === "assujetti_20" ? (
                  <LigneChamp
                    label="N° TVA intracommunautaire"
                    value={sousTraitant.numeroTvaIntracom ?? ""}
                    required
                  />
                ) : null}
                {sousTraitant.email ? (
                  <LigneChamp label="Email" value={sousTraitant.email} />
                ) : null}
              </View>
            </Carte>
          </View>
          <View style={styles.separateur} />
          <View style={styles.colonne}>
            <Carte titre="Client (acheteur)" insecable serre>
              <View>
                <LigneChamp label="Raison sociale" value={identite.raisonSociale} required />
                <LigneChamp label="Adresse" value={identite.adresseSiege} required />
                <LigneChamp label="SIRET" value={identite.siret} required />
                {identite.tvaIntracom ? (
                  <LigneChamp label="N° TVA intracommunautaire" value={identite.tvaIntracom} />
                ) : null}
              </View>
            </Carte>
          </View>
        </View>

        {/*
          Recette lot 2, D5 : le titre et l'en-tête du tableau ne restent jamais seuls en bas de page.
          Tableau court : titre, tableau, totaux et mentions ensemble. Sinon il peut se couper, la
          tête est répétée, les totaux et les mentions gardent avec eux les dernières lignes : deux, ou
          une seule si elles sont très hautes (`finDeTableau`).
        */}
        <View minPresenceAhead={90} />
        <View wrap={secable}>
          {avoir ? (
            <TitreSection debut="Détail de" mot="l'avoir" />
          ) : (
            <TitreSection debut="Détail des" mot="honoraires" />
          )}
          <Tableau
            columns={[
              { key: "designation", header: "Désignation", flex: 4 },
              { key: "total", header: "Montant HT", flex: 1.6, align: "right" },
            ]}
            rows={lignes.map((l) => ({
              designation: l.designation,
              total: formatEurosFromCents(l.prixUnitaireHtCents),
            }))}
            suite={
              <View>
                <Totaux lignes={lignesTotaux} />
                {mentionsLegales}
              </View>
            }
          />
        </View>
      </PageAutofacture>
    </Document>,
  );
}
