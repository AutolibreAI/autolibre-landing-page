import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, mock } from "node:test";
import { publishedPostId } from "../../../lib/blog/webhook.ts";
import { INDEXNOW_KEY, submitToIndexNow } from "../../../lib/seo/indexnow.ts";

const event = (operation: string, data: unknown) => ({ operation, data });

describe("publishedPostId", () => {
  it("devuelve el id al publicar un post", () => {
    assert.equal(
      publishedPostId(event("publish", { __typename: "Post", id: "abc", stage: "PUBLISHED" })),
      "abc",
    );
  });

  it("ignora los demás eventos y los cuerpos sin datos", () => {
    for (const body of [
      null,
      "x",
      {},
      event("publish", null),
      event("publish", { __typename: "Post" }),
      event("publish", { __typename: "Tag", id: "abc", stage: "PUBLISHED" }),
      event("publish", { __typename: "Post", id: "abc", stage: "DRAFT" }),
      event("unpublish", { __typename: "Post", id: "abc", stage: "PUBLISHED" }),
      event("update", { __typename: "Post", id: "abc", stage: "DRAFT" }),
    ]) {
      assert.equal(publishedPostId(body), null);
    }
  });
});

describe("IndexNow", () => {
  it("el archivo público contiene la clave", () => {
    const file = new URL(`../../../public/${INDEXNOW_KEY}.txt`, import.meta.url);
    assert.equal(readFileSync(file, "utf8"), INDEXNOW_KEY);
  });

  it("manda la URL absoluta y tira si la rechazan", async () => {
    let status = 202;
    const fetchMock = mock.method(globalThis, "fetch", async () => new Response(null, { status }));

    await submitToIndexNow("https://autolibre.ai", "/blog/seguros/nota");
    const init = fetchMock.mock.calls[0].arguments[1] as RequestInit;
    assert.deepEqual(JSON.parse(String(init.body)), {
      host: "autolibre.ai",
      key: INDEXNOW_KEY,
      keyLocation: `https://autolibre.ai/${INDEXNOW_KEY}.txt`,
      urlList: ["https://autolibre.ai/blog/seguros/nota"],
    });

    status = 403;
    await assert.rejects(submitToIndexNow("https://autolibre.ai", "/blog"), /403/);
    fetchMock.mock.restore();
  });
});
