ALTER TABLE "campaigns" DROP CONSTRAINT "campaigns_game_type_check";--> statement-breakpoint
ALTER TABLE "game_outcomes" ADD COLUMN "choice" integer;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_game_type_check" CHECK (game_type in ('spin-win', 'scratch-win', 'mystery-box'));--> statement-breakpoint
ALTER TABLE "game_outcomes" ADD CONSTRAINT "game_outcomes_choice_check" CHECK (choice is null or (choice >= 0 and choice < 8));