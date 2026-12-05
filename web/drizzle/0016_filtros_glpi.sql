CREATE TABLE "filtros_glpi" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "filtros_glpi_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"usuario_id" integer NOT NULL,
	"guilda" text NOT NULL,
	"nome" text NOT NULL,
	"criterios" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "filtros_glpi" ADD CONSTRAINT "filtros_glpi_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "filtros_glpi_usuario_guilda_idx" ON "filtros_glpi" USING btree ("usuario_id","guilda");