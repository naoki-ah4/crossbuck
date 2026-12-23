export const httpMethods = ["GET", "HEAD", "QUERY", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;

export type HttpMethod = (typeof httpMethods)[number];

export const allMethodsHandlerName = "ALL";

export const isHttpMethod = (method: string): method is HttpMethod =>
  httpMethods.some((httpMethod) => httpMethod === method);

export const isHandlerExportName = (name: string): boolean => name === allMethodsHandlerName || isHttpMethod(name);
