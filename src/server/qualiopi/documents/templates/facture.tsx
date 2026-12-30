/**
 * Qualiopi — Facture de prestation de formation professionnelle (et AVOIR : même gabarit,
 * `estAvoir`) — version 5, charte v3 (`charte/v3`, REFONTE-481).
 *
 * Conformité mentions obligatoires :
 *   - Identité + adresse du siège du vendeur (carte et pied de chaque page).
 *   - SIRET / NDA / Qualiopi (carte « Informations de facturation », « Non renseigné » si vide).
 *   - Date d'émission, date d'échéance, date de réalisation de la prestation (art. 242 nonies A CGI).
 *   - TVA : mention DÉRIVÉE du régime configuré (`regime_tva`), jamais figée.
 *   - Pénalités de retard (art. L.441-10), indemnité forfaitaire 40 € (art. D.441-5), absence
 *     d'escompte (art. L.441-9) — C. commerce, B2B.
 *
 * 🔑 v5 (30/12/2026) : seul le DESSIN change. Mêmes montants, TVA, mentions et intitulés que la v4,
 * archivée dans `archives/facture.v4.tsx` (`__tests__/facture-v4-reproductible.spec.tsx`).
 * L'historique de conformité F25 / F26 / D9-3-02 est dans `archives/facture.v1.tsx`.
 *
 * Montants en centimes d'euro pour éviter les erreurs d'arrondi flottant.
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
  finDeTableau,
  HAUTEUR_BLOC_MAX,
  lignesImprimees,
  mm,
  nomBandeau,
  PagePiece,
  Tableau,
  TitreSection,
  Totaux,
  type LigneTotal,
} from "@/server/qualiopi/documents/charte/v3";
import { composerPiece } from "./v2027/composition-pieces";
import { LEGAL_MENTIONS } from "@/server/qualiopi/legal/legal-mentions";
import {
  computeTotauxFacture,
  htLigneCents,
  mentionTva,
  TAUX_TVA_STANDARD,
} from "@/server/qualiopi/legal/tva";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import type { RegimeTva } from "@/server/qualiopi/legal/tva";

export interface LigneFacture {
  designation: string;
  quantite: number;
  prixUnitaireHtCents: number;
  /**
   * Taux de TVA de la ligne (%). Override pour les factures MIXTES (ex. ligne
   * de conseil/audit à 20 % sur une facture sinon exonérée). Sinon, le taux est
   * dérivé du régime de TVA de la facture.
   */
  tauxTvaPercent?: number;
}

export interface ClientFacture {
  /**
   * Le destinataire est-il une PERSONNE PHYSIQUE (particulier, ou beneficiaire
   * facture de son reste a charge) ?
   *
   * 🔴 Ce champ manquait, et c'est tout ce qui manquait : les trois mentions du
   * Code de commerce ENTRE PROFESSIONNELS partaient a un particulier. Il est
   * derive au serveur par `destinataireEstPersonnePhysique()` — jamais decide
   * ici : un gabarit qui interrogerait la base rendrait deux pieces
   * differentes pour la meme facture selon l'endroit d'ou on la regenere.
   *
   * Absent = professionnel, qui est le refus PRUDENT.
   */
  estPersonnePhysique?: boolean;
  raisonSociale: string;
  siret?: string;
  adresse?: string;
  email?: string;
  /** N° TVA intracommunautaire du client (B2B intra-UE). Optionnel. */
  numeroTvaIntracom?: string;
}

export interface SubrogationOpco {
  nomOpco: string;
  numeroDossier: string;
}

export interface RibFacture {
  iban: string;
  bic: string;
  titulaire: string;
  banque?: string;
}

export interface FactureData {
  numero: string;
  dateEmission: string;
  dateEcheance: string;
  /**
   * Date (ou période) de réalisation de la prestation — obligatoire si
   * différente de la date d'émission (art. 242 nonies A CGI). Ex.
   * « du 01/06/2026 au 02/06/2026 ». Optionnel (défaut : date d'émission).
   */
  periodePrestation?: string;
  identite: OrganismeIdentite;
  client: ClientFacture;
  lignes: LigneFacture[];
  /** Référence client / n° de bon de commande (exigé ETI/grands comptes/OPCO). */
  refClient?: string;
  /**
   * Régime de TVA appliqué (assujetti 20 % / exonération 261-4-4° / franchise
   * 293 B). Capturé depuis la config au moment de l'émission (instantané).
   */
  regimeTva: RegimeTva;
  /** Taux standard appliqué en régime assujetti (%). Défaut 20. */
  tauxTvaStandardPercent?: number;
  subrogationOpco?: SubrogationOpco;
  rib?: RibFacture;
  estCopie?: boolean;
  /** Injecte par `generateDocument` quand l'identite de l'OF est incomplete. */
  estSpecimen?: boolean;
  specimenMotif?: string;
  /** Avoir (facture rectificative, montants négatifs) — change le titre du document. */
  estAvoir?: boolean;
  /** Numéro de la facture d'origine rectifiée (obligatoire sur un avoir). */
  avoirSurNumero?: string;
  /** Motif de la rectification (affiché sur l'avoir). */
  motifAvoir?: string;
}

const styles = StyleSheet.create({
  rangee: { flexDirection: "row" },
  separateur: { width: mm(3.5) },
  colonne: { flex: 1 },
  colonneMentions: { flex: 1.35 },
  // La carte de facturation porte libellés ET valeurs côte à côte : plus large que la carte client.
  colonneFacturation: { flex: 1.3 },
  ligne: { fontSize: 9.5, color: C.texte, marginBottom: 1.2 },
  ligneLibelle: { fontSize: 9, fontWeight: 700, color: C.doux },
  ligneManque: { fontWeight: 800, color: C.brique },
  mention: { fontSize: 8.5, color: C.texte, lineHeight: 1.45, marginBottom: 3 },
  texte: { fontSize: 9, color: C.texte, lineHeight: 1.45 },
  noteRib: { fontSize: 8.5, color: C.texte, marginTop: 3, lineHeight: 1.4 },
});

const FORMAT_TAUX_FR = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
/** Taux affiché à la française : « 5,5 », « 20 », « 2,1 » (le « % » est ajouté par l'appelant). */
const pct = (n: number): string => FORMAT_TAUX_FR.format(n);

/** Ligne « libellé : valeur » ; obligatoire et vide : « Non renseigné », jamais masquée. */
function Ligne({
  label,
  value,
  required = false,
  dessous = false,
}: {
  label: string;
  value: string;
  required?: boolean;
  /** Valeur longue d'un seul tenant (IBAN) : sous le libellé, pour ne pas être coupée. */
  dessous?: boolean;
}): React.ReactElement {
  const manque = !value || !value.trim() || value.trim() === "—";
  return (
    <Text style={styles.ligne}>
      <Text style={styles.ligneLibelle}>{dessous ? `${label} :\n` : `${label} : `}</Text>
      {manque && required ? <Text style={styles.ligneManque}>Non renseigné</Text> : value}
    </Text>
  );
}

/**
 * Jusqu'à ce nombre de lignes IMPRIMÉES, le titre, le tableau et les totaux restent ensemble sur une
 * page. Au-delà, le tableau se coupe (les totaux gardent les deux dernières lignes avec eux) : tout
 * repousser laisserait la page 1 vide.
 */
const LIGNES_BLOC_INSECABLE = 6;
/** Hauteur (pt) prudente du bas (subrogation, coordonnées bancaires, mentions). */
const HAUTEUR_BAS = 260;

// ============================================================
// Composant principal
// ============================================================

export function FacturePdf({ data }: { data: FactureData }): React.ReactElement {
  const { identite } = data;
  const estAvoir = data.estAvoir === true;
  const nomOrganisme = identite.raisonSociale || "AXION IA SAS";

  const tauxStandard = data.tauxTvaStandardPercent ?? TAUX_TVA_STANDARD;
  const totaux = computeTotauxFacture(data.lignes, data.regimeTva, tauxStandard);
  const tauxLigne = (ligne: LigneFacture): number =>
    typeof ligne.tauxTvaPercent === "number"
      ? ligne.tauxTvaPercent
      : data.regimeTva === "assujetti"
        ? tauxStandard
        : 0;
  const mentionRegimeTva = mentionTva(data.regimeTva);
  const totalLignesImprimees = data.lignes.reduce((n, l) => n + lignesImprimees(l.designation), 0);
  // Un particulier sous régime assujetti n'a ni mention de TVA ni mentions entre professionnels :
  // pas de carte au titre seul.
  const aMentions = Boolean(mentionRegimeTva) || data.client.estPersonnePhysique !== true;

  // 🔑 Totaux : UNE seule liste, construite UNE fois. Le Total TTC mis en grand par
  // `CarteTotaux` est la dernière ligne de cette liste — la même valeur, jamais un second calcul.
  const lignesTotaux: LigneTotal[] = [
    { libelle: "Total HT", montant: formatEurosFromCents(totaux.totalHtCents) },
    ...totaux.ventilation.map((v) => ({
      libelle:
        totaux.ventilation.length > 1
          ? `TVA ${pct(v.tauxPercent)} % (base ${formatEurosFromCents(v.baseHtCents)})`
          : `TVA (${pct(v.tauxPercent)} %)`,
      montant: formatEurosFromCents(v.montantTvaCents),
    })),
    { libelle: "Total TTC", montant: formatEurosFromCents(totaux.totalTtcCents) },
  ];

  const nature = estAvoir ? "Avoir" : "Facture";

  // Règlement et mentions : après le tableau ; sur un tableau long, ils restent avec les totaux
  // (jamais seuls sur une page).
  const bas = (
    <View>
      {/* Subrogation OPCO */}
      {data.subrogationOpco ? (
        <Carte titre="Subrogation de paiement OPCO" insecable>
          <Text style={styles.texte}>
            {`Facture libellée à l'OPCO ${data.subrogationOpco.nomOpco} dans le cadre de la subrogation de paiement — N° dossier : ${data.subrogationOpco.numeroDossier}.`}
          </Text>
        </Carte>
      ) : null}

      {/* Règlement (RIB) et conditions de règlement, côte à côte */}
      {data.rib || aMentions ? (
        <View style={styles.rangee} wrap={false}>
          {data.rib ? (
            <>
              <View style={styles.colonne}>
                <Carte titre="Coordonnées bancaires" teinte="anis">
                  <View>
                    <Ligne label="Titulaire" value={data.rib.titulaire} />
                    {data.rib.banque ? <Ligne label="Banque" value={data.rib.banque} /> : null}
                    <Ligne label="IBAN" value={data.rib.iban} dessous />
                    <Ligne label="BIC" value={data.rib.bic} />
                    {/* 🔴 La consigne de RÉFÉRENCE, sans laquelle tout rapprochement est une
                          devinette : rendue DANS le bloc RIB. */}
                    <Text style={styles.noteRib}>
                      {/* Espaces insécables : le guillemet ne reste pas seul en fin de ligne. */}
                      {`Merci de rappeler la référence «\u00a0${data.numero}\u00a0» dans le libellé de votre virement.`}
                    </Text>
                  </View>
                </Carte>
              </View>
              {aMentions ? <View style={styles.separateur} /> : null}
            </>
          ) : null}
          {aMentions ? (
            <View style={styles.colonneMentions}>
              <Carte titre="Conditions de règlement et mentions légales" teinte="peche">
                <View>
                  {/* Mention de TVA selon le régime (261-4-4° ou 293 B). En régime assujetti : pas de
                        mention d'exonération, la TVA figure dans les totaux. */}
                  {mentionRegimeTva ? <Text style={styles.mention}>{mentionRegimeTva}</Text> : null}
                  {/* 🔴 Les trois mentions ci-dessous relèvent du Code de commerce ENTRE
                        PROFESSIONNELS (L.441-10, D.441-5, L.441-9) : pour un particulier elles sont
                        OMISES, pas remplacées. */}
                  {data.client.estPersonnePhysique === true ? null : (
                    <>
                      <Text style={styles.mention}>{LEGAL_MENTIONS.facturePenalitesRetard}</Text>
                      <Text style={styles.mention}>
                        {LEGAL_MENTIONS.factureIndemniteRecouvrement}
                      </Text>
                      <Text style={styles.mention}>{LEGAL_MENTIONS.factureEscompte}</Text>
                    </>
                  )}
                </View>
              </Carte>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
  const longue = totalLignesImprimees > LIGNES_BLOC_INSECABLE;
  // Le bas accompagne les totaux d'un long tableau, sauf si le bloc ainsi formé dépassait la page.
  const basAvecTotaux =
    longue &&
    finDeTableau(data.lignes.map((l) => l.designation)).hauteur + HAUTEUR_BAS <= HAUTEUR_BLOC_MAX;

  return composerPiece(
    <Document>
      <PagePiece
        bandeau={{
          titre: "Votre",
          mot: estAvoir ? "avoir" : "facture",
          sousTitre: `Pour ${nomBandeau(data.client.raisonSociale)} · ${nature} N° ${data.numero}`,
        }}
        reference={`${nature} N° ${data.numero}`}
        docNumber={data.numero}
        identite={identite}
        nomOrganisme={nomOrganisme}
        {...(data.estCopie === true ? { estCopie: true } : {})}
        {...(data.estSpecimen ? { estSpecimen: true as const } : {})}
        {...(data.specimenMotif ? { specimenMotif: data.specimenMotif } : {})}
      >
        <Cartouches
          items={[
            { libelle: estAvoir ? "N° d'avoir" : "N° de facture", valeur: data.numero },
            { libelle: "Date d'émission", valeur: data.dateEmission },
            { libelle: "Date d'échéance", valeur: data.dateEcheance, fort: true },
          ]}
        />

        {/* Deux cartes côte à côte : identifiants de facturation et client */}
        <View style={styles.rangee}>
          <View style={styles.colonneFacturation}>
            {/* Identifiants de facturation — SIRET/NDA en `required` (jamais masqués) */}
            <Carte titre="Informations de facturation">
              <View>
                {estAvoir && data.avoirSurNumero !== undefined && (
                  <Ligne label="Avoir sur facture" value={data.avoirSurNumero} required />
                )}
                {estAvoir && data.motifAvoir !== undefined && (
                  <Ligne label="Motif de la rectification" value={data.motifAvoir} />
                )}
                {data.refClient !== undefined && data.refClient !== "" && (
                  <Ligne label="Référence client / commande" value={data.refClient} />
                )}
                <Ligne
                  label="Date de réalisation de la prestation"
                  value={data.periodePrestation ?? data.dateEmission}
                />
                <Ligne label={`SIRET d'${nomOrganisme}`} value={identite.siret} required />
                <Ligne label="Catégorie de l'opération" value="prestation de services" />
                {/* F26 / D9-3-02 : forme juridique, capital, RCS, TVA intracom — `required`, jamais
                masqués (une mention absente est une irrégularité, pas une donnée perdue). La TVA
                intracommunautaire n'est exigée qu'en régime assujetti. Historique complet :
                `archives/facture.v1.tsx`. */}
                <Ligne label="Forme juridique" value={identite.formeJuridique ?? ""} required />
                <Ligne label="Capital social" value={identite.capitalSocial ?? ""} required />
                <Ligne
                  label="RCS"
                  value={
                    identite.rcsVille
                      ? identite.siren
                        ? `${identite.rcsVille} ${identite.siren}`
                        : identite.rcsVille
                      : ""
                  }
                  required
                />
                {data.regimeTva === "assujetti" ? (
                  <Ligne
                    label="N° TVA intracommunautaire"
                    value={identite.tvaIntracom ?? ""}
                    required
                  />
                ) : null}
                {typeof identite.nda === "string" && identite.nda.trim() !== "" ? (
                  <Ligne label="N° déclaration activité (NDA)" value={identite.nda.trim()} />
                ) : null}
                {identite.qualiopi ? (
                  <Ligne label="Certification Qualiopi" value={identite.qualiopi} />
                ) : null}
              </View>
            </Carte>
          </View>
          <View style={styles.separateur} />
          <View style={styles.colonne}>
            {/* Client — l'adresse est `required` (art. L.441-9 C. com.) : « Non renseigné » plutôt
            qu'une ligne masquée. Le SIRET de l'acheteur reste conditionnel. */}
            <Carte titre="Client" insecable>
              <View>
                <Ligne
                  label={
                    data.client.estPersonnePhysique === true ? "Nom et prénom" : "Raison sociale"
                  }
                  value={data.client.raisonSociale}
                  required
                />
                {data.client.siret ? <Ligne label="SIRET" value={data.client.siret} /> : null}
                <Ligne label="Adresse" value={data.client.adresse ?? ""} required />
                {data.client.numeroTvaIntracom ? (
                  <Ligne label="N° TVA intracommunautaire" value={data.client.numeroTvaIntracom} />
                ) : null}
                {data.client.email ? <Ligne label="Email" value={data.client.email} /> : null}
              </View>
            </Carte>
          </View>
        </View>

        {/* Détail des prestations et totaux — les totaux ne se séparent pas de leur titre */}
        <View wrap={longue}>
          <TitreSection debut="Détail des" mot="prestations" />
          <Tableau
            columns={[
              { key: "designation", header: "Désignation", flex: 5.2 },
              { key: "qte", header: "Qté", flex: 0.8, align: "right" },
              { key: "pu", header: "P.U. HT", flex: 1.4, align: "right" },
              { key: "tva", header: "TVA", flex: 0.8, align: "right" },
              { key: "total", header: "Total HT", flex: 1.6, align: "right" },
            ]}
            rows={data.lignes.map((ligne) => ({
              designation: ligne.designation,
              qte: String(ligne.quantite),
              pu: formatEurosFromCents(ligne.prixUnitaireHtCents),
              tva: `${pct(tauxLigne(ligne))} %`,
              total: formatEurosFromCents(htLigneCents(ligne)),
            }))}
            // Totaux — ventilation TVA par taux (régime de TVA appliqué). Jamais séparés du tableau.
            suite={
              <View>
                <Totaux lignes={lignesTotaux} />
                {basAvecTotaux ? bas : null}
              </View>
            }
          />
        </View>

        {basAvecTotaux ? null : bas}
      </PagePiece>
    </Document>,
  );
}
