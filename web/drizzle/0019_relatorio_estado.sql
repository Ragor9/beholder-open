ALTER TABLE "relatorios" ADD COLUMN "estado" text DEFAULT 'rascunho' NOT NULL;--> statement-breakpoint
ALTER TABLE "relatorios" ADD COLUMN "fechado_em" timestamp with time zone;--> statement-breakpoint
UPDATE "relatorios" SET "estado" = 'fechado', "fechado_em" = "atualizado_em";