import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { HttpError } from "../utils/http.js";

export const isMailConfigured = () => Boolean(env.smtpUser && env.smtpPass);

let transporter;
const getTransporter = () => {
  transporter ??= nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: { user: env.smtpUser, pass: env.smtpPass },
  });
  return transporter;
};

export const sendResetCode = async (to, code) => {
  try {
    await getTransporter().sendMail({
      from: env.smtpUser,
      to,
      subject: "Your Cinemate password reset code",
      text: `Your password reset code is ${code}. It expires in 10 minutes.\n\nIf you did not ask for it, you can ignore this email.`,
    });
  } catch (error) {
    console.error("Sending the reset email failed:", error.message);
    throw new HttpError(502, "Could not send the email. Please try again.");
  }
};
