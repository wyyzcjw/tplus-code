import { SymbolView } from "../../components/ui/AppSymbol";
import { PlusModelRowContent, type PlusModelRowProps } from "./PlusModelRow.shared";

function SelectedCheckmark(props: { readonly selected: boolean }) {
  return props.selected ? (
    <SymbolView
      name="checkmark"
      size={15}
      tintColorClassName="accent-foreground"
      type="monochrome"
      weight="semibold"
    />
  ) : null;
}

export function PlusModelRow(props: PlusModelRowProps) {
  return (
    <PlusModelRowContent
      {...props}
      labelNumberOfLines={1}
      trailingSelection={<SelectedCheckmark selected={props.selected} />}
    />
  );
}
