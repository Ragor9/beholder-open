CREATE TABLE "contas_conectadas" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "contas_conectadas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"guilda" text NOT NULL,
	"provedor" text NOT NULL,
	"email" text NOT NULL,
	"refresh_cifrado" text NOT NULL,
	"acesso_cifrado" text,
	"acesso_expira_em" timestamp with time zone,
	"escopos" text NOT NULL,
	"conectada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contas_conectadas" ADD CONSTRAINT "contas_conectadas_guilda_guildas_slug_fk" FOREIGN KEY ("guilda") REFERENCES "public"."guildas"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contas_guilda_provedor_idx" ON "contas_conectadas" USING btree ("guilda","provedor");