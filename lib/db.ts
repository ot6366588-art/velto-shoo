import { Client } from "pg";
import { env } from "cloudflare:workers";

type HyperdriveBinding = { connectionString: string };
type WorkerBindings = { HYPERDRIVE?: HyperdriveBinding };

function getConnectionString() {
  const hyperdrive = (env as unknown as WorkerBindings).HYPERDRIVE;
  const connectionString = hyperdrive?.connectionString || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Database is not configured: bind HYPERDRIVE in Cloudflare or set DATABASE_URL locally.");
  }
  return connectionString;
}

async function withClient<T>(operation: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: getConnectionString() });
  await client.connect();
  try {
    return await operation(client);
  } finally {
    await client.end();
  }
}

// Workers are request-scoped: do not keep a process-wide pg.Pool between invocations.
// Each simple query gets a short-lived Hyperdrive connection; transactions use connect()
// and keep one client until release().
export const pool = {
  query: (...args: any[]) => withClient((client) => (client.query as any)(...args)),
  connect: async () => {
    const client = new Client({ connectionString: getConnectionString() });
    await client.connect();
    return {
      query: (...args: any[]) => (client.query as any)(...args),
      release: async () => client.end(),
    };
  },
};
