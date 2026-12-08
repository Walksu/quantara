import assert from "node:assert/strict";
import { test } from "node:test";
import { isListableImage, listThumbCandidate } from "@aihot/backend/publication/list-thumb";

test("the first content picture is kept and icons are skipped", () => {
  const chosen = listThumbCandidate([
    { kind: "image", url: "https://cdn.example.com/logo.png", width: 64, height: 64 },
    { kind: "image", url: "https://track.example.com/pixel.gif", width: 1, height: 1 },
    { kind: "image", url: "https://cdn.example.com/photos/launch.jpg", width: 1200, height: 800, alt: "发布会" },
    { kind: "image", url: "https://cdn.example.com/photos/second.jpg", width: 800, height: 600 },
  ]);
  assert.deepEqual(chosen, { url: "https://cdn.example.com/photos/launch.jpg", alt: "发布会" });
});

test("a video contributes its poster, and a picture without a size is still eligible", () => {
  assert.equal(isListableImage("https://cdn.example.com/hero.jpg", null, null), true);
  const chosen = listThumbCandidate([
    { kind: "video", url: "https://cdn.example.com/clip.mp4", poster: "https://cdn.example.com/clip.jpg", width: 1280, height: 720 },
  ]);
  assert.equal(chosen?.url, "https://cdn.example.com/clip.jpg");
});

test("an empty or icon-only list has no thumbnail", () => {
  assert.equal(listThumbCandidate([]), null);
  assert.equal(listThumbCandidate([{ kind: "image", url: "https://cdn.example.com/favicon.ico" }]), null);
  assert.equal(listThumbCandidate("nope"), null);
});
