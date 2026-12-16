import { z } from "zod";
import { genderSchema, settingsSchema } from "./tournament";

const version = z.number().int().min(0);
const score = z.number().int().min(0).max(999);

export const scoreActionSchema = z.object({
  expectedVersion: version,
  action: z.discriminatedUnion("type", [
    z.object({ type: z.literal("point"), team: z.enum(["A", "B"]) }),
    z.object({ type: z.literal("undo") }),
    z.object({ type: z.literal("final"), scoreA: score, scoreB: score }),
  ]),
});

export const versionSchema = z.object({ expectedVersion: version });

export const hostEditSchema = z.object({ expectedVersion: version, scoreA: score, scoreB: score });

/** Seed and plan hash from a schedule preview; Confirm sends them back (Americano). */
export const planOptionsSchema = z.object({
  seed: z
    .number()
    .int()
    .min(0)
    .max(2 ** 31 - 1)
    .optional(),
  planHash: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});

export const substitutionSchema = planOptionsSchema.extend({
  type: z.enum(["temporary", "permanent"]),
  fromRound: z.number().int().min(1),
  outPlayerId: z.uuid(),
  substitute: z.discriminatedUnion("source", [
    z.object({ source: z.literal("new_player"), name: z.string() }),
    z.object({ source: z.literal("bye_player"), playerId: z.uuid() }),
  ]),
});

/** Edit players: change a player's gender (info only). */
export const playerGenderSchema = z.object({ gender: genderSchema });

export const identitySchema = z.object({ playerId: z.uuid() });

export const rosterChangeSchema = z.intersection(
  planOptionsSchema,
  z.discriminatedUnion("action", [
    z.object({ action: z.literal("add"), name: z.string(), gender: genderSchema.optional() }),
    z.object({ action: z.literal("remove"), playerId: z.uuid() }),
    z.object({ action: z.literal("shuffle") }),
  ]),
);

export const settingsChangeSchema = settingsSchema.extend(planOptionsSchema.shape);

type WithoutPlanOptions<T> = T extends unknown ? Omit<T, "seed" | "planHash"> : never;

/** Splits a parsed body into the change itself and its preview options. */
export function splitPlanOptions<T extends { seed?: number; planHash?: string }>(
  body: T,
): { options: { seed?: number; planHash?: string }; change: WithoutPlanOptions<T> } {
  const { seed, planHash, ...change } = body;
  return { options: { seed, planHash }, change: change as WithoutPlanOptions<T> };
}
