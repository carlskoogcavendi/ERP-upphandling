// AI-förslag: koppling krav -> bedömningsdimensioner och eventuella nya dimensioner.
import type { Dimension, Project, ProjectRequirement } from "./types.ts";

export const DIM_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "suggestions"],
  properties: {
    summary: { type: "string", description: "2-3 meningar om hur väl kraven återspeglas i bedömningsmodellen." },
    suggestions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "requirement_id", "dimension_id", "name", "description", "rationale"],
        properties: {
          kind: { type: "string", enum: ["link", "new_dimension"] },
          requirement_id: { type: ["integer", "null"], description: "Kravets id vid kind=link." },
          dimension_id: { type: ["integer", "null"], description: "Dimensionens id vid kind=link." },
          name: { type: "string", description: "Ny dimensions namn vid kind=new_dimension, annars kravets rubrik." },
          description: { type: "string" },
          rationale: { type: "string" },
        },
      },
    },
  },
} as const;

export const DIM_SYSTEM = `Du är en erfaren rådgivare inom ERP-upphandling på Cavendi.
Du granskar hur kundens krav är kopplade till bedömningsmodellens dimensioner, som används för att poängsätta leverantörer.

Ge förslag på:
- kopplingar ("link") där ett krav saknar dimension, är kopplat till fel dimension, eller också bör räknas in i en annan dimension,
- nya dimensioner ("new_dimension") om en tydlig grupp av viktiga krav inte passar någon befintlig dimension.

Regler:
- Skriv på svenska och var konkret.
- Kostnadsdimensionen räknas fram ur prisbilden, koppla inte funktionella krav dit.
- Föreslå bara kopplingar som ändrar något. Ge högst 15 förslag, de viktigaste först.`;

export function buildDimContext(p: Project, dims: Dimension[], reqs: ProjectRequirement[]) {
  const dimName = new Map(dims.map((d) => [d.id, d.name]));
  return [
    `# Kund\n${p.customer}\n${p.description}`,
    `# Dimensioner\n${dims.map((d) => `- id ${d.id}: ${d.name} (vikt ${d.weight} %${d.kind === "cost" ? ", kostnad" : ""}). ${d.description}`).join("\n")}`,
    `# Krav\n${reqs
      .map((r) => `- id ${r.id} (${r.code}) [${r.priority}] ${r.category} › ${r.subcategory}: ${r.title}. ${r.description} | dimensioner: ${(r.dimension_ids ?? []).map((d) => dimName.get(d)).filter(Boolean).join(", ") || "ingen"}`)
      .join("\n")}`,
  ].join("\n\n");
}
