import { config } from "dotenv";

// Hosted environments (Vercel) inject variables directly; config.env is for
// local development only. Existing variables are never overwritten.
config({ path: "./config.env", quiet: true });

const required = ["MONGO_URI", "JWT_SECRET"];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
}

export const env = {
  port: Number(process.env.PORT) || 8080,
  isProduction: process.env.NODE_ENV === "production",
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "30d",
  // Outgoing mail (password reset codes)
  smtpHost: process.env.SMTP_HOST || "smtp-mail.outlook.com",
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  // Title suggestions
  googleApiKey: process.env.GOOGLE_API_KEY,
  geminiModel: process.env.GEMINI_MODEL || "gemini-flash-latest",
};
