// What stands where one of the drive's windows or panes was to, while the drive
// can't be reached (driveFrame.ts): the word of it, and a button that asks at once.
import { t } from "./i18n";
import "./drive-dialog.css";

export function DriveAway({ again }: { again: () => void }) {
  return (
    <div className="drive-away" role="alert" onClick={(event) => event.stopPropagation()}>
      <p>{t("refused.network")}</p>
      <button type="button" className="pill" onClick={again}>{t("editor.comeAgain")}</button>
    </div>
  );
}
