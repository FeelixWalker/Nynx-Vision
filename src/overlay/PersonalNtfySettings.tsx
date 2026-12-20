import { useState } from "react";
import { automaticPushEnabled, setAutomaticPush, pushTest, importPersonalReports, readPersonalTopics, savePersonalTopics, type PersonalAlertKind } from "./personalNtfy";

export function PersonalNtfySettings() {
  const [topics, setTopics] = useState(readPersonalTopics);
  const [automatic, setAutomatic] = useState(automaticPushEnabled);
  const [kind, setKind] = useState<PersonalAlertKind>("alpha");
  const [report, setReport] = useState("");
  const [status, setStatus] = useState("");

  return <section className="personal-ntfy-settings" aria-label="Personal ntfy">
    <h3>{pushTest ? "Live alerts via ntfy" : "Personal ntfy"}</h3>
    {pushTest && <label><input type="checkbox" checked={automatic} onChange={event => {
      setAutomaticPush(event.target.checked);
      setAutomatic(event.target.checked);
      setStatus("");
    }}/> Automatically receive Alphapedia Alpha and Swarm alerts</label>}
    {automatic ? <p>Vision listens to Alphapedia’s ntfy server while the overlay is running. Refresh only reads saved reports. Turn this off to use personal topics or stay offline.</p> : <>
    <p>Forward Alpha and Swarm alerts to your own ntfy topics. Vision listens for incoming reports, while Refresh reloads the local cache.</p>
    <label>Alpha topic URL<input type="url" value={topics.alpha} onChange={event => setTopics({ ...topics, alpha: event.target.value })} /></label>
    <label>Swarm topic URL<input type="url" value={topics.swarm} onChange={event => setTopics({ ...topics, swarm: event.target.value })} /></label>
    <button type="button" onClick={() => {
      try { setTopics(savePersonalTopics(topics)); setStatus("Saved personal ntfy topics."); }
      catch (error) { setStatus(error instanceof Error ? error.message : "Could not save the topics."); }
    }}>Save topic URLs</button>
    </>}
    <details><summary>Import received reports</summary>
      <label>Report type<select value={kind} onChange={event => setKind(event.target.value as PersonalAlertKind)}><option value="alpha">Alpha</option><option value="swarm">Swarm</option></select></label>
      <label>ntfy message JSON<textarea rows={4} value={report} onChange={event => setReport(event.target.value)} /></label>
      <button type="button" disabled={!report.trim()} onClick={() => {
        try { setStatus("Imported " + importPersonalReports(kind, report) + " report(s)."); setReport(""); }
        catch (error) { setStatus(error instanceof Error ? error.message : "Could not import these reports."); }
      }}>Import reports</button>
    </details>
    {status && <span role="status">{status}</span>}
  </section>;
}
