/**
 * Qualiopi — Template PDF : Feuille d'émargement présentiel.
 *
 * Tableau participants : Nom-Prénom / Entreprise / Signature matin /
 * Signature après-midi / Paraphe formateur / Observations.
 * Mention de certification + signature formateur + visa responsable pédagogique.
 * Mention de conservation exprimée par critère (relation, puis délais légaux).
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document, View, StyleSheet } from "@react-pdf/renderer";
import { Text } from "../../charte/v2/texte";
import {
  QualiopiPage,
  pdfStyles,
  DocSection,
  FieldRow,
  NdaFieldRow,
  DataTable,
  SignatureZone,
} from "./cadre-v2";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { brandColor } from "@/server/qualiopi/brand/brand-tokens";
import type {
  EmargementParticipant,
  EmargementCase,
  EmargementJournee,
  EmargementData,
} from "../emargement";
export type { EmargementParticipant, EmargementCase, EmargementJournee, EmargementData };

// ============================================================
// Styles locaux
// ============================================================

const localStyles = StyleSheet.create({
  certificationText: {
    fontSize: 10,
    fontWeight: "bold",
    color: brandColor("mocha"),
    marginTop: 16,
    marginBottom: 8,
  },
});

// ============================================================
// Types
// ============================================================

// ============================================================
// Composant
// ============================================================

export function EmargementPdf({
  data,
  identite,
}: {
  data: EmargementData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  const lignesVides = data.lignesVides ?? 3;

  // Une SEULE demi-journée non contresignée suffit : le commentaire de
  // `contresignaturesManquantes` le dit déjà — « une journée à moitié
  // contresignée ne doit pas passer pour complète ».
  const feuilleIncomplete = data.journees.some((j) => j.contresignaturesManquantes.length > 0);

  return (
    <Document>
      <QualiopiPage
        docTitle="Feuille d'émargement — Présentiel"
        docNumber={data.numero}
        identite={identite}
        {...(data.estCopie !== undefined ? { estCopie: data.estCopie } : {})}
      >
        {/* Tirage à jour : la pièce DIT ce qu'elle est, avant tout le reste. */}
        {data.reimpression !== undefined && (
          <View style={pdfStyles.specimenBanner}>
            <Text style={pdfStyles.specimenBannerTitle}>
              TIRAGE À JOUR — ce document n&apos;est pas la pièce d&apos;origine
            </Text>
            <Text style={pdfStyles.specimenBannerText}>{data.reimpression}</Text>
          </View>
        )}

        {/* En-tête de session */}
        <DocSection title="Informations de la session">
          <FieldRow label="Formation" value={data.intituleFormation} />
          <FieldRow label="Session" value={data.numeroSession} />
          <FieldRow label="Lieu" value={data.lieu} />
          <NdaFieldRow label="NDA organisme" nda={data.nda || identite.nda} />
          {/* Ancrage : ce nombre, figé dans un document numéroté et archivé,
              rend détectable la suppression des dernières signatures — que le
              chaînage seul ne voit pas. */}
          <FieldRow
            label="Signatures enregistrées au tirage"
            value={String(data.totalSignatures)}
          />
        </DocSection>

        {/* Un tableau PAR JOURNÉE : une session de trois jours produit trois
            tableaux, chacun avec ses horaires réels et son formateur. */}
        {data.journees.map((journee, index) => (
          <DocSection
            key={`${journee.dateLisible}-${index}`}
            title={`${journee.dateLisible} — ${journee.horaires} (heure de Paris)`}
          >
            <FieldRow label="Formateur / Formatrice" value={journee.formateurNom} required />
            {journee.modules.length > 0 && (
              <FieldRow label="Modules couverts" value={journee.modules.join(" · ")} />
            )}
            <DataTable
              columns={[
                { key: "nom", header: "Nom — Prénom", flex: 2 },
                { key: "entreprise", header: "Entreprise", flex: 2 },
                ...journee.entetes.map((e, i) => ({
                  key: `case${i}`,
                  header: e,
                  flex: 2,
                })),
                { key: "ancrage", header: "Réf. signature", flex: 2 },
              ]}
              rows={journee.lignes.map((l) => {
                const ligne: Record<string, string> = {
                  nom: l.nom,
                  entreprise: l.entreprise,
                  ancrage: l.ancrage,
                };
                l.cases.forEach((c, i) => {
                  ligne[`case${i}`] = c;
                });
                return ligne;
              })}
              emptyRows={lignesVides}
              minRowHeight={32}
            />
            {/* Signature du formateur, exigée EN PLUS de celle des stagiaires
                (CAA Nantes 20/04/2021). Chaque demi-journée doit être
                contresignée : on liste celles qui le sont ET on signale
                nommément celles qui manquent — une journée à moitié contresignée
                reste INCOMPLÈTE (H2). */}
            {journee.contresignatures.map((c) => (
              <FieldRow key={c} label="Contresignature formateur" value={c} />
            ))}
            {journee.contresignaturesManquantes.length > 0 && (
              <FieldRow
                label="Contresignature formateur"
                value={`Non contresignée (${journee.contresignaturesManquantes.join(", ")}) — feuille incomplète.`}
                required
              />
            )}
          </DocSection>
        ))}

        {/* Certification des présences.

            🔴 2026-08-25, cahier D9-1 — cette phrase était imprimée
            INCONDITIONNELLEMENT, y compris sur une feuille où le bloc
            ci-dessus venait d'écrire « Non contresignée (…) — feuille
            incomplète ». La pièce se contredisait sur la même page : elle
            déclarait exact un relevé qu'elle qualifiait elle-même d'incomplet.

            La donnée était pourtant déjà là — `contresignaturesManquantes` est
            une propriété du gabarit, alimentée par `emargement-tirage.ts`. La
            phrase ne la consultait simplement pas.

            ⚠️ On ne RETIRE pas la certification : une feuille complète doit
            certifier, c'est ce qui lui donne sa valeur probante. On la remplace
            par un constat NOMMÉ — un blanc à cet endroit se confondrait avec un
            défaut d'impression.

            ⚠️ Et le constat ne commence PAS par « Je certifie … sous réserve » :
            un lecteur pressé retient la première proposition. Sur une feuille
            incomplète, l'organisme ne PEUT PAS certifier l'exactitude — le
            formateur n'a pas contresigné. On le dit dans cet ordre-là. */}
        <View>
          <Text style={localStyles.certificationText}>
            {feuilleIncomplete
              ? "FEUILLE INCOMPLÈTE — les demi-journées signalées ci-dessus n'ont pas été contresignées par le formateur. L'exactitude des présences ne peut pas être certifiée pour ces demi-journées."
              : "Je certifie l'exactitude des présences enregistrées sur ce document."}
          </Text>
        </View>

        {/* Zone de signatures. La signature du formateur est portée PAR JOURNÉE
            ci-dessus (contresignature électronique, horodatée). Cet encadré
            recueille le visa du responsable pédagogique et sert de repli manuel
            si une journée n'a pas pu être contresignée électroniquement. */}
        <SignatureZone
          parties={[
            {
              titre: "Contresignature du formateur / de la formatrice",
              // Nom laissé VIDE (L11) : cette case est le repli manuel de N'IMPORTE
              // quelle journée non contresignée électroniquement. Y pré-imprimer le
              // formateur du 1er jour contredisait le signataire réel dès qu'un
              // autre jour (co-animation) l'utilisait.
              nom: "Nom :",
              mention: "Contresignée par journée ci-dessus, ou à défaut ici — Date :",
            },
            {
              titre: "Visa du responsable pédagogique",
              nom: "Nom :",
              mention: "Date :",
            },
          ]}
        />

        {/* Mention conservation.
            🔴 2026-09-30 — elle se réclamait de « l'article L.6353-9 », qui porte
            sur les informations demandées aux candidats, pas sur la conservation.
            Aucun article ne fixe cette durée : on la dit, sans citation.
            2026-10-11 — exprimée par critère plutôt qu'en durée fixe. */}
        <Text style={pdfStyles.legalNote}>
          Document à conserver pendant la relation, puis le temps des délais légaux de réclamation.
        </Text>
      </QualiopiPage>
    </Document>
  );
}
