import type { ComponentProps, CSSProperties } from "react";
import { cn } from "../../lib/utils";
import { Section } from "./section";

type SettingsSectionProps = Omit<ComponentProps<typeof Section>, "variant"> & {
  /** A shared control column for responsive rows. Stacked fields still fill the group. */
  controlWidth?: string;
};

export function SettingsSection({ controlWidth = "17rem", className, children, ...props }: SettingsSectionProps) {
  return (
    <Section {...props} data-slot="settings-section" className={cn("gap-2", className)}>
      <div
        data-slot="settings-fields"
        style={{ "--settings-control-width": controlWidth } as CSSProperties}
        className="grid min-w-0 grid-cols-1 gap-1"
      >
        {children}
      </div>
    </Section>
  );
}
