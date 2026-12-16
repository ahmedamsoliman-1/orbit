import { z } from "zod";
import { projectStatuses } from "./types";

export const projectInputSchema = z.object({
  name: z.string().trim().min(2, "Give the project a name.").max(100),
  description: z.string().trim().max(500),
  notes: z.string().trim().max(4000),
  status: z.enum(projectStatuses),
  tags: z.array(z.string().trim().min(1).max(40)).max(12),
  repoUrl: z.union([z.literal(""), z.url().max(1000)]),
  domains: z.array(z.string().trim().min(1).max(253)).min(1, "Add at least one subdomain.").max(30),
});

export const idSchema = z.uuid();
export const domainSettingsSchema = z.object({
  notes: z.string().trim().max(4000),
  renewalCost: z.string().trim().max(60),
  renewalReminderDays: z.number().int().min(1).max(365),
});
