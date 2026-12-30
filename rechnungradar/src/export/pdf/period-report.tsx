import { Text, View } from "@react-pdf/renderer";
import { findingCategoryLabel } from "@/domain/labels";
import { monthDate, periodText, type MonthFigures, type Period, type PeriodReport } from "@/domain/report";
import { signedAmount, type ProjectSummary } from "@/domain/stats";
import type { Finding, Member } from "@/domain/types";
import { formatDate, formatDateTime, formatEuro, formatMonth } from "@/lib/format";
import { forExport } from "../findings";
import { Facts, ReportDocument, ReportPage, Stats, styles, Table, type Column } from "./parts";

export interface PeriodReportData {
  companyName: string;
  createdBy: string;
  createdAt: string;
  period: Period;
  report: PeriodReport;
  months: MonthFigures[];
  summaries: ProjectSummary[];
  members: Member[];
}

export function PeriodReportDocument({ data }: { data: PeriodReportData }) {
  const { report, months, period } = data;
  const projectName = (finding: Finding) => data.summaries.find(({ project }) => project.id === finding.projectId)?.project.name ?? "";
  const rows = (findings: Finding[]) =>
    forExport(findings).map((finding) => {
      const amount = signedAmount(finding);
      return {
        key: finding.id,
        cells: [
          <View key="t">
            <Text style={styles.bold}>{finding.title}</Text>
            <Text style={styles.quiet}>{projectName(finding)}</Text>
          </View>,
          [finding.decidedAt && formatDate(finding.decidedAt), data.members.find((member) => member.userId === finding.decidedBy)?.name].filter(Boolean).join(", "),
          amount === null ? "Betrag offen" : formatEuro(amount),
        ],
      };
    });
  const decisionColumns: Column[] = [{ title: "Position" }, { title: "Bestätigt", width: 100 }, { title: "Netto", width: 80, right: true }];

  return (
    <ReportDocument title={`Bericht ${periodText(period)}`} author={data.companyName}>
      <ReportPage>
        <Text style={styles.title}>Bericht</Text>
        <Text style={styles.subtitle}>{periodText(period)}</Text>
        <Facts
          items={[
            ["Unternehmen", data.companyName],
            ["Erstellt", `${formatDateTime(data.createdAt)} von ${data.createdBy}`],
          ]}
        />
        <Stats
          items={[
            { value: String(report.reviewed.length), label: "Geprüfte Projekte" },
            { value: String(report.found.length), label: `Gefundene Hinweise, ${formatEuro(report.foundAmount)}` },
            { value: formatEuro(report.confirmedAmount), label: `Bestätigte Zusatzleistungen (${report.confirmed.length})`, accent: true },
          ]}
        />

        {months.length > 1 && (
          <>
            <Text style={styles.heading}>Monatliche Übersicht</Text>
            <Table
              columns={[
                { title: "Monat" },
                { title: "Projekte", width: 56, right: true },
                { title: "Hinweise", width: 56, right: true },
                { title: "Gefunden, netto", width: 96, right: true },
                { title: "Bestätigt, netto", width: 96, right: true },
              ]}
              rows={months.map((entry) => ({
                key: entry.month,
                cells: [formatMonth(monthDate(entry.month)), String(entry.reviewed), String(entry.found), formatEuro(entry.foundAmount), formatEuro(entry.confirmedAmount)],
              }))}
              sum={["Gesamt", String(report.reviewed.length), String(report.found.length), formatEuro(report.foundAmount), formatEuro(report.confirmedAmount)]}
            />
          </>
        )}

        <Text style={styles.heading}>Bestätigte Zusatzleistungen</Text>
        {report.confirmed.length > 0 ? (
          <Table columns={decisionColumns} rows={rows(report.confirmed)} sum={["Summe netto, zuzüglich Umsatzsteuer", "", formatEuro(report.confirmedAmount)]} />
        ) : (
          <Text style={styles.quiet}>In diesem Zeitraum wurde nichts bestätigt.</Text>
        )}

        {report.corrections.length > 0 && (
          <>
            <Text style={styles.heading}>Bestätigte Korrekturen zugunsten der Kunden</Text>
            <Table columns={decisionColumns} rows={rows(report.corrections)} sum={["Summe netto", "", formatEuro(-report.correctionAmount)]} />
          </>
        )}

        <Text style={styles.heading}>Geprüfte Projekte</Text>
        {report.reviewed.length > 0 ? (
          <Table
            columns={[{ title: "Projekt" }, { title: "Geprüft", width: 62 }, { title: "Hinweise", width: 52, right: true }, { title: "Gefunden", width: 80, right: true }, { title: "Bestätigt", width: 80, right: true }]}
            rows={report.reviewed.map((entry) => ({
              key: entry.summary.project.id,
              cells: [
                <View key="p">
                  <Text style={styles.bold}>{entry.summary.project.name}</Text>
                  <Text style={styles.quiet}>{entry.summary.project.customerName}</Text>
                </View>,
                formatDate(entry.reviewedAt),
                String(entry.found),
                formatEuro(entry.foundAmount),
                formatEuro(entry.confirmedAmount),
              ],
            }))}
          />
        ) : (
          <Text style={styles.quiet}>In diesem Zeitraum wurde kein Projekt geprüft.</Text>
        )}

        {report.byCategory.length > 0 && (
          <>
            <Text style={styles.heading}>Gefundene Hinweise nach Art</Text>
            <Table
              columns={[{ title: "Art" }, { title: "Hinweise", width: 60, right: true }, { title: "Möglich, netto", width: 100, right: true }]}
              rows={report.byCategory.map((entry) => ({ key: entry.category, cells: [findingCategoryLabel[entry.category], String(entry.count), entry.amount === null ? "ohne Betrag" : formatEuro(entry.amount)] }))}
            />
          </>
        )}
      </ReportPage>
    </ReportDocument>
  );
}
