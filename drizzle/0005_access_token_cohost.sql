DROP INDEX "access_tokens_tournament_role_unique";--> statement-breakpoint
ALTER TABLE "access_tokens" ADD COLUMN "player_id" uuid;--> statement-breakpoint
ALTER TABLE "access_tokens" ADD CONSTRAINT "access_tokens_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "access_tokens_player_unique" ON "access_tokens" USING btree ("player_id") WHERE "access_tokens"."player_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "access_tokens_tournament_role_unique" ON "access_tokens" USING btree ("tournament_id","role") WHERE "access_tokens"."player_id" is null;