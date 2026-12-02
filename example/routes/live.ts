import { defineHandler } from "void";
import { live } from "../src/live.ts";

// The live stream's endpoint: GET opens the connection, POST changes its subscriptions.
export const GET = defineHandler((c) => live.connect(c));
export const POST = defineHandler((c) => live.control(c));
