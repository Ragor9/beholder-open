CREATE TABLE "contas_trabalho" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "contas_trabalho_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"usuario_id" integer NOT NULL,
	"guilda" text NOT NULL,
	"email" text NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contas_trabalho" ADD CONSTRAINT "contas_trabalho_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contas_trabalho" ADD CONSTRAINT "contas_trabalho_guilda_guildas_slug_fk" FOREIGN KEY ("guilda") REFERENCES "public"."guildas"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contas_trabalho_usuario_guilda_idx" ON "contas_trabalho" USING btree ("usuario_id","guilda");