import app from "./app.js";
import config from "./config/index.js";
import { ensureDB } from "./db/index.js";

const main = async (): Promise<void> => {
  try {
    await ensureDB();
    app.listen(config.port, (error?: Error) => {
      if (error) {
        console.error("Failed to bind port:", error);
        process.exit(1);
      }
      console.log(`EventHive server is running on port ${config.port}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

main();
