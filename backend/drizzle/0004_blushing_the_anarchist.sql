ALTER TABLE "map_game_rounds" ADD COLUMN "answer_time_ms" integer;--> statement-breakpoint
ALTER TABLE "map_game_rounds" ADD COLUMN "is_correct" boolean;--> statement-breakpoint
ALTER TABLE "map_game_rounds" ADD COLUMN "distance_km" double precision;--> statement-breakpoint
ALTER TABLE "map_game_rounds" ADD COLUMN "base_points" integer;--> statement-breakpoint
ALTER TABLE "map_game_rounds" ADD COLUMN "points" integer;