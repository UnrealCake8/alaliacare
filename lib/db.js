import pg from "pg";
export function pool() {
  const url = new URL(process.env.DATABASE_URL);
  if (!["postgres:", "postgresql:"].includes(url.protocol))
    throw Error("Expected Postgres");
  for (const k of ["sslmode", "sslcert", "sslkey", "sslrootcert", "ssl"])
    url.searchParams.delete(k);
  return new pg.Pool({
    connectionString: url.href,
    ssl: {
      rejectUnauthorized: true,
      ...(process.env.DB_CA
        ? { ca: process.env.DB_CA.replaceAll("\\n", "\n") }
        : {}),
    },
    max: 2,
    connectionTimeoutMillis: 6000,
    idleTimeoutMillis: 5000,
  });
}
