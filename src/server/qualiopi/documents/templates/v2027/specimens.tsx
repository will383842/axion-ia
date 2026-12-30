/**
 * Spécimens de la charte v2 servis par `/api/admin/refonte-pdf/<piece>` (admin seulement).
 *
 * Une pièce = une entrée de `SPECIMENS_V2027`, rendue avec des données FICTIVES. Au socle (P0), seul
 * `chassis` existe : il montre tous les composants de `charte/v2`. Chaque lot P1 à P6c ajoute UNE ligne
 * (sa pièce, rendue avec ses données de test). Les textes légaux sont LUS dans `legal-mentions.ts`,
 * jamais réécrits ; aucun montant réel n'est posé.
 */

import React from "react";
import { Document, View } from "@react-pdf/renderer";
import type { DocumentProps } from "@react-pdf/renderer";
import {
  Accent,
  BlocSignature,
  BlocSombre,
  Carte,
  CarteTotaux,
  Chapo,
  Encadre,
  LigneChamp,
  ListePuces,
  PageCharte,
  PageCouverture,
  Pastille,
  SurTitre,
  Tableau,
  Titre,
  Tuile,
} from "@/server/qualiopi/documents/charte/v2";
import { DevisPdf } from "../devis";
import { SURTITRE_PIECES } from "./page-2027";
import { FacturePdf } from "../facture";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import {
  LEGAL_MENTIONS,
  NDA_NUMERO,
  formatMentionDeclarationActivite,
} from "@/server/qualiopi/legal/legal-mentions";

const IDENTITE_SPECIMEN: OrganismeIdentite = {
  raisonSociale: "AXION IA SAS",
  nda: NDA_NUMERO,
  qualiopi: "",
  siret: "12345678901234",
  adresseSiege: "Adresse du siège (donnée fictive)",
  adresseExercice: "Adresse du siège (donnée fictive)",
  email: "contact@axion-ia.com",
  telephone: "",
  site: "https://axion-ia.com",
};

const NUMERO = "SPECIMEN-0000";

function specimenChassis(): React.ReactElement<DocumentProps> {
  return (
    <Document title="Spécimen charte v2" author="Axion-IA.com">
      <PageCouverture
        docTitle="Charte PDF"
        docNumber={NUMERO}
        identite={IDENTITE_SPECIMEN}
        eyebrow={SURTITRE_PIECES}
        sousTitre="Spécimen du châssis : tous les composants, données fictives, sans valeur."
      />
      <PageCharte
        docTitle="Charte PDF"
        docNumber={NUMERO}
        identite={IDENTITE_SPECIMEN}
        eyebrow={SURTITRE_PIECES}
      >
        <SurTitre>Châssis charte v2</SurTitre>
        <Titre>
          Le châssis <Accent>commun</Accent>
        </Titre>
        <Chapo>A4, marges de 18 mm, corps de 10,5 pt, logo officiel en en-tête, pied paginé.</Chapo>
        <Titre niveau={2}>Champs et pastille</Titre>
        <Pastille>Spécimen</Pastille>
        <LigneChamp label="Organisme" value={IDENTITE_SPECIMEN.raisonSociale} />
        <LigneChamp label="Déclaration d'activité" value={IDENTITE_SPECIMEN.nda} />
        <LigneChamp label="Champ obligatoire vide" value="" required />
        <Titre niveau={2}>Encadrés</Titre>
        <Encadre titre="Encadré sable">{LEGAL_MENTIONS.convention}</Encadre>
        <Encadre titre="Encadré pêche" variante="peche">
          {formatMentionDeclarationActivite(IDENTITE_SPECIMEN.nda)}
        </Encadre>
        <Carte titre="Carte">Texte de carte, fond blanc, filet sable.</Carte>
        <View style={{ flexDirection: "row", marginBottom: 8 }}>
          <Tuile libelle="Libellé" valeur="Valeur" />
          <View style={{ width: 8 }} />
          <Tuile libelle="Libellé" valeur="Valeur" />
        </View>
        <BlocSombre titre="Bloc sombre" legende="Légende de 8 pt, jamais moins.">
          Texte clair sur mocha.
        </BlocSombre>
        <ListePuces items={["Première puce", "Deuxième puce"]} />
        <Titre niveau={2}>Tableau et total</Titre>
        <Tableau
          columns={[
            { key: "designation", header: "Désignation", flex: 4 },
            { key: "montant", header: "Montant", flex: 1, align: "right" },
          ]}
          rows={[
            { designation: "Ligne d'exemple", montant: "0,00 €" },
            { designation: "Autre ligne d'exemple", montant: "0,00 €" },
          ]}
        />
        <CarteTotaux
          lignes={[
            { libelle: "Total HT", montant: "0,00 €" },
            { libelle: "Total TTC", montant: "0,00 €" },
          ]}
        />
        <BlocSignature titre="Bon pour accord : date, nom, signature" />
      </PageCharte>
    </Document>
  );
}

/** P1 et P2 : données fictives, montants ronds sans rapport avec le catalogue. */
const LIGNES_SPECIMEN = [{ designation: "Ligne d'exemple", quantite: 1, prixUnitaireHtCents: 100 }];
const CLIENT_SPECIMEN = { raisonSociale: "Client fictif", adresse: "Adresse fictive" };

function specimenDevis(): React.ReactElement<DocumentProps> {
  return (
    <DevisPdf
      data={{
        numero: NUMERO,
        dateEmission: "01/01/2027",
        dateValidite: "31/01/2027",
        identite: IDENTITE_SPECIMEN,
        client: CLIENT_SPECIMEN,
        lignes: LIGNES_SPECIMEN,
        regimeTva: "assujetti",
      }}
    />
  );
}

function specimenFacture(): React.ReactElement<DocumentProps> {
  return (
    <FacturePdf
      data={{
        numero: NUMERO,
        dateEmission: "01/01/2027",
        dateEcheance: "31/01/2027",
        identite: IDENTITE_SPECIMEN,
        client: CLIENT_SPECIMEN,
        lignes: LIGNES_SPECIMEN,
        regimeTva: "assujetti",
      }}
    />
  );
}

export const SPECIMENS_V2027: Readonly<Record<string, () => React.ReactElement<DocumentProps>>> = {
  chassis: specimenChassis,
  devis: specimenDevis,
  facture: specimenFacture,
};

export function specimenConnu(piece: string): boolean {
  return Object.prototype.hasOwnProperty.call(SPECIMENS_V2027, piece);
}
