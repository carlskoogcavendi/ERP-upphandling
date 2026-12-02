// Gemensam promptlogik för AI-förslag på krav (server: Anthropic SDK, förhandsvisning: Claude i webbläsaren).
import { areaAverages, isManual, type AssessmentData } from "./assessment.ts";
import type { AiSuggestion, Need, ProjectRequirement } from "./types.ts";

export interface AiInput {
  customer: string;
  description: string;
  needs: Need[];
  requirements: ProjectRequirement[];
  responses: AssessmentData[];
}

export const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "suggestions"],
  properties: {
    summary: { type: "string", description: "2-3 meningar om kravlistans täckning och de viktigaste luckorna." },
    suggestions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "target_requirement_id", "title", "description", "category", "subcategory", "priority", "rationale", "need_ids"],
        properties: {
          kind: { type: "string", enum: ["add", "change"] },
          target_requirement_id: { type: ["integer", "null"], description: "Kravets id vid kind=change, annars null." },
          title: { type: "string" },
          description: { type: "string", description: "Kravtext formulerad som 'Systemet ska …' eller 'Leverantören ska …'." },
          category: { type: "string" },
          subcategory: { type: "string" },
          priority: { type: "string", enum: ["must", "should", "nice"] },
          rationale: { type: "string", description: "Varför förslaget behövs, med hänvisning till behov eller nuläge." },
          need_ids: { type: "array", items: { type: "integer" } },
        },
      },
    },
  },
} as const;

export const SYSTEM = `Du är en erfaren rådgivare inom ERP-upphandling på Cavendi, en svensk managementkonsultbyrå.
Du granskar en kravlista som tagits fram ur kundens valda behov och nulägesanalys inför en RFI/RFP.

Ge konkreta förslag på:
- nya krav ("add") där behov, låg mognad, manuella processer eller flaskhalsar inte täcks av befintliga krav,
- ändringar ("change") av befintliga krav som är otydliga, inte går att verifiera hos en leverantör, eller har en prioritet som inte matchar nuläget.

Regler:
- Skriv på svenska. Kravtexter ska vara verifierbara och leverantörsneutrala (inga produktnamn).
- Föreslå inte krav som redan finns med annan formulering.
- Använd befintliga kategorier och underkategorier när de passar.
- Hänvisa till behovens id i need_ids och förklara kopplingen till nuläget i rationale.
- Ge 5-12 förslag, de viktigaste först. Kvalitet före kvantitet.`;

export function buildContext(input: AiInput): string {
  const maturity = areaAverages(input.responses)
    .filter((a) => a.avg != null)
    .map((a) => `${a.name}: ${a.avg!.toFixed(1)} (spann ${a.min!.toFixed(1)}-${a.max!.toFixed(1)})`);
  const manual = input.responses.flatMap((r) => r.manualProcesses.filter(isManual).map((m) => `${m.process} [${m.area}, ${m.handling || "Manuellt"}, ${m.frequency}, ${m.hoursPerWeek ?? "?"} h/v${m.system ? `, idag i ${m.system}` : ""}]`));
  const bottlenecks = input.responses.flatMap((r) => r.bottlenecks.map((b) => `${b.description} [${b.area}, påverkan ${b.impact}]: ${b.consequence}`));

  return [
    `# Kund\n${input.customer}\n${input.description}`,
    `# Valda behov\n${input.needs.map((n) => `- id ${n.id} (${n.code}) ${n.category} › ${n.subcategory}: ${n.title}. ${n.description}`).join("\n")}`,
    `# Mognad per område (1-5, snitt av ${input.responses.length} respondenter)\n${maturity.join("\n") || "Ingen självskattning inläst."}`,
    `# Manuella processer\n${manual.join("\n") || "-"}`,
    `# Flaskhalsar\n${bottlenecks.join("\n") || "-"}`,
    `# Nuvarande kravlista\n${input.requirements
      .map((r) => `- id ${r.id} (${r.code}) [${r.priority}] ${r.category} › ${r.subcategory}: ${r.title}. ${r.description} (behov: ${r.need_ids.join(",") || "inga"})`)
      .join("\n")}`,
  ].join("\n\n");

}

let counter = 0;
const uid = () => (globalThis.crypto?.randomUUID?.() ?? `s${Date.now()}-${counter++}`);

/** Validerar och kompletterar modellens svar. */
export function normalizeSuggestions(parsed: { summary: string; suggestions: Omit<AiSuggestion, "id" | "status">[] }, input: AiInput) {
  const validNeeds = new Set(input.needs.map((n) => n.id));
  const validReqs = new Set(input.requirements.map((r) => r.id));
  return {
    summary: parsed.summary,
    suggestions: parsed.suggestions.map((s) => ({
      ...s,
      kind: s.kind === "change" && s.target_requirement_id != null && validReqs.has(s.target_requirement_id) ? "change" : "add",
      target_requirement_id: s.target_requirement_id != null && validReqs.has(s.target_requirement_id) ? s.target_requirement_id : null,
      need_ids: s.need_ids.filter((id) => validNeeds.has(id)),
      id: uid(),
      status: "open",
    })),
  };
}
