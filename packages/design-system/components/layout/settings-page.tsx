import { useState, type ReactNode } from "react";
import { FormActions, FormFields, type FormActionsProps } from "../form";
import { PageHeader, type PageHeaderProps } from "../page-header";
import { NativeSelect, NativeSelectOption } from "../ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { PageLayout } from "./page-layout";
import { Section } from "./section";

export type SettingsSection = {
  id: string;
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  content: ReactNode;
};

type SettingsPageProps = {
  header: PageHeaderProps;
  sections: readonly SettingsSection[];
  navigationLabel?: string;
  className?: string;
  value?: string;
  onValueChange?: (id: string) => void;
} & ({ form: FormActionsProps & { label: string }; footer?: never } | { form?: never; footer?: ReactNode });

/** Navigation adapts to the pane. Inactive panels keep draft values and their scroll positions. */
export function SettingsPage({
  header,
  sections,
  footer,
  form,
  navigationLabel = "设置分组",
  className,
  value,
  onValueChange,
}: SettingsPageProps) {
  const [local, setLocal] = useState<string>();
  const active = sections.find((section) => section.id === (value ?? local)) ?? sections[0];
  function select(id: string) {
    if (value === undefined) setLocal(id);
    onValueChange?.(id);
  }
  return (
    <PageLayout
      className={className}
      role={form && "form"}
      aria-label={form?.label}
      aria-busy={form?.pending}
      inset
      scroll="child"
      header={<PageHeader variant="plain" {...header} />}
      footer={form ? <FormActions {...form} /> : footer}
    >
      {active && (
        <Tabs
          orientation="vertical"
          value={active.id}
          onValueChange={select}
          className="h-full min-w-0 flex-col gap-group @min-[42rem]/page:flex-row"
        >
          {sections.length > 1 && (
            <>
              <div className="hidden w-44 shrink-0 overflow-auto overscroll-contain @min-[42rem]/page:block">
                <TabsList aria-label={navigationLabel} className="flex w-full gap-1 bg-transparent p-1">
                  {sections.map(({ id, title, icon }) => (
                    <TabsTrigger
                      key={id}
                      value={id}
                      className="h-auto min-h-control shrink-0 gap-2 after:hidden rounded-control px-3 py-2 text-start text-label whitespace-normal text-muted-foreground data-[state=active]:border-transparent data-[state=active]:bg-primary-subtle data-[state=active]:text-primary group-data-[variant=default]/tabs-list:data-active:shadow-none pointer-coarse:min-h-(--touch-target)"
                    >
                      {icon && <span aria-hidden>{icon}</span>}
                      <span className="min-w-0 wrap-anywhere">{title}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
              <NativeSelect
                aria-label={navigationLabel}
                value={active.id}
                onChange={(e) => select(e.target.value)}
                className="w-full shrink-0 @min-[42rem]/page:hidden pointer-coarse:[&_select]:min-h-(--touch-target)"
              >
                {sections.map(({ id, title }) => (
                  <NativeSelectOption key={id} value={id}>
                    {title}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </>
          )}
          {sections.map(({ id, title, description, content }) => (
            <TabsContent
              key={id}
              value={id}
              forceMount
              aria-label={title}
              {...(sections.length === 1 && { "aria-labelledby": undefined })}
              className="app-control-focus min-h-0 min-w-0 overflow-auto overscroll-contain rounded-panel border bg-card p-inset data-[state=inactive]:hidden"
            >
              <Section title={title} description={description}>
                {form ? <FormFields {...form}>{content}</FormFields> : content}
              </Section>
            </TabsContent>
          ))}
        </Tabs>
      )}
    </PageLayout>
  );
}
