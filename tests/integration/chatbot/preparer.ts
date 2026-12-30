// Préparation commune des essais chatbot sur une base neuve (celle du passage de nuit) :
// interrupteur allumé et tenant par défaut amorcé. Sans eux, la route répond 503 ou 404.
import { prisma } from "@/lib/prisma";
import { seedChatbotTenant } from "../../../prisma/seeds/chatbot";

export async function preparerChatbot(): Promise<void> {
  process.env.CHATBOT_ENABLED = "true";
  await seedChatbotTenant(prisma);
}
