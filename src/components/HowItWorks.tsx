import { STAGES, STAGE_HINTS } from '../lib/leads'

export function HowItWorks() {
  return (
    <details className="mt-6 rounded-card border border-line bg-surface px-4">
      <summary className="cursor-pointer py-3 text-[13px] text-muted">How this works</summary>
      <div className="grid gap-5 pb-4 text-[13px] leading-relaxed sm:grid-cols-2">
        <div>
          <h3 className="font-semibold">What you do here</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-muted">
            <li>Each row is one lead, and a red dot means it has gone quiet. The top of the Leads page lists what needs you. Change its stage as it moves along, and set the call date under Details once a call is booked.</li>
            <li>Under Details, the Progress box is the running log for that lead. Add a line each time something happens. The newest line shows under the lead's name.</li>
            <li>When a client pays, open Details on their row, click Add a payment, and enter the date and amount. The bonus works itself out.</li>
            <li>To ask Martin or Nadif something about a lead, open Details and use Send request. It shows at the top of their screen until they mark it done. All open requests are listed under the board.</li>
            <li>Click any date, size, place or rate to edit it. It saves when you click away.</li>
            <li>Both of you see changes straight away. Under Details, a row shows who last changed it.</li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold">Bonus and project size</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-muted">
            <li>Bonus is 5% of the fees a new client has actually paid. Nothing counts until a payment is logged.</li>
            <li>A returning client's new project is its own row with the source "Repeat client", and its rate starts at 0%. Change the rate if you agree otherwise.</li>
            <li>Big projects are over 3,000 sq ft and get a personal call. A size range counts by its top end, so 1,000-5,000 is big. Smaller ones stay automated.</li>
            <li>Phone and email show on a lead when we have them, so you can call, write or copy from here. Mailchimp stays the master list.</li>
          </ul>
        </div>
        <div className="sm:col-span-2">
          <h3 className="font-semibold">Our promise: we stay on until the city approves the plans</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-muted">
            <li>A client who has paid is not finished when the drawings go out. We tell them we stay on board until the city approves the plans. Once the plans go to the city, move the lead to "City approval" and keep it there until the city signs off.</li>
            <li>Log each step in the Progress box under Details: plans submitted to the city, the date, any review comments, our revisions and resubmittal, and the final approval.</li>
            <li>If the city sends comments, answer them promptly and tell the client what changed. Use Send request to flag anything that needs Martin or Nadif.</li>
            <li>When the city approves, add a Progress line saying so, with the date.</li>
          </ul>
        </div>
        <div className="sm:col-span-2">
          <h3 className="font-semibold">Stages</h3>
          <dl className="mt-1 grid gap-x-6 gap-y-1 text-muted sm:grid-cols-[max-content_1fr]">
            {STAGES.map((s) => (
              <div key={s} className="contents">
                <dt className="font-medium text-fg">{s}</dt>
                <dd>{STAGE_HINTS[s]}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </details>
  )
}
