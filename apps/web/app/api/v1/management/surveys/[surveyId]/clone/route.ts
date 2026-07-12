import { z } from "zod";
import { handleErrorResponse } from "@/app/api/v1/auth";
import { responses } from "@/app/lib/api/response";
import { THandlerParams, withV1ApiWrapper } from "@/app/lib/api/with-api-logging";
import { getSurvey } from "@/lib/survey/service";
import { hasPermission } from "@/modules/organization/settings/api-keys/lib/utils";
import { copySurveyToOtherEnvironment } from "@/modules/survey/list/lib/survey";

const ZCloneSurveyInput = z.object({
  name: z.string().trim().min(1).max(255),
  autoComplete: z.number().int().min(1).optional(),
});

/**
 * Clone a frozen link-survey template within its environment.
 *
 * The regular v1 create endpoint cannot accept language associations in JSON because
 * the associated Language records contain Date instances. This endpoint reuses the
 * server-side copy path so localized text and native language links are copied safely.
 */
export const POST = withV1ApiWrapper({
  handler: async ({
    req,
    props,
    auditLog,
    authentication,
  }: THandlerParams<{ params: Promise<{ surveyId: string }> }>) => {
    if (!authentication || !("apiKeyId" in authentication)) {
      return { response: responses.notAuthenticatedResponse() };
    }

    try {
      const params = await props.params;
      const survey = await getSurvey(params.surveyId);
      if (!survey) {
        return { response: responses.notFoundResponse("Survey", params.surveyId) };
      }

      if (
        !hasPermission(authentication.environmentPermissions, survey.environmentId, "GET") ||
        !hasPermission(authentication.environmentPermissions, survey.environmentId, "POST")
      ) {
        return { response: responses.unauthorizedResponse() };
      }

      if (survey.type !== "link") {
        return { response: responses.badRequestResponse("Only link surveys can be cloned") };
      }

      if (survey.status !== "draft") {
        return { response: responses.badRequestResponse("Only draft survey templates can be cloned") };
      }

      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return {
          response: responses.badRequestResponse("Malformed JSON input, please check your request body"),
        };
      }

      const parsedInput = ZCloneSurveyInput.safeParse(body);
      if (!parsedInput.success) {
        return {
          response: responses.badRequestResponse("Fields are missing or incorrectly formatted"),
        };
      }

      const copiedSurvey = await copySurveyToOtherEnvironment(
        survey.environmentId,
        survey.id,
        survey.environmentId,
        undefined,
        parsedInput.data
      );
      const clonedSurvey = await getSurvey(copiedSurvey.id);
      if (!clonedSurvey) {
        return { response: responses.internalServerErrorResponse("Survey clone could not be read") };
      }

      if (auditLog) {
        auditLog.targetId = clonedSurvey.id;
        auditLog.newObject = clonedSurvey;
      }

      return { response: responses.successResponse(clonedSurvey) };
    } catch (error) {
      return { response: handleErrorResponse(error) };
    }
  },
  action: "created",
  targetType: "survey",
});
