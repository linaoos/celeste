import { CollectionPage } from "@/components/collection-page";

export default function ProjectsPage() {
  return (
    <CollectionPage
      table="web_projects"
      titleKey="projects"
      emptyKey="emptyProjects"
      titleField="title"
      bodyField="summary"
    />
  );
}
