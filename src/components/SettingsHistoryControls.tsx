import { RotateCcw, Undo2 } from "lucide-react";

export function SettingsHistoryControls({ history, scope }: {
  history: { undo: () => void; revert: () => void; canUndo: boolean; canRevert: boolean };
  scope: string;
}) {
  return <div className="settings-history-actions">
    <span className="settings-scope-label">Scope: {scope}</span>
    <button type="button" disabled={!history.canUndo} onClick={history.undo} title="Undo last settings change" aria-label={`Undo last ${scope} settings change`}><Undo2 size={16} /><span>Undo</span></button>
    <button type="button" disabled={!history.canRevert} onClick={history.revert} title="Restore settings from the start of this session" aria-label={`Revert ${scope} settings session`}><RotateCcw size={16} /><span>Revert session</span></button>
  </div>;
}
