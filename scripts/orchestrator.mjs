import { spawn, spawnSync } from "node:child_process"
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

function spawnCrossPlatform(command, args, options = {}) {
  if (isWindows) {
    const commandLine = [command, ...args].map(quoteArg).join(" ")
    return spawn("cmd.exe", ["/d", "/s", "/c", commandLine], options)
  }

  return spawn(command, args, options)
}

function spawnSyncCrossPlatform(command, args, options = {}) {
  if (isWindows) {
    const commandLine = [command, ...args].map(quoteArg).join(" ")
    return spawnSync("cmd.exe", ["/d", "/s", "/c", commandLine], options)
  }

  return spawnSync(command, args, options)
}

function resolvePythonCommand() {
  const workspace = ROOT
  const pythonBinFromEnv = process.env.PYTHON_BIN
  const candidates = [
    pythonBinFromEnv,
    path.join(workspace, ".venv", "Scripts", "python.exe"),
    path.join(workspace, "venv", "Scripts", "python.exe"),
    path.join(workspace, ".venv", "bin", "python"),
    path.join(workspace, "venv", "bin", "python"),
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
    const probe = spawnSyncCrossPlatform(candidate.command, [...candidate.argsPrefix, "--version"], {
      stdio: "ignore",
      shell: false,
    })
    if (!probe.error && probe.status === 0) {
      return candidate
    }
  }

  throw new Error("Python executable not found. Set PYTHON_BIN or create .venv/venv.")
}

function createServiceEnv(baseEnv, extraEnv = {}) {
  return { ...baseEnv, ...extraEnv }
}

function spawnLongRunningService(name, command, args, options = {}) {
  const child = spawnCrossPlatform(command, args, {
    cwd: ROOT,
    stdio: "inherit",
    env: options.env || process.env,
    shell: false,
  })

  child.on("exit", (code, signal) => {
    const signalLabel = signal ? ` signal ${signal}` : ""
    console.log(`[orchestrator] ${name} exited with code ${code ?? "unknown"}${signalLabel}`)
    if (!shuttingDown) {
      shutdown(code && code !== 0 ? code : 1)
    }
  })

  return child
}

function runCommandOrThrow(name, command, args) {
  const result = spawnSyncCrossPlatform(command, args, {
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

let children = []
let shuttingDown = false

function shutdown(exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true

  for (const child of children) {
    if (!child.killed) {
      child.kill("SIGTERM")
    }
  }

  setTimeout(() => {
    for (const child of children) {
      if (!child.killed) {
        child.kill("SIGKILL")
      }
    }
    process.exit(exitCode)
  }, 1200)
}

process.on("SIGINT", () => shutdown(0))
process.on("SIGTERM", () => shutdown(0))

function runBuild() {
  runCommandOrThrow("frontend build", npmCommand, ["run", "build", "--prefix", "frontend"])
  runCommandOrThrow("github integration build", npmCommand, ["run", "build", "--prefix", "github-integration"])
}

function runServices(mode) {
  const python = resolvePythonCommand()

  const frontendPort = process.env.FRONTEND_PORT || "3000"
  const aiCtoPort = process.env.AI_CTO_PORT || "8081"
  const costAdvisorPort = process.env.COST_ADVISOR_PORT || "8000"
  const agentPort = process.env.AGENT_PORT || "4000"
  const pipelinePort = process.env.PIPELINE_PORT || "3002"
  const warRoomPort = process.env.WAR_ROOM_PORT || "3001"
  const githubIntegrationPort = process.env.GITHUB_INTEGRATION_PORT || "4004"

  const nodeEnv = mode === "start" ? "production" : "development"

  const aiHost = process.env.AI_CTO_HOST || "0.0.0.0"
  const costHost = process.env.COST_ADVISOR_HOST || "0.0.0.0"

  const frontendScript = mode === "start" ? "start" : "dev"
  const agentScript = mode === "start" ? "start" : "dev"
  const pipelineScript = mode === "start" ? "start" : "dev"
  const githubScript = mode === "start" ? "start" : "dev"
  const warRoomScript = mode === "start" ? "start" : "dev"

  const baseEnv = createServiceEnv(process.env, {
    NODE_ENV: nodeEnv,
    AGENT_PORT: agentPort,
    PIPELINE_PORT: pipelinePort,
    WAR_ROOM_PORT: warRoomPort,
    GITHUB_INTEGRATION_PORT: githubIntegrationPort,
    AI_CTO_PORT: aiCtoPort,
    COST_ADVISOR_PORT: costAdvisorPort,
    AI_CTO_URL: process.env.AI_CTO_URL || `http://127.0.0.1:${aiCtoPort}`,
    COST_ADVISOR_URL: process.env.COST_ADVISOR_URL || `http://127.0.0.1:${costAdvisorPort}`,
    AGENT_ENDPOINT: process.env.AGENT_ENDPOINT || `http://127.0.0.1:${agentPort}/handle-error`,
  })

  console.log(`[orchestrator] Starting in ${mode} mode`)
  console.log(`[orchestrator] Ports => frontend:${frontendPort}, ai_cto:${aiCtoPort}, cost_advisor:${costAdvisorPort}, agent:${agentPort}, pipeline:${pipelinePort}, github_integration:${githubIntegrationPort}, war_room:${warRoomPort}`)

  children = [
    spawnLongRunningService(
      "frontend",
      npmCommand,
      ["run", frontendScript, "--prefix", "frontend"],
      { env: createServiceEnv(baseEnv, { PORT: frontendPort }) },
    ),
    spawnLongRunningService(
      "ai-cto",
      python.command,
      [...python.argsPrefix, "-m", "uvicorn", "ai_cto.server:app", "--host", aiHost, "--port", aiCtoPort],
      { env: baseEnv },
    ),
    spawnLongRunningService(
      "cost-advisor",
      python.command,
      [...python.argsPrefix, "-m", "uvicorn", "cost_advisor_module.main:app", "--host", costHost, "--port", costAdvisorPort],
      { env: baseEnv },
    ),
    spawnLongRunningService(
      "agent-service",
      npmCommand,
      ["run", agentScript, "--prefix", "agent-service"],
      { env: baseEnv },
    ),
    spawnLongRunningService(
      "pipeline-service",
      npmCommand,
      ["run", pipelineScript, "--prefix", "pipeline-service"],
      { env: baseEnv },
    ),
    spawnLongRunningService(
      "github-integration",
      npmCommand,
      ["run", githubScript, "--prefix", "github-integration"],
      { env: createServiceEnv(baseEnv, { PORT: githubIntegrationPort }) },
    ),
    spawnLongRunningService(
      "war-room",
      npmCommand,
      ["run", warRoomScript, "--prefix", "pre-deploy-war-room"],
      { env: createServiceEnv(baseEnv, { PORT: warRoomPort }) },
    ),
  ]
}

function main() {
  const mode = process.argv[2] || "dev"
  if (!["dev", "start", "build"].includes(mode)) {
    console.error("Usage: node scripts/orchestrator.mjs [dev|start|build]")
    process.exit(1)
  }

  if (mode === "build") {
    runBuild()
    return
  }

  runServices(mode)
}

main()
