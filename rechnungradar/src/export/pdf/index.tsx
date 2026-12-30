import { pdf } from "@react-pdf/renderer";
import { assetUrl } from "@/lib/asset-url";
import { CheckReport, type CheckReportData } from "./check-report";
import { registerFonts } from "./parts";
import { PeriodReportDocument, type PeriodReportData } from "./period-report";

/** Erst bei Bedarf laden (import()), der PDF-Baukasten ist groß. Berichte entstehen komplett auf dem Gerät. */
const loadAppFonts = () => registerFonts((fileName) => assetUrl(`fonts/${fileName}`));

export function createCheckReport(data: CheckReportData): Promise<Blob> {
  loadAppFonts();
  return pdf(<CheckReport data={data} />).toBlob();
}

export function createPeriodReport(data: PeriodReportData): Promise<Blob> {
  loadAppFonts();
  return pdf(<PeriodReportDocument data={data} />).toBlob();
}
