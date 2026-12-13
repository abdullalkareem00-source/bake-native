import { Redirect } from "@/lib/app-router";

import { ChatPreviewScreen } from "@/components/chat/ChatPreviewScreen";

export default function PreviewRoute() {
  if (!import.meta.env.DEV) {
    return <Redirect href="/" />;
  }

  return <ChatPreviewScreen />;
}
