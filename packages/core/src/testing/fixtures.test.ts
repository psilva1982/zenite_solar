import * as schemas from "@zenite/api-client/schemas";

import * as fixtures from "./fixtures";

test("the fixtures follow the contract", () => {
  schemas.GetOverviewResponse.parse(fixtures.buildOverview());
  schemas.GetInverterResponse.parse(fixtures.buildInverter());
  schemas.GetAlertsResponse.parse(fixtures.buildAlerts());
  schemas.GetSettingsResponse.parse(fixtures.buildSettings());
  schemas.GetCurrentSessionResponse.parse(fixtures.buildSession());
  schemas.CreateSessionResponse.parse(fixtures.buildCreatedSession());
  for (const period of ["day", "month", "year", "total"] as const) {
    schemas.GetGenerationResponse.parse(fixtures.buildGeneration(period));
  }
});
