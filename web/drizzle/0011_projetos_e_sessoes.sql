CREATE TABLE "projetos" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "projetos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"guilda" text NOT NULL,
	"nome" text NOT NULL,
	"pasta" text NOT NULL,
	"descricao" text,
	"agente_padrao" text DEFAULT 'claude-code' NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessoes_agente" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sessoes_agente_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"projeto_id" integer NOT NULL,
	"provedor" text NOT NULL,
	"id_externo" text NOT NULL,
	"titulo" text NOT NULL,
	"criada_por" integer,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_uso_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projetos" ADD CONSTRAINT "projetos_guilda_guildas_slug_fk" FOREIGN KEY ("guilda") REFERENCES "public"."guildas"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes_agente" ADD CONSTRAINT "sessoes_agente_projeto_id_projetos_id_fk" FOREIGN KEY ("projeto_id") REFERENCES "public"."projetos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes_agente" ADD CONSTRAINT "sessoes_agente_criada_por_usuarios_id_fk" FOREIGN KEY ("criada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "projetos_guilda_idx" ON "projetos" USING btree ("guilda");--> statement-breakpoint
CREATE UNIQUE INDEX "sessoes_agente_externo_idx" ON "sessoes_agente" USING btree ("provedor","id_externo");--> statement-breakpoint
CREATE INDEX "sessoes_agente_projeto_idx" ON "sessoes_agente" USING btree ("projeto_id");