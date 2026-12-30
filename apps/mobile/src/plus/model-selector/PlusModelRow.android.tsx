import { RadioIndicator } from "../../components/ui/RadioIndicator";
import { PlusModelRowContent, type PlusModelRowProps } from "./PlusModelRow.shared";

export function PlusModelRow(props: PlusModelRowProps) {
  return (
    <PlusModelRowContent
      {...props}
      labelNumberOfLines={2}
      minimumHeight={48}
      leadingSelection={<RadioIndicator selected={props.selected} />}
    />
  );
}
