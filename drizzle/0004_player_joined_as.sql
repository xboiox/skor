CREATE TYPE "public"."player_joined_as" AS ENUM('substitute', 'late');--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "joined_as" "player_joined_as";--> statement-breakpoint
-- Before this column, only substitutes joined after round 1.
UPDATE "players" SET "joined_as" = 'substitute' WHERE "joined_round" IS NOT NULL;
