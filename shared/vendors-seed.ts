// Cavendis point of view på leverantörer. Källa: ERP onepagers (Cavendi), omskrivna till generella texter.
// Poäng 1-5 per standarddimension. Redigeras i appen under Bibliotek > Leverantörer.
import type { PriceSheet } from "./costModel.ts";

export const STANDARD_DIMENSIONS = [
  { key: "eko", name: "Ekonomiprocesser & automation", description: "Redovisning, reskontra, bokslut och automation av ekonomiflöden.", weight: 25, kind: "functional" as const },
  { key: "rap", name: "Rapportering, budget & analys", description: "Budget, prognos, uppföljning och verksamhetsrapportering.", weight: 20, kind: "functional" as const },
  { key: "int", name: "Integrationer & teknisk plattform", description: "API:er, integrationer, molnplattform, säkerhet och drift.", weight: 15, kind: "functional" as const },
  { key: "partner", name: "Svenskt partnerekosystem", description: "Tillgång till partners, konsulter och kompetens i Sverige.", weight: 10, kind: "functional" as const },
  { key: "prop", name: "Proportionerlighet", description: "Hur väl lösningens storlek, komplexitet och förvaltningsbehov passar kundens storlek och organisation.", weight: 10, kind: "functional" as const },
  { key: "cost", name: "Kostnad", description: "Total kostnad över avtalstiden (implementation och löpande kostnader). Räknas fram ur prisbilden.", weight: 20, kind: "cost" as const },
];

export const COST_LEVELS = ["Låg", "Låg till medel", "Medel", "Medel till hög", "Hög"] as const;

export interface VendorSeed {
  name: string;
  origin: string;
  country: string;
  owner: string;
  type: string;
  about: string[];
  strengths: string[];
  weaknesses: string[];
  references: string[];
  costLevel: (typeof COST_LEVELS)[number];
  costNote: string;
  contact: string[];
  partners: string[];
  scores: Record<string, number>;
  indicativePrice?: PriceSheet & { source: string; testdata?: boolean };
}

export const VENDOR_SEED: VendorSeed[] = [
  {
    name: "Visma Net",
    origin: "Norden",
    country: "Sverige",
    owner: "Visma",
    type: "Molnbaserat ERP",
    about: [
      "Molnbaserat affärssystem från Visma Software Nordic, lanserat 2012",
      "Moduler för ekonomi, logistik och projekt med öppet API",
      "En av Vismas två prioriterade ERP-produkter i Norden, tillsammans med Business NXT",
    ],
    strengths: [
      "Stark automation inom leverantörsfakturor, bank, betalningar och periodisering",
      "Nordisk lokalisering och proportionerlig lösning för svenska koncerner med få legala enheter",
      "Bevisad inom skolsektorn, bland annat hos Kunskapsskolan med integration till SchoolSoft",
      "Brett partnernät och god tillgång till kompetens i Sverige",
    ],
    weaknesses: [
      "Inbyggd budgetering och verksamhetsrapportering kan vara för enkel för avancerad personalbaserad planering",
      "Budget och rapportering löses ofta med tillägg (t.ex. OneStop Reporting), vilket ger fler komponenter",
      "Risk för uppdelad lösning om målet är ett samlat verktyg",
    ],
    references: ["Kunskapsskolan (Sverige) med SchoolSoft-integration, enligt tidigare underlag"],
    costLevel: "Medel",
    costNote: "Abonnemang per modul och användare. Implementation via Visma eller partner, offertbaserad.",
    contact: ["Tel: 040 664 03 70 (Visma Software)"],
    partners: ["Exsitec (Stockholm, Göteborg)", "Cloud Connection (Göteborg, verksam i Sverige och Norge)"],
    scores: { eko: 5, rap: 2, int: 4, partner: 5, prop: 4 },
    indicativePrice: {
      source: "TESTDATA: Cavendis exempel (Leverantör 1, testsiffror)",
      testdata: true,
      prices: { platform: 10000, entity: 3000, userFull: 100, userLimited: 50, voucher: 2, supplierInvoice: 1, invoiceE: 1, invoiceKivra: 2, invoicePdf: 2, invoiceOther: 5, bankPayment: 1, api: 30, reporting: 100, support: 100 },
      implementation: [
        { phase: "Analys och lösningsdesign", hours: 20, rate: 1000 },
        { phase: "Konfiguration och uppsättning", hours: 25, rate: 1000 },
      ],
    },
  },
  {
    name: "Unit4 ERPx",
    origin: "Europa",
    country: "Nederländerna",
    owner: "Unit4 (privatägt)",
    type: "Molnbaserat ERP på Azure",
    about: [
      "Unit4 (tidigare Agresso) med över 5 000 kunder globalt",
      "ERPx är en molnplattform byggd för personalintensiva organisationer",
      "Fokus på tjänsteföretag, ideell sektor, högre utbildning och offentlig sektor",
    ],
    strengths: [
      "Mycket flexibel ekonomimodell för kostnadsställen, enheter och organisationsförändringar",
      "Ekonomi, HR, projekt, inköp och FP&A i samma plattform",
      "Standardiserad leveransmodell (Success4U), vissa projekt levererade på 90 dagar",
      "DataHub ger styrd åtkomst till data i Power BI",
    ],
    weaknesses: [
      "Högre implementations-, licens- och förvaltningskostnad än renodlade ekonomisystem",
      "Risk att projektet överdesignas med moduler utanför scope",
      "Kräver mer omfattande intern förvaltning än vad en mindre ekonomifunktion normalt har",
    ],
    references: ["Starkt inom universitet och högre utbildning internationellt och i Norden. Svenska referenser i kundens bransch bör efterfrågas."],
    costLevel: "Hög",
    costNote: "Abonnemang samt ett större implementationsprojekt.",
    contact: ["Tel: +46 8 55 333 100"],
    partners: ["Främst Unit4 direkt (Solna, Sundsvall)", "Inga svenska implementationspartners verifierade"],
    scores: { eko: 4, rap: 4, int: 4, partner: 2, prop: 4 },
    indicativePrice: {
      source: "TESTDATA: påhittade siffror för att visa funktionen",
      testdata: true,
      prices: { platform: 25000, entity: 5000, userFull: 450, userLimited: 150, voucher: 0, supplierInvoice: 1.5, invoiceE: 1, invoiceKivra: 3, invoicePdf: 1, invoiceOther: 6, bankPayment: 0, api: 500, reporting: 3000, support: 6000 },
      implementation: [
        { phase: "Projektledning", hours: 200, rate: 1500 },
        { phase: "Analys och lösningsdesign", hours: 300, rate: 1500 },
        { phase: "Konfiguration och uppsättning", hours: 500, rate: 1400 },
        { phase: "Integrationer", hours: 200, rate: 1400 },
        { phase: "Datamigrering", hours: 150, rate: 1300 },
      ],
    },
  },
  {
    name: "Microsoft Dynamics 365 Business Central",
    origin: "USA",
    country: "USA",
    owner: "Microsoft",
    type: "Molnbaserat ERP",
    about: [
      "Microsofts affärssystem för små och medelstora företag",
      "Säljs och implementeras via partners, kompletteras med appar från AppSource",
      "Bred funktionalitet för ekonomi, inköp, projekt och lager",
    ],
    strengths: [
      "Stark integration med Microsofts verktyg (Excel, Power BI, Power Automate) och övrig Microsoftmiljö",
      "Tillräcklig ekonomifunktionalitet och dimensionshantering för en relativt enkel bolagsstruktur",
      "Stort svenskt partnerutbud och god tillgång till kompetens",
    ],
    weaknesses: [
      "Standardbudgeteringen är relativt Excelorienterad och kan behöva kompletteras",
      "Fakturaautomation, FP&A och verksamhetsrapportering riskerar att kräva flera tillägg",
      "Kvaliteten styrs i hög grad av vald partner",
      "Amerikansk leverantör, vilket kan gå emot en preferens för nordisk eller europeisk leverantör",
    ],
    references: ["Inga verifierade svenska referenser i skolsektorn. Bör efterfrågas via partners."],
    costLevel: "Låg till medel",
    costNote: "Låg till medel licens. Implementationskostnaden varierar kraftigt mellan partners.",
    contact: ["Endast via partnerbolag", "Microsoft hänvisar till partnersök"],
    partners: ["Softronic (Stockholm, Göteborg, Malmö, Sundsvall, Karlstad, Visby), arbetar bland annat med utbildning och offentlig sektor", "GNS Sweden (Stockholm)"],
    scores: { eko: 3, rap: 2, int: 4, partner: 5, prop: 4 },
  },
  {
    name: "Visma Control Edge",
    origin: "Norden",
    country: "Sverige",
    owner: "Visma",
    type: "Molnbaserat ekonomisystem",
    about: [
      "Bygger på det etablerade Visma Control, men på en ny molnplattform",
      "Riktar sig till större företag och koncerner",
      "Utvecklas i Sverige av Visma Software",
    ],
    strengths: [
      "Renodlat svenskt ekonomisystem med redovisning, reskontra, anläggningar, budget, prognos och rapportering",
      "Integrerad fakturahantering och attest minskar behovet av externa komponenter",
      "Arv från Visma Control, som är välkänt i svenska organisationer",
    ],
    weaknesses: [
      "Budget och prognos kan vara otillräckligt för avancerad personal- och volymplanering",
      "Mindre integrations-, partner- och kompetensekosystem än Visma Net och Microsoft",
      "Visma Software Nordic lyfter Visma Net och Business NXT som huvudprodukter, roadmap bör bekräftas",
    ],
    references: ["Inga verifierade referenser i skolsektorn. Bör efterfrågas från Visma."],
    costLevel: "Medel",
    costNote: "Offertbaserad prissättning.",
    contact: ["Tel: 040 664 03 70 (Visma Software)"],
    partners: ["Visma direkt", "Exsitec (Stockholm, Göteborg), första externa partner"],
    scores: { eko: 4, rap: 3, int: 3, partner: 3, prop: 4 },
  },
  {
    name: "Xledger",
    origin: "Norden",
    country: "Norge",
    owner: "Xledger (grundarägt)",
    type: "Molnbaserat ekonomisystem",
    about: [
      "Grundat i Norge 2000, helt molnbaserat från start",
      "Över 10 000 kunder, alla på samma ständigt uppdaterade version",
      "Kontor i Norge, Sverige, Finland, Storbritannien och USA",
    ],
    strengths: [
      "Sammanhållen lösning för redovisning, bank, fakturaflöden, attest, budget och rapportering",
      "Konsolidering i realtid och byggt för verksamheter med många enheter",
      "Läringsverkstedet, Norges största privata förskolekedja med omkring 230 förskolor, använder Xledger centralt",
      "Rollbaserade dashboards för lokala budgetansvariga",
    ],
    weaknesses: [
      "Personalbudgetering med löner, FTE, sociala avgifter och vakanser kan kräva kompletterande FP&A",
      "Mindre svenskt partner- och kompetensekosystem än Visma och Microsoft",
    ],
    references: ["Läringsverkstedet (Norge). Uttalat erbjudande för skolkoncerner och förskolegrupper i Storbritannien."],
    costLevel: "Medel",
    costNote: "Leverantören lyfter snabb implementation utan stora konsultteam.",
    contact: ["Kontaktformulär på xledger.com/se (telefon och e-post ej publicerat)"],
    partners: ["Främst Xledger direkt (Solna)", "VIEW Group, partner mot kommuner i Norge och Sverige"],
    scores: { eko: 5, rap: 4, int: 4, partner: 2, prop: 4 },
    indicativePrice: {
      source: "TESTDATA: Cavendis exempel (Leverantör 2, testsiffror)",
      testdata: true,
      prices: { platform: 12000, entity: 4000, userFull: 200, userLimited: 100, voucher: 1.5, supplierInvoice: 1, invoiceE: 0.5, invoiceKivra: 3, invoicePdf: 0.5, invoiceOther: 5, bankPayment: 1.5, api: 100, reporting: 50, support: 1000 },
      implementation: [
        { phase: "Analys och lösningsdesign", hours: 10, rate: 1200 },
        { phase: "Konfiguration och uppsättning", hours: 15, rate: 1500 },
      ],
    },
  },
  {
    name: "Oracle NetSuite",
    origin: "USA",
    country: "USA",
    owner: "Oracle",
    type: "Molnbaserat ERP",
    about: [
      "Ett av de första molnbaserade affärssystemen, ägt av Oracle",
      "OneWorld hanterar många bolag, valutor och länder",
      "Stor global kundbas, främst växande och internationella bolag",
    ],
    strengths: [
      "Moget molnbaserat ekonomisystem med stark redovisning, rapportering och finansiell automation",
      "Stark integrations- och konfigurationsplattform",
      "Skalar väl om bolagsstrukturen växer",
    ],
    weaknesses: [
      "Mycket av styrkan ligger i global flerbolagshantering, valutor och kommersiella processer, som inte alltid är relevant för svenska kunder",
      "Relativt hög kostnad och komplexitet för ett rent ekonomisystemsbyte",
      "Amerikansk leverantör, svensk lokalisering hanteras ofta via tillägg",
    ],
    references: ["Inga verifierade svenska referenser i skolsektorn."],
    costLevel: "Hög",
    costNote: "Årlig licens samt implementation via Oracle eller partner.",
    contact: ["Tel: +46 8 477 3367"],
    partners: ["Xperitus (Jönköping, Göteborg, Stockholm)", "Addovation, nordisk NetSuite-partner med svensk verksamhet"],
    scores: { eko: 3, rap: 4, int: 4, partner: 3, prop: 2 },
  },
  {
    name: "CGI Raindance",
    origin: "Norden",
    country: "Sverige (CGI)",
    owner: "CGI",
    type: "Molnbaserat ekonomisystem",
    about: [
      "Svenskt ekonomisystem för offentlig sektor, levererat av CGI",
      "Används av kommuner, regioner och myndigheter, till exempel Försäkringskassan (2026)",
      "Levereras som molntjänst från CGI:s lokaler i Sverige",
    ],
    strengths: [
      "Hela ekonomiprocessen: löpande redovisning, bokslut, budget, prognos och uppföljning",
      "Byggt för många enheter: Norrköping kör kommunen och 13 bolag i samma lösning",
      "Svensk drift ger tydlig datahemvist",
    ],
    weaknesses: [
      "Byggt för offentlig sektor och upphandlingar, kan bli tungt för en privat koncern",
      "Starkt beroende av en leverantör (CGI)",
      "Kommersiella processer och privat koncernlogik är inte kärnan",
      "Anpassat för stora myndigheter och kommuner, kan bli för dyrt för mindre komplexa organisationer",
    ],
    references: ["Sydnärkes Utbildningsförbund (via Hallsbergs avtal) samt kommunala skolförvaltningar"],
    costLevel: "Medel till hög",
    costNote: "Hallsberg cirka 9 MSEK och Norrköping cirka 12 MSEK över sex år.",
    contact: ["E-post: info.se@cgi.com"],
    partners: ["CGI direkt, med kontor på många orter i Sverige", "Inga alternativa partners"],
    scores: { eko: 4, rap: 4, int: 3, partner: 2, prop: 3 },
  },
  {
    name: "Visma Business NXT",
    origin: "Norden",
    country: "Sverige",
    owner: "Visma",
    type: "Molnbaserat ERP",
    about: [
      "Nästa generation av Visma Business, nu som molnlösning",
      "Riktar sig till medelstora och större företag",
      "Används främst inom handel, distribution, tillverkning och logistik",
    ],
    strengths: [
      "Beprövad grund med lång historik från Visma Business",
      "Hanterar flera bolag och komplexa ekonomiflöden",
      "Strategisk produkt för Visma Software Nordic",
    ],
    weaknesses: [
      "Styrkan ligger i logistik och handel, vilket är mindre relevant för tjänste- och utbildningsverksamhet",
      "Budget och personalplanering kräver tillägg",
      "Installerad bas och kompetens är störst i Norge",
    ],
    references: ["Inga verifierade referenser i skolsektorn."],
    costLevel: "Medel",
    costNote: "Offertbaserad prissättning.",
    contact: ["Tel: 040 664 03 70 (Visma Software)"],
    partners: ["Exsitec (Stockholm, Göteborg), som köpte Visma-partnern Amesto Solutions i maj 2026"],
    scores: { eko: 3, rap: 2, int: 4, partner: 3, prop: 3 },
  },
  {
    name: "Fortnox",
    origin: "Norden",
    country: "Sverige",
    owner: "Fortnox",
    type: "Molnbaserad plattform",
    about: [
      "Marknadsledande molnplattform för små och medelstora företag i Sverige",
      "Bolagshanteraren samlar flera bolag under ett inlogg, Fortnox Koncern för konsolidering",
      "Över 450 integrerade system via partners",
    ],
    strengths: [
      "Låg tröskel: enkelt att använda och välkänt för många ekonomer",
      "Attestflöden och behörigheter per bolag, till exempel kunden Road Mobility Services med 43 bolag",
      "Kan passa enheter som sköter ekonomin själva, eventuellt i en hybridlösning",
    ],
    weaknesses: [
      "Byggt för mindre bolag, varje bolag är en separat databas",
      "Begränsad dimensionshantering och budget för koncernstyrning",
      "Best of breed med många tillägg riskerar en fragmenterad helhet",
    ],
    references: ["Inga verifierade koncernreferenser i skolsektorn."],
    costLevel: "Låg",
    costNote: "Låg licens. Kostnaden växer med antal bolag och tillägg.",
    contact: ["Tel: 0470 78 50 00"],
    partners: ["Redovisningsbyråer över hela landet, sök via fortnox.se", "Över 450 integrationspartners"],
    scores: { eko: 2, rap: 1, int: 4, partner: 5, prop: 2 },
  },
  {
    name: "Spiris (Visma)",
    origin: "Norden",
    country: "Sverige",
    owner: "Visma",
    type: "Molnbaserad ekonomiplattform",
    about: [
      "Tidigare Visma Spcs, bytte namn till Spiris i juni 2025",
      "Verksamt sedan 1984 med huvudkontor i Växjö",
      "Flera hundra tusen kunder, främst småföretag, föreningar och redovisningsbyråer",
    ],
    strengths: [
      "Svenskt och välkänt: många ekonomer har arbetat i Visma Spcs eller eEkonomi",
      "Koncernredovisning i molnet med automatisk konsolidering, eliminering av interna transaktioner och flera nivåer",
      "Låg kostnad och snabb uppstart",
      "Del av Visma, vilket ger en möjlig väg vidare till Visma Net",
    ],
    weaknesses: [
      "Byggt för småföretag, saknar djup dimensions- och budgethantering för koncernstyrning",
      "Varje bolag hanteras separat, koncernbilden skapas genom konsolidering i efterhand",
      "Liknar Fortnox i profil och är troligen otillräckligt som koncernsystem för medelstora och större koncerner",
    ],
    references: ["Inga verifierade koncernreferenser i skolsektorn."],
    costLevel: "Låg",
    costNote: "Koncernredovisning från 699 kr/mån plus 199 kr/mån per extra dotterbolag (listpris).",
    contact: ["Tel: 0470 70 60 00 (växel)", "Sälj via kontaktformulär på spiris.se/kontakt"],
    partners: ["Redovisningsbyråer över hela landet via Spiris byråerbjudande"],
    scores: { eko: 2, rap: 1, int: 3, partner: 5, prop: 2 },
  },
  {
    name: "Uniconta",
    origin: "Norden",
    country: "Danmark",
    owner: "BU (riskkapital) och grundaren",
    type: "Molnbaserat ERP",
    about: [
      "Danskt affärssystem grundat 2015 av Erik Damgaard",
      "Över 15 000 kunder och 1 500 partners enligt leverantören",
      "Moduler för ekonomi, order, lager, projekt och CRM",
    ],
    strengths: [
      "Prisvärt med låg licenskostnad",
      "Flexibelt: egna fält, tabeller och vyer utan programmering",
      "Europeisk ägare och leverantör",
    ],
    weaknesses: [
      "Sverige finns inte bland marknaderna på uniconta.com, ingen lokal närvaro",
      "Inga kända referenser i skolsektorn eller jämförbara koncerner",
      "Arkitekturen är delvis skrivbordsbaserad",
    ],
    references: ["Inga verifierade referenser i skolsektorn."],
    costLevel: "Låg",
    costNote: "",
    contact: ["Kontaktformulär på uniconta.com/contact (ingen svensk representation)"],
    partners: ["Inga svenska partners", "Starkast i Danmark och Norge"],
    scores: { eko: 2, rap: 2, int: 2, partner: 1, prop: 2 },
  },
];

/** Standardkoppling kravkategori/underkategori -> dimension (används när krav kopplas automatiskt). */
export function defaultDimensionFor(category: string, subcategory: string): string {
  const c = `${category} ${subcategory}`.toLowerCase();
  if (/rapport|budget|prognos|analys|bi\b/.test(c)) return "rap";
  if (/integration|plattform|drift|säkerhet|behörighet|data|migrering|tekn|användbar|mobil/.test(c)) return "int";
  if (/leverantör|partner|implementation|support|förvaltning/.test(c)) return "partner";
  if (/licens|avtal|kostnad|pris/.test(c)) return "cost";
  return "eko";
}
