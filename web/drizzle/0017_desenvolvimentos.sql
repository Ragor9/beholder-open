CREATE TABLE "desenvolvimentos" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "desenvolvimentos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"guilda" text NOT NULL,
	"titulo" text NOT NULL,
	"etapa" text DEFAULT 'levantamento' NOT NULL,
	"impedimento" text,
	"missao_id" integer,
	"secoes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"repositorio" text,
	"branch" text,
	"pr" integer,
	"commits" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"implantado_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "desenvolvimentos" ADD CONSTRAINT "desenvolvimentos_guilda_guildas_slug_fk" FOREIGN KEY ("guilda") REFERENCES "public"."guildas"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "desenvolvimentos" ADD CONSTRAINT "desenvolvimentos_missao_id_missoes_id_fk" FOREIGN KEY ("missao_id") REFERENCES "public"."missoes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "desenvolvimentos_guilda_etapa_idx" ON "desenvolvimentos" USING btree ("guilda","etapa");--> statement-breakpoint
CREATE INDEX "desenvolvimentos_missao_idx" ON "desenvolvimentos" USING btree ("missao_id");