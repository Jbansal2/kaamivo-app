import { slugify, systemPrompt, type Agent } from "./agents";
import { extractHandoff } from "./handoff";
import { createSseParser, textFromEvent } from "./sse";

describe("createSseParser", () => {
  it("joins events split across chunks and handles CRLF", () => {
    const parse = createSseParser();
    expect(parse('event: a\r\ndata: {"x"')).toEqual([]);
    expect(parse(":1}\r\n\r\ndata: two\n")).toEqual([
      { event: "a", data: '{"x":1}' },
    ]);
    expect(parse("\n")).toEqual([{ event: undefined, data: "two" }]);
  });

  it("ignores comments and joins multi-line data", () => {
    const parse = createSseParser();
    expect(parse(": ping\n\ndata: a\ndata: b\n\n")).toEqual([
      { event: undefined, data: "a\nb" },
    ]);
  });
});

describe("textFromEvent", () => {
  it("reads Anthropic text deltas only", () => {
    const delta = {
      data: JSON.stringify({
        type: "content_block_delta",
        delta: { type: "text_delta", text: "Hi" },
      }),
    };
    const other = { data: JSON.stringify({ type: "message_start" }) };
    expect(textFromEvent("anthropic", delta)).toBe("Hi");
    expect(textFromEvent("anthropic", other)).toBe("");
  });

  it("reads OpenAI deltas and the [DONE] marker", () => {
    expect(
      textFromEvent("openai", {
        data: JSON.stringify({ choices: [{ delta: { content: "Yo" } }] }),
      }),
    ).toBe("Yo");
    expect(textFromEvent("openai", { data: "[DONE]" })).toBe("");
  });

  it("reads Gemini parts and skips thoughts", () => {
    const data = JSON.stringify({
      candidates: [
        {
          content: {
            parts: [{ text: "thinking…", thought: true }, { text: "Answer" }],
          },
        },
      ],
    });
    expect(textFromEvent("gemini", { data })).toBe("Answer");
  });

  it("throws the provider's error message", () => {
    const data = JSON.stringify({
      type: "error",
      error: { message: "Overloaded" },
    });
    expect(() => textFromEvent("anthropic", { event: "error", data })).toThrow(
      "Overloaded",
    );
  });
});

const team = [
  { id: "atlas", name: "Atlas" },
  { id: "leo", name: "Leo" },
  { id: "milo", name: "Milo" },
  { id: "lexi", name: "Lexi" },
  { id: "writing-partner", name: "Writing Partner" },
];

describe("extractHandoff", () => {
  it("pulls a handoff off the last line", () => {
    const out = extractHandoff(
      "Here are 3 leads.\n\nHANDOFF -> leo: write the outreach",
      "atlas",
      team,
    );
    expect(out).toEqual({
      text: "Here are 3 leads.",
      handoff: { to: "leo", note: "write the outreach" },
    });
  });

  it("accepts bold, arrows and different case", () => {
    expect(
      extractHandoff("Done.\n**HANDOFF** → Milo: send it\n", "lexi", team)
        .handoff,
    ).toEqual({
      to: "milo",
      note: "send it",
    });
  });

  it("ignores unknown agents, self-handoffs and handoffs in the middle", () => {
    expect(
      extractHandoff("x\nHANDOFF -> bob: hi", "atlas", team).handoff,
    ).toBeUndefined();
    expect(
      extractHandoff("x\nHANDOFF -> atlas: hi", "atlas", team).handoff,
    ).toBeUndefined();
    expect(
      extractHandoff("HANDOFF -> leo: hi\na\nb\nc\nd", "atlas", team).handoff,
    ).toBeUndefined();
  });
});

describe("extractHandoff with names", () => {
  it("accepts a teammate's name or an id with dashes", () => {
    expect(
      extractHandoff("ok\nHANDOFF -> writing-partner: polish", "atlas", team)
        .handoff,
    ).toEqual({ to: "writing-partner", note: "polish" });
    expect(
      extractHandoff("ok\nHANDOFF -> Writing Partner: polish", "atlas", team)
        .handoff?.to,
    ).toBe("writing-partner");
  });
});

describe("slugify", () => {
  it("makes short readable ids", () => {
    expect(slugify("Writing Partner")).toBe("writing-partner");
    expect(slugify("  !!! ")).toBe("agent");
    expect(slugify("Café Helper 2")).toBe("cafe-helper-2");
  });
});

describe("systemPrompt", () => {
  const make = (id: string, name: string, purpose: string): Agent => ({
    id,
    name,
    purpose,
    title: "",
    color: "#4f8cf7",
    shape: "square",
    createdAt: "",
  });

  it("uses the agent's purpose and lists teammates for handoffs in a team chat", () => {
    const me = make("writer", "Writer", "Help me write emails.");
    const team = [me, make("coach", "Coach", "Sales help")];
    expect(systemPrompt(me, team, "Mon Oct 26 2026")).not.toContain("HANDOFF");
    const prompt = systemPrompt(
      me,
      team,
      "Mon Oct 26 2026",
      false,
      [],
      false,
      undefined,
      true,
    );
    expect(prompt).toContain("You are Writer");
    expect(prompt).toContain("Help me write emails.");
    expect(prompt).toContain("Coach (id: coach): Sales help");
    expect(prompt).toContain("HANDOFF ->");
    expect(prompt).toContain("Mon Oct 26 2026");
  });

  it("mentions the agent's title", () => {
    const me = { ...make("ed", "Ed", "Fix my drafts"), title: "Editor" };
    expect(systemPrompt(me, [me], "today")).toContain(
      "You are Ed, the user's editor",
    );
  });

  it("adds installed skills to the instructions", () => {
    const me = { ...make("ed", "Ed", "Edit"), skills: ["proofread", "nope"] };
    const prompt = systemPrompt(me, [me], "today");
    expect(prompt).toContain("Skills the user installed for you");
    expect(prompt).toContain("- Proofread: When given text to check");
    expect(systemPrompt(make("x", "X", ""), [], "today")).not.toContain(
      "Skills the user installed",
    );
  });

  it("leaves out handoffs when the agent works alone", () => {
    const me = make("solo", "Solo", "");
    const prompt = systemPrompt(me, [me], "today");
    expect(prompt).not.toContain("HANDOFF");
    expect(prompt).toContain("Help the user with whatever they ask.");
  });
});
