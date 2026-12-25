export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly fields?: Record<string, string>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
  }
}

export function formatErrorBody(
  code: string,
  message: string,
  fields?: Record<string, string>,
): ApiErrorBody {
  if (fields && Object.keys(fields).length > 0) {
    return { error: { code, message, fields } };
  }
  return { error: { code, message } };
}
