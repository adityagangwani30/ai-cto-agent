import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"
import process from "node:process"

const ROOT = process.cwd()
const isWindows = process.platform === "win32"
const npmCommand = "npm"

function quoteArg(value) {
  if (!/[\s"']/u.test(value)) {
    return value
  }
  return `"${value.replace(/"/g, '\\"')}"`
}

function runCommand(command, args, options) {
  if (isWindows) {
    const commandLine = [command, ...args].map(quoteArg).join(" ")
    return spawnSync("cmd.exe", ["/d", "/s", "/c", commandLine], options)
  }

  return spawnSync(command, args, options)
}

function runOrThrow(name, command, args) {
  const result = runCommand(command, args, {
    cwd: ROOT,
    stdio: "inherit",
    shell: false,
    env: process.env,
  })

  if (result.error) {
    throw result.error
  }

  if (result.status !== 0) {
    throw new Error(`${name} failed with exit code ${result.status}`)
  }
}

function resolvePythonCommand() {
  const pythonBinFromEnv = process.env.PYTHON_BIN
  const candidates = [
    pythonBinFromEnv,
    path.join(ROOT, ".venv", "Scripts", "python.exe"),
    path.join(ROOT, "venv", "Scripts", "python.exe"),
    path.join(ROOT, ".venv", "bin", "python"),
    path.join(ROOT, "venv", "bin", "python"),
  ].filter(Boolean)

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return { command: candidate, argsPrefix: [] }
    }
  }

  const commandCandidates = [
    { command: "python", argsPrefix: [] },
    { command: "python3", argsPrefix: [] },
    { command: isWindows ? "py" : "python3", argsPrefix: isWindows ? ["-3"] : [] },
  ]

  for (const candidate of commandCandidates) {
    const probe = runCommand(candidate.command, [...candidate.argsPrefix, "--version"], {
      stdio: "ignore",
      shell: false,
    })

    if (!probe.error && probe.status === 0) {
      return candidate
    }
  }

  throw new Error("Python executable not found. Set PYTHON_BIN or create .venv/venv.")
}

function main() {
  const packages = [
    "frontend",
    "agent-service",
    "pipeline-service",
    "github-integration",
    "pre-deploy-war-room",
  ]

  for (const dir of packages) {
    runOrThrow(`npm install (${dir})`, npmCommand, ["install", "--prefix", dir])
  }

  const python = resolvePythonCommand()
  runOrThrow("python install root requirements", python.command, [
    ...python.argsPrefix,
    "-m",
    "pip",
    "install",
    "-r",
    "requirements.txt",
  ])
  runOrThrow("python install cost advisor requirements", python.command, [
    ...python.argsPrefix,
    "-m",
    "pip",
    "install",
    "-r",
    "cost_advisor_module/requirements.txt",
  ])

  console.log("[setup] Dependency setup completed successfully.")
}

main()
