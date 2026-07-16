import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Add JSON parsing middleware
  app.use(express.json());

  // API Health Check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Proxy route for Sumo API to avoid CORS issues
  app.get("/api/sumo/*", async (req, res) => {
    try {
      const subpath = req.path.replace(/^\/api\/sumo\//, "");
      const queryString = new URL(req.url, `http://${req.headers.host || "localhost"}`).search;
      const targetUrl = `https://sumo-api.com/api/${subpath}${queryString}`;
      
      console.log(`Proxying request to Sumo API: ${targetUrl}`);
      
      const response = await fetch(targetUrl, {
        headers: {
          "Accept": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 SumoStreamOverlay"
        }
      });
      
      if (!response.ok) {
        console.error(`Sumo API responded with status ${response.status} for ${targetUrl}`);
        return res.status(response.status).json({ 
          error: `Sumo API error: ${response.statusText}`,
          status: response.status 
        });
      }
      
      const data = await response.json();
      res.json(data);
    } catch (error: any) {
      console.error("Proxy error for Sumo API request:", error);
      res.status(500).json({ error: error.message || "Internal server error in Sumo API proxy" });
    }
  });

  // Vite middleware for development or serving built files in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT} in ${process.env.NODE_ENV || "development"} mode`);
  });
}

startServer();
