import { randomUUID } from "node:crypto"
import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)

export interface AiCtoWorkflow {
  name: string
  path: string
  content?: string
}

export interface AiCtoIssue {
  [key: string]: unknown
}

export interface AiCtoPipelineResult {
  success: boolean
  repo: string
  data: {
    metadata?: Record<string, unknown>
    readme?: string | null
    readme_truncated?: string | null
    issues?: Array<Record<string, unknown>>
    issues_count?: number
    open_issues_count?: number
    workflows?: AiCtoWorkflow[]
    languages?: Record<string, number>
    languages_total?: number
    dependencies?: Record<string, string>
    structure?: {
      default_branch?: string
      root_entries?: Array<{
        name?: string
        path?: string
        type?: string
        size?: number
      }>
      top_level_directories?: string[]
      important_files?: string[]
      sample_paths?: string[]
      truncated?: boolean
    }
  }
  analysis?: string | null
  workflows: AiCtoWorkflow[]
  ci_issues: AiCtoIssue[]
  suggestions: string[]
  history: Array<Record<string, unknown>>
  error?: string | null
}

export interface AiCtoChatMessage {
  role: "user" | "assistant" | "system"
  content: string
}

export interface AiCtoKnowledgeGraphContext {
  nodes: Array<{
    id: string
    repoFullName: string
    label: string
    type: string
    properties: Record<string, unknown>
  }>
  edges: Array<{
    id: string
    repoFullName: string
    source: string
    target: string
    type: string
    label: string | null
    properties: Record<string, unknown>
  }>
  stats: {
    analyzedRepositories: number
    failedRepositories: number
    graphNodes: number
    graphEdges: number
  }
  analyses: Array<{
    repoFullName: string
    repoName: string
    status: string
    summary: string | null
    analyzedAt: string | null
    lastError: string | null
  }>
}

export interface AiCtoChatToolResult {
  question: string
  summary: string
  stats: {
    analyzedRepositories: number
    failedRepositories: number
    graphNodes: number
    graphEdges: number
  }
  repositories: Array<{
    repoFullName: string
    repoName: string
    status: string
    summary: string
    analyzedAt: string
    lastError: string
    score: number
  }>
  matchingNodes: Array<{
    label: string
    type: string
    repoFullName: string
    score: number
  }>
  ciIssues: Array<{
    repoFullName: string
    summary: string
    score: number
  }>
  suggestions: Array<{
    repoFullName: string
    summary: string
    score: number
  }>
  topLanguages: Array<{
    language: string
    bytes: number
  }>
  recommendedActions: string[]
}

export interface AiCtoChatResult {
  message: string
  tool_result?: AiCtoChatToolResult | null
  used_tool?: boolean
  fallback?: boolean
}

interface GitHubRepoMetadataResponse {
  description?: string | null
  language?: string | null
  default_branch?: string
  open_issues_count?: number
}

interface GitHubIssueResponse {
  title?: string
  html_url?: string
  updated_at?: string
  pull_request?: unknown
}

interface GitHubWorkflowResponse {
  name?: string
  path?: string
}

interface GitHubContentResponse {
  name?: string
  path?: string
  type?: string
  size?: number
}

function getWorkspaceRoot() {
  return path.resolve(process.cwd(), "..")
}

function isServerlessRuntime() {
  return process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME != null
}

async function fetchGitHubJson<T>(url: string, githubToken: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${githubToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "DevOps-Autopilot",
    },
    cache: "no-store",
  })

  if (!response.ok) {
    const details = await response.text()
    throw new Error(details || `GitHub API returned ${response.status}`)
  }

  return response.json() as Promise<T>
}

function buildHeuristicCiIssues(workflows: AiCtoWorkflow[], issues: Array<Record<string, unknown>>) {
  const findings: AiCtoIssue[] = []
  const workflowNames = workflows.map((workflow) => `${workflow.name || ""} ${workflow.path || ""}`.toLowerCase())

  if (workflows.length === 0) {
    findings.push({
      issue: "No GitHub Actions workflow found",
      severity: "high",
      recommendation: "Add baseline CI workflow with lint, test, and build jobs.",
    })
  }

  if (!workflowNames.some((name) => name.includes("test"))) {
    findings.push({
      issue: "No explicit test workflow detected",
      severity: "medium",
      recommendation: "Add automated tests in CI and block merges on failures.",
    })
  }

  if (!workflowNames.some((name) => name.includes("security") || name.includes("codeql") || name.includes("scan"))) {
    findings.push({
      issue: "No security scanning workflow detected",
      severity: "medium",
      recommendation: "Add CodeQL or dependency scanning in CI.",
    })
  }

  if (issues.length > 20) {
    findings.push({
      issue: "High open issue count",
      severity: "medium",
      recommendation: "Prioritize stale and high-impact issues to reduce delivery risk.",
    })
  }

  return findings
}

function buildHeuristicSuggestions(ciIssues: AiCtoIssue[]) {
  const suggestions = [
    "Enforce pull request checks for lint, tests, and build.",
    "Use workflow caching and matrix jobs to reduce CI runtime.",
    "Track deployment lead time and failed deployment rate for weekly review.",
  ]

  if (ciIssues.length > 0) {
    suggestions.push("Resolve the highest-severity CI findings before enabling auto-deploy.")
  }

  return suggestions
}

function buildFallbackChatResult(
  messages: AiCtoChatMessage[],
  knowledgeGraph: AiCtoKnowledgeGraphContext,
  reason: string,
): AiCtoChatResult {
  const question = [...messages].reverse().find((message) => message.role === "user")?.content?.trim() || ""
  const tokens = question.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length >= 4)
  const rankedRepos = knowledgeGraph.analyses
    .map((analysis) => {
      const searchable = `${analysis.repoFullName} ${analysis.summary || ""} ${analysis.status}`.toLowerCase()
      const score = tokens.reduce((acc, token) => acc + (searchable.includes(token) ? 1 : 0), 0)
      return { analysis, score }
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, 5)

  const topNodes = knowledgeGraph.nodes.slice(0, 5).map((node) => ({
    label: node.label,
    type: node.type,
    repoFullName: node.repoFullName,
    score: 1,
  }))

  const repositories = rankedRepos.map(({ analysis, score }) => ({
    repoFullName: analysis.repoFullName,
    repoName: analysis.repoName,
    status: analysis.status,
    summary: analysis.summary || "No summary available.",
    analyzedAt: analysis.analyzedAt || "unknown",
    lastError: analysis.lastError || "",
    score,
  }))

  const summary = repositories.length > 0
    ? `Matched ${repositories.length} repositories from your knowledge graph.`
    : "No repository matches were found in the current knowledge graph."

  const recommendationLines = [
    "Refresh repository analysis for stale projects.",
    "Prioritize repositories with failed status before rollout.",
    "Add CI security checks where missing.",
  ]

  const responseLines = [
    summary,
    repositories.length > 0
      ? `Top repositories: ${repositories.slice(0, 3).map((repo) => repo.repoFullName).join(", ")}.`
      : "No analyzed repositories are available yet.",
    "This response used a server-side fallback because AI CTO service was unavailable.",
    `Reason: ${reason}`,
  ]

  return {
    message: responseLines.join(" "),
    tool_result: {
      question,
      summary,
      stats: knowledgeGraph.stats,
      repositories,
      matchingNodes: topNodes,
      ciIssues: [],
      suggestions: [],
      topLanguages: [],
      recommendedActions: recommendationLines,
    },
    used_tool: true,
    fallback: true,
  }
}

async function buildHeuristicPipelineResult(
  repo: string,
  githubToken: string,
  reason: string,
): Promise<AiCtoPipelineResult> {
  const metadata = await fetchGitHubJson<GitHubRepoMetadataResponse>(
    `https://api.github.com/repos/${repo}`,
    githubToken,
  ).catch(() => ({} as GitHubRepoMetadataResponse))

  const [issuesRaw, workflowsRaw, languages, rootEntriesRaw, readmeRaw] = await Promise.all([
    fetchGitHubJson<GitHubIssueResponse[]>(
      `https://api.github.com/repos/${repo}/issues?state=open&per_page=20`,
      githubToken,
    ).catch(() => [] as GitHubIssueResponse[]),
    fetchGitHubJson<{ workflows?: GitHubWorkflowResponse[] }>(
      `https://api.github.com/repos/${repo}/actions/workflows?per_page=20`,
      githubToken,
    ).catch(() => ({ workflows: [] })),
    fetchGitHubJson<Record<string, number>>(
      `https://api.github.com/repos/${repo}/languages`,
      githubToken,
    ).catch(() => ({})),
    fetchGitHubJson<GitHubContentResponse[]>(
      `https://api.github.com/repos/${repo}/contents`,
      githubToken,
    ).catch(() => [] as GitHubContentResponse[]),
    fetch(`https://raw.githubusercontent.com/${repo}/${metadata.default_branch || "main"}/README.md`, {
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${githubToken}`,
      },
    }).then(async (response) => (response.ok ? await response.text() : null)).catch(() => null),
  ])

  const issues = issuesRaw
    .filter((issue) => !issue.pull_request)
    .map((issue) => ({
      title: issue.title || "Untitled issue",
      url: issue.html_url,
      updated_at: issue.updated_at,
    }))

  const workflows: AiCtoWorkflow[] = (workflowsRaw.workflows || []).map((workflow) => ({
    name: workflow.name || workflow.path || "workflow",
    path: workflow.path || ".github/workflows/unknown.yml",
  }))

  const rootEntries = rootEntriesRaw
  const topLevelDirectories = rootEntries
    .filter((entry) => entry.type === "dir" && typeof entry.name === "string")
    .map((entry) => entry.name as string)

  const importantFiles = rootEntries
    .filter((entry) => entry.type === "file" && typeof entry.name === "string")
    .map((entry) => entry.name as string)
    .filter((name) => /readme|dockerfile|package\.json|requirements\.txt|pyproject\.toml|pom\.xml|go\.mod/i.test(name))

  const ciIssues = buildHeuristicCiIssues(workflows, issues)
  const suggestions = buildHeuristicSuggestions(ciIssues)

  const analysis = [
    "## Repository Summary",
    `${repo} appears to be an active project with ${issues.length} open issue(s) and ${workflows.length} workflow(s).`,
    "",
    "## Pipeline Health",
    ciIssues.length > 0
      ? ciIssues.map((issue) => `- ${(issue.issue as string) || "Pipeline issue detected."}`).join("\n")
      : "- No major CI/CD risks detected from quick heuristic scan.",
    "",
    "## Recommended Actions",
    suggestions.map((suggestion) => `- ${suggestion}`).join("\n"),
    "",
    `Fallback mode was used because AI CTO service was unavailable (${reason}).`,
  ].join("\n")

  return {
    success: true,
    repo,
    data: {
      metadata: {
        description: metadata.description || null,
        language: metadata.language || null,
        default_branch: metadata.default_branch || "main",
      },
      readme: readmeRaw,
      readme_truncated: readmeRaw && readmeRaw.length > 1000 ? `${readmeRaw.slice(0, 1000)}...` : readmeRaw,
      issues,
      issues_count: issues.length,
      open_issues_count: metadata.open_issues_count || issues.length,
      workflows,
      languages,
      languages_total: Object.values(languages).reduce((sum, value) => sum + value, 0),
      dependencies: {},
      structure: {
        default_branch: metadata.default_branch || "main",
        root_entries: rootEntries.map((entry) => ({
          name: entry.name,
          path: entry.path,
          type: entry.type,
          size: entry.size,
        })),
        top_level_directories: topLevelDirectories,
        important_files: importantFiles,
        sample_paths: rootEntries.slice(0, 20).map((entry) => entry.path || entry.name || "").filter(Boolean),
        truncated: false,
      },
    },
    analysis,
    workflows,
    ci_issues: ciIssues,
    suggestions,
    history: [
      {
        step: 1,
        action: "fallback_analysis",
        input: { repo },
        result: {
          workflows: workflows.length,
          issues: issues.length,
          reason,
        },
      },
    ],
    error: null,
  }
}

function resolvePythonExecutable() {
  const workspaceRoot = getWorkspaceRoot()
  const candidates = [
    process.env.PYTHON_PATH,
    path.resolve(workspaceRoot, ".venv", "Scripts", "python.exe"),
    path.resolve(workspaceRoot, ".venv", "bin", "python"),
  ].filter((value): value is string => Boolean(value))

  const existingCandidate = candidates.find((candidate) => existsSync(candidate))
  if (existingCandidate) {
    return existingCandidate
  }

  return process.env.PYTHON || "python"
}

async function runLocalAiCtoAnalysis(repo: string, githubToken: string) {
  const workspaceRoot = getWorkspaceRoot()
  const pythonExecutable = resolvePythonExecutable()
  const runnerScript = path.resolve(workspaceRoot, "ai_cto", "local_runner.py")

  const args = [runnerScript, "--repo", repo]
  if (githubToken) {
    args.push("--github-token", githubToken)
  }

  const { stdout, stderr } = await execFileAsync(pythonExecutable, args, {
    cwd: workspaceRoot,
    maxBuffer: 20 * 1024 * 1024,
  })

  if (!stdout.trim()) {
    throw new Error(stderr.trim() || "AI CTO local runner did not return output")
  }

  const parsed = JSON.parse(stdout) as AiCtoPipelineResult
  if (!parsed.success && parsed.error) {
    throw new Error(parsed.error)
  }

  return parsed
}

async function runLocalAiCtoChat(
  messages: AiCtoChatMessage[],
  knowledgeGraph: AiCtoKnowledgeGraphContext,
  system?: string,
) {
  const workspaceRoot = getWorkspaceRoot()
  const pythonExecutable = resolvePythonExecutable()
  const runnerScript = path.resolve(workspaceRoot, "ai_cto", "chat_runner.py")
  const payloadFile = path.resolve(tmpdir(), `ai-cto-chat-${randomUUID()}.json`)

  await writeFile(payloadFile, JSON.stringify({
    messages,
    system,
    temperature: 0.35,
    max_tokens: 1800,
    knowledge_graph: knowledgeGraph,
    use_knowledge_graph_tool: true,
  }), "utf8")

  try {
    const { stdout, stderr } = await execFileAsync(
      pythonExecutable,
      [runnerScript, "--payload-file", payloadFile],
      {
        cwd: workspaceRoot,
        maxBuffer: 20 * 1024 * 1024,
      },
    )

    if (!stdout.trim()) {
      throw new Error(stderr.trim() || "AI CTO local chat runner did not return output")
    }

    return JSON.parse(stdout) as AiCtoChatResult
  } finally {
    await unlink(payloadFile).catch(() => undefined)
  }
}

export async function analyzeRepositoryWithAiCto(repo: string, githubToken: string) {
  const localServiceUrl = `http://127.0.0.1:${process.env.AI_CTO_PORT || "8081"}`
  const serviceUrl = process.env.AI_CTO_URL || (!isServerlessRuntime() ? localServiceUrl : "")

  if (serviceUrl) {
    try {
      const response = await fetch(`${serviceUrl}/analyze-pipeline`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          repo,
          github_token: githubToken,
        }),
        cache: "no-store",
      })

      if (!response.ok) {
        const details = await response.text()
        throw new Error(details || `AI CTO service returned ${response.status}`)
      }

      return await response.json() as AiCtoPipelineResult
    } catch (remoteError) {
      const remoteErrorMessage = remoteError instanceof Error
        ? remoteError.message
        : "AI CTO service unreachable"

      if (!isServerlessRuntime()) {
        try {
          return await runLocalAiCtoAnalysis(repo, githubToken)
        } catch {
          // Fall through to heuristic fallback when local runner is unavailable.
        }
      }

      return buildHeuristicPipelineResult(repo, githubToken, remoteErrorMessage)
    }
  }

  const fallbackReason = "AI_CTO_URL is not configured"
  if (!isServerlessRuntime()) {
    try {
      return await runLocalAiCtoAnalysis(repo, githubToken)
    } catch {
      // Fall through to heuristic fallback when local runner is unavailable.
    }
  }

  return buildHeuristicPipelineResult(repo, githubToken, fallbackReason)
}

export async function chatWithAiCto(
  messages: AiCtoChatMessage[],
  knowledgeGraph: AiCtoKnowledgeGraphContext,
  system?: string,
) {
  const localServiceUrl = `http://127.0.0.1:${process.env.AI_CTO_PORT || "8081"}`
  const serviceUrl = process.env.AI_CTO_URL || (!isServerlessRuntime() ? localServiceUrl : "")

  if (serviceUrl) {
    try {
      const response = await fetch(`${serviceUrl}/chat/knowledge-graph`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages,
          system,
          temperature: 0.35,
          max_tokens: 1800,
          knowledge_graph: knowledgeGraph,
          use_knowledge_graph_tool: true,
        }),
        cache: "no-store",
      })

      if (!response.ok) {
        const details = await response.text()
        throw new Error(details || `AI CTO chat service returned ${response.status}`)
      }

      return await response.json() as AiCtoChatResult
    } catch (remoteError) {
      const remoteErrorMessage = remoteError instanceof Error
        ? remoteError.message
        : "AI CTO chat service unreachable"

      if (!isServerlessRuntime()) {
        try {
          return await runLocalAiCtoChat(messages, knowledgeGraph, system)
        } catch {
          // Fall through to heuristic fallback when local runner is unavailable.
        }
      }

      return buildFallbackChatResult(messages, knowledgeGraph, remoteErrorMessage)
    }
  }

  return buildFallbackChatResult(messages, knowledgeGraph, "AI_CTO_URL is not configured")
}
