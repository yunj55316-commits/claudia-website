# Project: Claudia (crazy Three.js website)

## Stack
- Plain HTML, CSS and vanilla JavaScript, no bundler, deployed on Vercel
- Three.js 0.188.0 from jsDelivr, through the import map in `index.html` and `login.html`

## Commands
- Dev: `npm run dev` (http://127.0.0.1:8787)
- Check: `npm run check` (there is no build step)

## Structure
- `js/scene3d.js`: loader for the 3D scene
- `js/cosmos/stage.js`: renderer, camera, lights, motion, interaction
- `js/cosmos/galaxy.js`, `core.js`, `debris.js`: one file per 3D object
- `js/cosmos/effects.js`: bloom and glitch passes
- `js/cosmos/shaders.js`: all GLSL
- `css/cosmos.css`: dark styling used only while the 3D scene runs

## Rules
- Use the threejs-crazy skill for any 3D or visual work
- Check the Three.js version in the import map before using its APIs
- Import addons from `three/addons/`
- Keep real text and links in HTML, not inside the canvas
- Run `npm run check` before saying a task is done
- Bump the cache name in `sw.js` when shell files change
- Say what you could not test visually

## Adding an agent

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
