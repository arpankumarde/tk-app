import { useEffect, useState } from "react";
import { Modal, type ModalProps, Platform } from "react-native";

const IOS_DISMISS_MS = 500;
let iosDismissingUntil = 0;

// iOS never shows a modal opened while another is closing, so this one waits.
// Use it for both when one modal follows another.
export default function AppModal(props: ModalProps) {
  return Platform.OS === "ios" ? <IosModal {...props} /> : <Modal {...props} />;
}

function IosModal({ visible = true, ...props }: ModalProps) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let opened = false;
    let timer: ReturnType<typeof setTimeout>;
    const open = () => {
      const wait = iosDismissingUntil - Date.now();
      if (wait > 0) {
        timer = setTimeout(open, wait);
        return;
      }
      opened = true;
      setReady(true);
    };
    // Deferred so a modal closing in the same update is counted first.
    timer = setTimeout(open, 0);
    return () => {
      clearTimeout(timer);
      if (opened) iosDismissingUntil = Date.now() + IOS_DISMISS_MS;
      setReady(false);
    };
  }, [visible]);

  return <Modal {...props} visible={visible && ready} />;
}
