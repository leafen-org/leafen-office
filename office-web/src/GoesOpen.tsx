// The window that says a file will be kept without its password, over whatever the page shows: what goes out of it comes
// from its menus, its engine and the studio in its frame alike (goesOut.ts).
import { createRoot } from "react-dom/client";
import type { MessageKey } from "./i18n";
import { AskWindow } from "./menus/AskWindow";

export const toldGoesOpen = (press: MessageKey): Promise<boolean> =>
  new Promise((answer) => {
    const place = document.body.appendChild(document.createElement("div")), root = createRoot(place);
    let goes = false;
    // The window closes as it is pressed, before what is asked for is done: which it was is known a moment after.
    const closed = () => window.setTimeout(() => {
      root.unmount();
      place.remove();
      answer(goes);
    });
    root.render(
      <AskWindow ask={{ title: "sealed.leftOff", says: "sealed.leftOffWhat", cancel: true, press, fields: [], then: () => (goes = true) }} onClose={closed} onFailed={closed} />,
    );
  });
