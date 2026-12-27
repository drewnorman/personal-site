# My Personal Site

This repository contains the static-first Astro site for `https://adre.me`. The public site is built into `dist/` and deployed with Firebase Hosting for CDN delivery, HTTPS, custom domain routing, preview channels, and production releases.

## Requirements

- Nix with flakes enabled for Node.js 22 and Yarn Classic. Outside Nix, use Node.js 22.18+ on the 22.x line or Node.js 24+ for the lint tools.
- Firebase CLI authentication for deploys
- Podman and a running Traefik service on the external `local-proxy` network for containerized local development

Use the Nix shell for the expected Node, Yarn, Firebase CLI, and OpenTofu toolchain:

```sh
nix develop
```

## Local Development

From the Nix shell, install dependencies on the host and start Astro with Podman Compose:

```sh
yarn install
just dev-up
```

Open [http://site.personal-site.localhost/](http://site.personal-site.localhost/). The server runs in the background. Run `just dev-logs` to follow Astro's logs. Press Ctrl+C to stop following without stopping the server.

To stop the server and remove the development container, run:

```sh
just dev-down
```

Traefik listens on loopback port 80 and forwards HTTP and Vite's hot-reload WebSocket to Astro on container port `4321` over `local-proxy`. The container runs the Astro binary from the bind-mounted workspace.

Use `yarn podman:dev` to run Compose in the foreground, or `yarn dev` to run Astro directly on the host.

## Build

Run the production static build through Nix:

```sh
nix develop -c yarn build
```

If you are already inside `nix develop`, run:

```sh
yarn build
```

The build runs `astro check` before `astro build`. Astro telemetry is disabled in npm scripts so local and container builds do not write user-level telemetry config.

## Linting and tests

Run `yarn test` before committing. It runs `yarn lint` before the type check and production build. CI and the Firebase workflows run the same command, so lint errors and warnings block the build and deployment.

- `yarn lint:code` checks JavaScript, TypeScript, Astro templates, frontmatter, and browser scripts with ESLint.
- `yarn lint:styles` checks stylesheets under `src/` with Stylelint and its standard SCSS rules.
- `yarn lint` runs both checks without building the site.

Use `yarn lint:code --fix` or `yarn lint:styles --fix` to apply automatic fixes, then inspect the diff. Keep styles in `src/styles/` so Stylelint checks them.

## Resume

The public resume page at `/resume` is the editable source for the downloadable PDF. After changing `src/pages/resume.astro` or its stylesheet, regenerate the committed PDF:

```sh
yarn resume:pdf
```

The command builds the site and renders `/resume` with headless Chromium. It updates `public/documents/resume.pdf` and the legacy `public/documents/Drew Norman - Resume.pdf` link. Chromium is included in the Nix development shell on Linux; elsewhere, install Chromium or set `CHROMIUM_BIN` to a compatible browser executable. Inspect both PDF pages before committing.

## Styling

Astro compiles SCSS with Dart Sass. Shared colors and font stacks live in `src/styles/_theme.scss`. The layout imports `global.scss` for base styles. The homepage imports `homepage.scss` and its component partials, while `resume.scss` contains both screen and print styles for the résumé. Fontsource supplies local Heebo, Rubik, and Staatliches files for the homepage.

## Animation

The homepage uses CSS for entrance animations and a dedicated canvas for the interactive background. Respect reduced motion and keep the content usable without JavaScript.

## Firebase Hosting

`firebase.json` points Hosting at `dist/`, enables clean URLs, and sets cache headers for static assets and HTML.

GitHub Actions handles test and deploy automation:

- `CI` runs `yarn test` on pushes and pull requests.
- `Firebase Preview` runs `yarn test` and deploys a 7-day Firebase Hosting preview channel for pull requests opened from this repository.
- `Release Please` opens and maintains a release PR from conventional commits on `master`. Merging that PR creates the final release tag and GitHub Release.
- `Firebase Staging` runs `yarn test` and deploys the Firebase Hosting `staging` channel when an `-rc` release tag is pushed, such as `v0.3.1-rc1`.
- `Firebase Production` runs `yarn test` and deploys live Firebase Hosting when a non-`-rc` release tag is pushed, such as `v0.3.1`.

Production deploys do not run for ordinary commits to `master`. Push a release-candidate tag for staging first, then push the final release tag for production once the staging channel has been inspected.

Release Please must use a personal access token or GitHub App token so the release tags it creates can trigger the production deploy workflow. Configure that token as this repository secret:

- `RELEASE_PLEASE_TOKEN`

Preview, staging, and production deploys authenticate to Google Cloud through GitHub OIDC Workload Identity Federation. The required GitHub Actions secrets are managed by the shared Terraform:

- `WIF_PROVIDER`
- `GCP_SA_EMAIL`

Manual deploy commands are still available:

```sh
yarn firebase:preview --project YOUR_GCP_PROJECT_ID
yarn firebase:deploy --project YOUR_GCP_PROJECT_ID
```

Use Firebase Hosting rewrites only when a future feature needs dynamic routing. Keep the main site static-first.

## Infrastructure

Terraform/OpenTofu manages project setup, enabled APIs, IAM, Firebase resources where practical, Cloudflare DNS records, and billing budget guardrails.

Local infrastructure runs should authenticate as the Terraform service account, `terraform@adre-me.iam.gserviceaccount.com`. If the account ever needs to be bootstrapped again, `scripts/setup-tofu-sa.sh` creates or reuses that service account and grants the project and billing roles required by the Terraform stacks. Do not create a separate `tofu-sa` account for this repository.

The current infrastructure path is static Firebase Hosting. Legacy Cloud Run and
Artifact Registry resources are not part of the desired configuration; clean
them up separately only after confirming no release workflow still depends on
them.

Validate infrastructure changes with:

```sh
tofu -chdir=terraform/shared fmt
tofu -chdir=terraform/environments/production fmt
tofu -chdir=terraform/environments/staging fmt
tofu -chdir=terraform/shared validate
tofu -chdir=terraform/environments/production validate
tofu -chdir=terraform/environments/staging validate
```

The shared stack owns the project-level IAM hygiene baseline. It declares an empty authoritative `roles/editor` binding so the legacy default Compute Engine service account, `${PROJECT_NUMBER}-compute@developer.gserviceaccount.com`, does not retain broad Editor access. On the first migration plan, expect Terraform/OpenTofu to remove the existing `roles/editor` member for that default service account. Apply only if the plan removes that legacy default-service-account Editor grant and does not remove any still-required human or workload principal.

The shared budget defaults to `$10` per month with alert thresholds at 50%, 90%, and 100%. Keep this budget low unless the site gains an explicit paid dependency. Avoid always-on VMs, managed databases, clusters, Artifact Registry repositories, and load balancers for this static site.
