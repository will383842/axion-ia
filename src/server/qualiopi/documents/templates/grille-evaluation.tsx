/**
 * Qualiopi — Template PDF : Grille d'évaluation des compétences.
 *
 * Type : Initiale / En cours / Finale.
 * Grille : compétences avec barème Non acquis (1) / En cours (2) / Acquis (3).
 * Score total / max, niveau global, recommandations.
 * Signatures formateur + stagiaire.
 * Indicateur Qualiopi n°11.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document, View } from "@react-pdf/renderer";
import * as V3 from "../charte/v3/formation";
import { CHARTE3_COULEURS as C } from "../charte/v3/couleurs";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

// ============================================================
// Types
// ============================================================

export type EvaluationType = "initiale" | "en-cours" | "finale";

export interface CompetenceItem {
  libelle: string;
  /** Note 1 (non acquis), 2 (en cours), 3 (acquis) — optionnelle si grille vide. */
  note?: 1 | 2 | 3;
  observations?: string;
}

export interface GrilleEvaluationData {
  numero: string;
  estCopie?: boolean;
  intituleFormation: string;
  dateEvaluation: string;
  typeEvaluation: EvaluationType;
  nomFormateur: string;
  nomStagiaire: string;
  competences: CompetenceItem[];
  recommandations?: string;
}

// ============================================================
// Helpers
// ============================================================

const TYPE_LABELS: Record<EvaluationType, string> = {
  initiale: "Initiale",
  "en-cours": "En cours de formation",
  finale: "Finale",
};

const NOTE_LABELS: Record<1 | 2 | 3, string> = {
  1: "Non acquis",
  2: "En cours",
  3: "Acquis",
};

function noteToText(note?: 1 | 2 | 3): string {
  if (note === undefined) return "";
  return `${note} — ${NOTE_LABELS[note]}`;
}

/**
 * Niveau global, ou `"—"` quand **aucune** compétence n'est notée.
 *
 * 🔴 Audit pré-visite 2026-08-03. Sans ce garde, une grille VIERGE cochait
 * « Non acquis » : zéro note donne un total de 0, donc 0 %, donc `pct < 50`.
 *
 * Constaté sur le premier dossier réel. La grille `AXI-DOC-2026-019` affichait
 * « Score total : — / 15 » — donc explicitement aucune note — **et** la case
 * « Non acquis » cochée, pendant que l'attestation du même dossier portait
 * « Réussite — score 100 % ». Deux pièces du même dossier qui se contredisent,
 * c'est ce qu'un contrôle relève en premier.
 *
 * Un formulaire non rempli ne dit rien du niveau atteint. Il ne coche donc rien.
 */
function computeNiveauGlobal(scores: number[], max: number): string {
  if (max === 0 || scores.length === 0) return "—";
  const total = scores.reduce((a, b) => a + b, 0);
  const pct = (total / max) * 100;
  if (pct < 50) return "Non acquis";
  if (pct <= 80) return "Partiellement acquis (50–80 %)";
  return "Acquis";
}

// ============================================================
// Composant
// ============================================================

/** Case à cocher ; cochée : pleine. */
function Case({ cochee, libelle }: { cochee: boolean; libelle: string }): React.ReactElement {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View
        style={{
          width: 13,
          height: 13,
          borderWidth: 0.85,
          borderColor: cochee ? C.brique : C.doux,
          borderRadius: 3,
          backgroundColor: cochee ? C.brique : C.papier,
          marginRight: 6,
        }}
      />
      <V3.T style={[V3.styles.texte, { marginBottom: 0 }]}>{libelle}</V3.T>
    </View>
  );
}

function Signature({
  titre,
  nom,
  enColonne,
}: {
  titre: string;
  nom: string;
  enColonne: boolean;
}): React.ReactElement {
  return (
    <View
      style={{
        ...(enColonne ? {} : { flex: 1 }),
        ...(V3.court(nom) ? { minHeight: 74 } : {}),
        borderWidth: 0.85,
        borderColor: C.filet,
        borderRadius: 10,
        backgroundColor: C.papier,
        padding: 10,
      }}
      wrap={!V3.court(nom)}
    >
      <V3.T style={[V3.styles.texte, V3.styles.gras, { fontSize: 9.5 }]}>{titre}</V3.T>
      <V3.T style={[V3.styles.libelle, { fontSize: 9 }]}>Nom : {nom}</V3.T>
      <V3.T style={[V3.styles.libelle, { fontSize: 9, marginTop: 4 }]}>Date :</V3.T>
    </View>
  );
}

const COLONNES = [
  { flex: 4, align: "left" },
  { flex: 1.4, align: "center" },
  { flex: 3, align: "left" },
] as const;

function Ligne({
  cellules,
  entete = false,
}: {
  cellules: readonly [string, string, string];
  entete?: boolean;
}): React.ReactElement {
  return (
    <View
      style={
        entete
          ? {
              flexDirection: "row",
              backgroundColor: C.briqueProfonde,
              borderRadius: 7,
              paddingVertical: 5,
              paddingHorizontal: 8,
              columnGap: 6,
            }
          : {
              flexDirection: "row",
              minHeight: 24,
              paddingVertical: 4,
              paddingHorizontal: 8,
              columnGap: 6,
              borderBottomWidth: 0.85,
              borderBottomColor: C.filet,
            }
      }
      wrap={!V3.court(cellules.join(" "))}
      fixed={entete}
    >
      {cellules.map((texte, i) => (
        <View key={i} style={{ flex: COLONNES[i]!.flex }}>
          <V3.T
            style={{
              fontSize: entete ? 9 : 10,
              fontWeight: entete || i === 0 ? 800 : 400,
              color: entete ? C.papier : C.texte,
              textAlign: COLONNES[i]!.align,
              lineHeight: 1.35,
            }}
          >
            {texte}
          </V3.T>
        </View>
      ))}
    </View>
  );
}

export function GrilleEvaluationPdf({
  data,
  identite,
}: {
  data: GrilleEvaluationData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  const notedItems = data.competences.filter((c) => c.note !== undefined);
  const scoreTotal = notedItems.reduce((s, c) => s + (c.note ?? 0), 0);
  const scoreMax = data.competences.length * 3;
  const recommandationsCourtes = V3.court(data.recommandations ?? "");
  const nomsCourts = V3.court(`${data.nomFormateur} ${data.nomStagiaire}`);
  const signatures = (
    <View
      style={{ flexDirection: nomsCourts ? "row" : "column", columnGap: 8, rowGap: 8 }}
      wrap={!nomsCourts}
    >
      <Signature
        titre="Signature du formateur / de la formatrice"
        nom={data.nomFormateur}
        enColonne={!nomsCourts}
      />
      <Signature
        titre="Signature du / de la stagiaire"
        nom={data.nomStagiaire}
        enColonne={!nomsCourts}
      />
    </View>
  );
  const carteRecommandations = (
    <V3.Carte
      titre="Recommandations du formateur"
      style={{ minHeight: 60 }}
      insecable={recommandationsCourtes}
    >
      {data.recommandations ? <V3.T>{data.recommandations}</V3.T> : null}
    </V3.Carte>
  );
  const niveauGlobal = computeNiveauGlobal(
    notedItems.map((c) => c.note ?? 0),
    scoreMax,
  );

  return (
    <Document>
      {V3.PageFormation({
        docTitle: "Grille d'évaluation des compétences",
        titre: { debut: "Grille d'évaluation des", mot: "compétences" },
        numero: data.numero,
        identite,
        hauteurBandeau: 165,
        ...(data.estCopie !== undefined ? { estCopie: data.estCopie } : {}),
        children: (
          <>
            {/* Mention indicateur */}
            <V3.T style={[V3.styles.note, { marginTop: 0, marginBottom: 6 }]}>
              Indicateur Qualiopi n°11 — Évaluation des acquis à l'issue de la formation.
            </V3.T>

            {/* Type d'évaluation */}
            <V3.Carte titre="Type d'évaluation">
              <View style={{ flexDirection: "row", columnGap: 16, marginBottom: 8 }}>
                {(["initiale", "en-cours", "finale"] as EvaluationType[]).map((t) => (
                  <Case key={t} cochee={data.typeEvaluation === t} libelle={TYPE_LABELS[t]} />
                ))}
              </View>
              <V3.Grille colonnes={2}>
                <V3.Champ libelle="Formation" valeur={data.intituleFormation} />
                <V3.Champ libelle="Date d'évaluation" valeur={data.dateEvaluation} />
                <V3.Champ libelle="Stagiaire" valeur={data.nomStagiaire} />
                <V3.Champ libelle="Formateur / Formatrice" valeur={data.nomFormateur} />
              </V3.Grille>
            </V3.Carte>

            {/* Grille des compétences */}
            <V3.TitreSection
              debut="Grille des compétences — Barème : 1 Non acquis | 2 En cours | 3 Acquis"
              petit
            />
            <View style={{ marginBottom: 8 }}>
              <Ligne entete cellules={["Compétence", "Note /3", "Observations"]} />
              {data.competences.map((comp, i) => (
                // La ligne passe entière à la page suivante, note comprise.
                <View key={i} wrap={!V3.court(`${comp.libelle} ${comp.observations ?? ""}`)}>
                  <Ligne
                    cellules={[comp.libelle, noteToText(comp.note), comp.observations ?? ""]}
                  />
                </View>
              ))}
            </View>
            <V3.Carte teinte="safran">
              <V3.T style={[V3.styles.valeur, { fontSize: 12 }]}>
                Score total : {notedItems.length > 0 ? String(scoreTotal) : "—"} /{" "}
                {String(scoreMax)}
              </V3.T>
            </V3.Carte>

            {/* Niveau global */}
            <V3.Carte titre="Niveau global" teinte="anis">
              <View style={{ flexDirection: "row", columnGap: 14 }}>
                {(["Non acquis", "Partiellement acquis (50–80 %)", "Acquis"] as const).map((n) => (
                  <Case key={n} cochee={niveauGlobal === n} libelle={n} />
                ))}
              </View>
              <V3.T style={V3.styles.note}>
                Seuils : Non acquis {"<"} 50 % | Partiellement acquis 50–80 % | Acquis {">"} 80 %
              </V3.T>
            </V3.Carte>

            {/* Courtes, les recommandations restent avec les signatures ; longues, elles se coupent. */}
            {recommandationsCourtes && nomsCourts ? (
              <View wrap={false}>
                {carteRecommandations}
                {signatures}
              </View>
            ) : (
              <>
                {carteRecommandations}
                {signatures}
              </>
            )}
          </>
        ),
      })}
    </Document>
  );
}
