import { defineEnvVars } from "@sveltejs/kit/env";

export const variables = defineEnvVars({
  /** Base URL of the query backend. Read from the container environment at startup. */
  PUBLIC_BACKEND_URL: {
    public: true,
    schema: (value) => value,
  },
});
