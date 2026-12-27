set dotenv-load := true

default:
  just --list

# Start Astro in the background at http://site.personal-site.localhost/
dev-up:
  podman compose -f compose.yml up -d

# Follow the local Astro server logs
dev-logs:
  @trap 'exit 0' INT; podman compose -f compose.yml logs --follow site

# Stop and remove the local development container
dev-down:
  podman compose -f compose.yml down

fmt:
  tofu fmt -recursive terraform

check:
  yarn test
  just tofu-fmt-check

commitlint range="HEAD~1..HEAD":
  yarn commitlint --from {{range}}

tofu-fmt:
  tofu fmt -recursive terraform

tofu-fmt-check:
  tofu fmt -check -recursive terraform

tofu-validate stack:
  cd terraform/{{stack}} && tofu init -backend=false && tofu validate

tofu-validate-all:
  just tofu-validate shared
  just tofu-validate environments/staging
  just tofu-validate environments/production

firebase-preview:
  yarn firebase:preview

firebase-deploy:
  yarn firebase:deploy
