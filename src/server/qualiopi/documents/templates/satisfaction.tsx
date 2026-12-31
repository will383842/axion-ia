/**
 * Qualiopi — Template PDF : Questionnaire de satisfaction à chaud.
 *
 * 17 questions réparties :
 *   A) Contenu (4 questions), B) Animation/formateur (4),
 *   C) Organisation/logistique (3), D) Résultats/apports (2),
 *   Recommandation (Oui/Non/NSP), E) Commentaires libres (3).
 * Note globale /10. Nom optionnel (confidentiel).
 * Indicateur Qualiopi n°30 — « Recueil des appréciations des parties prenantes ».
 *
 * 🔴 Audit pré-visite 2026-08-03. Ce gabarit citait l'indicateur **31** — trois
 * fois, dont deux visibles par le bénéficiaire. Or dans le registre du dépôt
 * lui-même (`indicateurs-registre.ts`), 30 est le recueil des appréciations et
 * **31 le traitement des réclamations**. Le questionnaire de satisfaction se
 * réclamait donc de l'indicateur des réclamations.
 *
 * Ce n'est pas une coquille anodine sur une pièce d'audit : citer le mauvais
 * indicateur donne à penser que l'organisme lit mal son référentiel, ce qui
 * coûte plus cher que l'erreur elle-même.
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

export interface SatisfactionData {
  numero: string;
  estCopie?: boolean;
  intituleFormation: string;
  dateSession: string;
  /** Nom optionnel (confidentiel). */
  nomStagiaire?: string;
}

// ============================================================
// Helpers
// ============================================================

const LEGENDE = "(1 = pas du tout satisfait · 5 = très satisfait)";

/** Question avec échelle 1–5 à entourer. La légende est écrite une fois par rubrique. */
function ScaleQuestion({
  label,
  num,
  couleur,
}: {
  label: string;
  num: number;
  couleur: string;
}): React.ReactElement {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 4,
        borderBottomWidth: 0.85,
        borderBottomColor: C.filet,
      }}
      wrap={false}
    >
      <V3.T style={[V3.styles.texte, { flex: 1, marginBottom: 0, paddingRight: 8 }]}>
        <V3.T style={{ fontWeight: 800, color: couleur }}>{`${num}. `}</V3.T>
        {label}
      </V3.T>
      <View style={{ flexDirection: "row", columnGap: 5 }}>
        {([1, 2, 3, 4, 5] as const).map((v) => (
          <View
            key={v}
            style={{
              width: 19,
              height: 19,
              borderRadius: 9.5,
              borderWidth: 0.85,
              borderColor: couleur,
              backgroundColor: C.papier,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <V3.T style={{ fontSize: 9, fontWeight: 800, lineHeight: 1.2 }}>{String(v)}</V3.T>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Rubrique notée : titre, légende, questions. Jamais coupée. */
function Rubrique({
  pastille,
  titre,
  couleur,
  questions,
}: {
  pastille: string;
  titre: string;
  couleur: string;
  questions: ReadonlyArray<readonly [number, string]>;
}): React.ReactElement {
  return (
    <View style={{ marginBottom: 9 }} wrap={false}>
      <V3.TitreSection pastille={pastille} debut={titre} fond={couleur} droite={LEGENDE} petit />
      {questions.map(([num, label]) => (
        <ScaleQuestion key={num} num={num} label={label} couleur={couleur} />
      ))}
    </View>
  );
}

/** Question de commentaire libre : énoncé et cadre à remplir, jamais séparés. */
function FreeComment({ label, num }: { label: string; num: number }): React.ReactElement {
  return (
    <View style={{ marginBottom: 7 }} wrap={false}>
      <V3.T style={[V3.styles.texte, V3.styles.gras]}>
        <V3.T style={{ color: C.framboise }}>{`${num}. `}</V3.T>
        {label}
      </V3.T>
      <View
        style={{
          borderWidth: 0.85,
          borderColor: C.framboise,
          borderRadius: 8,
          backgroundColor: C.papier,
          height: 48,
        }}
      />
    </View>
  );
}

// ============================================================
// Composant
// ============================================================

export function SatisfactionPdf({
  data,
  identite,
}: {
  data: SatisfactionData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  // Intitulé ou nom très long : les deux cartes d'en-tête s'empilent et se coupent.
  const enteteCourt = V3.court(`${data.intituleFormation} ${data.nomStagiaire ?? ""}`);

  return (
    <Document>
      {V3.PageFormation({
        docTitle: "Questionnaire de satisfaction à chaud",
        titre: { debut: "Questionnaire de satisfaction à", mot: "chaud" },
        numero: data.numero,
        identite,
        hauteurBandeau: 158,
        ...(data.estCopie !== undefined ? { estCopie: data.estCopie } : {}),
        children: (
          <>
            {/* Mention indicateur + intro */}
            <V3.T style={[V3.styles.note, { marginTop: 0, marginBottom: 6 }]}>
              Indicateur Qualiopi n°30 — Recueil de la satisfaction des bénéficiaires. Questionnaire
              anonyme (nom facultatif).
            </V3.T>

            <View
              style={{ flexDirection: enteteCourt ? "row" : "column", columnGap: 8 }}
              wrap={!enteteCourt}
            >
              <V3.Carte style={enteteCourt ? { flex: 1.8 } : {}}>
                <View style={{ flexDirection: "row", columnGap: 10 }}>
                  <View style={{ flex: 2 }}>
                    <V3.Champ libelle="Formation" valeur={data.intituleFormation} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <V3.Champ libelle="Date de session" valeur={data.dateSession} />
                  </View>
                </View>
                <V3.Champ
                  libelle="Nom (facultatif — confidentiel)"
                  valeur={data.nomStagiaire ?? ""}
                  style={{ marginBottom: 0 }}
                />
                <View style={{ borderBottomWidth: 0.85, borderBottomColor: C.texte, height: 8 }} />
              </V3.Carte>
              <V3.Carte
                teinte="safran"
                style={{ ...(enteteCourt ? { flex: 1 } : {}), justifyContent: "center" }}
              >
                <V3.T style={[V3.styles.carteTitre, { fontSize: 12 }]}>
                  Note globale de la formation
                </V3.T>
                <View
                  style={{
                    alignSelf: "flex-end",
                    width: 70,
                    height: 34,
                    borderWidth: 1.6,
                    borderColor: C.brique,
                    borderRadius: 8,
                    backgroundColor: C.papier,
                    justifyContent: "center",
                    alignItems: "flex-end",
                    paddingRight: 8,
                  }}
                >
                  <V3.T style={{ fontSize: 14, fontWeight: 800, color: C.brique }}>/10</V3.T>
                </View>
              </V3.Carte>
            </View>

            <Rubrique
              pastille="A"
              titre="Contenu de la formation"
              couleur={C.brique}
              questions={[
                [1, "Les objectifs pédagogiques étaient clairs et adaptés à mes attentes."],
                [2, "Le contenu était pertinent par rapport à mon activité professionnelle."],
                [3, "La progression pédagogique était logique et bien structurée."],
                [4, "Les supports et ressources mis à disposition étaient utiles."],
              ]}
            />
            <Rubrique
              pastille="B"
              titre="Animation et formateur / formatrice"
              couleur={C.framboise}
              questions={[
                [5, "Le formateur maîtrisait les sujets traités."],
                [6, "Les explications étaient claires et accessibles."],
                [
                  7,
                  "Le formateur prenait en compte les questions et difficultés des participants.",
                ],
                [8, "Le rythme et l'animation maintenaient mon attention et ma motivation."],
              ]}
            />
            <Rubrique
              pastille="C"
              titre="Organisation et logistique"
              couleur={V3.PEP_VERT}
              questions={[
                [
                  9,
                  "Les informations pratiques (convocation, lieu/lien, horaires) étaient claires.",
                ],
                [
                  10,
                  "Le cadre et les conditions de formation étaient adaptés (espace, matériel, connexion).",
                ],
                [11, "L'organisation générale (accueil, pauses, suivi) était satisfaisante."],
              ]}
            />
            <Rubrique
              pastille="D"
              titre="Résultats et apports personnels"
              couleur={C.prune}
              questions={[
                [12, "Cette formation a répondu à mes besoins et objectifs."],
                [13, "Je me sens en mesure d'appliquer les compétences acquises dans mon travail."],
              ]}
            />

            {/* Recommandation */}
            <V3.Carte teinte="anis">
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <V3.T style={[V3.styles.carteTitre, { marginBottom: 0 }]}>
                  Recommanderiez-vous cette formation ?
                </V3.T>
                <View style={{ flexDirection: "row", columnGap: 14 }}>
                  {(["Oui", "Non", "Ne sait pas"] as const).map((opt) => (
                    <View key={opt} style={{ flexDirection: "row", alignItems: "center" }}>
                      <View
                        style={{
                          width: 14,
                          height: 14,
                          borderWidth: 0.85,
                          borderColor: V3.PEP_VERT,
                          borderRadius: 3,
                          backgroundColor: C.papier,
                          marginRight: 5,
                        }}
                      />
                      <V3.T style={[V3.styles.valeur, { fontSize: 10.5 }]}>{opt}</V3.T>
                    </View>
                  ))}
                </View>
              </View>
            </V3.Carte>

            {/* E) Commentaires libres */}
            <V3.Carte teinte="rose" insecable={false}>
              <V3.TitreSection
                pastille="E"
                debut="Vos"
                mot="commentaires"
                fond={C.framboise}
                petit
              />
              <FreeComment
                num={14}
                label="Points forts de la formation (ce qui vous a le plus apporté)"
              />
              <FreeComment num={15} label="Axes d'amélioration (ce que vous modifieriez)" />
              <FreeComment num={16} label="Besoins ou attentes complémentaires pour la suite" />
            </V3.Carte>

            {/* Question 17 — synthèse ouverte, avec la mention RGPD (jamais seule en bas). */}
            <View wrap={false}>
              <V3.Carte teinte="peche" titre="Synthèse">
                <FreeComment
                  num={17}
                  label="Commentaire libre — tout autre remarque ou suggestion"
                />
              </V3.Carte>
              <V3.T style={V3.styles.note}>
                Données traitées conformément au RGPD — Indicateur 30. Résultats agrégés pour
                amélioration continue. Droit d'accès :{" "}
                {identite.dpoEmail || identite.email || "contact@formation"}.
              </V3.T>
            </View>
          </>
        ),
      })}
    </Document>
  );
}
