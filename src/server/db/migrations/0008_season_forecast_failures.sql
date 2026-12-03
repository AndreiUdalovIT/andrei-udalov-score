CREATE TABLE "season_forecast_failures" (
	"competition_id" integer NOT NULL,
	"season" integer NOT NULL,
	"data_cutoff" timestamp with time zone NOT NULL,
	"reason" text NOT NULL,
	"stage" text,
	CONSTRAINT "season_forecast_failures_competition_id_season_pk" PRIMARY KEY("competition_id","season"),
	CONSTRAINT "season_forecast_failures_cutoff_check" CHECK ("season_forecast_failures"."season" > 0 and isfinite("season_forecast_failures"."data_cutoff"))
);
--> statement-breakpoint
ALTER TABLE "season_forecast_failures" ADD CONSTRAINT "season_forecast_failures_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE no action ON UPDATE no action;