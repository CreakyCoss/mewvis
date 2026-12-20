import { once } from "node:events";
import { createServer } from "node:net";

// Give each test its own fixed port without depending on the user's default being free.
export async function testPort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}
