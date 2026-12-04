ALTER TABLE "users" ADD COLUMN "status" text DEFAULT 'working' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "status_note" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "status_until" timestamp with time zone;