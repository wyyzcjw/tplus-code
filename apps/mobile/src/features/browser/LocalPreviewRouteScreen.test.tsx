import type { ReactNode, Ref } from "react";
import { act, useImperativeHandle } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

const { Children, loaded, browser } = vi.hoisted(() => ({
  Children: ({ children }: { children?: ReactNode }) => <>{children}</>,
  loaded: [] as string[],
  browser: {
    tunnelOff: false,
    onSubmit: (_value: string) => {},
    loadUrl: vi.fn(),
  },
}));

vi.mock("react-native", () => ({ View: Children }));
vi.mock("react-native-safe-area-context", () => ({ SafeAreaView: Children }));
vi.mock("@react-navigation/native", () => ({ useNavigation: () => ({ goBack: vi.fn() }) }));
vi.mock("../../components/ui/AppText", () => ({ AppText: Children }));
vi.mock("../../components/ui/Dialog", () => ({ alert: vi.fn() }));
vi.mock("../../components/ui/EmptyState", () => ({ EmptyState: () => <div>Notice</div> }));
vi.mock("../../state/entities", () => ({
  useEnvironmentPreviewTunnelOff: () => browser.tunnelOff,
}));
vi.mock("../../state/environments", () => ({
  useEnvironments: () => ({ presentationById: new Map() }),
}));
vi.mock("../settings/appearance/AppearancePreferencesProvider", () => ({
  useAppearancePreferences: () => ({ themeVariables: {} }),
}));
vi.mock("./BrowserBar", () => ({
  BrowserChrome: (props: {
    bar: { onSubmit: (value: string) => void };
    children: (page: { topInset: number; onScrollDirection: () => void }) => ReactNode;
  }) => {
    browser.onSubmit = props.bar.onSubmit;
    return <>{props.children({ topInset: 0, onScrollDirection: () => {} })}</>;
  },
}));
vi.mock("./TunnelWebView", () => ({
  TunnelWebView: ({ url, ref }: { url: string; ref: Ref<{ loadUrl: (url: string) => void }> }) => {
    useImperativeHandle(ref, () => ({ loadUrl: browser.loadUrl }));
    loaded.push(url);
    return null;
  },
}));

import { LocalPreviewRouteScreen } from "./LocalPreviewRouteScreen";

it("gives the webview only web addresses from the route, on open and on a later link", () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot(document.createElement("div"));
  const show = (url: string) => {
    loaded.length = 0;
    act(() =>
      root.render(<LocalPreviewRouteScreen route={{ params: { environmentId: "env-1", url } }} />),
    );
    return loaded.at(-1);
  };

  try {
    expect(show("http://0.0.0.0:5173/app")).toBe("http://localhost:5173/app");
    expect(show("javascript:document.title='x'")).toBe("");
    expect(show("https://example.com/docs")).toBe("https://example.com/docs");
    expect(show("file:///data/local/tmp/a.html")).toBe("");
    expect(show("intent://example.com#Intent;scheme=http;end")).toBe("");
  } finally {
    act(() => root.unmount());
  }
});

it("opens an empty browser and allows public addresses when the preview tunnel is off", () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  const root = createRoot(container);
  browser.tunnelOff = true;
  try {
    act(() =>
      root.render(
        <LocalPreviewRouteScreen route={{ params: { environmentId: "env-1", url: "" } }} />,
      ),
    );
    expect(loaded.at(-1)).toBe("");
    expect(container.textContent).toBe("");
    act(() => browser.onSubmit("javascript:alert(1)"));
    expect(browser.loadUrl).not.toHaveBeenCalled();
    act(() => browser.onSubmit("example.com/docs"));
    expect(browser.loadUrl).toHaveBeenCalledWith("https://example.com/docs");
    expect(container.textContent).toBe("");
    act(() => browser.onSubmit("localhost:5173"));
    expect(browser.loadUrl).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
    browser.tunnelOff = false;
    browser.loadUrl.mockClear();
  }
});
