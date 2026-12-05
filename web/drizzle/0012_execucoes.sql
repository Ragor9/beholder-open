CREATE TABLE "consumo" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "consumo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"execucao_id" integer,
	"provedor" text NOT NULL,
	"modelo" text NOT NULL,
	"entrada" integer DEFAULT 0 NOT NULL,
	"saida" integer DEFAULT 0 NOT NULL,
	"cache_leitura" integer DEFAULT 0 NOT NULL,
	"cache_criacao" integer DEFAULT 0 NOT NULL,
	"custo_equiv_usd" real,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eventos_execucao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "eventos_execucao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"execucao_id" integer NOT NULL,
	"seq" integer NOT NULL,
	"tipo" text NOT NULL,
	"dados" jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "execucoes" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "execucoes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"sessao_id" integer NOT NULL,
	"usuario_id" integer,
	"pedido" text NOT NULL,
	"anexos" jsonb,
	"mensagem" text NOT NULL,
	"estado" text DEFAULT 'na_fila' NOT NULL,
	"erro" text,
	"parar_pedido" boolean DEFAULT false NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"iniciada_em" timestamp with time zone,
	"terminada_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "limites" (
	"provedor" text NOT NULL,
	"janela" text NOT NULL,
	"utilizacao" real,
	"renova_em" timestamp with time zone,
	"estado" text,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sessoes_agente" ALTER COLUMN "id_externo" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "consumo" ADD CONSTRAINT "consumo_execucao_id_execucoes_id_fk" FOREIGN KEY ("execucao_id") REFERENCES "public"."execucoes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventos_execucao" ADD CONSTRAINT "eventos_execucao_execucao_id_execucoes_id_fk" FOREIGN KEY ("execucao_id") REFERENCES "public"."execucoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execucoes" ADD CONSTRAINT "execucoes_sessao_id_sessoes_agente_id_fk" FOREIGN KEY ("sessao_id") REFERENCES "public"."sessoes_agente"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execucoes" ADD CONSTRAINT "execucoes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consumo_criado_idx" ON "consumo" USING btree ("criado_em");--> statement-breakpoint
CREATE UNIQUE INDEX "eventos_execucao_seq_idx" ON "eventos_execucao" USING btree ("execucao_id","seq");--> statement-breakpoint
CREATE INDEX "execucoes_sessao_idx" ON "execucoes" USING btree ("sessao_id");--> statement-breakpoint
CREATE INDEX "execucoes_estado_idx" ON "execucoes" USING btree ("estado");--> statement-breakpoint
CREATE UNIQUE INDEX "limites_provedor_janela_idx" ON "limites" USING btree ("provedor","janela");