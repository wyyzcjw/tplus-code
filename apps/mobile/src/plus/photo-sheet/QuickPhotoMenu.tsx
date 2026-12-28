import { requireNativeView, requireOptionalNativeModule } from "expo";
import { useGT } from "gt-react-native";
import type { ReactNode } from "react";
import {
  ActionSheetIOS,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type NativeSyntheticEvent,
  type ViewProps,
} from "react-native";

type MenuItem = { readonly id: string; readonly title: string; readonly image: string };

function resolveAttachmentMenu() {
  if (Platform.OS !== "ios") return null;
  const controls = requireOptionalNativeModule<{
    ViewPrototypes?: { T3NativeControls_AttachmentMenu?: unknown };
  }>("T3NativeControls");
  if (!controls?.ViewPrototypes?.T3NativeControls_AttachmentMenu) return null;
  return requireNativeView<
    ViewProps & {
      items: readonly MenuItem[];
      appearance: string;
      onSelect: (event: NativeSyntheticEvent<{ id: string }>) => void;
      onQuickPhotos: () => void;
    }
  >("T3NativeControls", "AttachmentMenu");
}

const AttachmentMenu = resolveAttachmentMenu();

export function QuickPhotoMenu(props: {
  readonly label: string;
  readonly actions: readonly MenuItem[];
  readonly appearance: string;
  readonly onPick: (id: string) => void;
  readonly onLongPress: () => void;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const trigger = {
    accessible: true,
    accessibilityLabel: props.label,
    accessibilityRole: "button" as const,
    accessibilityActions: [{ name: "quickPhotos", label: gt`Recents` }],
    onAccessibilityAction: ({ nativeEvent }: NativeSyntheticEvent<{ actionName: string }>) => {
      if (nativeEvent.actionName === "quickPhotos") props.onLongPress();
    },
    style: StyleSheet.absoluteFill,
  };
  // Older dev clients already have the photo sheet but lack the anchored menu.
  const showSheet = () => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [...props.actions.map((action) => action.title), gt`Cancel`],
        cancelButtonIndex: props.actions.length,
      },
      (index) => {
        const action = props.actions[index];
        if (action) props.onPick(action.id);
      },
    );
  };
  return (
    <View>
      <View pointerEvents="none" accessibilityElementsHidden>
        {props.children}
      </View>
      {AttachmentMenu ? (
        <AttachmentMenu
          {...trigger}
          items={props.actions}
          appearance={props.appearance}
          onSelect={({ nativeEvent }) => props.onPick(nativeEvent.id)}
          onQuickPhotos={props.onLongPress}
        />
      ) : (
        <Pressable {...trigger} onPress={showSheet} onLongPress={props.onLongPress} />
      )}
    </View>
  );
}
