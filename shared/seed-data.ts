// TESTDATA: ersätts av Cavendis riktiga longlist (behov), kravbibliotek och kopplingar.
// Format behov:  kod | kategori | underkategori | rubrik | beskrivning | kopplade kravkoder (komma)
// Format krav:   kod | kategori | underkategori | rubrik | beskrivning | standardprioritet

export const NEEDS_TSV = `
B-001|Ekonomi & redovisning|Bokslut|Snabbare månadsbokslut|Korta tiden för månadsbokslut och minska manuella avstämningar.|K-001,K-002,K-040
B-002|Ekonomi & redovisning|Leverantörsreskontra|Automatiserad fakturahantering|Leverantörsfakturor ska tolkas, konteras och attesteras digitalt.|K-003,K-004,K-005
B-003|Ekonomi & redovisning|Kundreskontra|Effektiv kravhantering|Automatiska påminnelser och tydlig överblick över förfallna kundfordringar.|K-006
B-004|Ekonomi & redovisning|Budget & prognos|Integrerad budget och prognos|Budget och prognos ska kunna tas fram och följas upp mot utfall i samma lösning.|K-007,K-041
B-005|Ekonomi & redovisning|Koncern|Koncernredovisning|Stöd för flera bolag, valutor och koncernelimineringar.|K-008,K-009
B-006|Ekonomi & redovisning|Anläggning|Anläggningsregister|Hantering av inventarier och avskrivningar i systemet.|K-010
B-007|Inköp & leverantörer|Beställning|Strukturerat inköpsflöde|Ett sammanhållet flöde från behov till beställning, godsmottagning och faktura.|K-011,K-012,K-005
B-008|Inköp & leverantörer|Avtal|Avtals- och prisöverblick|Leverantörsavtal och avtalade priser ska vara sökbara och styra inköp.|K-013
B-009|Inköp & leverantörer|Leverantörsuppföljning|Uppföljning av leverantörer|Mäta leveransprecision och kvalitet per leverantör.|K-014,K-041
B-010|Inköp & leverantörer|E-handel|Elektronisk orderhantering|Skicka och ta emot order och orderbekräftelser elektroniskt.|K-015,K-031
B-011|Lager & logistik|Lagersaldo|Korrekta lagersaldon|Realtidssaldon per lagerplats med spårbar historik.|K-016,K-017
B-012|Lager & logistik|Plock & leverans|Effektivt plock|Systemstött plock och pack med streckkod/skanning.|K-018,K-019,K-037
B-013|Lager & logistik|Påfyllnad|Datadriven påfyllnad|Beställningsförslag baserade på förbrukning, ledtider och säkerhetslager.|K-020
B-014|Lager & logistik|Spårbarhet|Batch- och serienummerspårning|Spåra batch och serienummer genom hela flödet.|K-021
B-015|Lager & logistik|Transport|Transportbokning|Integrerad transportbokning och fraktsedlar.|K-022,K-031
B-016|Försäljning & kund|Order|Automatiserat orderflöde|Order ska registreras en gång och flöda till leverans och faktura.|K-023,K-024
B-017|Försäljning & kund|Pris|Flexibel prissättning|Kundspecifika priser, rabatter och kampanjer.|K-025
B-018|Försäljning & kund|E-handel|Integration mot e-handel|Order från webbshop ska flöda in automatiskt.|K-026,K-031
B-019|Försäljning & kund|Kund|Samlad kundbild|Samlad överblick över kund, order, fakturor och ärenden.|K-027
B-020|Produktion & planering|Planering|Kapacitetsplanering|Planering som tar hänsyn till maskin- och personalkapacitet.|K-028,K-029
B-021|Produktion & planering|Material|Materialbehovsplanering (MRP)|Automatiska förslag på inköp och tillverkning baserat på behov.|K-020,K-029
B-022|Produktion & planering|Uppföljning|Uppföljning av tillverkningsorder|Rapportering av tid, material och kassation per order.|K-030,K-037
B-023|Projekt & tid|Projekt|Projektuppföljning|Följa upp intäkter och kostnader per projekt.|K-032,K-033
B-024|Projekt & tid|Tid|Tidrapportering|Enkel tidrapportering, även i mobilen, kopplad till projekt.|K-033,K-037
B-025|Rapportering & analys|Ledningsrapportering|Realtidsrapportering för ledning|Aktuella nyckeltal och dashboards utan manuellt Excel-arbete.|K-040,K-041
B-026|Rapportering & analys|Självservice|Självservice-analys|Användare ska själva kunna ta fram rapporter och analyser.|K-042
B-027|Integrationer & IT|Integration|Öppna integrationer|Standardiserade API:er för att koppla ihop system.|K-031,K-034
B-028|Integrationer & IT|Molntjänst|Molnbaserad lösning|Lösningen ska levereras som molntjänst med hög tillgänglighet.|K-035,K-036
B-029|Integrationer & IT|Säkerhet|Säker behörighetsstyrning|Rollbaserad behörighet och inloggning via befintlig identitetstjänst.|K-038,K-039
B-030|Integrationer & IT|Regelefterlevnad|GDPR och spårbarhet|Loggning av ändringar och stöd för GDPR.|K-039,K-043
B-031|Data & masterdata|Masterdata|Tydlig masterdatahantering|Gemensamma register med ägarskap och validering.|K-044,K-045
B-032|Data & masterdata|Migrering|Säker datamigrering|Historik och register ska kunna migreras med kvalitetssäkring.|K-046,K-052
B-033|Användare & arbetssätt|Användarvänlighet|Modern och enkel användarupplevelse|Intuitivt gränssnitt som minskar behovet av utbildning.|K-047
B-034|Användare & arbetssätt|Mobilitet|Mobil åtkomst|Godkänna, rapportera och söka information i mobilen.|K-037
B-035|Användare & arbetssätt|Automatisering|Automatisering av rutinuppgifter|Arbetsflöden och regler som minskar manuellt arbete.|K-004,K-048
B-036|Integrationer & IT|Leverantör|Långsiktig och stabil leverantör|Leverantör och partner med långsiktighet och referenser i branschen.|K-049,K-050,K-051
B-037|Integrationer & IT|Förvaltning|Förutsägbar förvaltning|Tydlig support, uppgraderingar och förvaltningsmodell.|K-053,K-054
B-038|Ekonomi & redovisning|Moms & skatt|Korrekt momshantering|Stöd för svensk moms, EU-handel och periodisk sammanställning.|K-009
`;

export const REQS_TSV = `
K-001|Funktionella krav|Ekonomi|Stöd för periodiseringar|Systemet ska stödja automatiska och återkommande periodiseringar.|should
K-002|Funktionella krav|Ekonomi|Avstämningsstöd|Systemet ska erbjuda stöd för avstämning av balanskonton med spårbarhet.|should
K-003|Funktionella krav|Ekonomi|Fakturatolkning|Systemet ska kunna ta emot och tolka leverantörsfakturor (PDF, e-faktura).|must
K-004|Funktionella krav|Ekonomi|Konteringsregler|Systemet ska kunna föreslå kontering utifrån regler och historik.|should
K-005|Funktionella krav|Ekonomi|Digitalt attestflöde|Systemet ska ha konfigurerbart attestflöde med beloppsgränser.|must
K-006|Funktionella krav|Ekonomi|Påminnelse och inkasso|Systemet ska hantera påminnelser, räntefakturor och export till inkasso.|should
K-007|Funktionella krav|Ekonomi|Budget och prognos|Systemet ska stödja budget och prognos per dimension med versionshantering.|should
K-008|Funktionella krav|Ekonomi|Flerbolagshantering|Systemet ska hantera flera bolag med koncerninterna transaktioner.|must
K-009|Funktionella krav|Ekonomi|Valuta och moms|Systemet ska hantera flera valutor samt svensk och EU-moms.|must
K-010|Funktionella krav|Ekonomi|Anläggningsreskontra|Systemet ska hantera anläggningstillgångar och avskrivningsplaner.|nice
K-011|Funktionella krav|Inköp|Inköpsanmodan|Användare ska kunna registrera inköpsbehov som godkänns innan beställning.|should
K-012|Funktionella krav|Inköp|Godsmottagning|Systemet ska stödja godsmottagning med avvikelsehantering.|must
K-013|Funktionella krav|Inköp|Avtalsregister|Systemet ska kunna hantera leverantörsavtal och avtalspriser.|should
K-014|Funktionella krav|Inköp|Leverantörsbedömning|Systemet ska kunna mäta leveransprecision och kvalitet per leverantör.|nice
K-015|Funktionella krav|Inköp|Elektronisk order|Systemet ska kunna skicka och ta emot order elektroniskt (t.ex. PEPPOL).|should
K-016|Funktionella krav|Lager|Lagerplatser|Systemet ska hantera flera lager och lagerplatser.|must
K-017|Funktionella krav|Lager|Inventering|Systemet ska stödja löpande och periodisk inventering.|must
K-018|Funktionella krav|Lager|Plocklistor|Systemet ska generera optimerade plocklistor.|should
K-019|Funktionella krav|Lager|Streckkodsstöd|Systemet ska stödja streckkods- och handdatorhantering.|should
K-020|Funktionella krav|Lager|Beställningsförslag|Systemet ska ta fram beställningsförslag utifrån behov och ledtider.|should
K-021|Funktionella krav|Lager|Batch och serienummer|Systemet ska hantera batch- och serienummerspårning.|should
K-022|Funktionella krav|Lager|Transportintegration|Systemet ska kunna integreras med transportörer för bokning och fraktsedlar.|nice
K-023|Funktionella krav|Försäljning|Orderhantering|Systemet ska hantera order, leverans och fakturering i ett flöde.|must
K-024|Funktionella krav|Försäljning|Restorder|Systemet ska hantera restorder och delleveranser.|should
K-025|Funktionella krav|Försäljning|Prislistor och rabatter|Systemet ska hantera kundspecifika prislistor, rabatter och kampanjer.|must
K-026|Funktionella krav|Försäljning|E-handelskoppling|Systemet ska kunna integreras med e-handelsplattform för order, lager och pris.|should
K-027|Funktionella krav|Försäljning|Kundöversikt|Systemet ska ge en samlad vy över kundens order, fakturor och historik.|nice
K-028|Funktionella krav|Produktion|Kapacitetsplanering|Systemet ska stödja planering mot resurs- och maskinkapacitet.|should
K-029|Funktionella krav|Produktion|MRP|Systemet ska stödja materialbehovsplanering.|should
K-030|Funktionella krav|Produktion|Tillverkningsrapportering|Systemet ska stödja rapportering av tid, material och kassation.|should
K-031|Tekniska krav|Integration|Öppna API:er|Systemet ska tillhandahålla dokumenterade REST-API:er.|must
K-032|Funktionella krav|Projekt|Projektredovisning|Systemet ska hantera projektbudget, utfall och prognos.|should
K-033|Funktionella krav|Projekt|Tidrapportering|Systemet ska ha tidrapportering kopplad till projekt och lön.|should
K-034|Tekniska krav|Integration|Integrationsplattform|Leverantören ska beskriva integrationsplattform och standardkopplingar.|should
K-035|Tekniska krav|Plattform & drift|SaaS-leverans|Lösningen ska levereras som molntjänst (SaaS).|must
K-036|Tekniska krav|Plattform & drift|Tillgänglighet|Leverantören ska garantera minst 99,5 % tillgänglighet.|must
K-037|Användbarhet|Mobilitet|Mobilapp|Systemet ska erbjuda mobil åtkomst för relevanta funktioner.|should
K-038|Tekniska krav|Säkerhet & behörighet|Single sign-on|Systemet ska stödja SSO via Microsoft Entra ID.|must
K-039|Tekniska krav|Säkerhet & behörighet|Rollbaserad behörighet och logg|Systemet ska ha rollbaserad behörighet och ändringslogg.|must
K-040|Funktionella krav|Rapportering|Standardrapporter|Systemet ska ha standardrapporter för ekonomi och verksamhet.|must
K-041|Funktionella krav|Rapportering|Dashboards|Systemet ska erbjuda konfigurerbara dashboards med nyckeltal.|should
K-042|Funktionella krav|Rapportering|BI-koppling|Data ska kunna exponeras mot BI-verktyg (t.ex. Power BI).|should
K-043|Tekniska krav|Säkerhet & behörighet|GDPR|Systemet ska stödja gallring och registerutdrag enligt GDPR.|must
K-044|Tekniska krav|Data & migrering|Masterdatavalidering|Systemet ska kunna validera masterdata vid registrering.|should
K-045|Tekniska krav|Data & migrering|Dataägarskap|Systemet ska stödja godkännandeflöde för ändringar i register.|nice
K-046|Tekniska krav|Data & migrering|Migreringsverktyg|Leverantören ska tillhandahålla verktyg och metod för datamigrering.|must
K-047|Användbarhet|Användarupplevelse|Modernt gränssnitt|Systemet ska ha ett webbaserat, modernt och responsivt gränssnitt.|should
K-048|Funktionella krav|Ekonomi|Arbetsflöden|Systemet ska stödja konfigurerbara arbetsflöden och notifieringar.|should
K-049|Leverantör & avtal|Leverantör|Referenser|Leverantören ska kunna visa minst tre referenser i liknande bransch.|must
K-050|Leverantör & avtal|Leverantör|Finansiell stabilitet|Leverantören ska redovisa ekonomisk ställning.|should
K-051|Leverantör & avtal|Leverantör|Lokal närvaro|Partnern ska ha svensktalande konsulter och support.|should
K-052|Leverantör & avtal|Implementation|Implementationsmetod|Leverantören ska beskriva metod, faser och roller för implementation.|must
K-053|Leverantör & avtal|Support & förvaltning|Supportmodell|Leverantören ska beskriva supportnivåer, öppettider och SLA.|must
K-054|Leverantör & avtal|Support & förvaltning|Uppgraderingar|Leverantören ska beskriva uppgraderingscykel och påverkan på anpassningar.|should
K-055|Leverantör & avtal|Licensmodell|Transparent licensmodell|Leverantören ska redovisa licensmodell och prisutveckling över avtalstiden.|must
`;
