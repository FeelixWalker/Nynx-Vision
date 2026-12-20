import { Check, ExternalLink, Radio, RefreshCw } from "lucide-react";
import { useState } from "react";
import {
  ALPHAPEDIA_ALPHA_TOPIC,
  ALPHAPEDIA_NTFY_SERVER,
  ALPHAPEDIA_SWARM_TOPIC,
  getAlphapediaNtfyTopicUrl,
  readAlphapediaNtfySettings,
  saveAlphapediaNtfySettings,
  testAlphapediaNtfyFeeds,
  type AlphapediaNtfySettingsState,
} from "../utils/alphapediaNtfy";

export function AlphapediaNtfySettings({ compact = false }: { compact?: boolean }) {
  const [settings, setSettings] = useState<AlphapediaNtfySettingsState>(readAlphapediaNtfySettings);
  const [status, setStatus] = useState("Official feeds are ready. The app listens while it is running.");
  const [isTesting, setIsTesting] = useState(false);
  const scope = settings.alphaEnabled && settings.swarmEnabled
    ? "Alphas + Swarms"
    : settings.alphaEnabled
      ? "Alpha only"
      : settings.swarmEnabled
        ? "Swarms only"
        : "App feed disabled";

  const update = (changes: Partial<AlphapediaNtfySettingsState>) => {
    const next = saveAlphapediaNtfySettings({ ...settings, ...changes });
    setSettings(next);
    setStatus(next.alphaEnabled || next.swarmEnabled
      ? "Feed choice saved. The live connection updates immediately."
      : "Official ntfy updates are turned off in the app.");
  };

  const testFeeds = async () => {
    setIsTesting(true);
    setStatus("Checking the selected Alphapedia feeds…");
    try {
      const events = await testAlphapediaNtfyFeeds(settings);
      const labels = events.map((event) => event.kind === "alpha" ? `Alpha: ${event.alpha.name}` : `Swarm: ${event.swarm.pokemon}`);
      setStatus(`Connected to Alphapedia. Latest received: ${labels.join(" · ")}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not reach Alphapedia ntfy.");
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <section className={`alphapedia-ntfy-settings${compact ? " is-compact" : ""}`} aria-label="Alphapedia ntfy setup">
      <header>
        <Radio size={16} aria-hidden="true" />
        <span><strong>Alphapedia ntfy</strong><small>Connect the app to Alphapedia’s official Alpha and Swarm notification feeds.</small></span>
      </header>
      <div className="alphapedia-ntfy-fields">
        <label><span>Official server</span><input value={ALPHAPEDIA_NTFY_SERVER} readOnly /></label>
      </div>
      <div className="alphapedia-ntfy-scopes" role="group" aria-label="Alphapedia notification scope">
        <label><input type="checkbox" checked={settings.alphaEnabled} onChange={(event) => update({ alphaEnabled: event.target.checked })} /><span>Alphas</span></label>
        <label><input type="checkbox" checked={settings.swarmEnabled} onChange={(event) => update({ swarmEnabled: event.target.checked })} /><span>Swarms</span></label>
        <em>{scope}</em>
      </div>
      <div className="alphapedia-ntfy-topic-list">
        <a href={getAlphapediaNtfyTopicUrl(ALPHAPEDIA_ALPHA_TOPIC)} target="_blank" rel="noreferrer">
          <span><strong>Alpha topic</strong><small>{ALPHAPEDIA_ALPHA_TOPIC}</small></span><ExternalLink size={13} aria-hidden="true" />
        </a>
        <a href={getAlphapediaNtfyTopicUrl(ALPHAPEDIA_SWARM_TOPIC)} target="_blank" rel="noreferrer">
          <span><strong>Swarm topic</strong><small>{ALPHAPEDIA_SWARM_TOPIC}</small></span><ExternalLink size={13} aria-hidden="true" />
        </a>
      </div>
      <div className="alphapedia-ntfy-actions">
        <button type="button" onClick={() => void testFeeds()} disabled={isTesting || (!settings.alphaEnabled && !settings.swarmEnabled)}>
          <RefreshCw size={14} aria-hidden="true" className={isTesting ? "is-spinning" : ""} /> {isTesting ? "Checking" : "Test selected feeds"}
        </button>
        <a href="https://alpha.pokemmotools.org/help" target="_blank" rel="noreferrer">Alphapedia help <ExternalLink size={13} aria-hidden="true" /></a>
      </div>
      <p className="alphapedia-ntfy-help">
        <Check size={13} aria-hidden="true" /> No private topic or Discord login is required for these official feeds. For phone or browser notifications, open each topic above and subscribe to the same Alpha and/or Swarm topic in ntfy.
      </p>
      <p className="alphapedia-ntfy-credit">
        Notifications by <a href="https://alpha.pokemmotools.org/" target="_blank" rel="noreferrer">Alphapedia</a>. Every event card opens the exact Alphapedia event link supplied with that notification.
      </p>
      <small className="alphapedia-ntfy-status" role="status">{status}</small>
    </section>
  );
}
