CREATE TABLE "catches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"species" text NOT NULL,
	"weight_g" integer NOT NULL,
	"caught_at" timestamp with time zone DEFAULT now() NOT NULL,
	"released_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "catches" ADD CONSTRAINT "catches_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catches_user_idx" ON "catches" USING btree ("user_id","caught_at");--> statement-breakpoint
CREATE INDEX "catches_weight_idx" ON "catches" USING btree ("weight_g");