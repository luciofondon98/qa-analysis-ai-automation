import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const SCRIPTS_DIR = path.join(process.cwd(), "scripts");

export async function GET() {
  try {
    if (!fs.existsSync(SCRIPTS_DIR)) {
      return NextResponse.json({ scripts: [] });
    }

    const files = fs.readdirSync(SCRIPTS_DIR).filter((f) => f.endsWith(".js"));

    const scripts = files.map((file) => {
      const content = fs.readFileSync(path.join(SCRIPTS_DIR, file), "utf-8");
      // Extract description from first line comment if present
      const descMatch = content.match(/^\/\/\s*(.+)/);
      return {
        name: file,
        description: descMatch ? descMatch[1].trim() : file,
        content,
      };
    });

    return NextResponse.json({ scripts });
  } catch (error) {
    return NextResponse.json(
      { error: `Error reading scripts: ${error}` },
      { status: 500 }
    );
  }
}
