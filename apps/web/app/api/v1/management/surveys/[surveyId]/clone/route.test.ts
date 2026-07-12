import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSurvey: vi.fn(),
  copySurveyToOtherEnvironment: vi.fn(),
  hasPermission: vi.fn(),
  handleErrorResponse: vi.fn(
    (error) => new Response(JSON.stringify({ message: error.message }), { status: 500 })
  ),
  notAuthenticatedResponse: vi.fn(
    () => new Response(JSON.stringify({ message: "Not authenticated" }), { status: 401 })
  ),
  notFoundResponse: vi.fn(
    (resource: string, id: string) => new Response(JSON.stringify({ resource, id }), { status: 404 })
  ),
  unauthorizedResponse: vi.fn(() => new Response(null, { status: 401 })),
  badRequestResponse: vi.fn((message: string) => new Response(JSON.stringify({ message }), { status: 400 })),
  internalServerErrorResponse: vi.fn(
    (message: string) => new Response(JSON.stringify({ message }), { status: 500 })
  ),
  successResponse: vi.fn((data: unknown) => new Response(JSON.stringify({ data }), { status: 200 })),
}));

vi.mock("@/app/api/v1/auth", () => ({
  handleErrorResponse: mocks.handleErrorResponse,
}));

vi.mock("@/app/lib/api/response", () => ({
  responses: {
    notAuthenticatedResponse: mocks.notAuthenticatedResponse,
    notFoundResponse: mocks.notFoundResponse,
    unauthorizedResponse: mocks.unauthorizedResponse,
    badRequestResponse: mocks.badRequestResponse,
    internalServerErrorResponse: mocks.internalServerErrorResponse,
    successResponse: mocks.successResponse,
  },
}));

vi.mock("@/app/lib/api/with-api-logging", () => ({
  withV1ApiWrapper: (config: { handler: unknown }) => config.handler,
}));

vi.mock("@/lib/survey/service", () => ({
  getSurvey: mocks.getSurvey,
}));

vi.mock("@/modules/organization/settings/api-keys/lib/utils", () => ({
  hasPermission: mocks.hasPermission,
}));

vi.mock("@/modules/survey/list/lib/survey", () => ({
  copySurveyToOtherEnvironment: mocks.copySurveyToOtherEnvironment,
}));

const surveyId = "clq5n7p1q0000m7z0h5p6g3r2";
const environmentId = "clq5n7p1q0000m7z0h5p6g3r3";
const sourceSurvey = {
  id: surveyId,
  environmentId,
  type: "link",
  status: "draft",
};
const clonedSurvey = {
  ...sourceSurvey,
  id: "clq5n7p1q0000m7z0h5p6g3r4",
  name: "PROG-CS-CourseEval-CS101-2023-2026",
};

const makeRequest = (body: unknown) =>
  new Request("http://localhost/api/v1/management/surveys/test/clone", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });

const makeHandlerArguments = (
  body: unknown,
  authentication: unknown = { apiKeyId: "api-key", environmentPermissions: [] }
) => ({
  req: makeRequest(body),
  props: { params: Promise.resolve({ surveyId }) },
  authentication,
});

let POST: typeof import("./route").POST;

describe("POST /api/v1/management/surveys/[surveyId]/clone", () => {
  beforeAll(async () => {
    ({ POST } = await import("./route"));
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hasPermission.mockReturnValue(true);
    mocks.copySurveyToOtherEnvironment.mockResolvedValue({ id: clonedSurvey.id });
    mocks.getSurvey.mockResolvedValueOnce(sourceSurvey).mockResolvedValueOnce(clonedSurvey);
  });

  test("requires an API key", async () => {
    const result = await (POST as any)(makeHandlerArguments({ name: "clone" }, null));

    expect(result.response.status).toBe(401);
    expect(mocks.getSurvey).not.toHaveBeenCalled();
  });

  test("clones a draft link template with the requested name and cap", async () => {
    const result = await (POST as any)(
      makeHandlerArguments({
        name: clonedSurvey.name,
        autoComplete: 27,
      })
    );

    expect(result.response.status).toBe(200);
    expect(await result.response.json()).toEqual({ data: clonedSurvey });
    expect(mocks.copySurveyToOtherEnvironment).toHaveBeenCalledWith(
      environmentId,
      surveyId,
      environmentId,
      undefined,
      { name: clonedSurvey.name, autoComplete: 27 }
    );
    expect(mocks.hasPermission).toHaveBeenCalledWith(expect.anything(), environmentId, "GET");
    expect(mocks.hasPermission).toHaveBeenCalledWith(expect.anything(), environmentId, "POST");
  });

  test("rejects a non-draft source survey", async () => {
    mocks.getSurvey.mockReset();
    mocks.getSurvey.mockResolvedValue({ ...sourceSurvey, status: "inProgress" });

    const result = await (POST as any)(makeHandlerArguments({ name: "clone" }));

    expect(result.response.status).toBe(400);
    expect(await result.response.json()).toEqual({ message: "Only draft survey templates can be cloned" });
    expect(mocks.copySurveyToOtherEnvironment).not.toHaveBeenCalled();
  });
});
