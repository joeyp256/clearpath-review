import { beforeEach, describe, expect, it, vi } from "vitest";

const generateContent = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

const { reviewCopy } = await import("./llm-review");

const input = { text: "Offer ends at midnight.", productType: "personal_loan" as const, channel: "email" as const, ruleFindings: [] };
const config = { apiKey: "test", model: "main-model", fallbackModel: "lite-model" };
const ok = { text: JSON.stringify({ flags: [] }) };

describe("reviewCopy fallback", () => {
  beforeEach(() => generateContent.mockReset());

  it("tries the fallback model once when the main model is busy", async () => {
    generateContent.mockRejectedValueOnce(new Error('{"error":{"code":503,"message":"high demand"}}')).mockResolvedValueOnce(ok);
    const result = await reviewCopy(input, config);
    expect(generateContent.mock.calls.map((c) => c[0].model)).toEqual(["main-model", "lite-model"]);
    expect(result.model).toBe("lite-model");
  });

  it("doesn't retry errors that another try won't fix", async () => {
    generateContent.mockRejectedValueOnce(new Error('{"error":{"code":400,"message":"bad request"}}'));
    await expect(reviewCopy(input, config)).rejects.toThrow(/400/);
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("uses the main model when it answers", async () => {
    generateContent.mockResolvedValueOnce(ok);
    expect((await reviewCopy(input, config)).model).toBe("main-model");
  });
});
