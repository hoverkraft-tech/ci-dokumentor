.PHONY: help

help: ## Display help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-30s\033[0m %s\n", $$1, $$2}'

setup: ## Install dependencies
	@pnpm i

update-deps: ## Update pnpm dependencies interactively
	@pnpm update --interactive --recursive --include-workspace-root --latest

lint: ## Execute linting
	@pnpm run lint
	$(call run_linter,)

lint-fix: ## Execute linting and fix
	@pnpm run lint:fix
	$(MAKE) linter-fix

linter-fix: ## Execute linting and fix
	$(call run_linter, \
		-e FIX_YAML_PRETTIER=true \
		-e FIX_MARKDOWN=true \
		-e FIX_MARKDOWN_PRETTIER=true \
		-e FIX_NATURAL_LANGUAGE=true \
		-e FIX_SPELL_CODESPELL=true \
		-e FIX_SHELL_SHFMT=true \
		-e FIX_BIOME_LINT=true \
		-e FIX_BIOME_FORMAT=true \
	)

build:
	@pnpm run build
	$(MAKE) docker-build

test-coverage: ## Run tests with coverage
	@pnpm test:coverage

test:
	@pnpm run test
	$(MAKE) docker-test

ci: ## Execute all formats and checks
	$(MAKE) setup
	@pnpm audit --fix
	$(MAKE) lint-fix
	$(MAKE) build
	$(MAKE) test

docker-build: ## Build Docker image
	@echo "🐳 Building CI Dokumentor Docker image..."
	@docker build -f docker/Dockerfile -t ci-dokumentor:latest .
	@echo "✅ Docker image built successfully!"

docker-test: docker-build ## Test the built image with the same Testcontainers suite as CI
	@mkdir -p .reports/container-image
	docker run --rm --user root \
		-v /var/run/docker.sock:/var/run/docker.sock \
		-v "$(CURDIR)/tests/container-image:/workspace/image:ro" \
		-v "$(CURDIR)/.reports/container-image:/reports" \
		-e TESTED_IMAGE_REF="$$(docker image inspect --format '{{.Id}}' ci-dokumentor:latest)" \
		-e TEST_JUNIT_REPORT_PATH=/reports/junit.xml \
		-e HOST_UID="$(shell id -u)" -e HOST_GID="$(shell id -g)" \
		ghcr.io/hoverkraft-tech/docker-base-images/testcontainers-node:1.0.5@sha256:0a8eabad2b41854803acd0608472ef404b94aa8d8ee29e472cf6e86a1ee53248 \
		--test-timeout=60000 /workspace/image/image.test.js

docker-shell: docker-build ## Open a shell in the Docker image
	@echo "🐳 Opening shell in CI Dokumentor Docker image..."	
	@docker run --rm -it -v "$(CURDIR):/workspace" --user $(shell id -u):$(shell id -g) --entrypoint /bin/sh ci-dokumentor:latest

docker-run: ## Run a command in the Docker container
	@docker run --rm -v "$(CURDIR):/workspace" --user $(shell id -u):$(shell id -g) ci-dokumentor:latest $(filter-out $@,$(MAKECMDGOALS))

docs-generate: ## Generate documentation
	@GITHUB_TOKEN=$(shell gh auth token) node packages/cli/dist/bin/ci-dokumentor.js gen --source action.yml \
		--include-sections badges,contributing,license,generated \
		--extra-badges '[{ "label": "Total Downloads", "url": "https://img.shields.io/npm/dm/@ci-dokumentor/cli", "linkUrl": "https://www.npmjs.com/package/@ci-dokumentor/cli" },{ "label": "Coverage Status", "url": "https://codecov.io/gh/hoverkraft-tech/ci-dokumentor/branch/main/graph/badge.svg", "linkUrl": "https://codecov.io/gh/hoverkraft-tech/ci-dokumentor" },{ "label": "Continuous Integration", "url": "https://github.com/hoverkraft-tech/ci-dokumentor/actions/workflows/main-ci.yml/badge.svg", "linkUrl": "https://github.com/hoverkraft-tech/ci-dokumentor/actions/workflows/main-ci.yml" }]'

	@GITHUB_TOKEN=$(shell gh auth token) node packages/cli/dist/bin/ci-dokumentor.js gen --source action.yml \
		--destination packages/docs/content/integrations/github-action.md \
		--include-sections usage,inputs,outputs,secrets

define run_linter
	DEFAULT_WORKSPACE="$(CURDIR)"; \
	LINTER_IMAGE="linter:latest"; \
	VOLUME="$$DEFAULT_WORKSPACE:$$DEFAULT_WORKSPACE"; \
	docker build --platform linux/amd64 --build-arg UID=$(shell id -u) --build-arg GID=$(shell id -g) --tag $$LINTER_IMAGE .; \
	docker run \
		--platform linux/amd64 \
		-v $$VOLUME \
		--rm \
		-e DEFAULT_WORKSPACE="$$DEFAULT_WORKSPACE" \
		-e FILTER_REGEX_INCLUDE="$(filter-out $@,$(MAKECMDGOALS))" \
		$(1) \
		$$LINTER_IMAGE
endef

#############################
# Argument fix workaround
#############################
%:
	@: