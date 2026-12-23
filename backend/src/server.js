// Starts the server: node server.js (repo root), then open http://localhost:5180
const http = require("http");
const config = require("./config"); // first: it loads .env
const { createApp } = require("./app");
const { startReminderScheduler } = require("./services/reminder.service");

const server = http.createServer(createApp());

server.listen(config.port, () =>
  console.log(
    `FeedBack running at http://localhost:${config.port} (${config.openai.enabled ? "AI: " + config.openai.model : "mock mode, no OpenAI key"})`,
  ),
);

startReminderScheduler();

// Ctrl+C or a stop from the host: finish open requests, then exit
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}

module.exports = server;
