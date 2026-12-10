import { createBroker, type Env } from "./broker";

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return createBroker(env)(request);
  },
};
