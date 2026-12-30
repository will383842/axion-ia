/**
 * Attestation de fin de formation, complète et partielle : dessin commun (charte v3 « prestige »,
 * REFONTE-483). Deux pages en paysage : le diplôme, puis le détail de la formation.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Text, View } from "@react-pdf/renderer";
import {
  ArchesDecor,
  AvisEtat,
  BandeauDetail,
  Cachet,
  CartePrestige,
  Champ,
  Coche,
  FondDiplome,
  GrandTitre,
  LogoPrestige,
  NomEnVedette,
  PagePrestige,
  PiedPrestige,
  sansCesure,
  Signature,
  Verification,
} from "../charte/v3/prestige";
import { CHARTE3_COULEURS as C } from "../charte/v3/couleurs";
import { mm } from "../charte/v3/typo";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

export interface DiplomeProps {
  numero: string;
  identite: OrganismeIdentite;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
  /** Titre de la pièce ; « formation » y est posé en italique. */
  docTitle: string;
  mentionLegale: string;
  avertissement?: { titre: string; texte: string };
  /** Phrase certificative, coupée autour du nom. */
  avant: string;
  nom: string;
  apres: string;
  intitule: string;
  suite?: string;
  /** Cachet : absent quand aucune heure n'a été suivie. */
  cachet?: { gros: string; petit: string };
  verification?: { qrDataUrl?: string | undefined; qrToken: string; url: string };
  faitA: string;
  signataire: string;
  titreFormation: string;
  champs: ReadonlyArray<{ libelle: string; valeur: string; demi?: boolean }>;
  beneficiaire: ReadonlyArray<{ libelle: string; valeur: string }>;
  titreResultats: string;
  dureeSuivie?: string;
  assiduite: { pourcentage: string; ligne: string };
  evaluation?: string;
  competences: string;
  competencesListe?: readonly string[];
  reserves?: string;
}

const LARGEUR_GAUCHE = 176;

function corpsIntitule(t: string): number {
  if (t.length <= 45) return 21;
  if (t.length <= 90) return 17;
  return t.length <= 150 ? 14 : 12;
}

export function Diplome(p: DiplomeProps): React.ReactElement {
  const etat = {
    docNumber: p.numero,
    ...(p.estCopie === true ? { estCopie: true } : {}),
    ...(p.estSpecimen === true ? { estSpecimen: true } : {}),
    ...(p.specimenMotif !== undefined ? { specimenMotif: p.specimenMotif } : {}),
  };
  const serre =
    p.avertissement !== undefined ||
    p.estSpecimen === true ||
    p.nom.length > 28 ||
    p.intitule.length > 70;
  const phrase = { fontSize: 11, lineHeight: 1.4, color: C.doux };

  const liste = p.competencesListe ?? [];
  const volume =
    (liste.length > 0 ? liste.join("").length + liste.length * 40 : p.competences.length) +
    (p.reserves?.length ?? 0);
  const corpsComp = volume <= 220 ? 15 : volume <= 520 ? 12 : 10.5;
  const volumeGauche = p.champs.reduce((n, c) => n + c.valeur.length, 0);
  const corpsChamp = volumeGauche > 420 ? 10.5 : 11.5;

  return (
    <>
      <PagePrestige paysage etat={etat}>
        <FondDiplome />
        {p.cachet ? <Cachet cx={211} cy={152} r={27} {...p.cachet} /> : null}
        <View
          style={{
            position: "absolute",
            left: mm(18),
            top: mm(serre ? 13 : 16),
            width: mm(LARGEUR_GAUCHE),
          }}
        >
          <LogoPrestige largeur={serre ? 28 : 34} />
          <View style={{ marginTop: mm(serre ? 3 : 11) }}>
            <AvisEtat {...etat} />
            <GrandTitre
              docTitle={p.docTitle}
              mot="formation"
              corps={p.docTitle.length > 40 ? 21 : serre ? 27 : 31}
            />
          </View>
          {p.avertissement ? (
            <View
              style={{
                marginTop: mm(2),
                backgroundColor: C.pecheClaire,
                borderRadius: mm(3),
                paddingVertical: mm(1.6),
                paddingHorizontal: mm(3),
              }}
            >
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  lineHeight: 1.3,
                  color: C.briqueProfonde,
                }}
              >
                {p.avertissement.titre}
              </Text>
              <Text style={{ fontSize: 10.5, lineHeight: 1.35, color: C.texte }}>
                {p.avertissement.texte}
              </Text>
            </View>
          ) : null}
          <Text style={[phrase, { marginTop: mm(serre ? 3 : 9) }]}>{p.avant}</Text>
          <NomEnVedette nom={p.nom} corps={serre ? 40 : 54} largeurMax={mm(LARGEUR_GAUCHE - 6)} />
          <Text style={[phrase, { marginTop: mm(serre ? 2 : 7) }]}>{p.apres}</Text>
          <Text
            hyphenationCallback={sansCesure}
            style={{
              fontSize: corpsIntitule(p.intitule),
              fontWeight: 800,
              letterSpacing: -0.4,
              lineHeight: 1.2,
              color: C.texte,
              marginTop: mm(1),
              maxWidth: mm(160),
            }}
          >
            {p.intitule}
          </Text>
          {p.suite !== undefined ? (
            <Text style={[phrase, { marginTop: mm(serre ? 2 : 4), maxWidth: mm(160) }]}>
              {p.suite}
            </Text>
          ) : null}
        </View>

        <View
          style={{
            position: "absolute",
            left: mm(18),
            bottom: mm(32),
            flexDirection: "row",
            alignItems: "flex-end",
          }}
        >
          <Signature
            titre="Signature et cachet"
            faitA={p.faitA}
            signataire={p.signataire}
            largeurSignature={48}
            largeurCachet={28}
          />
          {p.verification ? (
            <View style={{ marginLeft: mm(4) }}>
              <Verification
                {...p.verification}
                explication="Scannez le QR code ou saisissez l'URL ci-dessus pour vérifier l'authenticité de cette attestation."
                largeur={82}
              />
            </View>
          ) : null}
        </View>
        <Text
          hyphenationCallback={sansCesure}
          style={{
            position: "absolute",
            left: mm(18),
            bottom: mm(23.5),
            width: mm(176),
            fontSize: 8,
            lineHeight: 1.3,
            color: C.doux,
          }}
        >
          {`N° ${p.numero} · Organisme de formation · ${p.mentionLegale}`}
        </Text>
        <PiedPrestige identite={p.identite} gauche={18} droite={101} bas={10.5} compact />
      </PagePrestige>

      <PagePrestige
        paysage
        etat={etat}
        style={{ paddingTop: mm(40), paddingBottom: mm(28), paddingHorizontal: mm(16) }}
      >
        <BandeauDetail />
        <View style={{ position: "absolute", left: mm(16), top: mm(8) }} fixed>
          <GrandTitre docTitle="Le détail de la formation" mot="formation" corps={20} clair />
          <Text style={{ fontSize: 9.5, lineHeight: 1.4, color: C.clair }}>
            {`${p.nom.replace(/,$/, "")} · ${p.docTitle} N° ${p.numero}`}
          </Text>
        </View>
        <View style={{ flexDirection: "row", minHeight: mm(138) }}>
          <CartePrestige titre={p.titreFormation} style={{ width: mm(128), marginRight: mm(7) }}>
            <View
              style={{
                flexGrow: 1,
                flexDirection: "row",
                flexWrap: "wrap",
                alignContent: "space-between",
              }}
            >
              {p.champs.map((c) => (
                <Champ
                  key={c.libelle}
                  libelle={c.libelle}
                  valeur={c.valeur}
                  largeur={c.demi ? "50%" : "100%"}
                  corps={corpsChamp}
                />
              ))}
              <View
                style={{
                  width: "100%",
                  borderTopWidth: 0.85,
                  borderTopColor: C.filet,
                  paddingTop: mm(2),
                  marginTop: mm(1),
                }}
              >
                <Text
                  style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.25, marginBottom: mm(1) }}
                >
                  Bénéficiaire
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                  {p.beneficiaire.map((c, i) => (
                    <Champ
                      key={c.libelle}
                      libelle={c.libelle}
                      valeur={c.valeur}
                      largeur={i === 0 ? "100%" : "50%"}
                      corps={corpsChamp}
                    />
                  ))}
                </View>
              </View>
            </View>
          </CartePrestige>

          <View style={{ flex: 1 }}>
            <Text
              style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.25, marginBottom: mm(1.5) }}
            >
              {p.titreResultats}
            </Text>
            {p.dureeSuivie !== undefined ? (
              <View style={{ marginBottom: mm(1.5) }}>
                <Champ libelle="Durée réelle suivie" valeur={p.dureeSuivie} corps={12} />
              </View>
            ) : null}
            <View style={{ flexDirection: "row", marginBottom: mm(3) }} wrap={false}>
              <CartePrestige teinte="safran" style={{ flex: 1 }}>
                <Text style={{ fontSize: 10, fontWeight: 700, lineHeight: 1.3 }}>Assiduité</Text>
                <Text
                  style={{ fontSize: 34, fontWeight: 800, letterSpacing: -1.2, lineHeight: 1.15 }}
                >
                  {p.assiduite.pourcentage}
                </Text>
                <Text style={{ fontSize: 10.5, fontWeight: 700, lineHeight: 1.3 }}>
                  {p.assiduite.ligne}
                </Text>
              </CartePrestige>
              {p.evaluation !== undefined ? (
                <CartePrestige teinte="framboise" style={{ flex: 1, marginLeft: mm(5) }}>
                  <Evaluation valeur={p.evaluation} />
                </CartePrestige>
              ) : null}
            </View>
            <CartePrestige
              titre="Compétences acquises"
              teinte="peche"
              style={{ flexGrow: 1, justifyContent: liste.length > 0 ? "flex-start" : "center" }}
            >
              {liste.length > 0 ? (
                <View style={{ flexGrow: 1, justifyContent: "space-evenly" }}>
                  {liste.map((c, i) => (
                    <Coche key={i} texte={c} corps={corpsComp} />
                  ))}
                </View>
              ) : (
                <Text
                  style={{ fontSize: corpsComp, fontWeight: 700, lineHeight: 1.35, color: C.texte }}
                >
                  {p.competences}
                </Text>
              )}
              {volume <= 260 ? (
                <View style={{ alignItems: "flex-end", marginTop: mm(1) }}>
                  <ArchesDecor largeur={46} />
                </View>
              ) : null}
            </CartePrestige>
            {p.reserves !== undefined ? (
              <CartePrestige style={{ marginTop: mm(3) }}>
                <Champ libelle="Réserves" valeur={p.reserves} corps={10.5} />
              </CartePrestige>
            ) : null}
          </View>
        </View>
        <PiedPrestige identite={p.identite} gauche={16} droite={16} bas={8} />
      </PagePrestige>
    </>
  );
}

/** « Réussite — score 88 % » : le score en grand, la phrase entière en dessous. */
function Evaluation({ valeur }: { valeur: string }): React.ReactElement {
  const score = /(\d+) ?%/.exec(valeur);
  const blanc = { color: C.papier };
  return (
    <>
      <Text style={[blanc, { fontSize: 10, fontWeight: 700, lineHeight: 1.3 }]}>Évaluation</Text>
      {score ? (
        <Text
          style={[blanc, { fontSize: 34, fontWeight: 800, letterSpacing: -1.2, lineHeight: 1.15 }]}
        >
          {`${score[1]} %`}
        </Text>
      ) : null}
      <Text style={[blanc, { fontSize: score ? 10.5 : 14, fontWeight: 700, lineHeight: 1.3 }]}>
        {valeur}
      </Text>
    </>
  );
}
