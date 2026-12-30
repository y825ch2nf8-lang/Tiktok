/**
 * Zeigt auf breiten Bildschirmen neben der Anmeldung, was das Produkt tut:
 * eine Zusage in der E-Mail, die in der Rechnung fehlt.
 */
export function Showcase() {
  return (
    <div className="w-full max-w-lg">
      <p className="text-3xl font-bold text-balance">Was vereinbart war, gehört auf die Rechnung.</p>
      <p className="mt-3 text-lg text-ink-2">
        RechnungRadar vergleicht Angebot, Änderungen, Stunden und Schlussrechnung. Bei jedem Hinweis entscheiden Sie selbst.
      </p>

      <figure className="mt-10" aria-label="Beispiel: Eine E-Mail bestellt eine Revisionsklappe für 145 Euro, in der Rechnung fehlt sie">
        <div className="rounded-inner border border-line bg-surface px-5 py-4 shadow-card">
          <p className="text-sm text-ink-3">E-Mail vom 02.10.2026</p>
          <p className="mt-1.5">
            Bitte bauen Sie außerdem noch eine <mark className="marker font-semibold">Revisionsklappe</mark> im Flur ein, die{" "}
            <mark className="marker font-semibold">145,00 €</mark> dafür sind in Ordnung.
          </p>
        </div>

        <svg viewBox="0 0 40 44" className="ml-9 h-11 w-10" aria-hidden="true">
          <path d="M20 0v36" stroke="#ee7a12" strokeWidth="2.5" strokeDasharray="1 7" strokeLinecap="round" />
          <circle cx="20" cy="38" r="5" fill="#ee7a12" />
        </svg>

        <div className="rounded-inner border border-line bg-surface px-5 py-4 shadow-card">
          <p className="text-sm text-ink-3">Schlussrechnung RE-2026-204</p>
          <dl className="mt-1.5 divide-y divide-line">
            {[
              ["Elektroinstallation Behandlungszimmer", "4.020,00 €"],
              ["Malerarbeiten Wände und Decken", "4.018,00 €"],
            ].map(([item, amount]) => (
              <div key={item} className="flex justify-between gap-4 py-2">
                <dt>{item}</dt>
                <dd className="tabular whitespace-nowrap">{amount}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 py-2 font-semibold text-amber-700">
              <dt>Revisionsklappe</dt>
              <dd className="whitespace-nowrap">fehlt</dd>
            </div>
          </dl>
        </div>
      </figure>
    </div>
  );
}
