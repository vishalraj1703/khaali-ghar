// Police Report: everything about one alert, with exact times, and a check that the record was not changed.

import { useEffect, useState } from "react";
import * as api from "../data/api";
import type { HomeEvent, Report as ReportData } from "../data/types";
import { isDemo } from "../data/mode";
import { Icon } from "../components/Icon";
import { Replay } from "../components/Replay";

const exact = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit" });

// The time inside a message from AWS, in words.
const readable = (text: string | null) => (text ?? "").replace(/\d{4}-\d\d-\d\dT[\d:+]+/, exact);

function facts(r: ReportData): [string, string][] {
  const of = (...kinds: HomeEvent["kind"][]) => r.events.find((e) => kinds.includes(e.kind));
  const asked = of("alert_sent");
  // the report also holds the minute before the question, so take the movement that led to it, not an earlier one
  const start = r.events.findLast((e) => e.kind === "movement" && !!asked && e.ts <= asked.ts) ?? asked;
  const answer = of("answered_yes", "answered_no", "no_answer");
  const alarm = of("alarm");
  const told = of("neighbour_told");
  const end = r.events.find((e) => e.kind === "movement_end" && !!asked && e.ts > asked.ts);
  const sorry = alarm && r.events.find((e) => e.kind === "answered_yes" && e.ts >= alarm.ts);
  const rows: [string, string | undefined][] = [
    ["Started", start && exact(start.ts)],
    ["Noticed by", r.why === "door" ? "Doorway sensor and WiFi" : "WiFi"],
    ["Family phones at home", r.family === "none" ? "None" : r.family === "home" ? "Yes" : "Not known"],
    ["Family asked", asked && time(asked.ts)],
    ["Answer", answer && `${{ answered_yes: "YES, it's us", answered_no: "NO, not us" }[answer.kind as string] ?? "No reply"}, ${time(answer.ts)}`],
    ["Buzzer", alarm ? time(alarm.ts) : "Did not sound"],
    ["Then", sorry && `YES, it's us, ${time(sorry.ts)}. Buzzer stopped`],
    ["Neighbour told", told && time(told.ts)],
    ["Movement", end?.text.replace("Movement stopped. It lasted", "Lasted")],
    ["Test", of("simulated") && "This was a test started from the app"],
  ];
  return rows.filter((x): x is [string, string] => !!x[1]);
}

function asText(r: ReportData) {
  const check = r.record.ok ? `Record checked ${exact(r.record.checkedAt)}: not changed. ${r.record.locked} of ${r.record.total} events have a locked copy.` : `WARNING: the record was changed. ${readable(r.record.problem)}`;
  return [
    isDemo() ? "DEMO - not a real incident" : "",
    "KHAALI GHAR INCIDENT REPORT",
    ...facts(r).map(([k, v]) => `${k}: ${v}`),
    "",
    "All events:",
    ...r.events.map((e) => `${exact(e.ts)}  ${e.text}`),
    "",
    check,
    `Fingerprint: ${r.fingerprint}`,
    "The sensors notice movement. They do not show who it was.",
  ].join("\n").trim();
}

export function Report({ id }: { id: string }) {
  const [report, setReport] = useState<ReportData | null>(null);
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    api.getReport(id).then(setReport, () => setProblem("The report could not be opened. Please check your internet and try again."));
  }, [id]);

  const share = async () => {
    const text = asText(report!);
    try {
      if (navigator.share) await navigator.share({ title: "Khaali Ghar incident report", text });
      else {
        await navigator.clipboard.writeText(text);
        setNote("Copied. You can paste it in a message.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNote("Sharing did not work. Use Print instead.");
    }
  };

  if (!report)
    return (
      <section className="card">
        <p role="status">{problem || "Checking the record…"}</p>
        <a className="btn back" href="#history">Back to History</a>
      </section>
    );

  const { record } = report;
  return (
    <>
      {!!report.replay?.length && <Replay frames={report.replay} events={report.events} />}
      <div className="col">
      <section className="card">
        <h2>Incident report</h2>
        <dl className="facts">
          {facts(report).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd className="num">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={`card banner tone-${record.ok ? "quiet" : "move"}`}>
        <Icon name={record.ok ? "lock" : "alert"} size={28} />
        <div>
          <p className="banner-title">{record.ok ? "Record verified" : "Record changed"}</p>
          <p className="sub">
            {record.ok ? "Nothing was changed or removed since it was saved." : `${readable(record.problem)}.`}{" "}
            {record.locked === record.total ? "Every event has a locked copy that cannot be changed." : `${record.locked} of ${record.total} events have a locked copy.`}
          </p>
          <p className="sub finger">Fingerprint {report.fingerprint.slice(0, 16)}…</p>
        </div>
      </section>

      </div>

      <div className="col">
      <div className="noprint stack">
        <button className="btn primary big" onClick={share}>
          <Icon name="phone" /> Share report
        </button>
        <button className="btn" onClick={() => print()}>
          Print or save as PDF
        </button>
        {note && <p role="status">{note}</p>}
      </div>

      <section className="card">
        <h2>All events</h2>
        <ol className="events">
          {report.events.map((e) => (
            <li key={e.id}>
              <span>{e.text}</span>
              <time className="num sub" dateTime={e.ts}>{time(e.ts)}</time>
            </li>
          ))}
        </ol>
      </section>
      <p className="sub hint">
        The sensors notice movement. They do not show who it was. The exact time can help the police check cameras nearby and phone records.
      </p>
      <a className="btn back noprint" href="#history">Back to History</a>
      </div>
    </>
  );
}
