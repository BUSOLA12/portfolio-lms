import { defineRailway, github, postgres, preserve, project, service, volume } from "railway/iac";

// The whole Railway project. `railway config plan` previews, `config apply`
// applies; anything left out of this file is deleted on apply.
//
// Custom domains are not declared here: Railway's configuration engine cannot
// register them. Add greenatetech.com (web) and api.greenatetech.com (api) in
// the dashboard, then `railway config pull` records them.
//
// Secrets use preserve(): the file declares that they exist, and their values
// are set once with `railway variables --set`, never written here.

export default defineRailway(() => {
  const portfolioLms = github("BUSOLA12/portfolio-lms", { checkSuites: false });

  const Postgres = postgres("Postgres", { region: "ams" });
  const postgresVolume = volume("postgres-volume", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "ams", sizeMB: 500 });

  const api = service("api", {
    source: portfolioLms,
    build: "npm install && npm run build --workspace @platform/api",
    start: "npm run start --workspace @platform/api",
    healthcheck: "/health",
    replicas: { "ams": 1 },
    deploy: { preDeployCommand: ["npx prisma migrate deploy --schema apps/api/prisma/schema.prisma"] },
    env: {
      DATABASE_URL: Postgres.env.DATABASE_URL,
      NODE_ENV: "production",
      TRUST_PROXY: "1",
      WEB_ORIGIN: preserve(),
      AUTH_COOKIE_DOMAIN: preserve(),
      AUTH_SESSION_SECRET: preserve(),
      ONE_TIME_TOKEN_SECRET: preserve(),
      EMAIL_PROVIDER: "resend",
      EMAIL_API_KEY: preserve(),
      EMAIL_FROM: "noreply@greenatetech.com",
      GOOGLE_CLIENT_ID: preserve(),
      GOOGLE_CLIENT_SECRET: preserve(),
      GOOGLE_REDIRECT_URI: "https://api.greenatetech.com/auth/google/callback",
    },
  });

  const web = service("web", {
    source: portfolioLms,
    build: "npm run build --workspace @platform/web",
    start: "npm run start --workspace @platform/web",
    replicas: { "ams": 1 },
    env: {
      NODE_ENV: "production",
      NEXT_PUBLIC_API_URL: preserve(),
      NEXT_PUBLIC_SITE_URL: preserve(),
    },
  });

  return project("portfolio-lms", {
    resources: [api, web, Postgres, postgresVolume],
  });
});
