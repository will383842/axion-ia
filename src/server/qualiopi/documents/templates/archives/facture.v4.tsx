/**
 * Qualiopi — Facture de prestation de formation professionnelle (et AVOIR : même gabarit,
 * `estAvoir`) — version 4, charte v2 (`charte/v2`, refonte 2027).
 *
 * Conformité mentions obligatoires :
 *   - Identité + adresse du siège du vendeur (en-tête + pied via `PageCharte`).
 *   - SIRET / NDA / Qualiopi (carte « Informations de facturation », « Non renseigné » si vide).
 *   - Date d'émission, date d'échéance, date de réalisation de la prestation (art. 242 nonies A CGI).
 *   - TVA : mention DÉRIVÉE du régime configuré (`regime_tva`), jamais figée.
 *   - Pénalités de retard (art. L.441-10), indemnité forfaitaire 40 € (art. D.441-5), absence
 *     d'escompte (art. L.441-9) — C. commerce, B2B.
 *
 * 🔑 v4 (30/12/2026) : seule la CHARTE et la mise en page changent. Mêmes montants, TVA, mentions et
 * intitulés que la v3, archivée dans `archives/facture.v3.tsx` : une facture ou un avoir émis sous la
 * v3 se re-rend par l'archive (`__tests__/facture-v3-reproductible.spec.tsx`). L'historique de
 * conformité F25 / F26 / D9-3-02 est dans `archives/facture.v1.tsx`.
 *
 * Montants en centimes d'euro pour éviter les erreurs d'arrondi flottant.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document, View, Text, StyleSheet } from "@react-pdf/renderer";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { formatEurosFromCents } from "@/server/qualiopi/documents/base-layout";
import {
  Carte,
  CarteTotaux,
  CHARTE2_COULEURS as C,
  CHARTE2_ESPACES as E,
  CHARTE2_TYPO as T,
  EncadreDoux,
  LigneChamp,
  PageCharte,
  Tableau,
  Titre,
  Tuile,
  type LigneTotal,
} from "@/server/qualiopi/documents/charte/v2";
import { composerPiece } from "../v2027/composition-pieces";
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

const G = T.graisses;

// ============================================================
// Styles spécifiques — palette, espaces et typo : uniquement ceux de la charte
// ============================================================

const styles = StyleSheet.create({
  rangee: { flexDirection: "row", marginBottom: E.ecartBlocs },
  separateur: { width: 8 },
  colonne: { flex: 1 },
  // La carte de facturation porte libellés ET valeurs côte à côte : plus large que la carte client.
  colonneFacturation: { flex: 1.25 },
  ligne: {
    flexDirection: "row",
    paddingVertical: 2,
    marginBottom: 1,
    borderBottomWidth: 0.6,
    borderBottomColor: C.sableProfond,
  },
  ligneLibelle: {
    width: 112,
    paddingRight: 8,
    fontSize: T.libelle.taille,
    fontWeight: G.grasse,
    color: C.doux,
  },
  ligneValeur: { flex: 1, fontSize: T.courant.taille, fontWeight: G.moyenne, color: C.texte },
  ligneManque: { flex: 1, fontSize: T.courant.taille, fontWeight: G.grasse, color: C.brique },
  sectionTitre: {
    fontSize: T.titre2.taille,
    fontWeight: G.grasse,
    letterSpacing: T.titre2.interlettrage,
    color: C.texte,
    marginTop: 8,
    marginBottom: 6,
  },
  legalLine: {
    fontSize: T.libelle.taille,
    color: C.texte,
    lineHeight: T.corps.interligne,
    marginBottom: 4,
  },
  // Champ « libellé au-dessus, valeur dessous » : la valeur garde toute la largeur de la carte.
  champEmpile: {
    paddingVertical: 2,
    marginBottom: 1,
    borderBottomWidth: 0.6,
    borderBottomColor: C.sableProfond,
  },
  champEmpileLibelle: { fontSize: T.libelle.taille, fontWeight: G.grasse, color: C.doux },
  champEmpileValeur: { fontSize: T.courant.taille, fontWeight: G.moyenne, color: C.texte },
  champEmpileManque: { fontSize: T.courant.taille, fontWeight: G.grasse, color: C.brique },
  noteRib: {
    fontSize: T.libelle.taille,
    color: C.texte,
    marginTop: 4,
  },
});

const FORMAT_TAUX_FR = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
/** Taux affiché à la française : « 5,5 », « 20 », « 2,1 » (le « % » est ajouté par l'appelant). */
const pct = (n: number): string => FORMAT_TAUX_FR.format(n);

/**
 * Pour une valeur d'un seul tenant (e-mail, référence de commande) : la colonne de `LigneChamp` est
 * trop étroite pour elle, et un mot n'est plus coupé, il dépasserait de la carte.
 */
function ChampEmpile({
  label,
  value,
  required = false,
}: {
  label: string;
  value: string;
  required?: boolean;
}): React.ReactElement {
  const manque = !value || !value.trim() || value.trim() === "—";
  return (
    <View style={styles.champEmpile}>
      <Text style={styles.champEmpileLibelle}>{label}</Text>
      {manque && required ? (
        <Text style={styles.champEmpileManque}>Non renseigné</Text>
      ) : (
        <Text style={styles.champEmpileValeur}>{value}</Text>
      )}
    </View>
  );
}

/** Ligne libellé / valeur de la carte de facturation : même texte que `LigneChamp`, plus serrée. */
function LigneFacturation({
  label,
  value,
  required = false,
}: {
  label: string;
  value: string;
  required?: boolean;
}): React.ReactElement {
  const manque = !value || !value.trim() || value.trim() === "—";
  return (
    <View style={styles.ligne}>
      <Text style={styles.ligneLibelle}>{label}</Text>
      {manque && required ? (
        <Text style={styles.ligneManque}>Non renseigné</Text>
      ) : (
        <Text style={styles.ligneValeur}>{value}</Text>
      )}
    </View>
  );
}

/**
 * Jusqu'à ce nombre de lignes IMPRIMÉES, le titre, le tableau et les totaux restent ensemble sur une
 * page. Au-delà, le tableau se coupe (les totaux gardent les deux dernières lignes avec eux) : tout
 * repousser laisserait la page 1 vide.
 */
const LIGNES_BLOC_INSECABLE = 6;
const CARACTERES_PAR_LIGNE_DESIGNATION = 34;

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
  const lignesImprimees = data.lignes.reduce(
    (n, l) => n + Math.max(1, Math.ceil(l.designation.length / CARACTERES_PAR_LIGNE_DESIGNATION)),
    0,
  );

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

  return composerPiece(
    <Document>
      <PageCharte
        docTitle={estAvoir ? "Avoir" : "Facture"}
        docNumber={data.numero}
        // Une phrase par ligne : le bandeau ne tient pas tout sur une seule.
        eyebrow={SLOGAN_AXION_COURT.replace(". ", ".\n")}
        identite={identite}
        nomOrganisme={nomOrganisme}
        {...(data.estCopie === true ? { estCopie: true } : {})}
        {...(data.estSpecimen ? { estSpecimen: true as const } : {})}
        {...(data.specimenMotif ? { specimenMotif: data.specimenMotif } : {})}
      >
        <Titre>{estAvoir ? "Avoir" : "Facture"}</Titre>

        {/* Tuiles : numéro, dates d'émission et d'échéance (mêmes intitulés qu'en v1) */}
        <View style={styles.rangee}>
          <Tuile libelle={estAvoir ? "N° d'avoir" : "N° de facture"} valeur={data.numero} />
          <View style={styles.separateur} />
          <Tuile libelle="Date d'émission" valeur={data.dateEmission} />
          <View style={styles.separateur} />
          <Tuile libelle="Date d'échéance" valeur={data.dateEcheance} />
        </View>

        {/* Deux cartes côte à côte : identifiants de facturation et client */}
        <View style={styles.rangee}>
          <View style={styles.colonneFacturation}>
            {/* Identifiants de facturation — SIRET/NDA en `required` (jamais masqués) */}
            <Carte titre="Informations de facturation">
              <View>
                {estAvoir && data.avoirSurNumero !== undefined && (
                  <ChampEmpile label="Avoir sur facture" value={data.avoirSurNumero} required />
                )}
                {estAvoir && data.motifAvoir !== undefined && (
                  <LigneFacturation label="Motif de la rectification" value={data.motifAvoir} />
                )}
                {data.refClient !== undefined && data.refClient !== "" && (
                  <ChampEmpile label="Référence client / commande" value={data.refClient} />
                )}
                <LigneFacturation
                  label="Date de réalisation de la prestation"
                  value={data.periodePrestation ?? data.dateEmission}
                />
                <LigneFacturation
                  label={`SIRET d'${nomOrganisme}`}
                  value={identite.siret}
                  required
                />
                <LigneFacturation label="Catégorie de l'opération" value="prestation de services" />
                {/* F26 / D9-3-02 : forme juridique, capital, RCS, TVA intracom — `required`, jamais
                masqués (une mention absente est une irrégularité, pas une donnée perdue). La TVA
                intracommunautaire n'est exigée qu'en régime assujetti. Historique complet :
                `archives/facture.v1.tsx`. */}
                <LigneFacturation
                  label="Forme juridique"
                  value={identite.formeJuridique ?? ""}
                  required
                />
                <LigneFacturation
                  label="Capital social"
                  value={identite.capitalSocial ?? ""}
                  required
                />
                <LigneFacturation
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
                  <LigneFacturation
                    label="N° TVA intracommunautaire"
                    value={identite.tvaIntracom ?? ""}
                    required
                  />
                ) : null}
                {typeof identite.nda === "string" && identite.nda.trim() !== "" ? (
                  <LigneFacturation
                    label="N° déclaration activité (NDA)"
                    value={identite.nda.trim()}
                  />
                ) : null}
                {identite.qualiopi ? (
                  <LigneFacturation label="Certification Qualiopi" value={identite.qualiopi} />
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
                <ChampEmpile
                  label={
                    data.client.estPersonnePhysique === true ? "Nom et prénom" : "Raison sociale"
                  }
                  value={data.client.raisonSociale}
                  required
                />
                {data.client.siret ? <ChampEmpile label="SIRET" value={data.client.siret} /> : null}
                <ChampEmpile label="Adresse" value={data.client.adresse ?? ""} required />
                {data.client.numeroTvaIntracom ? (
                  <ChampEmpile
                    label="N° TVA intracommunautaire"
                    value={data.client.numeroTvaIntracom}
                  />
                ) : null}
                {data.client.email ? <ChampEmpile label="Email" value={data.client.email} /> : null}
              </View>
            </Carte>
          </View>
        </View>

        {/* Détail des prestations et totaux — les totaux ne se séparent pas de leur titre */}
        <View wrap={lignesImprimees > LIGNES_BLOC_INSECABLE}>
          <Text style={styles.sectionTitre} minPresenceAhead={60}>
            Détail des prestations
          </Text>
          <Tableau
            columns={[
              { key: "designation", header: "Désignation", flex: 3 },
              { key: "qte", header: "Qté", flex: 0.8, align: "right" },
              { key: "pu", header: "P.U. HT", flex: 1.4, align: "right" },
              { key: "tva", header: "TVA", flex: 0.8, align: "right" },
              { key: "total", header: "Total HT", flex: 1.4, align: "right" },
            ]}
            rows={data.lignes.map((ligne) => ({
              designation: ligne.designation,
              qte: String(ligne.quantite),
              pu: formatEurosFromCents(ligne.prixUnitaireHtCents),
              tva: `${pct(tauxLigne(ligne))} %`,
              total: formatEurosFromCents(htLigneCents(ligne)),
            }))}
            // Totaux — ventilation TVA par taux (régime de TVA appliqué). Jamais séparés du tableau.
            suite={<CarteTotaux lignes={lignesTotaux} />}
          />
        </View>

        {/* Subrogation OPCO */}
        {data.subrogationOpco ? (
          <EncadreDoux titre="Subrogation de paiement OPCO">
            <Text style={styles.legalLine}>
              {`Facture libellée à l'OPCO ${data.subrogationOpco.nomOpco} dans le cadre de la subrogation de paiement — N° dossier : ${data.subrogationOpco.numeroDossier}.`}
            </Text>
          </EncadreDoux>
        ) : null}

        {/* RIB */}
        {data.rib ? (
          <Carte titre="Coordonnées bancaires" insecable>
            <View>
              <LigneChamp label="Titulaire" value={data.rib.titulaire} />
              {data.rib.banque ? <LigneChamp label="Banque" value={data.rib.banque} /> : null}
              <LigneChamp label="IBAN" value={data.rib.iban} />
              <LigneChamp label="BIC" value={data.rib.bic} />
              {/* 🔴 La consigne de RÉFÉRENCE, sans laquelle tout rapprochement est une devinette :
                  rendue DANS le bloc RIB (sans coordonnées, la demande n'aurait aucun sens). */}
              <Text style={styles.noteRib}>
                {`Merci de rappeler la référence « ${data.numero} » dans le libellé de votre virement.`}
              </Text>
            </View>
          </Carte>
        ) : null}

        {/* Conditions de règlement + mentions légales obligatoires */}
        <EncadreDoux titre="Conditions de règlement et mentions légales">
          {/* Mention de TVA selon le régime (exonération 261-4-4° ou franchise 293 B). En régime
              assujetti : pas de mention d'exonération, la TVA figure dans les totaux. */}
          {mentionRegimeTva ? <Text style={styles.legalLine}>{mentionRegimeTva}</Text> : null}
          {/* 🔴 Les trois mentions ci-dessous relèvent du Code de commerce ENTRE PROFESSIONNELS
              (L.441-10, D.441-5, L.441-9) : pour un particulier elles sont OMISES, pas
              remplacées — on n'invente pas de texte consumériste ici. */}
          {data.client.estPersonnePhysique === true ? null : (
            <>
              <Text style={styles.legalLine}>{LEGAL_MENTIONS.facturePenalitesRetard}</Text>
              <Text style={styles.legalLine}>{LEGAL_MENTIONS.factureIndemniteRecouvrement}</Text>
              <Text style={styles.legalLine}>{LEGAL_MENTIONS.factureEscompte}</Text>
            </>
          )}
        </EncadreDoux>
      </PageCharte>
    </Document>,
  );
}
