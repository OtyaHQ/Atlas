"use client";

import { useEffect, useState } from "react";
type Topic = { id: string; title: string; answer: string };

export default function OSupportPanel() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [status, setStatus] = useState("Loading approved guidance…");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setStatus("Loading approved guidance…");
    fetch("/api/otyapoint/o-support", { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (data.mode !== "approved_guidance" || !Array.isArray(data.topics)) throw new Error();
        if (!controller.signal.aborted) { setTopics(data.topics); setStatus(""); }
      })
      .catch(() => { if (!controller.signal.aborted) setStatus("Guidance is temporarily unavailable."); });
    return () => controller.abort();
  }, [attempt]);
  return <section id="workspace-o-support" tabIndex={-1} style={{ padding: "1rem", marginBlock: "1rem", border: "1px solid currentColor", borderRadius: 12 }}>
    <h2>O support</h2>
    <p>Approved customer guidance for staff. No account information is shared with the public support service.</p>
    {status && <p role="status">{status}</p>}
    {status === "Guidance is temporarily unavailable." && <button type="button" onClick={() => setAttempt(value => value + 1)}>Try again</button>}
    {topics.map(topic => <details key={topic.id} style={{ marginBlock: ".75rem" }}>
      <summary>{topic.title}</summary><p>{topic.answer}</p>
    </details>)}
    <p>For private or sensitive cases, follow the company escalation process. Never request passwords or verification codes.</p>
  </section>;
}
