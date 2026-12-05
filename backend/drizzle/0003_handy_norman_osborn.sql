CREATE TABLE "game_result_answers" (
	"result_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"question_id" integer NOT NULL,
	"category" "question_category" NOT NULL,
	"is_correct" boolean NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"distance_km" double precision,
	"answer_time_ms" integer,
	"base_points" integer DEFAULT 0 NOT NULL,
	"hint_used" boolean DEFAULT false NOT NULL,
	CONSTRAINT "game_result_answers_result_id_position_pk" PRIMARY KEY("result_id","position")
);
--> statement-breakpoint
CREATE TABLE "game_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"level" integer DEFAULT 1 NOT NULL,
	"points" integer NOT NULL,
	"correct_answers" integer NOT NULL,
	"total_questions" integer NOT NULL,
	"duration_ms" integer,
	"played_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_results_level_chk" CHECK ("game_results"."level" between 1 and 3)
);
--> statement-breakpoint
CREATE TABLE "map_game_rounds" (
	"game_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"question_id" integer NOT NULL,
	"shown_at" timestamp with time zone,
	"answered_at" timestamp with time zone,
	"answer_lng" double precision,
	"answer_lat" double precision,
	CONSTRAINT "map_game_rounds_game_id_position_pk" PRIMARY KEY("game_id","position")
);
--> statement-breakpoint
CREATE TABLE "map_games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mode" text NOT NULL,
	"level" integer DEFAULT 1 NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "map_games_level_chk" CHECK ("map_games"."level" between 1 and 3)
);
--> statement-breakpoint
ALTER TABLE "game_result_answers" ADD CONSTRAINT "game_result_answers_result_id_game_results_id_fk" FOREIGN KEY ("result_id") REFERENCES "public"."game_results"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_results" ADD CONSTRAINT "game_results_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_game_rounds" ADD CONSTRAINT "map_game_rounds_game_id_map_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."map_games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "game_result_answers_category_idx" ON "game_result_answers" USING btree ("category");--> statement-breakpoint
CREATE INDEX "game_results_user_played_idx" ON "game_results" USING btree ("user_id","played_at");--> statement-breakpoint
CREATE INDEX "game_results_user_mode_idx" ON "game_results" USING btree ("user_id","mode");--> statement-breakpoint
CREATE INDEX "game_results_leaderboard_idx" ON "game_results" USING btree ("mode","level","points");