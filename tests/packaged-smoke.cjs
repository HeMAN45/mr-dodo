const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const net = require("node:net");
const { DodoStore } = require("../desktop/store.cjs");

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, description, timeout = 30_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = await check();
    if (result) return result;
    await delay(150);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function availablePort() {
  const server = net.createServer();
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

function evaluate(url, expression) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timer = setTimeout(
      () => finish(new Error("Renderer command timed out")),
      5000,
    );
    function finish(error, value) {
      clearTimeout(timer);
      socket.close();
      if (error) reject(error);
      else resolve(value);
    }
    socket.onopen = () =>
      socket.send(
        JSON.stringify({
          id: 1,
          method: "Runtime.evaluate",
          params: { expression, awaitPromise: true, returnByValue: true },
        }),
      );
    socket.onerror = () => finish(new Error("Renderer connection failed"));
    socket.onmessage = (event) => {
      const response = JSON.parse(event.data);
      if (response.id !== 1) return;
      if (response.error || response.result.exceptionDetails)
        finish(
          new Error(
            JSON.stringify(response.error || response.result.exceptionDetails),
          ),
        );
      else finish(null, response.result.result.value);
    };
  });
}

async function main() {
  const root = path.resolve(__dirname, "..");
  const defaultExecutable =
    process.platform === "darwin"
      ? path.join(
          root,
          "release",
          "mac-universal",
          "Mr. Dodo.app",
          "Contents",
          "MacOS",
          "Mr. Dodo",
        )
      : path.join(root, "release", "win-unpacked", "Mr. Dodo.exe");
  const executable = process.argv[2] || defaultExecutable;
  assert.ok(
    fs.existsSync(executable),
    `Missing packaged executable: ${executable}`,
  );
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "mr-dodo-ci-smoke-"));
  const store = new DodoStore(path.join(profile, "dodo.sqlite"));
  store.saveSettings({
    onboardingComplete: true,
    character: "smooth-patch",
    persistent: false,
    waterEnabled: false,
    sound: false,
    hotkey: "CommandOrControl+Shift+F12",
  });
  const task = store.upsertTask({
    title: "Packaged desktop smoke test",
    due_at: Date.now() + 5000,
  });
  store.close();
  const port = await availablePort();
  const child = spawn(
    executable,
    [
      ...process.argv.slice(3),
      `--remote-debugging-port=${port}`,
      "--remote-debugging-address=127.0.0.1",
    ],
    {
      env: { ...process.env, DODO_DATA_DIR: profile },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const exited = new Promise((resolve) => child.once("exit", resolve));
  child.stdout.on("data", (data) => process.stdout.write(data));
  let stderr = "";
  child.stderr.on("data", (data) => {
    stderr += data.toString();
    process.stderr.write(data);
  });
  let spawnError;
  child.once("error", (error) => {
    spawnError = error;
  });
  const target = async (view) => {
    if (spawnError) throw spawnError;
    if (child.exitCode !== null)
      throw new Error(`Desktop process exited with code ${child.exitCode}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
        signal: AbortSignal.timeout(1000),
      });
      const pages = await response.json();
      return pages.find(
        (page) => page.type === "page" && page.url.includes(`view=${view}`),
      )?.webSocketDebuggerUrl;
    } catch {
      return null;
    }
  };
  try {
    const dashboard = await until(
      () => target("dashboard"),
      "packaged dashboard",
    );
    const action = (type, input) =>
      evaluate(
        dashboard,
        `window.dodo.action(${JSON.stringify(type)},${JSON.stringify(input ?? null)})`,
      );
    await until(() => action("snapshot").catch(() => null), "dashboard IPC");
    assert.equal((await action("snapshot")).settings.character, "smooth-patch");
    const message = await until(async () => {
      const state = await action("overlayState");
      return state.phase === "message" && state.reminder;
    }, "scheduled task reveal");
    assert.equal(message.task_id, task.id);
    const overlay = await until(() => target("overlay"), "desktop overlay");
    await until(
      () =>
        evaluate(
          overlay,
          `document.querySelector(".speech-bubble")?.textContent?.includes("Packaged desktop smoke test")`,
        ),
      "visible task text",
    );
    await until(
      () =>
        evaluate(
          overlay,
          `(() => {
      const canvas = document.querySelector("canvas");
          if (!canvas || canvas.style.imageRendering !== "auto") return false;
      const rgba = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 32) return true;
      return false;
    })()`,
        ),
      "painted companion",
    );
    await action("respond", { id: message.id, response: "accept" });
    assert.equal((await action("snapshot")).stats.completed, 1);
    await until(
      async () => !(await action("overlayState")).visible,
      "companion to hide after response",
    );
    console.log(
      `Packaged ${process.platform} dashboard, reminder animation and completion passed.`,
    );
    await action("quit").catch(() => {});
    await Promise.race([exited, delay(10000)]);
    assert.equal(child.exitCode, 0, "Desktop app must exit cleanly");
    assert.doesNotMatch(
      stderr,
      /Error occurred in handler for 'dodo:action'|Mr\. Dodo startup failed/,
    );
  } finally {
    if (child.exitCode === null) {
      child.kill();
      await Promise.race([exited, delay(5000)]);
    }
    const resolved = fs.realpathSync(profile);
    const tempRoot = fs.realpathSync(os.tmpdir());
    if (
      path.dirname(resolved) === tempRoot &&
      path.basename(resolved).startsWith("mr-dodo-ci-smoke-")
    )
      fs.rmSync(resolved, {
        recursive: true,
        force: true,
        maxRetries: 3,
        retryDelay: 100,
      });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
