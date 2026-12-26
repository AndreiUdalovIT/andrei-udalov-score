CREATE TABLE "favorite_teams" (
	"user_id" text NOT NULL,
	"team_id" integer NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "favorite_teams_user_id_team_id_pk" PRIMARY KEY("user_id","team_id"),
	CONSTRAINT "favorite_teams_position_check" CHECK ("favorite_teams"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"user_id" text PRIMARY KEY NOT NULL,
	"theme" text,
	"favorites_revision" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "user_preferences_theme_check" CHECK ("user_preferences"."theme" in ('system', 'light', 'dark')),
	CONSTRAINT "user_preferences_favorites_revision_check" CHECK ("user_preferences"."favorites_revision" >= 0)
);
--> statement-breakpoint
ALTER TABLE "favorite_teams" ADD CONSTRAINT "favorite_teams_user_id_user_preferences_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_preferences"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorite_teams" ADD CONSTRAINT "favorite_teams_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "favorite_teams_user_position_idx" ON "favorite_teams" USING btree ("user_id","position");--> statement-breakpoint
CREATE INDEX "favorite_teams_team_idx" ON "favorite_teams" USING btree ("team_id");