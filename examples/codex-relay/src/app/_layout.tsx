import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { useEffect } from "react";
import { Linking, StyleSheet, View } from "@bake-native/react";

import DrawerLayout from "@/app/(drawer)/_layout";
import HomeScreen from "@/app/(drawer)/index";
import PreviewRoute from "@/app/(drawer)/preview";
import ImageViewerScreen from "@/app/image-viewer";
import PairScreen from "@/app/pair";
import SettingsRoute from "@/app/settings";
import SshScreen from "@/app/ssh";
import WorkspaceFileEditorScreen from "@/app/workspace-file-editor";
import { useInitialPushNotificationRegistration } from "@/hooks/use-initial-push-notification-registration";
import { AppRouterProvider, router, useRouter, type RouteEntry } from "@/lib/app-router";
import {
  onNotificationThread,
  supportsPushNotifications,
} from "@/lib/push-notifications";
import {
  persistedQueryMaxAgeMs,
  queryClientPersister,
  shouldPersistQuery,
} from "@/lib/query-persistence";
import { restoreChatStoreFromQueryCache } from "@/lib/server-state-hydration";
import { setActiveThread } from "@/state/chat-store";

const queryClient = new QueryClient({
  defaultOptions: {
    mutations: {
      retry: false,
    },
    queries: {
      retry: 1,
      staleTime: 0,
    },
  },
});

function parseDeepLink(rawUrl: string | null | undefined): RouteEntry | null {
  if (!rawUrl) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.protocol === "codex-relay:" &&
      (parsed.hostname === "pair" || parsed.pathname === "/pair")
    ) {
      const params: Record<string, string | undefined> = {};
      parsed.searchParams.forEach((value, key) => {
        params[key] = value;
      });
      return { pathname: "/pair", params };
    }
  } catch {
    return null;
  }
  return null;
}

function ActiveRouteView() {
  const { current } = useRouter();
  useInitialPushNotificationRegistration();

  useEffect(() => {
    void Linking.getInitialURL()
      .then((url) => {
        const entry = parseDeepLink(url);
        if (entry) {
          router.push({ pathname: entry.pathname, params: entry.params });
        }
      })
      .catch(() => undefined);

    const sub = Linking.addEventListener("url", (event) => {
      const entry = parseDeepLink(event.url);
      if (entry) {
        router.push({ pathname: entry.pathname, params: entry.params });
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!supportsPushNotifications()) {
      return;
    }
    return onNotificationThread((threadId) => {
      setActiveThread(threadId);
      router.replace("/");
    });
  }, []);

  switch (current.pathname) {
    case "/pair":
      return <PairScreen />;
    case "/settings":
      return <SettingsRoute />;
    case "/image-viewer":
      return <ImageViewerScreen />;
    case "/ssh":
      return <SshScreen />;
    case "/workspace-file-editor":
      return <WorkspaceFileEditorScreen />;
    case "/preview":
      return (
        <DrawerLayout>
          <PreviewRoute />
        </DrawerLayout>
      );
    case "/":
    default:
      return (
        <DrawerLayout>
          <HomeScreen />
        </DrawerLayout>
      );
  }
}

export default function RootLayout() {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      onSuccess={() => restoreChatStoreFromQueryCache(queryClient)}
      persistOptions={{
        buster: "codex-relay-server-state-v2",
        dehydrateOptions: {
          shouldDehydrateQuery: shouldPersistQuery,
        },
        maxAge: persistedQueryMaxAgeMs,
        persister: queryClientPersister,
      }}
    >
      <AppRouterProvider>
        <View className="codex-root-shell" style={styles.root}>
          <ActiveRouteView />
        </View>
      </AppRouterProvider>
    </PersistQueryClientProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: "#191919",
    width: "100%",
  },
});
