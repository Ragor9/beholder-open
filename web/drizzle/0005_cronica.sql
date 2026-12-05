CREATE TABLE "feitos" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "feitos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"guilda" text NOT NULL,
	"dia" date NOT NULL,
	"texto" text NOT NULL,
	"situacao" text DEFAULT 'finalizado' NOT NULL,
	"assunto" text,
	"missao_id" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "relatorios" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "relatorios_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"guilda" text NOT NULL,
	"de" date NOT NULL,
	"ate" date NOT NULL,
	"titulo" text NOT NULL,
	"texto" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "feitos" ADD CONSTRAINT "feitos_guilda_guildas_slug_fk" FOREIGN KEY ("guilda") REFERENCES "public"."guildas"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feitos" ADD CONSTRAINT "feitos_missao_id_missoes_id_fk" FOREIGN KEY ("missao_id") REFERENCES "public"."missoes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relatorios" ADD CONSTRAINT "relatorios_guilda_guildas_slug_fk" FOREIGN KEY ("guilda") REFERENCES "public"."guildas"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feitos_guilda_dia_idx" ON "feitos" USING btree ("guilda","dia");--> statement-breakpoint
CREATE UNIQUE INDEX "relatorios_guilda_periodo_idx" ON "relatorios" USING btree ("guilda","de","ate");