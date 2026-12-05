CREATE TABLE "mesas" (
	"usuario_id" integer NOT NULL,
	"guilda" text NOT NULL,
	"dados" jsonb NOT NULL,
	"revisao" integer DEFAULT 1 NOT NULL,
	"atualizada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mesas_usuario_id_guilda_pk" PRIMARY KEY("usuario_id","guilda")
);
--> statement-breakpoint
ALTER TABLE "mesas" ADD CONSTRAINT "mesas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;