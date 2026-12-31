# Adding an agent

Open `api/_lib/agents.js` and add one line to the `AGENTS` list:

```js
{ id: "nvidia:vendor/model-name", label: "Model Name", plan: "free", blurb: "What it is good at" },
```

For a provider other than NVIDIA, add `url` (any OpenAI-compatible chat completions
endpoint) and `keyEnv` (the name of the environment variable with its key), then set
that variable in Vercel.

Every agent in the list automatically gets:

- the engineering and design standards and the self-review checklist (`api/_lib/boost.js`)
- all skills, including Programs and Game Studio (`api/_lib/skills-data.json`)
- all web plugins (`plugins/web-plugins.json`) and the 3D toolbox
- auto-continue for long files
- its own entry in the model menu

To check an agent, pick it in the model menu and send a build request.
