# JIG-SPOTS web app

The React 19 + TypeScript single-page app, built with Vite. It only talks to the API
in [../api](../api). The API enforces every permission and scope. The interface hides
what a role can't do, but that is for convenience, not security.

To set it up and run it, follow the [root README](../README.md).

## Layout

| Path | What it holds |
| --- | --- |
| `src/app/` | Routing, providers and the page layouts |
| `src/features/` | One folder per area, including one console per role: `admin`, `mda`, `oversight` (SP Coordination and M&E Officer), `executive` and `partner` |
| `src/features/public/` | The landing page and the resource library. They need no sign-in and read no figures or personal data from the API |
| `src/components/` | Shared design-system components. Extend these instead of copying them |
| `src/lib/` | API client, authentication and data-fetching setup |
| `src/styles/` | Design tokens (`theme.css`) and the self-hosted fonts |

The [admin](src/features/admin/README.md) and [mda](src/features/mda/README.md)
consoles each have their own README.

## Commands

```bash
docker compose exec web npm run test       # Vitest
docker compose exec web npm run typecheck  # TypeScript
docker compose exec web npm run lint       # oxlint
docker compose exec web npm run build      # production build
```

## Before you change anything

- [../docs/DESIGN-SYSTEM.md](../docs/DESIGN-SYSTEM.md): colours, type, spacing and components.
  Every screen follows it.
- [../docs/ACCESSIBILITY.md](../docs/ACCESSIBILITY.md): the WCAG 2.1 AA minimum
- [../docs/DECISIONS.md](../docs/DECISIONS.md): the design decisions that are settled
