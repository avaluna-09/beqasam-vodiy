import { describe, expect, it } from "vitest";
import { jsonBodyErrorResponse, readJsonBody } from "@/lib/http/json-body";

describe("bounded JSON request parsing", () => {
  it("accepts valid UTF-8 JSON under the byte limit", async () => {
    const request = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Тест" }),
    });

    await expect(readJsonBody(request, 128)).resolves.toEqual({
      ok: true,
      value: { name: "Тест" },
    });
  });

  it("rejects content-length and streamed bodies above the limit", async () => {
    const declaredLarge = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-length": "129" },
      body: "{}",
    });
    await expect(readJsonBody(declaredLarge, 128)).resolves.toEqual({
      ok: false,
      error: "payload_too_large",
    });

    const streamedLarge = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify({ value: "x".repeat(200) }),
    });
    const result = await readJsonBody(streamedLarge, 128);
    expect(result).toEqual({ ok: false, error: "payload_too_large" });
    if (!result.ok) {
      const response = jsonBodyErrorResponse(result);
      expect(response.status).toBe(413);
      expect(response.headers.get("cache-control")).toContain("no-store");
    }
  });

  it("rejects malformed JSON with a bounded client error", async () => {
    const request = new Request("http://localhost/api/test", {
      method: "POST",
      body: "{not-json}",
    });
    const result = await readJsonBody(request);

    expect(result).toEqual({ ok: false, error: "invalid_json" });
    if (!result.ok) expect(jsonBodyErrorResponse(result).status).toBe(400);
  });
});
