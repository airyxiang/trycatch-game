/* eslint-disable no-console */
"use strict";

const { app, BrowserWindow, dialog, shell } = require("electron");
const { spawn } = require("node:child_process");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

let uvicornProc = null;

function getGameRootDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "game");
  }
  return path.join(__dirname, "..");
}

function getPythonCmd() {
  if (process.env.GAME_PYTHON) return process.env.GAME_PYTHON;

  const rootDir = getGameRootDir();
  const candidates = [
    path.join(rootDir, ".venv", "bin", "python"),
    path.join(rootDir, "venv", "bin", "python")
  ];
  for (let i = 0; i < candidates.length; i += 1) {
    if (fs.existsSync(candidates[i])) return candidates[i];
  }
  return "python3";
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = addr && typeof addr === "object" ? addr.port : null;
      srv.close(() => resolve(port));
    });
  });
}

function waitForHttpOk(url, timeoutMs) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 500) {
          resolve();
          return;
        }
        if (Date.now() - started >= timeoutMs) {
          reject(new Error(`Timed out waiting for server (${res.statusCode}).`));
          return;
        }
        setTimeout(tick, 120);
      });
      req.on("error", () => {
        if (Date.now() - started >= timeoutMs) {
          reject(new Error("Timed out waiting for server."));
          return;
        }
        setTimeout(tick, 120);
      });
    };
    tick();
  });
}

async function startServer() {
  const rootDir = getGameRootDir();
  const port = await getFreePort();
  const host = "127.0.0.1";
  const url = `http://${host}:${port}/`;

  const env = {
    ...process.env,
    PYTHONUNBUFFERED: "1",
    PYTHONPATH: rootDir,
    STORE_BACKEND: "memory"
  };

  const args = [
    "-m",
    "uvicorn",
    "webapp.app:app",
    "--host",
    host,
    "--port",
    String(port),
    "--log-level",
    "warning"
  ];

  uvicornProc = spawn(getPythonCmd(), args, {
    cwd: rootDir,
    env,
    stdio: ["ignore", "pipe", "pipe"]
  });

  uvicornProc.stdout.on("data", (d) => console.log(String(d).trimEnd()));
  uvicornProc.stderr.on("data", (d) => console.warn(String(d).trimEnd()));
  uvicornProc.on("exit", (code, signal) => {
    console.warn(`uvicorn exited code=${code} signal=${signal}`);
    uvicornProc = null;
  });

  await waitForHttpOk(url, 10000);
  return url;
}

function stopServer() {
  if (!uvicornProc) return;
  try {
    uvicornProc.kill("SIGTERM");
  } catch {
    // ignore
  }
  uvicornProc = null;
}

async function createWindow() {
  const url = await startServer();

  const win = new BrowserWindow({
    width: 1760,
    height: 980,
    minWidth: 1200,
    minHeight: 720,
    backgroundColor: "#0b0f1b",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.on("closed", () => {
    // If user closes the only window, quit the app.
    if (BrowserWindow.getAllWindows().length <= 1) app.quit();
  });

  win.webContents.setWindowOpenHandler(({ url: target }) => {
    shell.openExternal(target);
    return { action: "deny" };
  });

  await win.loadURL(url);
}

app.on("window-all-closed", () => {
  stopServer();
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  stopServer();
});

app.whenReady().then(() => {
  createWindow().catch((err) => {
    stopServer();
    dialog.showErrorBox(
      "Failed to start",
      `${err && err.message ? err.message : String(err)}\n\n` +
        "Make sure Python 3 + dependencies are installed.\n\n" +
        "Option A (recommended):\n" +
        "  python3 -m venv .venv\n" +
        "  . .venv/bin/activate\n" +
        "  python -m pip install -r requirements.txt\n\n" +
        "Option B (global install):\n" +
        "  python3 -m pip install -r requirements.txt\n\n" +
        "If you use a custom Python, set GAME_PYTHON to its path."
    );
    app.quit();
  });
});
