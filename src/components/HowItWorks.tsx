import { STAGES, STAGE_HINTS } from '../lib/leads'

export function HowItWorks() {
  return (
    <details className="mt-6 rounded-card border border-line bg-surface px-4">
      <summary className="cursor-pointer py-3 text-small text-muted max-md:py-3.5">How this works</summary>
      <div className="grid gap-5 pb-4 text-small leading-relaxed sm:grid-cols-2">
        <div>
          <h3 className="font-semibold">What you do here</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-muted">
            <li>Each row is one lead. The ones waiting on you are listed first, with the reason in red. Change its stage as it moves along.</li>
            <li>Click a lead's name to open it. You can edit its details there, including the call date once a call is booked.</li>
            <li>The Progress box inside a lead is its running log. Add a line each time something happens: a call, a message, a price sent, a reply.</li>
            <li>When a client pays, open their lead, click Add a payment, and enter the date and amount. The bonus works itself out.</li>
            <li>To ask Martin or Nadif something about a lead, open it and use Send request, or type @ and their name in a progress update. Either way it stays at the top of their list until they mark it done, and they get an email. All open requests are listed under the leads.</li>
            <li>The bell shows how many requests, @ mentions and client payments came in since you last opened it, and turns a request of yours into news when it is marked done. Opening it on your phone counts on your computer too. To get these as alerts on your phone, even with the tracker closed, turn on Phone alerts in Settings.</li>
            <li>On a day with calls booked, whoever takes them gets a phone alert and an email at 8am listing each call: the time, the project, what they wrote when booking, the latest update and any price quoted. Calls go to the person looking after the lead, else to the owner.</li>
            <li>When a proposal goes a week with no update, whoever sent it gets a phone alert and an email to follow up, and once more at two weeks. Any update on the lead starts the count again.</li>
            <li>Both of you see changes straight away. Open a lead to see who last changed it.</li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold">Bonus and project size</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-muted">
            <li>Bonus is 5% of the fees a new client has actually paid. Nothing counts until a payment is logged.</li>
            <li>When some of the bonus is paid, either of you can add it with Record a payout on the bonus card on Home, and the other hears about it. The card keeps track of what is still to pay.</li>
            <li>The Bonus page lists each client the bonus came from, with the fees paid, the rate and the bonus. Either of you can change a rate or add a payment there.</li>
            <li>A returning client's new project is its own row with the source "Repeat client", and its rate starts at 0%. Change the rate if you agree otherwise.</li>
            <li>Big projects are over 3,000 sq ft and get a personal call. A size range counts by its top end, so 1,000-5,000 is big. Smaller ones stay automated.</li>
            <li>Phone and email show on a lead when we have them, so you can call, write or copy from here. Mailchimp stays the master list.</li>
          </ul>
        </div>
        <div className="sm:col-span-2">
          <h3 className="font-semibold">Our promise: we stay on until the city approves the plans</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-muted">
            <li>A client who has paid is not finished when the drawings go out. We tell them we stay on board until the city approves the plans. Once the plans go to the city, move the lead to "City approval" and keep it there until the city signs off.</li>
            <li>Log each step in the lead's Progress box: plans submitted to the city, the date, any review comments, our revisions and resubmittal, and the final approval.</li>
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
