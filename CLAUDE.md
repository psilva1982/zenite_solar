# CLAUDE.md

## 1. General Guidelines

- Never add co-authorship (`Co-Authored-By` or similar) to commit messages.
- Always follow software engineering best practices.
- Avoid code smells, unnecessary complexity, and code duplication.
- Prioritize simple, modular, testable, and maintainable solutions.
- Before implementing a feature, understand the existing architecture and conventions.
- Do not introduce new libraries, abstractions, or dependencies without technical justification.
- Do not modify configurations or files outside the scope of the task unless there is a justified need.

## 2. Required Tools

### Serena MCP

- Always use the Serena MCP Toolkit for semantic code search, navigation, understanding, and editing.
- Prioritize Serena's semantic tools to locate symbols, understand dependencies, perform refactorings, and modify code.
- Avoid text-based searches or generic replacements when a semantic alternative is available.
- Before making changes, investigate symbols and their references to understand the potential impact.
- After making changes, validate references and code consistency.
- If Serena MCP is unavailable in the session, explicitly inform the user before proceeding without it.

### Context7

- Always consult the official documentation for libraries and frameworks through Context7 before relying on model memory or web searches.
- The following workflow is mandatory:
  1. `resolve-library-id`: identify the library or framework.
  2. `query-docs`: consult the documentation relevant to the implementation.
- Consult the documentation for the version actually used in the project.
- Prioritize official documentation and current APIs.
- Do not assume that examples from previous versions are still valid.
- If Context7 is unavailable, report the limitation before using other sources.

## 3. Language and Naming

All source code must be written in English.

- File and directory names must always be in English.
- Route, URL, and endpoint naming must always be in English.
- Variables, functions, classes, interfaces, types, and constants must always be named in English.
- Comments and technical documentation in the code must be written in English.
- Use consistent naming conventions throughout the project.
- The user-facing interface may use Brazilian Portuguese (`pt-BR`) when applicable.
- Validation messages, errors, and user-facing text must follow the configured locale.

## 4. Monorepo Architecture

The project uses Turborepo to organize and manage two Expo applications (web and mobile), a Go API, and shared packages.

### Applications

The monorepo contains three independent applications:

- **Web:** an Expo application targeting the browser.
- **Mobile:** an Expo application targeting Android and iOS.
- **API:** a Go application that uses the chi router. It is the only application that holds the Solarman credentials and calls Solarman.

The web and mobile applications share the same UX, use gluestack for visual components.

Each application must have:

- Its own `package.json`. In the API it only exposes the Go commands as Turborepo tasks; Go dependencies stay in `go.mod`.
- Platform-specific configurations.
- An independent entry point.
- Its own build and execution configurations.
- Application-specific environment variables, when necessary.
- Clearly defined responsibilities.

Do not mix platform-specific configurations between the applications.

### Shared Packages

Shared code should be organized into internal monorepo packages whenever there is a genuine reuse benefit.

Consider separating responsibilities into packages such as:

- `ui`: reusable components and visual elements.
- `core`: business rules and platform-independent logic.
- `api`: the client that the web and mobile applications use to call the project API.
- `auth`: authentication-related functionality and contracts.
- `types`: shared types and contracts.
- `utils`: generic utility functions.
- `config`: shared tool configurations and conventions.

The final structure should reflect the project's actual needs. Do not create packages merely to anticipate possible future features.

### Sharing Rules

- Share business logic whenever possible.
- Share types, contracts, validations, and platform-independent functions.
- Share visual components only when they are genuinely compatible across platforms.
- Avoid dependencies on browser-specific, Android-specific, or iOS-specific APIs in shared packages.
- Do not import internal modules from one application directly into the other.
- Do not create circular dependencies between packages.
- Keep package responsibilities clearly defined.
- Use Expo's module resolution mechanisms and platform-specific file extensions when necessary.
- Use platform-specific implementations when behavior or APIs require them.

### Platform Isolation

- Browser-only code must remain in the web application or in web-specific modules.
- Server-only code, including the Solarman client, database access, and all secrets, must remain in the API and must never be imported by the web or mobile applications.
- Android-only and iOS-only code must remain in the mobile application or in platform-specific modules.
- Do not use browser APIs in shared modules without appropriate safeguards.
- Do not use React Native native APIs in code that runs exclusively in the browser.
- Avoid scattering platform checks throughout the project.
- Prefer encapsulating platform differences in well-defined modules and interfaces.

When necessary, use platform-specific file extensions:

- `.web.ts` / `.web.tsx`
- `.android.ts` / `.android.tsx`
- `.ios.ts` / `.ios.tsx`
- `.native.ts` / `.native.tsx`

Shared implementations should be the default option when there are no relevant platform differences.

## 5. Dependency and Task Management

### Turborepo

- Use Turborepo to orchestrate monorepo tasks.
- Centralize task configuration in `turbo.json`.
- Properly define task dependencies, especially for `build`, `lint`, `typecheck`, and `test`.
- Configure caching for deterministic tasks.
- Use the appropriate outputs configuration for each application and package.
- Avoid running redundant tasks when Turborepo can identify dependencies and reuse cached results.

### Package Manager

- Use only the package manager already configured in the project.
- Preserve the existing lockfile.
- Do not mix package managers.
- Manage shared and application-specific dependencies in their respective workspaces.
- Avoid installing dependencies in multiple workspaces without a clear need.

### Expo Compatibility

- Respect the Expo SDK, React, and React Native versions defined in the project.
- Use `npx expo install` to install dependencies compatible with the Expo version, when applicable.
- Check library compatibility with web, Android, and iOS before adding dependencies to client applications or shared packages.
- Do not upgrade major versions of Expo, React Native, or React without assessing the impact on both applications.
- Consider Metro, Babel, and module resolution configuration requirements in monorepo environments.

## 6. Code and Organization

### Conventions

- Use `kebab-case` for file names. In the API, follow Go conventions instead: `snake_case` file names and short, lowercase package names.
- Use one role per suffix or directory.
- Keep one React component per file, except for gluestack components and tests.
- Organize files by responsibility and functional context.
- Use consistently ordered and grouped imports.
- Prefer imports through aliases configured in the project, avoiding excessively long relative paths.
- ESLint must enforce the established conventions and standards.

### React Components

- Prefer small components with clearly defined responsibilities.
- Avoid overly complex components.
- Separate business logic from presentation.
- Avoid duplicating components between web and mobile.
- Prefer composition over excessively configurable components.
- Respect the accessibility requirements of each platform.
- Avoid unnecessary side effects.
- Use custom hooks to encapsulate reusable logic.

### TypeScript

- Use TypeScript in the web and mobile applications and in the shared packages.
- Avoid `any`; prefer explicit and safe types.
- Use `unknown` when the type of a value is not yet known.
- Define clear contracts between applications and packages.
- Avoid duplicating type definitions.
- Prefer type inference when it improves readability without compromising safety.
- Do not use type assertions to conceal actual incompatibilities.

### Go

- Keep dependencies pointing inward: HTTP handlers and gateways depend on use cases, and use cases depend only on the domain.
- Define interfaces in the package that consumes them, and keep them small.
- Pass `context.Context` as the first argument of every operation that performs I/O.
- Wrap errors with context and map domain errors to HTTP responses in a single place.
- Do not use global mutable state; inject dependencies in `main`.

### Quality

Before completing an implementation:

- Run ESLint.
- Run TypeScript type checking.
- When the API changes, run `gofmt`, `go vet`, `golangci-lint`, and `go test -race`.
- Run the relevant tests.
- Validate the builds of the affected applications.
- Check for potential regressions on web, Android, and iOS.
- Fix any issues introduced by the change.

## 7. Documentation

The `docs/` directory is the central and mandatory location for all project documentation.

### Organization

- Organize documentation hierarchically, grouping related topics.
- Each documentation directory must contain a `README.md` that serves as a navigation index.
- The index must describe the available topics and link to the corresponding Markdown files.
- Use relative links.
- Keep Markdown files small, preferably no longer than 80 lines.
- Files under `docs/superpowers` are exempt from this limit.

When a document exceeds the recommended limit:

1. Split its content into smaller files.
2. Organize the files by topic or responsibility.
3. Turn the original document into a `README.md` or an equivalent index.
4. Add relative links to the corresponding documents.

### Superpowers

- Superpowers specifications and implementation plans must be stored in `docs/superpowers/`.
- Preserve the original document format.
- This rule applies regardless of file size.
- Do not summarize, split, or change the original structure of specifications and plans unless necessary.

### Required Content

Documentation must cover, at a minimum:

- Overall architecture and architectural decisions.
- Monorepo structure.
- Responsibilities of each application and package.
- Code-sharing strategy between web and mobile.
- Configuration and platform-specific considerations.
- Authentication and authorization flows.
- Service and Repository layers.
- Communication with APIs and external services.
- Database schema and migrations.
- State management.
- Navigation and routing strategy.
- Docker and Docker Compose infrastructure, when necessary.
- Environment configuration and variables.
- Installation, execution, and development instructions.
- Testing, linting, and type-checking strategy.
- Build and release procedures for the applications.

### Documentation Updates

- Keep documentation up to date so that it reflects the actual state of the implementation.
- Whenever a change affects the architecture, flows, or development procedures, update the corresponding documentation.
- Architectural decisions must result in ADRs under `docs/architecture/decisions/`.
- Avoid redundant or outdated documentation.
- Each topic must have a single source of truth.
- Anything that a spec or PR explicitly defers must be recorded in `docs/out-of-scope.md`.
- When an item recorded in `docs/out-of-scope.md` is delivered, remove it from the file.

## 8. Responsibility Structure

### Service and Repository Layers

When applicable, separate responsibilities into Service and Repository layers:

- **Service:** responsible for business rules, orchestration, and application operations.
- **Repository:** responsible for data access and communication with the respective data sources.
- **UI:** responsible for presentation and user interaction.

Business rules must not be coupled to React components.

Shared layers should be platform-independent whenever possible.

These layers apply to the web and mobile applications. The API uses its own layers:

- **Handler:** translates HTTP requests and responses. It contains no business rules.
- **Use case:** one application operation, with its business rules and orchestration.
- **Domain:** entities, value objects, and domain errors, with no dependency on frameworks.
- **Repository and gateway:** implement the interfaces that the use cases define, for the database and for Solarman respectively.

### API Contract

- The API exposes an OpenAPI contract, which is the single source of truth between the API and the web and mobile applications.
- Orval generates the axios client, the Zod schemas, and the TanStack Query hooks from that contract.
- Never edit generated files by hand. Change their source and generate them again.

### Solarman Contract

- Solarman does not publish an OpenAPI file. The API maintains its own Go client, covering only the endpoints it uses.
- Do not expose Solarman types or field names in the API contract. Map them to domain types in the gateway.
- Take the contract from the [official documentation](https://doc.solarmanpv.com/en/Documentation%20and%20Quick%20Guide).

### Database

- The API uses PostgreSQL. No other application accesses the database.
- Change the schema only through sql-migrate migrations. Never edit a migration that has already been applied; add a new one.
- Write queries in SQL files and generate the Go code with sqlc. sqlc reads the schema from the migrations.
- Keep the types that sqlc generates inside the repositories. Map them to domain types.

### Communication Between Applications

- The web and mobile applications must never call Solarman directly.
- The web and mobile applications should consume shared contracts and services when appropriate.
- Do not duplicate business rules to accommodate platform differences.
- Keep error handling and validations consistent.
- Do not couple API communication logic to visual components.

## 9. Configuration and Environment

- Never commit secrets, tokens, or credentials to version control.
- Use `.env.example` files to document the required variables.
- Keep application-specific variables separate.
- Document all environment variables in `docs/`.
- Validate required variables when the application starts.
- Keep the Solarman App ID and App Secret and the database URL only in the API `.env` file.
- Do not expose private variables in the web or mobile bundle.
- Keep the session token in `expo-secure-store` on mobile and in an `HttpOnly` cookie set by the API on the web. Never store it in AsyncStorage or `localStorage`.
- Treat every `EXPO_PUBLIC_` variable as public: Expo inlines its value in the client bundle.
- Use explicit configurations for development, staging, and production, when applicable.

## 10. Testing

- Prioritize unit tests for business rules and shared functions.
- Use integration tests for services, repositories, and API communication.
- Test visual components while considering each platform's specific requirements.
- Maintain platform-specific tests for behavior exclusive to web, Android, or iOS.
- Avoid duplicating tests when shared behavior can be validated once.
- Update existing tests when a change intentionally modifies the expected behavior.
- Do not remove or weaken tests merely to make an implementation pass.

## 11. Agent Workflow

Before implementing any change:

1. Analyze the monorepo structure.
2. Identify the applications and packages involved.
3. Check for existing instructions in the relevant directories.
4. Use Serena to understand the symbols and their dependencies.
5. Use Context7 to verify the documentation for the technologies involved.
6. Assess the impact on the web and mobile applications and on the API.
7. Identify the required tests.
8. Check whether any documentation needs to be updated.

During implementation:

1. Preserve existing architectural conventions.
2. Prefer reusing shared packages.
3. Isolate platform-specific behavior.
4. Avoid changes outside the scope of the task.
5. Update tests and documentation when necessary.

Before completing the task:

1. Run lint.
2. Run typecheck.
3. Run the relevant tests.
4. Validate the affected applications.
5. Review the modified files.
6. Update `docs/out-of-scope.md`, when necessary.
7. Clearly report what was implemented, which validations were run, and any limitations.

Do not claim that a validation has been completed unless it was actually run.
