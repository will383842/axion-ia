/**
 * Qualiopi — Template PDF : Questionnaire de positionnement.
 *
 * Mention "à remplir avant la formation — ne conditionne pas l'accès".
 * Sections : Identité, A) Rapport à l'IA, B) Besoins/attentes,
 * C) Contexte professionnel.
 * Champs vides à remplir manuellement ou via formulaire numérique.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { View } from "@react-pdf/renderer";
import * as V3 from "../charte/v3/formation";
import { CHARTE3_COULEURS as C } from "../charte/v3/couleurs";
import {
  ALigner as FreeTextField,
  Case as CheckOption,
  Corps,
  Note,
  PieceSession,
  Rubrique,
  Txt,
} from "../charte/v3/session";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

// ============================================================
// Types
// ============================================================

export interface PositionnementData {
  numero: string;
  estCopie?: boolean;
  intituleFormation: string;
  dateSession: string;
  // Identité préremplie si connue (optionnel — laissée vide sinon)
  nomStagiaire?: string;
  entreprise?: string;
}

// ============================================================
// Composant
// ============================================================

export function PositionnementPdf({
  data,
  identite,
}: {
  data: PositionnementData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  const question = (texte: string) => <Txt style={V3.styles.libelle}>{texte}</Txt>;
  return (
    <PieceSession
      docTitle="Questionnaire de positionnement"
      titre={{ debut: "Questionnaire de", mot: "positionnement" }}
      numero={data.numero}
      identite={identite}
      {...(data.estCopie !== undefined ? { estCopie: data.estCopie } : {})}
    >
      {/* Mention introductive */}
      <Corps style={[V3.styles.texte, V3.styles.gras]}>
        À remplir avant la formation — ce questionnaire ne conditionne pas l&apos;accès à la
        formation.
      </Corps>
      <Corps>
        Ces informations permettent au formateur d&apos;adapter le contenu à vos besoins réels. Vos
        réponses sont confidentielles.
      </Corps>

      {/* Formation de référence */}
      <V3.Carte teinte="peche">
        <V3.Champ libelle="Formation" valeur={data.intituleFormation} />
        <V3.Champ libelle="Date de session" valeur={data.dateSession} style={{ marginBottom: 0 }} />
      </V3.Carte>

      <Rubrique titre="Votre identité">
        <FreeTextField
          libelle="Nom et prénom"
          {...(data.nomStagiaire ? { valeur: data.nomStagiaire } : {})}
        />
        <FreeTextField
          libelle="Entreprise / Structure"
          {...(data.entreprise ? { valeur: data.entreprise } : {})}
        />
        <FreeTextField libelle="Intitulé du poste / fonction" />
      </Rubrique>

      <Rubrique pastille="A" titre="Votre rapport à l'intelligence artificielle">
        {question("Niveau actuel avec les outils IA :")}
        <CheckOption libelle="Débutant(e) — je n'ai pas ou peu utilisé d'outil IA" />
        <CheckOption libelle="Intermédiaire — j'utilise occasionnellement quelques outils IA" />
        <CheckOption libelle="Avancé(e) — j'intègre régulièrement des outils IA dans mon travail" />
        <CheckOption libelle="Expert(e) — je conçois ou pilote des projets IA" />

        <View style={{ marginTop: 8 }}>
          <FreeTextField libelle="Outils IA déjà utilisés (ChatGPT, Copilot, Gemini, autre…)" />
        </View>

        {question("Avez-vous déjà suivi une formation sur l'IA ?")}
        <CheckOption libelle="Non" />
        <CheckOption libelle="Oui — préciser :" />
        <FreeTextField />
      </Rubrique>

      <Rubrique pastille="B" titre="Vos besoins et attentes" fond={C.framboise}>
        {question("Objectif principal de cette formation :")}
        <CheckOption libelle="Comprendre ce qu'est l'IA et ses enjeux" />
        <CheckOption libelle="Utiliser des outils IA pour gagner en productivité" />
        <CheckOption libelle="Intégrer l'IA dans mon métier / processus existants" />
        <CheckOption libelle="Piloter ou déployer des projets IA au sein de mon organisation" />
        <CheckOption libelle="Autre :" />
        <FreeTextField />
        <FreeTextField libelle="Principaux défis ou points de blocage que vous souhaitez surmonter" />
        <FreeTextField libelle="Résultats concrets attendus à l'issue de la formation" />
      </Rubrique>

      <Rubrique pastille="C" titre="Votre contexte professionnel" fond={V3.PEP_VERT}>
        <FreeTextField libelle="Secteur d'activité de votre organisation" />
        {question("Taille de votre équipe :")}
        <CheckOption libelle="Indépendant(e) / Freelance" />
        <CheckOption libelle="TPE (1–10 personnes)" />
        <CheckOption libelle="PME (11–250 personnes)" />
        <CheckOption libelle="ETI (251–4 999 personnes)" />
        <CheckOption libelle="Grande entreprise (5 000 personnes et plus)" />

        <View style={{ marginTop: 8 }}>
          <FreeTextField libelle="Contraintes spécifiques à signaler (handicap, aménagement, autre)" />
        </View>
        <Note>{`En cas de besoin d'aménagement, notre référent handicap est à votre disposition.`}</Note>
      </Rubrique>

      <Note>
        Données collectées dans le cadre du suivi pédagogique Qualiopi — Indicateur 7. Traitement
        conforme au RGPD. Droit d&apos;accès :{" "}
        {identite.dpoEmail || identite.email || "contact@formation"}.
      </Note>
    </PieceSession>
  );
}
