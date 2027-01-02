import { useState, type ReactNode } from "react";
import { FormActions, FormFields, type FormActionsProps } from "design-system/components/form";
import { PageHeader, type PageHeaderProps } from "design-system/components/page-header";
import { NativeSelect, NativeSelectOption } from "design-system/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "design-system/components/ui/tabs";
import { Page } from "design-system/components/layout/page-layout";
import { Section } from "design-system/components/layout/section";

type SettingsTab = {
  id: string;
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  content: ReactNode;
};

type TabbedSettingsProps = {
  header: PageHeaderProps;
  sections: readonly SettingsTab[];
  form: FormActionsProps & { label: string };
};

const navigationLabel = "设置分组";

/** The long form keeps independent drafts and scroll positions when switching tabs. */
export function TabbedSettings({ header, sections, form }: TabbedSettingsProps) {
  const [selected, select] = useState<string>();
  const active = sections.find((section) => section.id === selected) ?? sections[0];
  return (
    <Page
      role="form"
      aria-label={form.label}
      aria-busy={form.pending}
      scroll="child"
      header={<PageHeader variant="plain" {...header} />}
      footer={<FormActions {...form} />}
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
              className="app-control-focus min-h-0 min-w-0 overflow-auto overscroll-contain pe-1 @min-[42rem]/page:border-s @min-[42rem]/page:ps-inset data-[state=inactive]:hidden"
            >
              <Section title={title} description={description}>
                <FormFields {...form}>{content}</FormFields>
              </Section>
            </TabsContent>
          ))}
        </Tabs>
      )}
    </Page>
  );
}
