CREATE TABLE "aprovacoes" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "aprovacoes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"execucao_id" integer NOT NULL,
	"ferramenta" text NOT NULL,
	"entrada" jsonb NOT NULL,
	"estado" text DEFAULT 'pendente' NOT NULL,
	"decidida_por" integer,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"decidida_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "projetos" ADD COLUMN "modo" text DEFAULT 'leitura' NOT NULL;--> statement-breakpoint
ALTER TABLE "aprovacoes" ADD CONSTRAINT "aprovacoes_execucao_id_execucoes_id_fk" FOREIGN KEY ("execucao_id") REFERENCES "public"."execucoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aprovacoes" ADD CONSTRAINT "aprovacoes_decidida_por_usuarios_id_fk" FOREIGN KEY ("decidida_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "aprovacoes_execucao_idx" ON "aprovacoes" USING btree ("execucao_id");