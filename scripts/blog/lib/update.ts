import { sha256, type UpdatePostPayload } from "./payload.ts";

/**
 * Lógica pura del update de un post ya publicado: interpreta la lectura del
 * estado actual en Hygraph (`CURRENT_POST_QUERY`), frena si no es seguro
 * escribir y arma el diff campo por campo contra lo PUBLICADO.
 */

/** Una sola query (lectura): el post en PUBLISHED y en DRAFT, con el id del componente Seo. */
export const CURRENT_POST_QUERY = /* GraphQL */ `query CurrentPost($id: ID!) {
  published: post(where: { id: $id }, stage: PUBLISHED) {
    id
    slug
    stage
    updatedAt
    publishedAt
    title
    excerpt
    reviewedAt
    sourceIds
    seo {
      id
      metaTitle
      metaDescription
    }
    content {
      raw
    }
  }
  draft: post(where: { id: $id }, stage: DRAFT) {
    id
    slug
    stage
    updatedAt
    seo {
      id
    }
    content {
      raw
    }
  }
}`;

export interface CurrentPost {
  readonly id?: string;
  readonly slug?: string;
  readonly stage?: string;
  readonly updatedAt?: string;
  readonly publishedAt?: string | null;
  readonly title?: string;
  readonly excerpt?: string;
  readonly reviewedAt?: string | null;
  readonly sourceIds?: readonly string[] | null;
  readonly seo?: { readonly id?: string; readonly metaTitle?: string | null; readonly metaDescription?: string | null } | null;
  readonly content?: { readonly raw?: unknown } | null;
}

export interface CurrentState {
  readonly published: CurrentPost | null;
  readonly draft: CurrentPost | null;
}

/** Acepta la respuesta GraphQL `{data:{published,draft}}` o directamente `{published,draft}`. */
export function parseCurrent(response: unknown): CurrentState {
  const root = response as { data?: CurrentState } & Partial<CurrentState>;
  const data = (root?.data ?? root) as Partial<CurrentState> | null;
  return { published: data?.published ?? null, draft: data?.draft ?? null };
}

export interface CurrentCheck {
  readonly errors: readonly string[];
  /** Id del componente Seo del DRAFT (el que modifica `updatePost`); `null` si no tiene. */
  readonly seoId: string | null;
}

/**
 * Frena si: no hay versión publicada, el id o el slug no coinciden con el
 * draft local, o el DRAFT de Hygraph ya tiene cambios sin publicar (pisarlos
 * borraría trabajo de alguien sin que se note).
 */
export function checkCurrent(current: CurrentState, expected: { id: string; slug: string }): CurrentCheck {
  const errors: string[] = [];
  const { published, draft } = current;
  if (!published) errors.push(`el post ${expected.id} no tiene versión PUBLISHED: este flujo es solo para posts publicados`);
  if (!draft) errors.push(`el post ${expected.id} no existe en DRAFT (¿id equivocado?)`);
  for (const [stage, post] of [["PUBLISHED", published], ["DRAFT", draft]] as const) {
    if (!post) continue;
    if (post.id !== expected.id) errors.push(`${stage}: el id leído (${post.id}) no es ${expected.id}`);
    if (post.slug !== expected.slug) {
      errors.push(`${stage}: el slug en Hygraph es "${post.slug}" y el draft es "${expected.slug}": STOP, no se cambia el slug`);
    }
  }
  if (published && draft) {
    const draftNewer =
      typeof draft.updatedAt === "string" &&
      typeof published.updatedAt === "string" &&
      Date.parse(draft.updatedAt) > Date.parse(published.updatedAt);
    const contentDiffers = sha256(draft.content?.raw ?? null) !== sha256(published.content?.raw ?? null);
    if (draftNewer || contentDiffers) {
      errors.push(
        `el DRAFT de Hygraph ya tiene cambios sin publicar (updatedAt DRAFT ${draft.updatedAt} vs PUBLISHED ${published.updatedAt}${
          contentDiffers ? ", content distinto" : ""
        }): que el humano los publique o descarte antes de actualizar`,
      );
    }
  }
  return { errors, seoId: draft?.seo?.id ?? published?.seo?.id ?? null };
}

export interface DiffRow {
  readonly field: string;
  readonly before: string;
  readonly after: string;
  readonly changed: boolean;
}

function show(value: unknown): string {
  if (value === undefined || value === null) return "—";
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** Texto plano de un nodo Slate (para el diff de bloques). */
export function slateText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { text?: unknown; children?: unknown };
  if (typeof n.text === "string") return n.text;
  return Array.isArray(n.children) ? n.children.map(slateText).join(" ").replace(/\s+/g, " ").trim() : "";
}

function blocks(raw: unknown): { type: string; text: string }[] {
  const children = (raw as { children?: unknown } | null)?.children;
  if (!Array.isArray(children)) return [];
  return children.map((c) => ({ type: String((c as { type?: unknown }).type ?? "?"), text: slateText(c) }));
}

/** Diff campo por campo: payload de update vs lo PUBLICADO hoy. */
export function diffUpdate(payload: UpdatePostPayload, published: CurrentPost): DiffRow[] {
  const data = payload.variables.data as {
    title: string;
    excerpt: string;
    reviewedAt: string;
    sourceIds: string[];
    seo: { update?: { data: { metaTitle: string; metaDescription: string } }; create?: { metaTitle: string; metaDescription: string } };
    content: unknown;
  };
  const seo = data.seo.update?.data ?? data.seo.create!;
  const rows: [string, unknown, unknown][] = [
    ["title", published.title, data.title],
    ["excerpt", published.excerpt, data.excerpt],
    ["reviewedAt", published.reviewedAt, data.reviewedAt],
    ["sourceIds", published.sourceIds ?? null, data.sourceIds],
    ["seo.metaTitle", published.seo?.metaTitle, seo.metaTitle],
    ["seo.metaDescription", published.seo?.metaDescription, seo.metaDescription],
  ];
  const result: DiffRow[] = rows.map(([field, before, after]) => ({
    field,
    before: show(before),
    after: show(after),
    changed: show(before) !== show(after),
  }));
  const beforeHash = sha256(published.content?.raw ?? null);
  result.push({
    field: "content (sha256)",
    before: beforeHash,
    after: payload.contentHash,
    changed: beforeHash !== payload.contentHash,
  });
  return result;
}

/** Bloques de primer nivel del content que cambian (por posición), con su texto antes/después. */
export function diffContentBlocks(beforeRaw: unknown, afterContent: unknown): string[] {
  const a = blocks(beforeRaw);
  const b = blocks(afterContent);
  const lines: string[] = [`bloques: ${a.length} publicados → ${b.length} nuevos`];
  const max = Math.max(a.length, b.length);
  const cut = (s: string) => (s.length > 160 ? `${s.slice(0, 157)}...` : s);
  for (let i = 0; i < max; i++) {
    const x = a[i];
    const y = b[i];
    if (x && y && x.type === y.type && x.text === y.text) continue;
    lines.push(`#${i + 1}`);
    lines.push(`  - ${x ? `[${x.type}] ${cut(x.text)}` : "(no existe)"}`);
    lines.push(`  + ${y ? `[${y.type}] ${cut(y.text)}` : "(no existe)"}`);
  }
  return lines;
}

export function formatDiff(rows: readonly DiffRow[], contentLines: readonly string[]): string {
  const out: string[] = [];
  for (const row of rows) {
    if (!row.changed) {
      out.push(`= ${row.field}: sin cambios`);
      continue;
    }
    out.push(`~ ${row.field}`);
    out.push(`    antes:   ${row.before}`);
    out.push(`    después: ${row.after}`);
  }
  out.push("content por bloque:");
  out.push(...contentLines.map((l) => `  ${l}`));
  return out.join("\n");
}
