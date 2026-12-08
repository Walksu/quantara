/** A 400 the admin handler already maps. */
export function bad(message: string): Error {
  return Object.assign(new Error(message), { statusCode: 400 });
}

/** A 409 the admin handler already maps. */
export function conflict(message: string): Error {
  return Object.assign(new Error(message), { code: "conflict" });
}

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";
}
