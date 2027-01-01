import { FileSpreadsheet, FileText, FileType2, Mail, StickyNote } from "lucide-react";
import { Fragment } from "react";
import { Select } from "@/components/ui/field";
import { documentKindLabel } from "@/domain/labels";
import { DOCUMENT_KINDS, type DocumentFacts, type DocumentKind } from "@/domain/types";
import { cn } from "@/lib/cn";
import { count, formatDate, formatEuro, formatNumber } from "@/lib/format";

export function DocumentIcon({ fileName, className }: { fileName: string; className?: string }) {
  const extension = fileName.split(".").pop()?.toLowerCase();
  const Icon = { pdf: FileText, docx: FileType2, xlsx: FileSpreadsheet, eml: Mail }[extension ?? ""] ?? StickyNote;
  return <Icon className={cn("size-6 shrink-0 text-teal-700", className)} strokeWidth={1.7} aria-hidden="true" />;
}

/** Was aus dem Dokument gelesen wurde, in einer Zeile. */
export function factsLine(facts: DocumentFacts): string {
  return [
    facts.documentNumber && `Nr. ${facts.documentNumber}`,
    facts.documentDate && `vom ${formatDate(facts.documentDate)}`,
    facts.netTotal !== null && `${formatEuro(facts.netTotal)} netto`,
    facts.itemCount > 0 && count(facts.itemCount, "Position", "Positionen"),
    facts.hours !== null && `${formatNumber(facts.hours)} Std.`,
  ]
    .filter(Boolean)
    .join(", ");
}

export function KindSelect({ value, onChange, label, id, disabled }: { value: DocumentKind; onChange: (kind: DocumentKind) => void; label?: string; id?: string; disabled?: boolean }) {
  return (
    <Select id={id} aria-label={label} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value as DocumentKind)}>
      {DOCUMENT_KINDS.map((kind) => (
        <option key={kind} value={kind}>
          {documentKindLabel[kind]}
        </option>
      ))}
    </Select>
  );
}

/** Dateiname, der an Unterstrichen und Bindestrichen umbricht statt mitten im Wort. */
export function FileName({ name }: { name: string }) {
  return name.split(/([_-])/).map((part, index) => (
    <Fragment key={index}>
      {part}
      {index % 2 === 1 && <wbr />}
    </Fragment>
  ));
}
