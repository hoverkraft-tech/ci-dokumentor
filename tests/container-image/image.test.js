import assert from "node:assert/strict";
import { test } from "node:test";
import { GenericContainer, Wait } from "testcontainers";

const image = process.env.TESTED_IMAGE_REF;
if (!image) throw new Error("TESTED_IMAGE_REF is required");

for (const [name, args, expected] of [
  ["version", ["--version"], /\d+\.\d+\.\d+/],
  ["help", ["--help"], /generate/],
]) {
  test(`CLI entrypoint exposes ${name}`, { timeout: 60000 }, async (t) => {
    let output = "";
    const container = await new GenericContainer(image)
      .withCommand(args)
      .withLogConsumer((stream) =>
        stream.on("data", (chunk) => {
          output += chunk;
        }),
      )
      .withWaitStrategy(Wait.forOneShotStartup())
      .withStartupTimeout(30000)
      .start();
    t.after(() => container.stop());
    assert.match(output, expected);
  });
}

test("generates action documentation from a local Git repository", {
  timeout: 60000,
}, async (t) => {
  let output = "";
  const container = await new GenericContainer(image)
    .withCopyContentToContainer([
      {
        target: "/tmp/action.yml",
        content: `name: Image fixture
description: Action documentation smoke test.
runs:
  using: composite
  steps:
    - shell: sh
      run: echo ok
`,
      },
    ])
    .withEntrypoint(["/bin/sh", "-ec"])
    .withCommand([
      `
      cd "$(mktemp -d)"
      git init -q
      git remote add origin https://github.com/hoverkraft-tech/ci-dokumentor.git
      cp /tmp/action.yml action.yml
      /usr/local/bin/entrypoint generate --source action.yml --destination README.md --repository git --cicd github-actions
      cat README.md
    `,
    ])
    .withLogConsumer((stream) =>
      stream.on("data", (chunk) => {
        output += chunk;
      }),
    )
    .withWaitStrategy(Wait.forOneShotStartup())
    .withStartupTimeout(30000)
    .start();
  t.after(() => container.stop());
  assert.match(output, /Image fixture/);
  assert.match(output, /Action documentation smoke test/);
});
