import { useSelector } from "@legendapp/state/react";
import { useEffect } from "react";

import { supportsPushNotifications } from "@/lib/push-notifications";
import { watchPushRegistration } from "@/lib/push-registration";
import { chatStore$ } from "@/state/chat-store";

export function useInitialPushNotificationRegistration() {
  const hasPairedSession = useSelector(() => chatStore$.hasPairedSession.get());

  useEffect(() => {
    if (hasPairedSession && supportsPushNotifications()) return watchPushRegistration();
  }, [hasPairedSession]);
}
