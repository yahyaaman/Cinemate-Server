import { env } from "./config/env.js";
import { app } from "./app.js";
import { connectDB } from "./data/database.js";

connectDB();

app.listen(env.port, () => {
  console.log(`Server running on port ${env.port}`);
});
