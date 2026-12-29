import { defineConfig } from "orval";

const input = {
  target: "../api-contract/openapi.yaml",
  override: { transformer: keepNullableEnums },
};

// scripts/check-generated.sh writes to another folder to compare the result.
const root = process.env.ORVAL_ROOT ?? ".";

/**
 * OpenAPI 3.0 asks for a `type` beside `nullable`, and with it Orval types a nullable reference to an enum as a plain
 * string. Without the `type`, it keeps the enum.
 */
function keepNullableEnums(spec) {
  for (const { properties = {} } of Object.values(spec.components.schemas)) {
    for (const property of Object.values(properties)) {
      if (property.type === "string" && property.nullable && property.allOf) delete property.type;
    }
  }
  return spec;
}

export default defineConfig({
  client: {
    input,
    output: {
      mode: "tags-split",
      target: `${root}/src/generated/client.ts`,
      schemas: `${root}/src/generated/model`,
      client: "react-query",
      httpClient: "axios",
      clean: true,
      override: { mutator: { path: `${root}/src/http-client.ts`, name: "request" } },
    },
  },
  schemas: {
    input,
    output: {
      mode: "tags-split",
      target: `${root}/src/generated/schemas.ts`,
      client: "zod",
      fileExtension: ".zod.ts",
    },
  },
});
