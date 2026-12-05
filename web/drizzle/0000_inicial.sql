CREATE TABLE "auditoria" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "auditoria_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"quando" timestamp with time zone DEFAULT now() NOT NULL,
	"origem" text NOT NULL,
	"ferramenta" text NOT NULL,
	"parametros" jsonb,
	"ok" boolean NOT NULL,
	"duracao_ms" integer NOT NULL,
	"resumo" text
);
--> statement-breakpoint
CREATE TABLE "corvos" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "corvos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"guilda" text NOT NULL,
	"texto" text NOT NULL,
	"quando" timestamp with time zone NOT NULL,
	"repeticao" text,
	"missao_id" integer,
	"disparado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guildas" (
	"slug" text PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"brasao" text NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "missoes" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "missoes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"guilda" text NOT NULL,
	"titulo" text NOT NULL,
	"rank" text DEFAULT 'C' NOT NULL,
	"status" text DEFAULT 'a_fazer' NOT NULL,
	"origem" text DEFAULT 'propria' NOT NULL,
	"vinculo" text,
	"solicitante" text,
	"area" text,
	"canal" text,
	"prazo" date,
	"notas" text,
	"triagem" boolean DEFAULT false NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"cumprida_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "resumos" (
	"missao_id" integer PRIMARY KEY NOT NULL,
	"problema" text NOT NULL,
	"feito" text NOT NULL,
	"falta" text NOT NULL,
	"gerado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "corvos" ADD CONSTRAINT "corvos_guilda_guildas_slug_fk" FOREIGN KEY ("guilda") REFERENCES "public"."guildas"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "corvos" ADD CONSTRAINT "corvos_missao_id_missoes_id_fk" FOREIGN KEY ("missao_id") REFERENCES "public"."missoes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missoes" ADD CONSTRAINT "missoes_guilda_guildas_slug_fk" FOREIGN KEY ("guilda") REFERENCES "public"."guildas"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resumos" ADD CONSTRAINT "resumos_missao_id_missoes_id_fk" FOREIGN KEY ("missao_id") REFERENCES "public"."missoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "missoes_guilda_status_idx" ON "missoes" USING btree ("guilda","status");