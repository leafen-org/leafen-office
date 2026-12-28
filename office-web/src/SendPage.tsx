// /office/<kind>/d/<file>/send: what was changed in a file on this device
// while the drive couldn't be reached, sent to it out of sight in a frame of
// the drive's page, which is told what became of it.
import { useEffect } from "react";
import { sendHere, type Sent } from "./offline";

export function SendPage({ fileId }: { fileId: string }) {
  useEffect(() => {
    // `void`: said as the last thing a function does, Safari has it come from the window it is said to.
    const told = (sent: Sent) => void window.parent.postMessage({ leafenOffice: "sent", fileId, ...sent }, window.location.origin);
    sendHere(fileId).then(told, () => told({ how: "failed" }));
  }, [fileId]);
  return null;
}
