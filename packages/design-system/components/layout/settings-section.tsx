import type { ComponentProps, CSSProperties } from "react";
import { cn } from "../../lib/utils";
import { Section } from "./section";

type SettingsSectionProps = ComponentProps<typeof Section> & {
  /** A shared control column for responsive rows. Stacked fields still fill the group. */
  controlWidth?: string;
  divided?: boolean;
};

export function SettingsSection({
  controlWidth = "13rem",
  divided = true,
  className,
  children,
  ...props
}: SettingsSectionProps) {
  return (
    <Section {...props} data-slot="settings-section" className={cn("gap-2", className)}>
      <div
        data-slot="settings-fields"
        style={{ "--settings-control-width": controlWidth } as CSSProperties}
        className={cn("@container/settings grid min-w-0 grid-cols-1", divided && "divide-y")}
      >
        {children}
      </div>
    </Section>
  );
}
