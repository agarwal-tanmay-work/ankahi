import type { ChannelMessage } from "../lib/channel";

export type Entry = ChannelMessage & { at: number };

interface Row {
  at: number;
  lines: Entry[];
}

const VIA: Record<string, string> = { lips: "lips", eyes: "blinks", whisper: "whisper" };
const CATEGORY_QUESTION: Record<string, string> = {
  needs: "Do you need something?",
  body: "Where does it hurt?",
  people: "Who should I call?",
  feelings: "How do you feel?",
  answers: "Yes or no question",
  urgent: "Is it urgent?",
};
const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Groups a nurse question with the answers that follow it into one woven row. */
function weave(entries: Entry[]): Row[] {
  const rows: Row[] = [];
  for (const e of [...entries].sort((a, b) => a.at - b.at)) {
    if (e.type === "status") continue;
    const last = rows[rows.length - 1];
    if (e.type === "question" || !last) rows.push({ at: e.at, lines: [e] });
    else last.lines.push(e);
  }
  return rows.reverse();
}

/**
 * The conversation drawn as cloth: the nurse's voice is an indigo thread, the
 * patient's a turmeric thread. A dashed thread means "not yet confirmed";
 * a doubled madder thread means urgent.
 */
export function Weave({ entries, empty, limit }: { entries: Entry[]; empty: string; limit?: number }) {
  const rows = weave(entries).slice(0, limit ?? Infinity);
  if (!rows.length) return <p className="weave-empty">{empty}</p>;
  return (
    <div className="weave">
      {rows.map((row, i) => (
        <div className="weave-row" key={`${row.at}-${i}`}>
          <time dateTime={new Date(row.at).toISOString()}>{time(row.at)}</time>
          <div className="weave-body">
            {row.lines.map((m, j) => {
              if (m.type === "question") {
                return (
                  <div className="weave-line by-nurse" key={j}>
                    <span className="thread" aria-hidden="true" />
                    <p>
                      <span className="sr-only">Nurse asked: </span>
                      {m.from === "category" ? `${CATEGORY_QUESTION[m.text] ?? m.text} (quick question)` : `“${m.text}”`}
                    </p>
                  </div>
                );
              }
              if (m.type === "answer") {
                const cls = m.urgent ? "thread urgent" : m.confirmed ? "thread weft" : "thread dashed";
                return (
                  <div className="weave-line by-patient" key={j}>
                    <span className={cls} aria-hidden="true" />
                    <p>
                      <span className="sr-only">Patient said: </span>
                      {m.nurseText}
                      {m.text !== m.nurseText && <em lang="und">{m.text}</em>}
                      <em>via {VIA[m.via]}</em>
                      {m.urgent && <span className="pill bad">Urgent</span>}
                      {!m.confirmed && <span className="pill warn">Unconfirmed</span>}
                    </p>
                  </div>
                );
              }
              return (
                <div className="weave-line by-patient" key={j}>
                  <span className="thread dashed" aria-hidden="true" />
                  <p className="muted">Patient said that was wrong: “{m.text}”</p>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
