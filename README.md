# Reverie: Art Timeline

A walkable 3D gallery of Art Institute of Chicago artworks, one room per art era.

> 🚧 Work in progress for the AI-Assisted Software Engineering final project. The full README (overview, architecture, AI tools, analysis, reflection) is written at the end. The original 2D version is preserved in the [`v1.0-2d-timeline`](../../releases/tag/v1.0-2d-timeline) release.

## Run locally

Requires Node.js 20 or newer. ES modules don't load from `file://`, so use a local server:

```bash
npm start        # serves the site at http://localhost:5173
npm test         # runs the unit tests (no install needed)
```

VS Code's Live Server extension works too.

## Project docs

- [`CLAUDE.md`](CLAUDE.md): instructions for AI coding agents, including the working loop
- [`docs/`](docs/): plan, requirements, architecture, security, specs, test plan, AI workflow and AI log
