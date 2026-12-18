// POST « équipe » du questionnaire de pré-audit (PR 1b) : invitations des collaborateurs RETENUES
// jusqu'à validation de Will. Toute la logique est dans `features/questionnaire-preaudit/route-equipe.ts`
// (choix de l'emplacement : voir son en-tête).

import { optionsEquipe, postEquipe } from "@/features/questionnaire-preaudit/route-equipe";

export const dynamic = "force-dynamic";

export const OPTIONS = optionsEquipe;
export const POST = postEquipe;
