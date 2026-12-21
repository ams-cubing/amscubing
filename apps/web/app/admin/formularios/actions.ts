"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Route } from "next";
import { z } from "zod";

import { db } from "@workspace/db";
import {
  assertValidSlug,
  FormsError,
  normalizeFormFields,
  publishForm,
} from "@workspace/db/forms";
import { amsForms } from "@workspace/db/schema";
import {
  ActionError,
  runAction,
  type ActionResult,
} from "@workspace/server/action";
import { log } from "@workspace/server/log";

import { getAdminAccess } from "@/app/admin/_lib/admin-access";
import { requireDelegate } from "@/lib/session";

async function requireDelegateActor() {
  const auth = await requireDelegate();
  if (!auth.ok) throw new ActionError(auth.message);
  const access = await getAdminAccess();
  if (!access?.isDelegate) throw new ActionError("Sin permiso");
  return auth.session.user;
}

function parseDraftFields(raw: FormDataEntryValue | null) {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new ActionError("Los campos del formulario no son válidos.");
  }
  try {
    return normalizeFormFields(JSON.parse(raw) as unknown);
  } catch (error) {
    if (error instanceof FormsError) throw new ActionError(error.message);
    throw new ActionError("Los campos del formulario no son válidos.");
  }
}

export async function createFormAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireDelegateActor();
    const parsed = z
      .object({
        title: z.string().trim().min(1).max(200),
        slug: z.string().trim().min(1).max(80),
        description: z.string().trim().max(4000).optional(),
      })
      .safeParse({
        title: formData.get("title"),
        slug: formData.get("slug"),
        description: formData.get("description") || undefined,
      });
    if (!parsed.success) {
      throw new ActionError("Revisa el título y el slug.");
    }

    let slug: string;
    try {
      slug = assertValidSlug(parsed.data.slug);
    } catch (error) {
      throw new ActionError(
        error instanceof FormsError ? error.message : "Slug inválido.",
      );
    }

    const existing = await db.query.amsForms.findFirst({
      where: eq(amsForms.slug, slug),
      columns: { id: true },
    });
    if (existing) throw new ActionError("Ese slug ya está en uso.");

    const [created] = await db
      .insert(amsForms)
      .values({
        title: parsed.data.title,
        slug,
        description: parsed.data.description || null,
        createdByUserId: actor.id,
        draftFields: [],
      })
      .returning({ id: amsForms.id });

    if (!created) throw new ActionError("No se pudo crear el formulario.");

    log.info("web.form_created", { formId: created.id, slug, actorId: actor.id });
    revalidatePath("/admin/formularios");
    redirect(`/admin/formularios/${created.id}` as Route);
  });
}

export async function updateFormAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireDelegateActor();
    const formId = Number(formData.get("formId"));
    if (!Number.isInteger(formId) || formId <= 0) {
      throw new ActionError("Formulario no válido.");
    }

    const form = await db.query.amsForms.findFirst({
      where: eq(amsForms.id, formId),
      columns: { id: true, status: true, slug: true },
    });
    if (!form) throw new ActionError("Formulario no encontrado.");
    if (form.status === "archived") {
      throw new ActionError("Este formulario está archivado.");
    }

    const parsed = z
      .object({
        title: z.string().trim().min(1).max(200),
        slug: z.string().trim().min(1).max(80),
        description: z.string().trim().max(4000).optional(),
      })
      .safeParse({
        title: formData.get("title"),
        slug: formData.get("slug"),
        description: formData.get("description") || undefined,
      });
    if (!parsed.success) {
      throw new ActionError("Revisa el título y el slug.");
    }

    let slug: string;
    try {
      slug = assertValidSlug(parsed.data.slug);
    } catch (error) {
      throw new ActionError(
        error instanceof FormsError ? error.message : "Slug inválido.",
      );
    }

    if (slug !== form.slug) {
      const clash = await db.query.amsForms.findFirst({
        where: eq(amsForms.slug, slug),
        columns: { id: true },
      });
      if (clash) throw new ActionError("Ese slug ya está en uso.");
    }

    const draftFields = parseDraftFields(formData.get("draftFields"));
    const requireSignIn = formData.get("requireSignIn") === "1";
    const oneResponsePerUser = formData.get("oneResponsePerUser") === "1";
    const requireCompetition = formData.get("requireCompetition") === "1";

    await db
      .update(amsForms)
      .set({
        title: parsed.data.title,
        slug,
        description: parsed.data.description || null,
        requireSignIn,
        oneResponsePerUser,
        requireCompetition,
        draftFields,
        updatedAt: new Date(),
      })
      .where(eq(amsForms.id, formId));

    log.info("web.form_updated", { formId, actorId: actor.id });
    revalidatePath("/admin/formularios");
    revalidatePath(`/admin/formularios/${formId}`);
    revalidatePath(`/formularios/${slug}`);
    return { ok: true, message: "Formulario guardado." };
  });
}

export async function publishFormAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireDelegateActor();
    const formId = Number(formData.get("formId"));
    if (!Number.isInteger(formId) || formId <= 0) {
      throw new ActionError("Formulario no válido.");
    }

    try {
      const result = await publishForm(db, formId, actor.id);
      log.info("web.form_published", {
        formId,
        version: result.version,
        actorId: actor.id,
      });
    } catch (error) {
      throw new ActionError(
        error instanceof FormsError
          ? error.message
          : "No se pudo publicar el formulario.",
      );
    }

    const form = await db.query.amsForms.findFirst({
      where: eq(amsForms.id, formId),
      columns: { slug: true },
    });

    revalidatePath("/admin/formularios");
    revalidatePath(`/admin/formularios/${formId}`);
    if (form?.slug) revalidatePath(`/formularios/${form.slug}`);
    return { ok: true, message: "Formulario publicado." };
  });
}

export async function archiveFormAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireDelegateActor();
    const formId = Number(formData.get("formId"));
    if (!Number.isInteger(formId) || formId <= 0) {
      throw new ActionError("Formulario no válido.");
    }

    const form = await db.query.amsForms.findFirst({
      where: eq(amsForms.id, formId),
      columns: { id: true, slug: true },
    });
    if (!form) throw new ActionError("Formulario no encontrado.");

    await db
      .update(amsForms)
      .set({ status: "archived", updatedAt: new Date() })
      .where(eq(amsForms.id, formId));

    log.info("web.form_archived", { formId, actorId: actor.id });
    revalidatePath("/admin/formularios");
    revalidatePath(`/admin/formularios/${formId}`);
    revalidatePath(`/formularios/${form.slug}`);
    return { ok: true, message: "Formulario archivado." };
  });
}
