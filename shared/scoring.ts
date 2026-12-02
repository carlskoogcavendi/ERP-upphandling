// Bedömningsmodell: poäng per leverantör och dimension, totalpoäng och kostnad.
// Indikativ bedömning: Cavendis POV och indikativ prisbild.
// Slutgiltig bedömning: RFI/RFP-svar per krav (viktat med prioritet) och offererad prisbild.
import { computeCost, type CostResult, type Scenario, type Volumes, scenarioVolumes } from "./costModel.ts";
import { COST_LEVELS } from "./vendors-seed.ts";
import type { Dimension, Priority, ProjectRequirement, ProjectVendor, RfxResponse, Vendor } from "./types.ts";

export const ANSWER_VALUE: Record<string, number> = {
  Standard: 1,
  Konfiguration: 0.85,
  Tredjepart: 0.6,
  Anpassning: 0.4,
  "Stöds ej": 0,
};
export const PRIORITY_WEIGHT: Record<Priority, number> = { must: 3, should: 2, nice: 1 };
const COST_LEVEL_SCORE: Record<string, number> = Object.fromEntries(COST_LEVELS.map((l, i) => [l, 5 - i]));

export type Mode = "indicative" | "final";

export interface DimScore {
  score: number | null;
  source: "pov" | "rfp" | "pris" | "kostnadsnivå" | "saknas";
  detail?: string;
}

export interface VendorResult {
  vendor: Vendor;
  pv: ProjectVendor;
  response: RfxResponse | null;
  dims: Record<number, DimScore>;
  /** 0-100 */
  total: number;
  cost: CostResult | null;
  costSource: "offert" | "indikativ" | null;
  mustFails: ProjectRequirement[];
  coverage: Record<Priority, { met: number; partial: number; total: number }>;
}

export interface ScoringInput {
  dims: Dimension[];
  vendors: Vendor[];
  projectVendors: ProjectVendor[];
  requirements: ProjectRequirement[];
  responses: RfxResponse[];
  volumes: Volumes;
  scenario?: Partial<Scenario>;
  mode: Mode;
  /** Multiplikator på kostnadsdimensionens vikt (priskänslighet). 1 = modellens vikt. */
  priceSensitivity?: number;
  /** Tillfälliga vikter per dimension-id (analys i steg 4). */
  weights?: Record<number, number>;
}

/** Senaste svar per leverantör: RFP före RFI, senast inläst först. */
export function latestResponse(responses: RfxResponse[], vendorId: number) {
  const own = responses.filter((r) => r.vendor_id === vendorId);
  return own.find((r) => r.kind === "RFP") ?? own.find((r) => r.kind === "RFI") ?? null;
}

export function effectiveWeights(dims: Dimension[], priceSensitivity = 1, override?: Record<number, number>) {
  const w: Record<number, number> = {};
  for (const d of dims) w[d.id] = (override?.[d.id] ?? d.weight) * (d.kind === "cost" ? priceSensitivity : 1);
  return w;
}

export function scoreVendors(inp: ScoringInput): VendorResult[] {
  const years = inp.scenario?.years ?? 5;
  const vols = scenarioVolumes(inp.volumes, { userChange: inp.scenario?.userChange ?? 0, transactionChange: inp.scenario?.transactionChange ?? 0 });
  const active = inp.projectVendors.filter((pv) => pv.status !== "out");
  const weights = effectiveWeights(inp.dims, inp.priceSensitivity ?? 1, inp.weights);

  const base = active
    .map((pv) => {
      const vendor = inp.vendors.find((v) => v.id === pv.vendor_id);
      if (!vendor) return null;
      const response = inp.mode === "final" ? latestResponse(inp.responses, vendor.id) : null;
      let cost: CostResult | null = null;
      let costSource: VendorResult["costSource"] = null;
      if (response) {
        cost = computeCost(response.price, vols, years);
        if (cost) costSource = "offert";
      }
      if (!cost && vendor.indicativePrice) {
        cost = computeCost(vendor.indicativePrice, vols, years);
        if (cost) costSource = "indikativ";
      }
      return { pv, vendor, response, cost, costSource };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);

  const minCost = Math.min(...base.map((b) => b.cost?.total ?? Infinity).filter((c) => c > 0));

  return base.map(({ pv, vendor, response, cost, costSource }) => {
    const dims: Record<number, DimScore> = {};
    const mustFails: ProjectRequirement[] = [];
    const coverage: VendorResult["coverage"] = { must: { met: 0, partial: 0, total: 0 }, should: { met: 0, partial: 0, total: 0 }, nice: { met: 0, partial: 0, total: 0 } };

    if (response) {
      for (const r of inp.requirements) {
        const a = response.answers[r.id]?.answer ?? "";
        const v = ANSWER_VALUE[a];
        coverage[r.priority].total++;
        if (v === 1 || v === 0.85) coverage[r.priority].met++;
        else if (v != null && v > 0) coverage[r.priority].partial++;
        if (r.priority === "must" && (a === "Stöds ej" || !a)) mustFails.push(r);
      }
    }

    for (const d of inp.dims) {
      if (d.kind === "cost") {
        if (cost && cost.total > 0 && Number.isFinite(minCost)) {
          dims[d.id] = { score: Math.max(0, Math.min(5, (5 * minCost) / cost.total)), source: "pris", detail: costSource === "offert" ? "Offererad prisbild" : "Indikativ prisbild" };
        } else if (COST_LEVEL_SCORE[vendor.costLevel] != null) {
          dims[d.id] = { score: COST_LEVEL_SCORE[vendor.costLevel], source: "kostnadsnivå", detail: `Indikativ kostnadsnivå: ${vendor.costLevel}` };
        } else dims[d.id] = { score: null, source: "saknas" };
        continue;
      }
      // Indikativt gäller alltid Cavendis POV (leverantörsbiblioteket), inga projektjusteringar.
      const pov = d.key ? vendor.scores[d.key] : undefined;
      const povScore: DimScore = pov != null ? { score: pov, source: "pov" } : { score: null, source: "saknas", detail: "Egen dimension utan POV-poäng. Bedöms via kopplade krav i slutlig bedömning." };
      if (inp.mode === "final" && response) {
        const linked = inp.requirements.filter((r) => (r.dimension_ids ?? []).includes(d.id));
        if (linked.length) {
          let num = 0, den = 0, answered = 0;
          for (const r of linked) {
            const w = PRIORITY_WEIGHT[r.priority];
            const v = ANSWER_VALUE[response.answers[r.id]?.answer ?? ""];
            den += w;
            if (v != null) {
              num += w * v;
              answered++;
            }
          }
          dims[d.id] = { score: den ? (5 * num) / den : null, source: "rfp", detail: `${answered} av ${linked.length} krav besvarade` };
          continue;
        }
      }
      dims[d.id] = povScore;
    }

    let num = 0, den = 0;
    for (const d of inp.dims) {
      const s = dims[d.id]?.score;
      if (s == null) continue;
      num += weights[d.id] * (s / 5);
      den += weights[d.id];
    }
    return { vendor, pv, response, dims, total: den ? (100 * num) / den : 0, cost, costSource, mustFails, coverage };
  }).sort((a, b) => b.total - a.total);
}

/** Bidrag per dimension till totalpoängen (för staplade staplar). */
export function contributions(r: VendorResult, dims: Dimension[], weights: Record<number, number>) {
  const den = dims.reduce((a, d) => a + (r.dims[d.id]?.score != null ? weights[d.id] : 0), 0) || 1;
  return dims.map((d) => ({ dim: d, value: r.dims[d.id]?.score != null ? (100 * weights[d.id] * (r.dims[d.id].score! / 5)) / den : 0 }));
}
