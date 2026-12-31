/* ============================================================
   AGENTS: add a new AI agent here and nothing else.
   Every agent in this list automatically gets Claudia's full
   coding brain: all skills, all plugins, the engineering rules,
   the self-review checklist and auto-continue for long files.

   Required: id      "nvidia:<model>" for NVIDIA, or "<provider>:<model>"
             label   name shown in the model menu
   Optional: plan    "free" (default), "pro" or "max"
             blurb   one line shown under the name
             url     any OpenAI-compatible /chat/completions URL
             keyEnv  name of the environment variable holding its API key
             temperature, maxTokens

   Example (another provider):
   { id: "openrouter:vendor/model-name", label: "My Agent", plan: "pro",
     url: "https://openrouter.ai/api/v1/chat/completions", keyEnv: "OPENROUTER_API_KEY" },
   ============================================================ */
const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";

const AGENTS = [
  { id: "nvidia:qwen/qwen4-35b-a3b", label: "Qwen 4 35B A3B", plan: "free", blurb: "Best for websites, apps and 3D" },
  { id: "nvidia:z-ai/glm-5.3-flash", label: "GLM 5.3 Flash", plan: "pro", blurb: "Great for larger apps and programs" },
].map((a) => Object.assign({ plan: "free", blurb: "Claudia agent", url: NVIDIA_URL, keyEnv: "NVIDIA_API_KEY" }, a));

const find = (id) => AGENTS.find((a) => a.id === id) || null;
const ready = (a) => !!process.env[a.keyEnv];
/* the part after "provider:" is the model name the provider expects */
const modelName = (a) => a.id.slice(a.id.indexOf(":") + 1);

module.exports = { AGENTS, find, ready, modelName };
