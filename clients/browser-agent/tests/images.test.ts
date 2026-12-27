import { describe, expect, it } from "vitest";

import { imageFromDataUrl } from "../src/images.js";

describe("imageFromDataUrl", () => {
  it.each([
    ["data:image/jpeg;base64,/9j/4AA=", { mimeType: "image/jpeg", data: "/9j/4AA=" }],
    ["data:IMAGE/PNG;base64,iVBORw0KGgo", { mimeType: "image/png", data: "iVBORw0KGgo" }],
  ])("splits %s into its type and its data", (dataUrl, expected) => {
    expect(imageFromDataUrl(dataUrl)).toEqual(expected);
  });

  it.each(["", "https://example.com/a.jpg", "data:text/plain;base64,aGk=", "data:image/png,raw", "data:image/png;base64,"])(
    "rejects %j",
    (value) => {
      expect(() => imageFromDataUrl(value)).toThrow(TypeError);
    },
  );
});
