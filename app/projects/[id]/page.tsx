import { redirect } from "next/navigation";
import { Builder } from "@/components/Builder";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/github-oauth";
import { PROJECT_BUDGET_CENTS } from "@/lib/limits";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/");
  const project = await db().getProject(id);
  if (!project || project.ownerId !== session.userId) redirect("/projects");
  const messages = await db().listMessages(id);

  return (
    <Builder
      projectId={project.id}
      initialName={project.name}
      initialFiles={project.files}
      initialMessages={messages}
      initialSpentCents={project.spentCents}
      budgetCents={PROJECT_BUDGET_CENTS}
      publishedSlug={project.publishedSlug}
      siteUrl={siteUrl()}
    />
  );
}
