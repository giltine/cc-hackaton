import { betterAuth } from "better-auth";
import { createAuthOptions } from "../authOptions";

export const auth = betterAuth(createAuthOptions());
