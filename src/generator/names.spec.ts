import {describe, expect, it} from "vitest";
import {parameterNames, propertyAccess, propertyKey} from "./names";

describe("propertyKey and propertyAccess", () => {
  it.each(["token", "$ref", "_id", "id2", "default", "名前"])("keeps %s", (name) => {
    expect(propertyKey(name)).toBe(name);
    expect(propertyAccess("queries", name)).toBe(`queries.${name}`);
  });

  it.each(["X-Trace-Id", "2fa", "@odata.id", "filter[name]", "two words", 'a"b', ""])("quotes %s", (name) => {
    expect(propertyKey(name)).toBe(JSON.stringify(name));
    expect(propertyAccess("queries", name)).toBe(`queries[${JSON.stringify(name)}]`);
  });
});

describe("parameterNames", () => {
  it("keeps identifiers", () => {
    expect(parameterNames(["petId", "$ref", "_id", "名前"])).toEqual(["petId", "$ref", "_id", "名前"]);
  });

  it("converts other names to camel case", () => {
    expect(parameterNames(["item-id", "@odata.id", "2fa", "-", "file.ext-"])).toEqual(["itemId", "odataId", "_2fa", "_", "fileExt"]);
  });

  it("avoids reserved and repeated names", () => {
    expect(parameterNames(["path", "headers", "class", "item-id", "itemId", "item.id"])).toEqual([
      "path_",
      "headers_",
      "class_",
      "itemId",
      "itemId_",
      "itemId__",
    ]);
  });
});
