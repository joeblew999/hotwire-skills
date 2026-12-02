import { defineHandler } from "void";
import { env } from "void/env";

// iOS Associated Domains (webcredentials) for native Passkeys in Hotwire Native iOS.
export const GET = defineHandler((c) =>
  c.json({
    webcredentials: {
      apps: [`${env.APPLE_TEAM_ID}.dev.hotwireskills.example`],
    },
  }),
);
