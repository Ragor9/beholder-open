CREATE TABLE "sessoes_ia" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sessoes_ia_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"guilda" text NOT NULL,
	"projeto_id" integer,
	"provedor" text NOT NULL,
	"id_externo" text NOT NULL,
	"arquivo" text NOT NULL,
	"pasta" text NOT NULL,
	"titulo" text NOT NULL,
	"inicio" timestamp with time zone,
	"fim" timestamp with time zone,
	"tamanho" integer DEFAULT 0 NOT NULL,
	"do_painel" boolean DEFAULT false NOT NULL,
	"estado" text DEFAULT 'nova' NOT NULL,
	"resumo" jsonb,
	"resumo_origem" text,
	"feito_id" integer,
	"atualizada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vinculos_sessao_ia" (
	"sessao_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"alvo_id" integer NOT NULL,
	CONSTRAINT "vinculos_sessao_ia_sessao_id_tipo_alvo_id_pk" PRIMARY KEY("sessao_id","tipo","alvo_id")
);
--> statement-breakpoint
ALTER TABLE "sessoes_ia" ADD CONSTRAINT "sessoes_ia_guilda_guildas_slug_fk" FOREIGN KEY ("guilda") REFERENCES "public"."guildas"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes_ia" ADD CONSTRAINT "sessoes_ia_projeto_id_projetos_id_fk" FOREIGN KEY ("projeto_id") REFERENCES "public"."projetos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes_ia" ADD CONSTRAINT "sessoes_ia_feito_id_feitos_id_fk" FOREIGN KEY ("feito_id") REFERENCES "public"."feitos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vinculos_sessao_ia" ADD CONSTRAINT "vinculos_sessao_ia_sessao_id_sessoes_ia_id_fk" FOREIGN KEY ("sessao_id") REFERENCES "public"."sessoes_ia"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sessoes_ia_externo_idx" ON "sessoes_ia" USING btree ("provedor","id_externo");--> statement-breakpoint
CREATE INDEX "sessoes_ia_guilda_idx" ON "sessoes_ia" USING btree ("guilda","estado");--> statement-breakpoint
CREATE INDEX "vinculos_sessao_ia_alvo_idx" ON "vinculos_sessao_ia" USING btree ("tipo","alvo_id");