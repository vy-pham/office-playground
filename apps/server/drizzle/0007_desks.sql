CREATE TABLE "desks" (
	"room_id" text NOT NULL,
	"desk_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"decor" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"claimed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "desks_room_id_desk_id_pk" PRIMARY KEY("room_id","desk_id")
);
--> statement-breakpoint
ALTER TABLE "desks" ADD CONSTRAINT "desks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "desks_room_user_idx" ON "desks" USING btree ("room_id","user_id");