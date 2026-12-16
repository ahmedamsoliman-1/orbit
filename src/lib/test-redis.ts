/** Minimal in-memory Upstash REST double used only by integration tests. */
export function createRedisFixture() {
  const values = new Map<string, string>();
  const sets = new Map<string, Set<string>>();

  function execute(input: unknown): unknown {
    if (!Array.isArray(input) || typeof input[0] !== "string") {
      throw new Error("Expected a Redis command array.");
    }
    const [operation, key, value] = input as [string, string, string];
    switch (operation.toUpperCase()) {
      case "PING": return "PONG";
      case "GET": return values.get(key) ?? null;
      case "SET": values.set(key, value); return "OK";
      case "DEL": return Number(values.delete(key));
      case "SMEMBERS": return [...(sets.get(key) ?? [])];
      case "SADD": {
        const members = sets.get(key) ?? new Set<string>();
        const size = members.size;
        members.add(value);
        sets.set(key, members);
        return Number(members.size > size);
      }
      case "SREM": {
        const members = sets.get(key);
        return Number(members?.delete(value) ?? false);
      }
      default: throw new Error(`Unsupported test Redis command: ${operation}`);
    }
  }

  return {
    handle(pathname: string, requestText: string | undefined): Response {
      const body: unknown = requestText ? JSON.parse(requestText) : [];
      if (pathname === "/pipeline") {
        if (!Array.isArray(body)) throw new Error("Expected a list of Redis commands.");
        return Response.json(body.map((command) => ({ result: execute(command) })));
      }
      if (pathname !== "/") throw new Error(`Unexpected Upstash path: ${pathname}`);
      return Response.json({ result: execute(body) });
    },
  };
}
