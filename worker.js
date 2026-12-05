export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const match = url.pathname.match(
      /^\/api\/menu\/([a-z0-9-]+)$/
    );

    if (!match) {
      return env.ASSETS.fetch(request);
    }

    const slug = match[1];
    const json = (data, status = 200) =>
      Response.json(data, {
        status,
        headers: {
          "Cache-Control": "no-store"
        }
      });

    if (slug !== "demo") {
      return json({error: "Menu not found"}, 404);
    }

    const endpoint =
      "https://api.github.com/repos/Bojantra/Menu/contents/data/" +
      slug + ".json";

    const headers = {
      "Authorization": "Bearer " + env.GITHUB_TOKEN,
      "Accept": "application/vnd.github+json",
      "User-Agent": "MenuLink",
      "Content-Type": "application/json"
    };

    try {
      if (request.method === "PUT") {
        if (!env.EDIT_TOKEN ||
          request.headers.get("Authorization") !==
          "Bearer " + env.EDIT_TOKEN) {
          return json({error: "Unauthorized"}, 401);
        }
      } else if (request.method !== "GET") {
        return json({error: "Method not allowed"}, 405);
      }

      const response = await fetch(endpoint, {headers});

      if (!response.ok) {
        return json({error: "GitHub read failed"}, 502);
      }

      const file = await response.json();

      if (request.method === "GET") {
        const bytes = Uint8Array.from(
          atob(file.content), c => c.charCodeAt(0)
        );
        return json(JSON.parse(
          new TextDecoder().decode(bytes)
        ));
      }

      const menu = await request.json();

      if (typeof menu.name !== "string" ||
          !Array.isArray(menu.items) ||
          menu.items.length > 200 ||
          !menu.items.every(i =>
            typeof i.name === "string" &&
            typeof i.category === "string" &&
            typeof i.description === "string" &&
            typeof i.available === "boolean" &&
            Number.isFinite(i.price) &&
            i.price >= 0
          )) {
        return json({error: "Invalid menu"}, 400);
      }

      const bytes = new TextEncoder().encode(
        JSON.stringify(menu, null, 2)
      );

      if (bytes.length > 500000) {
        return json({error: "Menu too large"}, 413);
      }

      let binary = "";
      for (const byte of bytes) {
        binary += String.fromCharCode(byte);
      }

      const saved = await fetch(endpoint, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          message: "Update restaurant menu",
          content: btoa(binary),
          sha: file.sha,
          branch: "main"
        })
      });

      if (!saved.ok) {
        return json({error: "Save failed"}, 502);
      }

      return json({success: true});

    } catch {
      return json({error: "Server error"}, 500);
    }
  }
};
