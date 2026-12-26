import express, {
  type NextFunction,
  type Request,
  type Response,
  Router,
} from "express";
import { AppError } from "../http/errors.js";
import { ingestQuerySchema } from "./ingestSchemas.js";
import { ingestReport } from "./ingestService.js";
import { getIngestProjectId, requireApiKey } from "./requireApiKey.js";

const ALLOWED_MEDIA_TYPES = new Set(["application/xml", "text/xml"]);

function requireXmlContentType(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const rawHeader = req.headers["content-type"];
  const mediaType = rawHeader?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ALLOWED_MEDIA_TYPES.has(mediaType)) {
    next(
      new AppError(
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        "Content-Type must be application/xml or text/xml",
      ),
    );
    return;
  }
  next();
}

export function createIngestRouter(): Router {
  const router = Router();
  const xmlParser = express.text({
    type: ["application/xml", "text/xml"],
    limit: "5mb",
  });

  // Authenticate and check Content-Type before reading the 5 MB XML body.
  router.post(
    "/",
    requireApiKey,
    requireXmlContentType,
    xmlParser,
    async (req, res) => {
      const projectId = getIngestProjectId(req);
      const query = ingestQuerySchema.parse(req.query);

      if (
        query.projectId !== undefined &&
        query.projectId.toLowerCase() !== projectId.toLowerCase()
      ) {
        throw new AppError(
          403,
          "API_KEY_PROJECT_MISMATCH",
          "This API key belongs to a different project",
        );
      }

      if (typeof req.body !== "string") {
        throw new AppError(
          400,
          "INVALID_REPORT",
          "Request body must contain JUnit XML",
        );
      }

      const response = await ingestReport({
        projectId,
        externalId: query.externalId,
        commitSha: query.commitSha,
        environment: query.environment,
        ranAt: query.ranAt ?? new Date(),
        xml: req.body,
      });

      res.status(response.duplicate ? 200 : 201).json(response);
    },
  );

  return router;
}
