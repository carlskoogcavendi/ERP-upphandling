export type Priority = "must" | "should" | "nice";

export const PRIORITIES: { id: Priority; label: string; short: string }[] = [
  { id: "must", label: "Must have", short: "Must" },
  { id: "should", label: "Should have", short: "Should" },
  { id: "nice", label: "Nice to have", short: "Nice" },
];

export interface Need {
  id: number;
  code: string;
  category: string;
  subcategory: string;
  title: string;
  description: string;
  /** Projekt där behovet skapades, om det är projektspecifikt (ej i gemensam longlist). */
  project_id: number | null;
  requirement_ids?: number[];
}

export interface MasterRequirement {
  id: number;
  code: string;
  category: string;
  subcategory: string;
  title: string;
  description: string;
  default_priority: Priority;
}

export interface Project {
  id: number;
  name: string;
  customer: string;
  description: string;
  status: string;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
  stats?: ProjectStats;
  /** Kundens volymer för prisberäkning (prisbilaga, steg 3 och 4). */
  volumes?: import("./costModel").Volumes;
}

export interface ProjectStats {
  needs: number;
  responses: number;
  requirements: number;
  must: number;
  unmappedNeeds: number;
}

export interface ProjectRequirement {
  id: number;
  project_id: number;
  source_req_id: number | null;
  code: string;
  category: string;
  subcategory: string;
  title: string;
  description: string;
  priority: Priority;
  origin: "mapping" | "manual" | "ai";
  need_ids: number[];
  /** Bedömningsdimensioner kravet räknas in i (steg 3). */
  dimension_ids?: number[];
}

export interface AssessmentResponse {
  id: number;
  project_id: number;
  filename: string;
  uploaded_at: string;
  data: import("./assessment").AssessmentData;
}

export interface AiSuggestion {
  id: string;
  kind: "add" | "change";
  target_requirement_id: number | null;
  title: string;
  description: string;
  category: string;
  subcategory: string;
  priority: Priority;
  rationale: string;
  need_ids: number[];
  status?: "open" | "accepted" | "dismissed";
}

// ---------------------------------------------------------------- Steg 3 och 4

export type DimensionKind = "functional" | "cost";

export interface Dimension {
  id: number;
  project_id: number;
  /** Nyckel mot Cavendis POV-poäng (t.ex. "eko"), tom för egna dimensioner. */
  key: string;
  name: string;
  description: string;
  /** Vikt i procent. */
  weight: number;
  kind: DimensionKind;
}

export interface Vendor {
  id: number;
  name: string;
  origin: string;
  country: string;
  owner: string;
  type: string;
  about: string[];
  strengths: string[];
  weaknesses: string[];
  references: string[];
  costLevel: string;
  costNote: string;
  contact: string[];
  partners: string[];
  /** Cavendis POV per standarddimension (nyckel), 1-5. */
  scores: Record<string, number>;
  indicativePrice?: (import("./costModel").PriceSheet & { source: string; testdata?: boolean }) | null;
  updated_at: string;
  updated_by: string | null;
}

export type VendorStatus = "long" | "short" | "out";

export interface ProjectVendor {
  project_id: number;
  vendor_id: number;
  status: VendorStatus;
  note: string;
  /** Projektspecifik justering av indikativ poäng per dimension-id. */
  overrides: Record<number, number>;
}

export interface RfxAnswer {
  answer: string;
  comment: string;
}

export interface RfxResponse {
  id: number;
  project_id: number;
  vendor_id: number;
  kind: "RFI" | "RFP";
  filename: string;
  uploaded_at: string;
  /** Svar per projektkrav-id. */
  answers: Record<number, RfxAnswer>;
  price: import("./costModel").PriceSheet;
  vendorInfo: Record<string, string>;
  testdata?: boolean;
}

export interface DimensionSuggestion {
  id: string;
  kind: "link" | "new_dimension";
  requirement_id: number | null;
  dimension_id: number | null;
  name: string;
  description: string;
  rationale: string;
  status?: "open" | "accepted" | "dismissed";
}
