import { Bell, Clock3, Play, Plus, RotateCcw, TimerReset, Trash2, Upload, Volume2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useNow } from "../hooks/useNow";
import {
  createPokeMmoTimeAlert,
  withCycleReminderPresets,
  createRealLifeTimeAlert,
  didClockSaveFail,
  formatDateTimeLocalInput,
  formatLocalDateTime,
  formatClockInputMinute,
  formatPokeMmoCountdown,
  formatPokeMmoGameMinute,
  formatPokeMmoLocalTime,
  getClockMeridiem,
  getLocalMinuteOfDay,
  getLocalTimeZoneLabel,
  getPokeMmoClock,
  getPokeMmoOccurrenceAtOrAfter,
  getRealLifeAlertOccurrenceAtOrAfter,
  getSmartClockMeridiem,
  getSuggestedLocalTargetMinute,
  parseClockInputMinute,
  playPokeMmoClockAlertSound,
  readPokeMmoClockSettings,
  savePokeMmoClockSettings,
  subscribePokeMmoClockSettings,
  type ClockMeridiem,
  type PokeMmoAlertSoundSelection,
  type PokeMmoClockSettings,
  type PokeMmoTimeFormat,
  type PokeMmoTimeAlert,
  type RealLifeTimeAlert,
} from "../utils/pokemmoClock";

const MAX_CUSTOM_SOUND_BYTES = 1_500_000;

const readAudioFile = (file: File) => new Promise<string>((resolve, reject) => {
  const supportedExtension = /\.(mp3|wav|ogg|webm|m4a|aac)$/i.test(file.name);
  if (!file.type.startsWith("audio/") && !supportedExtension) {
    reject(new Error("Choose an MP3, WAV, OGG, WEBM, M4A, or AAC file."));
    return;
  }
  if (file.size > MAX_CUSTOM_SOUND_BYTES) {
    reject(new Error("Use an alert sound under 1.5 MB."));
    return;
  }
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result ?? ""));
  reader.onerror = () => reject(new Error("Could not read that sound file."));
  reader.readAsDataURL(file);
});

function ClockTimeInput({
  value,
  timeFormat,
  smartReferenceMinute,
  onChange,
  ariaLabel,
}: {
  value: number;
  timeFormat: PokeMmoTimeFormat;
  smartReferenceMinute?: number | (() => number);
  onChange: (next: number) => void;
  ariaLabel: string;
}) {
  const formatted = formatClockInputMinute(value, timeFormat);
  const [draft, setDraft] = useState(formatted);
  const [meridiem, setMeridiem] = useState<ClockMeridiem>(() => getClockMeridiem(value));

  useEffect(() => {
    setDraft(formatted);
    setMeridiem(getClockMeridiem(value));
  }, [formatted, timeFormat, value]);

  const commit = () => {
    const parsed = parseClockInputMinute(draft, timeFormat, meridiem);
    if (parsed === null) {
      setDraft(formatted);
      return;
    }
    setDraft(formatClockInputMinute(parsed, timeFormat));
    onChange(parsed);
  };

  const setExplicitMeridiem = (nextMeridiem: ClockMeridiem) => {
    setMeridiem(nextMeridiem);
    const parsed = parseClockInputMinute(draft, timeFormat, nextMeridiem);
    if (parsed !== null) {
      onChange(parsed);
    }
  };

  return (
    <span className={`pokemmo-clock-time-input is-${timeFormat}`}>
      <input
        type="text"
        inputMode="numeric"
        pattern={timeFormat === "24h" ? "[0-2][0-9]:[0-5][0-9]" : "[0-1]?[0-9]:[0-5][0-9]"}
        maxLength={5}
        placeholder={timeFormat === "24h" ? "HH:MM" : "H:MM"}
        aria-label={ariaLabel}
        value={draft}
        onChange={(event) => {
          const nextDraft = event.target.value;
          setDraft(nextDraft);
          if (timeFormat === "12h" && smartReferenceMinute !== undefined) {
            const smartMeridiem = getSmartClockMeridiem(nextDraft, typeof smartReferenceMinute === 'function' ? smartReferenceMinute() : smartReferenceMinute);
            if (smartMeridiem) setMeridiem(smartMeridiem);
          }
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      {timeFormat === "12h" ? (
        <select
          value={meridiem}
          aria-label={`${ariaLabel} AM or PM`}
          onChange={(event) => setExplicitMeridiem(event.target.value === "PM" ? "PM" : "AM")}
        >
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>
      ) : null}
    </span>
  );
}

type SoundCapableAlert = PokeMmoTimeAlert | RealLifeTimeAlert;

function PerAlertSoundControls({
  settings,
  alert,
  onChange,
  onUpload,
}: {
  settings: PokeMmoClockSettings;
  alert: SoundCapableAlert;
  onChange: (changes: Partial<SoundCapableAlert>) => void;
  onUpload: (file: File | undefined) => void;
}) {
  return (
    <div className="pokemmo-alert-sound-controls">
      <label>
        <span>Reminder sound</span>
        <select
          value={alert.soundPreset}
          onChange={(event) => onChange({ soundPreset: event.target.value as PokeMmoAlertSoundSelection })}
        >
          <option value="default">Use default sound</option>
          <option value="chime">Celestial Chime</option>
          <option value="bell">Trainer Bell</option>
          <option value="soft">Soft Reminder</option>
          <option value="arcade">Arcade Signal</option>
          <option value="custom" disabled={!alert.customSoundDataUrl}>Custom: {alert.customSoundName || "upload first"}</option>
        </select>
      </label>
      <button
        type="button"
        className="pokemmo-alert-sound-test"
        onClick={() => playPokeMmoClockAlertSound(settings, true, alert)}
        title="Test this reminder's sound"
      >
        <Play size={13} aria-hidden="true" /> Test
      </button>
      <label className="pokemmo-clock-upload pokemmo-alert-sound-upload">
        <Upload size={13} aria-hidden="true" />
        <span>{alert.customSoundName || "Upload for this reminder"}</span>
        <input
          type="file"
          accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/webm,audio/aac,audio/mp4"
          onChange={(event) => {
            onUpload(event.target.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </label>
      {alert.customSoundDataUrl ? (
        <button
          type="button"
          className="pokemmo-alert-sound-clear"
          title="Remove this reminder's uploaded sound"
          onClick={() => onChange({ soundPreset: "default", customSoundName: "", customSoundDataUrl: "" })}
        >
          <X size={13} aria-hidden="true" /> Clear
        </button>
      ) : null}
    </div>
  );
}

function ClockPreview({ timeFormat }: { timeFormat: PokeMmoTimeFormat }) {
  const now = useNow();
  const clock = getPokeMmoClock(now);
  return <div className={`pokemmo-clock-preview is-${clock.period}`}>
    <span><small>Your local time</small><strong>{formatPokeMmoLocalTime(now,timeFormat,true)}</strong><em>{getLocalTimeZoneLabel(now)}</em></span>
    <span><small>PokeMMO time</small><strong>{clock.timeLabel}</strong><em>{clock.periodLabel}</em></span>
    <span><small>Next {clock.nextPeriodLabel}</small><strong>{formatPokeMmoLocalTime(clock.nextPeriodAtMs,timeFormat)}</strong><em>{formatPokeMmoCountdown(clock.nextPeriodInMs)}</em></span>
  </div>;
}

function ReminderSummary({ alert, timeFormat, realLife = false }: { alert: SoundCapableAlert; timeFormat: PokeMmoTimeFormat; realLife?: boolean }) {
  const now = useNow();
  if (!realLife) {
    const gameAlert = alert as PokeMmoTimeAlert;
    const target = getPokeMmoOccurrenceAtOrAfter(gameAlert.targetGameMinute,now+alert.leadMinutes*60_000);
    const occurrence = target-alert.leadMinutes*60_000;
    return <small className="pokemmo-alert-next">Alert at {formatPokeMmoLocalTime(occurrence,timeFormat)} · {formatPokeMmoCountdown(occurrence-now)}<em>Target {formatPokeMmoGameMinute(gameAlert.targetGameMinute)} in game · {formatPokeMmoLocalTime(target,timeFormat)} local</em></small>;
  }
  const realAlert = alert as RealLifeTimeAlert;
  const original = getRealLifeAlertOccurrenceAtOrAfter(realAlert,now);
  const target = getRealLifeAlertOccurrenceAtOrAfter(realAlert,now+alert.leadMinutes*60_000);
  const occurrence = target-alert.leadMinutes*60_000;
  const expired = (realAlert.mode === 'calendar' || (realAlert.mode === 'countdown' && !realAlert.repeat)) && original < now;
  const format = (at: number) => realAlert.mode === 'calendar' ? formatLocalDateTime(at,timeFormat) : formatPokeMmoLocalTime(at,timeFormat);
  return <small className={`pokemmo-alert-next${expired ? ' is-expired' : ''}`}>{expired ? `Finished ${format(original)} · restart when ready` : `Alert at ${format(occurrence)} · ${formatPokeMmoCountdown(occurrence-now)}`}{!expired && <em>Target {format(target)} local</em>}</small>;
}

export function PokeMmoTimeAlertSettings({ variant = "app" }: { variant?: "app" | "overlay" }) {
  const now = Date.now();
  const [settings, setSettings] = useState<PokeMmoClockSettings>(readPokeMmoClockSettings);
  const [status, setStatus] = useState("");
  const [cycleLead, setCycleLead] = useState(5);
  const localTimeZone = getLocalTimeZoneLabel(now);

  useEffect(() => subscribePokeMmoClockSettings(setSettings), []);

  const commit = (next: PokeMmoClockSettings) => {
    const saved = savePokeMmoClockSettings(next);
    setSettings(saved);
  };

  const update = (changes: Partial<PokeMmoClockSettings>) => commit({ ...settings, ...changes });

  const updateAlert = (id: string, changes: Partial<PokeMmoTimeAlert>) => {
    update({ alerts: settings.alerts.map((alert) => alert.id === id ? { ...alert, ...changes } : alert) });
  };

  const updateRealLifeAlert = (id: string, changes: Partial<RealLifeTimeAlert>) => {
    update({ realLifeAlerts: settings.realLifeAlerts.map((alert) => alert.id === id ? { ...alert, ...changes } : alert) });
  };

  const uploadDefaultSound = async (file: File | undefined) => {
    if (!file) return;
    try {
      const customSoundDataUrl = await readAudioFile(file);
      update({ alertSoundPreset: "custom", customSoundName: file.name, customSoundDataUrl });
      setStatus("Default custom sound saved.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not use that sound.");
    }
  };

  const uploadAlertSound = async (alert: SoundCapableAlert, file: File | undefined, realLife: boolean) => {
    if (!file) return;
    try {
      const customSoundDataUrl = await readAudioFile(file);
      const changes = { soundPreset: "custom" as const, customSoundName: file.name, customSoundDataUrl };
      if (realLife) updateRealLifeAlert(alert.id, changes);
      else updateAlert(alert.id, changes);
      setStatus(`${alert.name.trim() || "Reminder"} now uses ${file.name}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not use that sound.");
    }
  };

  return (
    <section className={`pokemmo-clock-settings is-${variant}`} aria-label="PokeMMO clock and time alerts" data-pokemmo-clock-settings>
      <header className="pokemmo-clock-settings-heading">
        <span><Clock3 size={17} aria-hidden="true" /></span>
        <div>
          <strong>PokeMMO Clock & Alerts</strong>
          <small>Every displayed alert time uses this computer’s local clock.</small>
        </div>
      </header>

      <ClockPreview timeFormat={settings.timeFormat}/>

      <label className="pokemmo-clock-format">
        <span>Local clock display</span>
        <select
          value={settings.timeFormat}
          onChange={(event) => update({ timeFormat: event.target.value === "24h" ? "24h" : "12h" })}
        >
          <option value="12h">12-hour · 2:30 PM</option>
          <option value="24h">24-hour / military · 14:30</option>
        </select>
      </label>

      <p className="pokemmo-clock-local-note">
        PokeMMO runs a full game day every 6 real hours. “Alert at” always means your local time in {localTimeZone}. In 12-hour mode, every clock-time entry has an AM/PM choice.
      </p>

      <label className="pokemmo-clock-toggle">
        <input
          type="checkbox"
          checked={settings.alertsEnabled}
          onChange={(event) => update({ alertsEnabled: event.target.checked })}
        />
        <span>Enable all timer sounds</span>
      </label>

      <div className="pokemmo-clock-sound-grid">
        <label>
          <span>Default sound</span>
          <select
            value={settings.alertSoundPreset}
            onChange={(event) => update({ alertSoundPreset: event.target.value as PokeMmoClockSettings["alertSoundPreset"] })}
          >
            <option value="chime">Celestial Chime</option>
            <option value="bell">Trainer Bell</option>
            <option value="soft">Soft Reminder</option>
            <option value="arcade">Arcade Signal</option>
            <option value="custom" disabled={!settings.customSoundDataUrl}>Custom upload</option>
          </select>
        </label>
        <label>
          <span>Alert volume · {settings.alertVolume}%</span>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.alertVolume}
            onChange={(event) => update({ alertVolume: Number(event.target.value) })}
          />
        </label>
        <button type="button" onClick={() => playPokeMmoClockAlertSound(settings, true)}>
          <Volume2 size={15} aria-hidden="true" /> Test default
        </button>
        <label className="pokemmo-clock-upload">
          <Upload size={15} aria-hidden="true" />
          <span>{settings.customSoundName || "Upload default sound"}</span>
          <input
            type="file"
            accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/webm,audio/aac,audio/mp4"
            onChange={(event) => {
              void uploadDefaultSound(event.target.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
        </label>
        {settings.customSoundDataUrl ? (
          <button
            type="button"
            title="Remove default custom sound"
            onClick={() => update({ alertSoundPreset: "chime", customSoundName: "", customSoundDataUrl: "" })}
          >
            <X size={15} aria-hidden="true" /> Clear upload
          </button>
        ) : null}
      </div>

      <div className="pokemmo-alert-list is-game-alert-list">
        <header>
          <div>
            <Bell size={15} aria-hidden="true" />
            <span><strong>In-game reminders</strong><small>Each repeats every six real hours.</small></span>
          </div>
          <button
            type="button"
            onClick={() => update({ alerts: [...settings.alerts, createPokeMmoTimeAlert((getPokeMmoClock(Date.now()).gameMinute + 60) % 1440)] })}
          >
            <Plus size={14} aria-hidden="true" /> Add
          </button>
        </header>
        <div className="pokemmo-cycle-presets">
          <label>Cycle preset<select aria-label="Cycle reminder lead time" value={cycleLead} onChange={event => setCycleLead(Number(event.target.value))}><option value={0}>At cycle start</option><option value={5}>5 real minutes before</option><option value={10}>10 real minutes before</option></select></label>
          <button type="button" onClick={() => { try { update({ alerts: withCycleReminderPresets(settings.alerts, cycleLead) }); setStatus("Morning, Day and Night reminders applied."); } catch (error) { setStatus(error instanceof Error ? error.message : "Could not add cycle reminders."); } }}><Bell size={14} aria-hidden="true" />Apply cycle reminders</button>
        </div>
        {settings.alerts.map((alert) => {
          const safeName = alert.name.trim() || "In-game reminder";
          return (
            <article className={alert.enabled ? "is-enabled" : ""} key={alert.id}>
              <input
                className="pokemmo-alert-enabled"
                type="checkbox"
                checked={alert.enabled}
                onChange={(event) => updateAlert(alert.id, { enabled: event.target.checked })}
                aria-label={`Enable ${safeName}`}
              />
              <label className="pokemmo-alert-name">
                <span>Name</span>
                <input
                  type="text"
                  maxLength={48}
                  value={alert.name}
                  onChange={(event) => updateAlert(alert.id, { name: event.target.value })}
                  onBlur={() => {
                    if (!alert.name.trim()) updateAlert(alert.id, { name: "In-game reminder" });
                  }}
                />
              </label>
              <label>
                <span>In-game time</span>
                <ClockTimeInput
                  value={alert.targetGameMinute}
                  timeFormat={settings.timeFormat}
                  smartReferenceMinute={()=>getPokeMmoClock(Date.now()).gameMinute}
                  ariaLabel={`${safeName} in-game time`}
                  onChange={(targetGameMinute) => updateAlert(alert.id, { targetGameMinute })}
                />
              </label>
              <label>
                <span>Alert before target</span>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={alert.leadMinutes}
                  onChange={(event) => updateAlert(alert.id, { leadMinutes: Math.max(0, Math.min(180, Number(event.target.value) || 0)) })}
                />
              </label>
              <ReminderSummary alert={alert} timeFormat={settings.timeFormat}/>
              <button
                className="pokemmo-alert-delete"
                type="button"
                onClick={() => update({ alerts: settings.alerts.filter((entry) => entry.id !== alert.id) })}
                aria-label={`Delete ${safeName}`}
                title="Delete reminder"
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
              <PerAlertSoundControls
                settings={settings}
                alert={alert}
                onChange={(changes) => updateAlert(alert.id, changes as Partial<PokeMmoTimeAlert>)}
                onUpload={(file) => void uploadAlertSound(alert, file, false)}
              />
            </article>
          );
        })}
        {settings.alerts.length === 0 ? (
          <div className="pokemmo-real-alert-empty">
            No in-game reminders. Add a custom time or apply a cycle preset.
          </div>
        ) : null}
      </div>

      <div className="pokemmo-alert-list pokemmo-real-alert-list">
        <header>
          <div>
            <TimerReset size={15} aria-hidden="true" />
            <span><strong>Real-life timers</strong><small>Daily alerts start five minutes ahead and choose the next sensible AM/PM time.</small></span>
          </div>
          <button
            type="button"
            onClick={() => update({ realLifeAlerts: [...settings.realLifeAlerts, createRealLifeTimeAlert(Date.now())] })}
          >
            <Plus size={14} aria-hidden="true" /> Add timer
          </button>
        </header>
        {settings.realLifeAlerts.length === 0 ? (
          <div className="pokemmo-real-alert-empty">
            Add a local-time alert or a countdown for berry watering, farming, events, or anything else.
          </div>
        ) : null}
        {settings.realLifeAlerts.map((alert) => {
          const safeName = alert.name.trim() || "Real-life reminder";
          return (
            <article className={`${alert.enabled ? "is-enabled" : ""} is-real-life-alert`} key={alert.id}>
              <input
                className="pokemmo-alert-enabled"
                type="checkbox"
                checked={alert.enabled}
                onChange={(event) => updateRealLifeAlert(alert.id, { enabled: event.target.checked })}
                aria-label={`Enable ${safeName}`}
              />
              <label className="pokemmo-alert-name">
                <span>Name</span>
                <input
                  type="text"
                  maxLength={48}
                  value={alert.name}
                  onChange={(event) => updateRealLifeAlert(alert.id, { name: event.target.value })}
                  onBlur={() => {
                    if (!alert.name.trim()) updateRealLifeAlert(alert.id, { name: "Real-life reminder" });
                  }}
                />
              </label>
              <label className="pokemmo-real-mode">
                <span>Timer type</span>
                <select
                  value={alert.mode}
                  onChange={(event) => {
                    const mode = event.target.value as RealLifeTimeAlert["mode"];
                    updateRealLifeAlert(alert.id, {
                      mode,
                      enabled: true,
                      targetLocalMinute: mode === "daily"
                        ? getSuggestedLocalTargetMinute(Date.now())
                        : alert.targetLocalMinute,
                      nextAtMs: mode === "countdown"
                        ? Date.now() + alert.countdownMinutes * 60_000
                        : mode === "calendar"
                          ? Date.now() + 5 * 60_000
                          : alert.nextAtMs,
                      repeat: mode === "calendar" ? false : alert.repeat,
                    });
                  }}
                >
                  <option value="countdown">Countdown</option>
                  <option value="daily">Daily local time</option>
                  <option value="calendar">Calendar date & time</option>
                </select>
              </label>
              {alert.mode === "daily" ? (
                <label className="pokemmo-real-target">
                  <span>Local time</span>
                  <ClockTimeInput
                    value={alert.targetLocalMinute}
                    timeFormat={settings.timeFormat}
                    smartReferenceMinute={()=>getLocalMinuteOfDay(Date.now())}
                    ariaLabel={`${safeName} local time`}
                    onChange={(targetLocalMinute) => updateRealLifeAlert(alert.id, { targetLocalMinute })}
                  />
                </label>
              ) : alert.mode === "calendar" ? (
                <label className="pokemmo-real-target pokemmo-calendar-target">
                  <span>Date and local time</span>
                  <input
                    type="datetime-local"
                    value={formatDateTimeLocalInput(alert.nextAtMs)}
                    onChange={(event) => {
                      const target = new Date(event.target.value).getTime();
                      if (Number.isFinite(target)) updateRealLifeAlert(alert.id, { nextAtMs: target, enabled: true });
                    }}
                  />
                </label>
              ) : (
                <label className="pokemmo-real-target">
                  <span>Length in minutes</span>
                  <input
                    type="number"
                    min={1}
                    max={10080}
                    value={alert.countdownMinutes}
                    onChange={(event) => {
                      const countdownMinutes = Math.max(1, Math.min(10080, Number(event.target.value) || 1));
                      updateRealLifeAlert(alert.id, {
                        countdownMinutes,
                        leadMinutes: Math.min(alert.leadMinutes, countdownMinutes),
                        nextAtMs: Date.now() + countdownMinutes * 60_000,
                        enabled: true,
                      });
                    }}
                  />
                </label>
              )}
              <label className="pokemmo-real-lead">
                <span>Alert before target</span>
                <input
                  type="number"
                  min={0}
                  max={alert.mode === "calendar" ? 525600 : alert.mode === "countdown" ? alert.countdownMinutes : 1440}
                  value={alert.leadMinutes}
                  onChange={(event) => updateRealLifeAlert(alert.id, {
                    leadMinutes: Math.max(0, Math.min(alert.mode === "calendar" ? 525600 : alert.mode === "countdown" ? alert.countdownMinutes : 1440, Number(event.target.value) || 0)),
                  })}
                />
              </label>
              {alert.mode === "countdown" ? (
                <label className="pokemmo-real-repeat-toggle">
                  <input
                    type="checkbox"
                    checked={alert.repeat}
                    onChange={(event) => updateRealLifeAlert(alert.id, { repeat: event.target.checked })}
                  />
                  <span>Repeat countdown</span>
                </label>
              ) : null}
              <ReminderSummary alert={alert} timeFormat={settings.timeFormat} realLife/>
              {alert.mode === "countdown" ? (
                <button
                  type="button"
                  className="pokemmo-real-restart"
                  onClick={() => updateRealLifeAlert(alert.id, {
                    nextAtMs: Date.now() + alert.countdownMinutes * 60_000,
                    enabled: true,
                  })}
                >
                  <RotateCcw size={13} aria-hidden="true" /> Start now
                </button>
              ) : null}
              <button
                className="pokemmo-alert-delete"
                type="button"
                onClick={() => update({ realLifeAlerts: settings.realLifeAlerts.filter((entry) => entry.id !== alert.id) })}
                aria-label={`Delete ${safeName}`}
                title="Delete timer"
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
              <PerAlertSoundControls
                settings={settings}
                alert={alert}
                onChange={(changes) => updateRealLifeAlert(alert.id, changes as Partial<RealLifeTimeAlert>)}
                onUpload={(file) => void uploadAlertSound(alert, file, true)}
              />
            </article>
          );
        })}
      </div>

      <footer className="pokemmo-clock-settings-footer">
        <span role="status">{didClockSaveFail() ? 'Save failed. Timer changes are only in memory.' : status || 'Saved on this device'}</span>
        {didClockSaveFail() && <button type="button" onClick={()=>commit(settings)}>Retry save</button>}
        <button
          type="button"
          onClick={() => {
            update({ alerts: [], realLifeAlerts: [] });
            setStatus("All timer entries cleared. Sound settings were kept.");
          }}
        >
          <Trash2 size={14} aria-hidden="true" /> Clear all timers
        </button>
      </footer>
    </section>
  );
}
