// services/api/ApiWrapper.ts

import * as backendImpl from "./ApiWrapper.backend";
import * as gatewayImpl from "./ApiWrapper.gateway";

const mode = process.env.ENVIRONMENT_USER === "gateway" ? "gateway" : "backend";

export const apiRequest =
  mode === "gateway" ? gatewayImpl.apiRequest : backendImpl.apiRequest;
