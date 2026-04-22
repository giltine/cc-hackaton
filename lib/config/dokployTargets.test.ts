import { describe, test, expect } from "bun:test";
import { parseDokployTargets } from "./dokployTargets";

describe("parseDokployTargets", () => {
  test("returns empty array when env var is undefined", () => {
    expect(parseDokployTargets(undefined)).toEqual([]);
  });

  test("returns empty array when env var is empty string", () => {
    expect(parseDokployTargets("")).toEqual([]);
    expect(parseDokployTargets("   ")).toEqual([]);
  });

  test("parses a single target", () => {
    const raw = JSON.stringify([
      { name: "giltine", url: "https://dokploy.giltine.com", token: "tok" },
    ]);
    expect(parseDokployTargets(raw)).toEqual([
      { name: "giltine", url: "https://dokploy.giltine.com", token: "tok" },
    ]);
  });

  test("parses multiple targets", () => {
    const raw = JSON.stringify([
      { name: "a", url: "https://a.example", token: "t1" },
      { name: "b", url: "https://b.example", token: "t2" },
    ]);
    expect(parseDokployTargets(raw)).toEqual([
      { name: "a", url: "https://a.example", token: "t1" },
      { name: "b", url: "https://b.example", token: "t2" },
    ]);
  });

  test("throws on malformed JSON", () => {
    expect(() => parseDokployTargets("not-json")).toThrow(
      /not valid JSON/,
    );
  });

  test("throws when top-level is not an array", () => {
    expect(() => parseDokployTargets("{}")).toThrow(/must be a JSON array/);
  });

  test("throws when entry is not an object", () => {
    expect(() => parseDokployTargets(JSON.stringify(["string-entry"]))).toThrow(
      /must be an object/,
    );
  });

  test("throws when name is missing", () => {
    const raw = JSON.stringify([
      { url: "https://a.example", token: "t1" },
    ]);
    expect(() => parseDokployTargets(raw)).toThrow(/\.name must be/);
  });

  test("throws when url is missing", () => {
    const raw = JSON.stringify([{ name: "a", token: "t1" }]);
    expect(() => parseDokployTargets(raw)).toThrow(/\.url must be/);
  });

  test("throws when token is missing", () => {
    const raw = JSON.stringify([
      { name: "a", url: "https://a.example" },
    ]);
    expect(() => parseDokployTargets(raw)).toThrow(/\.token must be/);
  });

  test("throws when name is empty string", () => {
    const raw = JSON.stringify([
      { name: "", url: "https://a.example", token: "t1" },
    ]);
    expect(() => parseDokployTargets(raw)).toThrow(/\.name must be/);
  });

  test("throws on duplicate names", () => {
    const raw = JSON.stringify([
      { name: "dup", url: "https://a.example", token: "t1" },
      { name: "dup", url: "https://b.example", token: "t2" },
    ]);
    expect(() => parseDokployTargets(raw)).toThrow(/duplicate name: dup/);
  });
});
