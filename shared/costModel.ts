// Kostnadsmodell enligt Cavendis prisbilaga: pris per kostnadsdrivare x kundens volymer, plus implementation.
// Används i RFI/RFP (prisbilaga), leverantörernas indikativa priser och jämförelser i steg 3 och 4.

export interface Volumes {
  legalEntities: number;
  fullUsers: number;
  limitedUsers: number;
  vouchers: number;
  supplierInvoices: number;
  invoicesEInvoice: number;
  invoicesKivra: number;
  invoicesPdf: number;
  invoicesOther: number;
  bankPayments: number;
  integrations: number;
  extraSupportHours: number;
}

export const VOLUME_FIELDS: { key: keyof Volumes; label: string; unit: string }[] = [
  { key: "legalEntities", label: "Legala enheter", unit: "bolag" },
  { key: "fullUsers", label: "Användare med full access", unit: "användare" },
  { key: "limitedUsers", label: "Användare med begränsad access", unit: "användare" },
  { key: "vouchers", label: "Verifikationer", unit: "antal per år" },
  { key: "supplierInvoices", label: "Leverantörsfakturor", unit: "antal per år" },
  { key: "invoicesEInvoice", label: "Kundfakturor, e-faktura", unit: "antal per år" },
  { key: "invoicesKivra", label: "Kundfakturor, Kivra", unit: "antal per år" },
  { key: "invoicesPdf", label: "Kundfakturor, PDF", unit: "antal per år" },
  { key: "invoicesOther", label: "Kundfakturor, övrigt (papper m.m.)", unit: "antal per år" },
  { key: "bankPayments", label: "Bankbetalningar (in och ut)", unit: "antal per år" },
  { key: "integrations", label: "Integrationer", unit: "antal" },
  { key: "extraSupportHours", label: "Extra support", unit: "timmar per år" },
];

/** Standardvolymer (testdata, från Cavendis exempel). Justeras per projekt. */
export const DEFAULT_VOLUMES: Volumes = {
  legalEntities: 2,
  fullUsers: 25,
  limitedUsers: 25,
  vouchers: 18000,
  supplierInvoices: 42000,
  invoicesEInvoice: 12000,
  invoicesKivra: 8000,
  invoicesPdf: 7000,
  invoicesOther: 2000,
  bankPayments: 2000,
  integrations: 4,
  extraSupportHours: 20,
};

export interface CostDriver {
  id: string;
  group: string;
  name: string;
  unit: string;
  /** Antal enheter per år givet kundens volymer. */
  annual: (v: Volumes) => number;
  hint?: string;
}

export const COST_DRIVERS: CostDriver[] = [
  { id: "platform", group: "Grundavgifter", name: "Grundlicens / plattform", unit: "per månad", annual: () => 12, hint: "Fast månadsavgift" },
  { id: "entity", group: "Grundavgifter", name: "Legala enheter / bolag", unit: "per bolag och månad", annual: (v) => v.legalEntities * 12 },
  { id: "userFull", group: "Användare", name: "Användarlicens, full access", unit: "per användare och månad", annual: (v) => v.fullUsers * 12 },
  { id: "userLimited", group: "Användare", name: "Användarlicens, begränsad access", unit: "per användare och månad", annual: (v) => v.limitedUsers * 12, hint: "Ange snittpris eller separera licenstyper i kommentar" },
  { id: "voucher", group: "Transaktioner", name: "Verifikationer", unit: "per verifikation", annual: (v) => v.vouchers },
  { id: "supplierInvoice", group: "Transaktioner", name: "Leverantörsfakturor", unit: "per faktura", annual: (v) => v.supplierInvoices },
  { id: "invoiceE", group: "Transaktioner", name: "Kundfakturor, e-faktura", unit: "per faktura", annual: (v) => v.invoicesEInvoice },
  { id: "invoiceKivra", group: "Transaktioner", name: "Kundfakturor, Kivra", unit: "per faktura", annual: (v) => v.invoicesKivra },
  { id: "invoicePdf", group: "Transaktioner", name: "Kundfakturor, PDF", unit: "per faktura", annual: (v) => v.invoicesPdf },
  { id: "invoiceOther", group: "Transaktioner", name: "Kundfakturor, övrigt", unit: "per faktura", annual: (v) => v.invoicesOther },
  { id: "bankPayment", group: "Transaktioner", name: "Bankbetalningar", unit: "per betalning", annual: (v) => v.bankPayments, hint: "In- och utbetalningar, om samma pris" },
  { id: "api", group: "Integrationer", name: "API / integrationer", unit: "per integration och månad", annual: (v) => v.integrations * 12 },
  { id: "reporting", group: "Tilläggsmoduler", name: "Rapportering / budgetverktyg", unit: "per månad", annual: () => 12 },
  { id: "contractBilling", group: "Tilläggsmoduler", name: "Avtalsfakturering", unit: "per månad", annual: () => 12 },
  { id: "allocation", group: "Tilläggsmoduler", name: "Kostnadsallokering", unit: "per månad", annual: () => 12 },
  { id: "support", group: "Support och förvaltning", name: "Supportavtal", unit: "per månad", annual: () => 12 },
  { id: "extraSupport", group: "Support och förvaltning", name: "Extra support", unit: "per timme", annual: (v) => v.extraSupportHours },
];

export const IMPLEMENTATION_PHASES = [
  "Projektledning",
  "Analys och lösningsdesign",
  "Konfiguration och uppsättning",
  "Integrationer",
  "Datamigrering",
  "Test",
  "Utbildning",
  "Driftstart och efterstöd",
];

export interface ImplementationRow {
  phase: string;
  hours: number | null;
  rate: number | null;
  comment?: string;
}

/** En prisbild: från leverantörens offert (RFI/RFP) eller indikativ (Cavendis tidigare underlag). */
export interface PriceSheet {
  prices: Record<string, number | null>;
  comments?: Record<string, string>;
  implementation: ImplementationRow[];
  /** Fast pris för implementation om leverantören angett det i stället för timmar. */
  implementationFixed?: number | null;
}

export interface Scenario {
  /** Procentuell förändring av användarvolymer, t.ex. 0.2 = +20 %. */
  userChange: number;
  /** Procentuell förändring av transaktionsvolymer. */
  transactionChange: number;
  years: number;
}

export const DEFAULT_SCENARIO: Scenario = { userChange: 0, transactionChange: 0, years: 5 };

export function scenarioVolumes(v: Volumes, s: Pick<Scenario, "userChange" | "transactionChange">): Volumes {
  const u = 1 + s.userChange;
  const t = 1 + s.transactionChange;
  return {
    ...v,
    fullUsers: Math.round(v.fullUsers * u),
    limitedUsers: Math.round(v.limitedUsers * u),
    vouchers: Math.round(v.vouchers * t),
    supplierInvoices: Math.round(v.supplierInvoices * t),
    invoicesEInvoice: Math.round(v.invoicesEInvoice * t),
    invoicesKivra: Math.round(v.invoicesKivra * t),
    invoicesPdf: Math.round(v.invoicesPdf * t),
    invoicesOther: Math.round(v.invoicesOther * t),
    bankPayments: Math.round(v.bankPayments * t),
  };
}

export interface CostResult {
  annual: number;
  implementation: number;
  total: number;
  lines: { id: string; name: string; unit: string; price: number | null; volume: number; cost: number }[];
  /** Antal kostnadsdrivare med angivet pris. */
  priced: number;
}

export function computeCost(sheet: PriceSheet | null | undefined, volumes: Volumes, years: number): CostResult | null {
  if (!sheet) return null;
  const lines = COST_DRIVERS.map((d) => {
    const price = sheet.prices[d.id] ?? null;
    const volume = d.annual(volumes);
    return { id: d.id, name: d.name, unit: d.unit, price, volume, cost: price != null ? price * volume : 0 };
  });
  const priced = lines.filter((l) => l.price != null).length;
  if (!priced && !sheet.implementation.some((r) => r.hours && r.rate) && !sheet.implementationFixed) return null;
  const annual = lines.reduce((a, l) => a + l.cost, 0);
  const implementation =
    sheet.implementationFixed ?? sheet.implementation.reduce((a, r) => a + (r.hours ?? 0) * (r.rate ?? 0), 0);
  return { annual, implementation, total: implementation + annual * years, lines, priced };
}

export const fmtSek = (n: number | null | undefined) =>
  n == null ? "-" : Math.round(n).toLocaleString("sv-SE").replace(/ /g, " ") + " kr";
export const fmtTkr = (n: number | null | undefined) =>
  n == null ? "-" : `${Math.round(n / 1000).toLocaleString("sv-SE").replace(/ /g, " ")} tkr`;
