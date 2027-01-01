import { CollectionPage } from "@/components/collection-page";

export default function AutomationsPage() {
  return (
    <CollectionPage
      table="web_automations"
      titleKey="automations"
      emptyKey="emptyAutomations"
      titleField="title"
      bodyField="prompt"
    />
  );
}
