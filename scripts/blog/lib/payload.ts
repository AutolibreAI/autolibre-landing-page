import { createHash } from "node:crypto";
import { extractFaq } from "../../../lib/blog/faq.ts";
import type { PipelineContext } from "./context.ts";
import { findPost } from "./plan.ts";
import {
  FAQ_HEADING,
  faqQuestions,
  validateDraft,
  type DraftFrontmatter,
  type Issue,
  type ValidationResult,
} from "./rules.ts";
import { assertSlate, mdToSlate, normalizeImageRef, type SlateContent } from "./slate.ts";

/**
 * validate → mdToSlate → assertSlate → extractFaq → payload de `createPost`
 * (o de `updatePost` sobre un post ya publicado: `buildUpdatePayload`).
 * El payload es la MISMA mutation + variables que se corren primero con
 * `dry_run` y después de verdad: paridad exacta entre prueba y escritura.
 */

export const CREATE_POST_MUTATION = /* GraphQL */ `mutation CreatePost($data: PostCreateInput!) {
  createPost(data: $data) {
    id
    slug
    stage
    content {
      raw
    }
  }
}`;

/**
 * `updatePost` escribe SIEMPRE en el stage DRAFT: lo publicado queda igual
 * hasta que el humano publique en Hygraph. Nunca se emite `publishPost`.
 */
export const UPDATE_POST_MUTATION = /* GraphQL */ `mutation UpdatePost($id: ID!, $data: PostUpdateInput!) {
  updatePost(where: { id: $id }, data: $data) {
    id
    slug
    stage
    updatedAt
    seo {
      id
      metaTitle
      metaDescription
    }
    content {
      raw
    }
  }
}`;

/** Marcador del id del componente `Seo` cuando todavía no se leyó de Hygraph. */
export const PENDING_SEO_ID = "__PENDIENTE_LEER_SEO_ID_DE_HYGRAPH__";

/** Campos de Post que toca el update. Slug, date, category, tags, coverImage, author y stage quedan como están. */
export const UPDATE_FIELDS = ["title", "excerpt", "reviewedAt", "sourceIds", "seo", "content"] as const;

export interface RelationIds {
  /** Id de la Category en Hygraph. Sin él, se conecta por `slug`. */
  readonly categoryId?: string;
  /** Ids de los Tags, en el orden del frontmatter. Sin ellos, se conectan por `slug`. */
  readonly tagIds?: readonly string[];
}

export interface PostPayload {
  readonly slug: string;
  /** sha256 del JSON canónico de `variables.data`. */
  readonly hash: string;
  /** sha256 del JSON canónico de `content`: el roundtrip lo compara con `content.raw`. */
  readonly contentHash: string;
  readonly faqCount: number;
  readonly mutation: string;
  readonly variables: { readonly data: Record<string, unknown> };
}

export interface UpdatePostPayload {
  readonly mode: "update";
  readonly slug: string;
  /** Id del Post en Hygraph (= `hygraphId` de plan.yaml). */
  readonly id: string;
  /** Id del componente `Seo` que se actualiza; `null` si el post no tiene Seo (se crea). */
  readonly seoId: string | null;
  /** Mismo esquema que el create: sha256 del JSON canónico de `variables.data`. */
  readonly hash: string;
  readonly contentHash: string;
  readonly faqCount: number;
  /** Datos que faltan para mandarlo a Hygraph. No vacío → NO se corre ni el dry_run. */
  readonly pending: readonly string[];
  readonly mutation: string;
  readonly variables: { readonly id: string; readonly data: Record<string, unknown> };
}

export interface BuildResult {
  readonly payload: PostPayload | null;
  readonly errors: readonly Issue[];
  readonly validation: ValidationResult;
}

export interface UpdateBuildResult {
  readonly payload: UpdatePostPayload | null;
  readonly errors: readonly Issue[];
  readonly validation: ValidationResult;
}

/** JSON con claves ordenadas: el mismo árbol da el mismo string venga de donde venga. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function sha256(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

export interface BuildInput {
  readonly file: string;
  readonly source: string;
  readonly context: PipelineContext;
  readonly relations?: RelationIds;
}

interface Prepared {
  readonly fm: DraftFrontmatter;
  readonly content: SlateContent;
  readonly faqCount: number;
}

/**
 * Lo común a create y update: valida el draft, lo pasa a Slate y chequea el
 * FAQ. `requireCover` solo en create (el update no toca la cover). Los errores
 * se acumulan en `errors` en el mismo orden que antes de existir el update.
 */
function prepare(
  input: BuildInput,
  errors: Issue[],
  requireCover: boolean,
): { prepared: Prepared | null; validation: ValidationResult } {
  const validation = validateDraft({
    file: input.file,
    source: input.source,
    plan: input.context.plan,
    sources: input.context.sources,
    today: input.context.today,
  });
  errors.push(...validation.errors);
  const fm = validation.frontmatter;
  if (errors.length > 0 || !fm) return { prepared: null, validation };

  if (requireCover && !fm.cover.assetId) {
    errors.push({ rule: "cover", message: "falta `cover.assetId`: la cover se sube a Hygraph antes de crear el Post" });
  }
  const assetIds = new Map<string, string>();
  for (const img of fm.images) {
    if (img.assetId) assetIds.set(normalizeImageRef(img.file), img.assetId);
  }

  let content: SlateContent;
  try {
    content = mdToSlate(validation.parsed.blocks, { assetIds });
    assertSlate(content);
  } catch (err) {
    errors.push({ rule: "slate", message: err instanceof Error ? err.message : String(err) });
    return { prepared: null, validation };
  }

  const expectedFaq = faqQuestions(validation.parsed.blocks)?.length ?? 0;
  const faq = extractFaq(content, FAQ_HEADING);
  if (faq.length !== expectedFaq) {
    errors.push({
      rule: "faq",
      message: `extractFaq encontró ${faq.length} preguntas y el Markdown tiene ${expectedFaq}: el FAQPage no saldría completo`,
    });
  }

  return { prepared: { fm, content, faqCount: faq.length }, validation };
}

export function buildPayload(input: BuildInput): BuildResult {
  const errors: Issue[] = [];
  const { prepared, validation } = prepare(input, errors, true);
  if (!prepared) return { payload: null, errors, validation };
  const { fm, content, faqCount } = prepared;

  const tagIds = input.relations?.tagIds;
  if (tagIds && tagIds.length !== fm.tags.length) {
    errors.push({ rule: "tags", message: `se pasaron ${tagIds.length} tagIds y el frontmatter tiene ${fm.tags.length} tags` });
  }

  if (errors.length > 0) return { payload: null, errors, validation };

  const categoryId = input.relations?.categoryId;
  const data: Record<string, unknown> = {
    title: fm.title,
    slug: fm.slug,
    excerpt: fm.excerpt,
    // `date` es obligatorio en el modelo y ordena el listado: sin fecha propia, usa la de revisión.
    date: fm.date ?? fm.reviewedAt,
    reviewedAt: fm.reviewedAt,
    sourceIds: [...fm.sourceIds],
    seo: { create: { metaTitle: fm.metaTitle, metaDescription: fm.metaDescription } },
    content,
    category: { connect: categoryId ? { id: categoryId } : { slug: fm.category } },
    tags: { connect: tagIds ? tagIds.map((id) => ({ id })) : fm.tags.map((slug) => ({ slug })) },
    coverImage: { connect: { id: fm.cover.assetId } },
  };

  return {
    payload: {
      slug: fm.slug,
      hash: sha256(data),
      contentHash: sha256(content),
      faqCount,
      mutation: CREATE_POST_MUTATION,
      variables: { data },
    },
    errors,
    validation,
  };
}

export interface UpdateInput extends BuildInput {
  /** Id del Post en Hygraph; tiene que coincidir con `hygraphId` de plan.yaml. */
  readonly id: string;
  /**
   * Id del componente `Seo` leído de Hygraph: `string` → `seo.update` sobre ese
   * componente; `null` → el post no tiene Seo y se crea; `undefined` → todavía
   * no se leyó (sale `PENDING_SEO_ID` y `pending: ["seoId"]`).
   */
  readonly seoId?: string | null;
}

/**
 * Payload de `updatePost` para un post YA publicado: solo campos de contenido
 * (`UPDATE_FIELDS`). Exige que plan.yaml tenga el post en `published` con ese
 * `hygraphId`.
 */
export function buildUpdatePayload(input: UpdateInput): UpdateBuildResult {
  const errors: Issue[] = [];
  const { prepared, validation } = prepare(input, errors, false);
  if (!prepared) return { payload: null, errors, validation };
  const { fm, content, faqCount } = prepared;

  const planPost = findPost(input.context.plan, fm.slug);
  if (!planPost || planPost.status !== "published") {
    errors.push({
      rule: "update",
      message: `"${fm.slug}" tiene que estar en plan.yaml con status: published para actualizarlo (está en ${planPost?.status ?? "ningún lado"})`,
    });
  } else if (planPost.hygraphId !== input.id) {
    errors.push({
      rule: "update",
      message: `el id ${input.id} no coincide con el hygraphId de plan.yaml (${planPost.hygraphId ?? "vacío"})`,
    });
  }
  if (errors.length > 0) return { payload: null, errors, validation };

  const pending: string[] = [];
  const seoId = input.seoId === undefined ? PENDING_SEO_ID : input.seoId;
  if (input.seoId === undefined) pending.push("seoId");

  const seoData = { metaTitle: fm.metaTitle, metaDescription: fm.metaDescription };
  const data: Record<string, unknown> = {
    title: fm.title,
    excerpt: fm.excerpt,
    reviewedAt: fm.reviewedAt,
    sourceIds: [...fm.sourceIds],
    // `Seo` es un componente: el existente se actualiza por su id (el `update` de un
    // componente exige `where`); si el post no tiene Seo, se crea.
    seo: seoId === null ? { create: seoData } : { update: { where: { id: seoId }, data: seoData } },
    content,
  };

  return {
    payload: {
      mode: "update",
      slug: fm.slug,
      id: input.id,
      seoId,
      hash: sha256(data),
      contentHash: sha256(content),
      faqCount,
      pending,
      mutation: UPDATE_POST_MUTATION,
      variables: { id: input.id, data },
    },
    errors,
    validation,
  };
}
