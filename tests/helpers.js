import net from "node:net";
import { MongoMemoryServer } from "mongodb-memory-server";

/** Minimal SMTP server that records messages. */
const startSmtp = async () => {
  const messages = [];
  const server = net.createServer((socket) => {
    let inData = false;
    let data = "";
    const say = (line) => socket.write(`${line}\r\n`);
    socket.on("error", () => {});
    say("220 test");
    socket.on("data", (chunk) => {
      const text = chunk.toString();
      if (inData) {
        data += text;
        if (data.endsWith("\r\n.\r\n")) {
          messages.push(data);
          data = "";
          inData = false;
          say("250 ok");
        }
        return;
      }
      if (/^EHLO/i.test(text)) socket.write("250-test\r\n250 AUTH PLAIN\r\n");
      else if (/^AUTH/i.test(text)) say("235 ok");
      else if (/^DATA/i.test(text)) {
        inData = true;
        say("354 go");
      } else if (/^QUIT/i.test(text)) socket.end("221 bye\r\n");
      else say("250 ok");
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, messages, port: server.address().port };
};

/**
 * Boots the real app against a throwaway MongoDB. Environment variables are set
 * before the app is imported; dotenv never overrides them, so the database in
 * config.env cannot be reached from here.
 */
export const startApp = async () => {
  const mongo = await MongoMemoryServer.create();
  const smtp = await startSmtp();
  Object.assign(process.env, {
    MONGO_URI: mongo.getUri("cinemate-test"),
    JWT_SECRET: "test-secret",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(smtp.port),
    SMTP_USER: "test@example.com",
    SMTP_PASS: "test",
    GOOGLE_API_KEY: "test-key",
  });

  const { default: mongoose } = await import("mongoose");
  const { connectDB } = await import("../data/database.js");
  const { app } = await import("../app.js");
  await connectDB();
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  let clientIp = 0;
  const request = async (method, path, { token, body, ip } = {}) => {
    const response = await fetch(`${base}/api/v1${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        // A new address per call keeps rate limits out of unrelated tests.
        "X-Forwarded-For": ip ?? `10.0.${clientIp >> 8}.${clientIp++ & 255}`,
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };

  const signup = async (name) => {
    const email = `${name}@example.com`;
    const password = "password123";
    const { body } = await request("POST", "/user/signup", {
      body: { name, email, password },
    });
    return { id: body.newUser._id, token: body.result.token, email, password };
  };

  const stop = async () => {
    server.closeAllConnections();
    server.close();
    smtp.server.close();
    await mongoose.disconnect();
    await mongo.stop();
  };

  return { request, signup, stop, mongoose, mail: smtp.messages };
};
