import { fileURLToPath } from "node:url";
import { createStaticServer } from "./server/staticServer.mjs";

const root = fileURLToPath(new URL("./dist/", import.meta.url));
const port = process.env.PORT || 4173;
createStaticServer(root).listen(port, () => {
  console.log(`Kaamivo running on http://localhost:${port}`);
});
