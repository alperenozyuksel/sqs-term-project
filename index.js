const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const pool = require("./db");

const port = Number(process.env.PORT || 3000);
const indexPath = path.join(__dirname, "public", "index.html");

function sendJson(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
  });

  response.end(JSON.stringify(data));
}

async function readJson(request) {
  const chunks = [];
  let receivedBytes = 0;

  for await (const chunk of request) {
    receivedBytes += chunk.length;

    if (receivedBytes > 16 * 1024) {
      const error = new Error("Gönderilen veri çok büyük.");
      error.status = 413;
      throw error;
    }

    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Geçersiz JSON verisi.");
    error.status = 400;
    throw error;
  }
}

const server = http.createServer(async (request, response) => {
  try {
    if (request.method === "GET" && request.url === "/") {
      const html = await fs.readFile(indexPath);

      response.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
      });
      response.end(html);
      return;
    }

    if (request.method === "GET" && request.url === "/api/projects") {
      const result = await pool.query(`
        SELECT id, name, description, created_at AS "createdAt"
        FROM projects
        ORDER BY created_at ASC, id ASC
      `);

      sendJson(response, 200, result.rows);
      return;
    }

    if (request.method === "POST" && request.url === "/api/projects") {
      const data = await readJson(request);

      const name = typeof data?.name === "string"
        ? data.name.trim()
        : "";

      const description = typeof data?.description === "string"
        ? data.description.trim()
        : "";

      if (!name || name.length > 100 || description.length > 1000) {
        sendJson(response, 400, {
          error: "Proje adı 1–100, açıklama en fazla 1000 karakter olmalı.",
        });
        return;
      }

      const result = await pool.query(
        `
          INSERT INTO projects (id, name, description)
          VALUES ($1, $2, $3)
          RETURNING id, name, description, created_at AS "createdAt"
        `,
        [randomUUID(), name, description]
      );

      sendJson(response, 201, result.rows[0]);
      return;
    }

    sendJson(response, 404, { error: "Adres bulunamadı." });
  } catch (error) {
    console.error("İstek işlenemedi:", error.message);

    if (!response.destroyed && !response.headersSent) {
      sendJson(response, error.status || 500, {
        error: error.status
          ? error.message
          : "Sunucu işlemi tamamlayamadı.",
      });
    }
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Uygulama hazır: http://localhost:${port}`);
});