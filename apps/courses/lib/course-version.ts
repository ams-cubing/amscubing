export function courseVersionLabel(course: { versionLabel?: string | null }) {
  const label = course.versionLabel?.trim();
  return label ? label : null;
}

export function courseHeadingTitle(course: {
  title: string;
  versionLabel?: string | null;
}) {
  const label = courseVersionLabel(course);
  return label ? `${course.title} · ${label}` : course.title;
}

export function courseStatusLabel(status: string) {
  if (status === "published") return "Publicado";
  if (status === "draft") return "Borrador";
  if (status === "archived") return "Archivado";
  return status;
}

/** Non-managers without an enrollment should land on the published series course. */
export function archivedCourseRedirectSlug(input: {
  canManage: boolean;
  enrolled: boolean;
  status: string;
  currentId: number;
  published?: { id: number; slug: string } | null;
}) {
  if (input.canManage || input.enrolled) return null;
  if (input.status !== "archived") return null;
  if (!input.published || input.published.id === input.currentId) return null;
  return input.published.slug;
}
