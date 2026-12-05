CREATE TABLE "artefatos" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "artefatos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"guilda" text NOT NULL,
	"missao_id" integer,
	"desenvolvimento_id" integer,
	"titulo" text NOT NULL,
	"finalidade" text DEFAULT 'outro' NOT NULL,
	"provedor" text DEFAULT 'manual' NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"sessao_ia_id" integer,
	"tamanho" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "artefatos" ADD CONSTRAINT "artefatos_guilda_guildas_slug_fk" FOREIGN KEY ("guilda") REFERENCES "public"."guildas"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artefatos" ADD CONSTRAINT "artefatos_missao_id_missoes_id_fk" FOREIGN KEY ("missao_id") REFERENCES "public"."missoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artefatos" ADD CONSTRAINT "artefatos_desenvolvimento_id_desenvolvimentos_id_fk" FOREIGN KEY ("desenvolvimento_id") REFERENCES "public"."desenvolvimentos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artefatos" ADD CONSTRAINT "artefatos_sessao_ia_id_sessoes_ia_id_fk" FOREIGN KEY ("sessao_ia_id") REFERENCES "public"."sessoes_ia"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "artefatos_missao_idx" ON "artefatos" USING btree ("missao_id");--> statement-breakpoint
CREATE INDEX "artefatos_desenvolvimento_idx" ON "artefatos" USING btree ("desenvolvimento_id");