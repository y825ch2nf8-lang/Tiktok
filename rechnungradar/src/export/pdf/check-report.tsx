import { Text, View } from "@react-pdf/renderer";
import { documentKindLabel, engineLabel, findingCategoryLabel, findingStatusLabel } from "@/domain/labels";
import { signedAmount, type ProjectSummary } from "@/domain/stats";
import type { AnalysisRun, Finding, Member, ProjectDocument } from "@/domain/types";
import { formatDate, formatDateTime, formatEuro } from "@/lib/format";
import { forExport } from "../findings";
import { Facts, ReportDocument, ReportPage, Stats, styles, Table } from "./parts";

export interface CheckReportData {
  companyName: string;
  createdBy: string;
  createdAt: string;
  projects: ProjectSummary[];
  members: Member[];
  runs: AnalysisRun[];
}

/** Zitate können ganze Absätze sein. Im Bericht genügt der Anfang, der volle Wortlaut steht im Dokument. */
const shorten = (value: string, length = 220) => {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > length ? `${clean.slice(0, length).trimEnd()} …` : clean;
};

const money = (finding: Finding) => {
  const amount = signedAmount(finding);
  return amount === null ? "Betrag offen" : formatEuro(amount);
};

function Details({ finding, documents }: { finding: Finding; documents: ProjectDocument[] }) {
  const [main] = finding.evidence;
  const source = main && documents.find((document) => document.id === main.documentId);
  return (
    <View>
      <Text style={styles.bold}>{finding.title}</Text>
      <Text style={styles.quiet}>{findingCategoryLabel[finding.category]}</Text>
      {finding.amountBasis !== "" && <Text>{finding.amountBasis}</Text>}
      {main && (
        <Text style={styles.quiet}>
          {source ? `${source.fileName}: ` : "Beleg: "}„{shorten(main.quote)}“
        </Text>
      )}
      {finding.decisionNote !== "" && <Text>Notiz: {finding.decisionNote}</Text>}
    </View>
  );
}

function ProjectPages({ data, summary }: { data: CheckReportData; summary: ProjectSummary }) {
  const { project, documents, findings, totals } = summary;
  const run = data.runs.find((entry) => entry.projectId === project.id);
  const pick = (test: (finding: Finding) => boolean) => forExport(findings.filter(test));
  const confirmed = pick((finding) => finding.status === "confirmed" && finding.direction !== "overbilled");
  const corrections = pick((finding) => finding.status === "confirmed" && finding.direction === "overbilled");
  const pending = pick((finding) => finding.status === "open" || finding.status === "unclear");
  const rejected = pick((finding) => finding.status === "rejected");
  const decidedBy = (finding: Finding) =>
    [finding.decidedAt && formatDate(finding.decidedAt), data.members.find((member) => member.userId === finding.decidedBy)?.name].filter(Boolean).join(", ");
  const numbered = (list: Finding[]) =>
    list.map((finding, index) => ({ key: finding.id, cells: [String(index + 1), <Details key="d" finding={finding} documents={documents} />, decidedBy(finding), money(finding)] }));
  const decidedColumns = [{ title: "Nr.", width: 24 }, { title: "Position" }, { title: "Bestätigt", width: 82 }, { title: "Netto", width: 76, right: true }];

  return (
    <ReportPage>
      <Text style={styles.title}>Prüfbericht</Text>
      <Text style={styles.subtitle}>{project.name}</Text>
      <Facts
        items={[
          ["Kunde", project.customerName],
          ["Unternehmen", data.companyName],
          ["Erstellt", `${formatDateTime(data.createdAt)} von ${data.createdBy}`],
          ["Letzte Prüfung", run ? `${formatDate(run.finishedAt)}, ${engineLabel[run.engine]}` : "Noch keine"],
          ["Dokumente", String(documents.length)],
        ]}
      />
      <Stats
        items={[
          { value: formatEuro(totals.confirmedAmount), label: "Bestätigt, netto", accent: true },
          { value: formatEuro(totals.openAmount), label: `Noch zu entscheiden (${totals.open})` },
          { value: formatEuro(totals.unclearAmount), label: `Unklar (${totals.unclear})` },
        ]}
      />

      <Text style={styles.heading}>Bestätigte Zusatzleistungen</Text>
      {confirmed.length > 0 ? (
        <Table columns={decidedColumns} rows={numbered(confirmed)} sum={["", "Summe netto, zuzüglich Umsatzsteuer", "", formatEuro(totals.confirmedAmount)]} />
      ) : (
        <Text style={styles.quiet}>Noch ist kein Hinweis bestätigt.</Text>
      )}

      {corrections.length > 0 && (
        <>
          <Text style={styles.heading}>Bestätigte Korrekturen zugunsten des Kunden</Text>
          <Table columns={decidedColumns} rows={numbered(corrections)} sum={["", "Summe netto", "", formatEuro(-totals.correctionAmount)]} />
        </>
      )}

      {pending.length > 0 && (
        <>
          <Text style={styles.heading}>Noch zu klären</Text>
          <Table
            columns={[{ title: "Hinweis" }, { title: "Status", width: 86 }, { title: "Sicherheit", width: 58 }, { title: "Möglich, netto", width: 84, right: true }]}
            rows={pending.map((finding) => ({
              key: finding.id,
              cells: [<Details key="d" finding={finding} documents={documents} />, findingStatusLabel[finding.status], `${Math.round(finding.confidence)} %`, money(finding)],
            }))}
          />
        </>
      )}

      {rejected.length > 0 && (
        <>
          <Text style={styles.heading}>Geprüft und abgelehnt</Text>
          {rejected.map((finding) => (
            <Text key={finding.id} style={styles.quiet}>
              {finding.title}
              {finding.decisionNote !== "" && `: ${finding.decisionNote}`}
            </Text>
          ))}
        </>
      )}

      <Text style={styles.heading}>Verglichene Dokumente</Text>
      {documents.length > 0 ? (
        <Table
          columns={[{ title: "Datei" }, { title: "Art", width: 92 }, { title: "Datum", width: 62 }, { title: "Netto", width: 76, right: true }]}
          rows={documents.map((document) => ({
            key: document.id,
            cells: [
              document.fileName,
              documentKindLabel[document.kind],
              document.facts.documentDate ? formatDate(document.facts.documentDate) : "–",
              document.facts.netTotal === null ? "–" : formatEuro(document.facts.netTotal),
            ],
          }))}
        />
      ) : (
        <Text style={styles.quiet}>Keine Dokumente vorhanden.</Text>
      )}
    </ReportPage>
  );
}

export function CheckReport({ data }: { data: CheckReportData }) {
  const [only] = data.projects;
  return (
    <ReportDocument title={data.projects.length === 1 && only ? `Prüfbericht ${only.project.name}` : "Prüfbericht"} author={data.companyName}>
      {data.projects.map((summary) => (
        <ProjectPages key={summary.project.id} data={data} summary={summary} />
      ))}
    </ReportDocument>
  );
}
