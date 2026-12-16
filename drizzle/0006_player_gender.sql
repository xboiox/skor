CREATE TYPE "public"."player_gender" AS ENUM('m', 'w');--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "gender" "player_gender";